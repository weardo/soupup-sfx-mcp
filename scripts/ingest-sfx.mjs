#!/usr/bin/env node
/**
 * 1-Command Deduplicating Ingestion Pipeline for sfx.soupup.ai
 *
 * Usage:
 *   node scripts/ingest-sfx.mjs ./inbox --pack indian-videos --category indian-meme-videos
 *   node scripts/ingest-sfx.mjs ./inbox --pack indian-sfx --category indian-trending-sfx --deploy
 *   node scripts/ingest-sfx.mjs ./inbox --pack wyzowl --category whooshes --cc0 --dry-run
 *
 * What it does automatically:
 *   1. Deduplicates against public/manifest.json using SHA-256 + normalized slug + waveform/duration similarity.
 *   2. Normalizes audio loudness to EBU R128 (-14 LUFS) using ffmpeg.
 *   3. Extracts 40-bar waveform hex (`wf`), exact duration (`dur`), and file size (`kb`).
 *   4. Generates 16:9 JPG thumbnails in public/thumb/ for MP4 videos.
 *   5. Appends cleanly to public/manifest.json (single source of truth for SEO pages, sitemap, llms.txt & MCP).
 *   6. Optionally deploys to Cloudflare Workers (--deploy) and pings IndexNow for instant search indexing.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");
const MANIFEST_PATH = path.join(PUBLIC_DIR, "manifest.json");

const PACK_DEFAULTS = {
  "indian-videos": { pack: "Indian Meme Videos", dir: "video/indian-memes", license: "Meme Template", defaultCat: "indian-meme-videos" },
  "indian-sfx": { pack: "Indian SFX", dir: "audio/indian-sfx", license: "Indian Meme SFX", defaultCat: "indian-trending-sfx" },
  remotion: { pack: "Trending Reels/YT", dir: "audio/remotion", license: "Royalty-Free", defaultCat: "trending-reels-yt" },
  wyzowl: { pack: "Studio CC0 Kit", dir: "audio/wyzowl", license: "CC0 1.0", defaultCat: "whooshes" },
  memes: { pack: "YouTube Memes", dir: "audio/memes", license: "Community Meme", defaultCat: "youtube-memes" },
};

const args = process.argv.slice(2);
const inboxDir = args.find((a) => !a.startsWith("--"));
const getFlag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
};

const packId = getFlag("--pack");
const dryRun = args.includes("--dry-run");
const shouldDeploy = args.includes("--deploy");
const forceCc0 = args.includes("--cc0");

if (!inboxDir || !packId || !PACK_DEFAULTS[packId]) {
  console.error(
    `Usage: node scripts/ingest-sfx.mjs <inbox-dir> --pack <${Object.keys(PACK_DEFAULTS).join("|")}> [--category <slug>] [--cc0] [--dry-run] [--deploy]`
  );
  process.exit(1);
}

const packCfg = PACK_DEFAULTS[packId];
const category = (getFlag("--category") || packCfg.defaultCat).toLowerCase().replace(/[^a-z0-9-]+/g, "-");
const cc0 = forceCc0 || packId === "wyzowl";
const license = cc0 ? "CC0 1.0" : packCfg.license;

function slugify(str) {
  return str
    .toLowerCase()
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function sha256File(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function probeDuration(filePath) {
  const out = execFileSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", filePath],
    { encoding: "utf8" }
  ).trim();
  const n = Number(out);
  return Number.isFinite(n) ? Number(n.toFixed(2)) : null;
}

function extractWaveformHex(filePath, bars = 40) {
  try {
    const raw = execFileSync("ffmpeg", [
      "-v", "error",
      "-i", filePath,
      "-ac", "1",
      "-ar", "8000",
      "-f", "s16le",
      "pipe:1",
    ]);
    const totalSamples = Math.floor(raw.length / 2);
    if (totalSamples < bars) return "4".repeat(bars);
    const chunk = Math.floor(totalSamples / bars);
    const peaks = [];
    let maxPeak = 1;
    for (let i = 0; i < bars; i++) {
      let sum = 0;
      const start = i * chunk;
      for (let j = 0; j < chunk; j += 4) {
        const val = Math.abs(raw.readInt16LE((start + j) * 2));
        sum += val;
      }
      const avg = sum / Math.max(1, chunk / 4);
      peaks.push(avg);
      if (avg > maxPeak) maxPeak = avg;
    }
    return peaks
      .map((p) => Math.max(1, Math.min(15, Math.round((p / maxPeak) * 15))).toString(16))
      .join("");
  } catch {
    return "4".repeat(bars);
  }
}

function waveformSimilarity(wfA, wfB) {
  if (!wfA || !wfB || wfA.length !== wfB.length) return 0;
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < wfA.length; i++) {
    const a = parseInt(wfA[i], 16) || 0;
    const b = parseInt(wfB[i], 16) || 0;
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }
  return normA && normB ? dot / (Math.sqrt(normA) * Math.sqrt(normB)) : 0;
}

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
const existingSlugs = new Set(manifest.map((it) => slugify(it.file)));
const existingHashes = new Set();
for (const it of manifest) {
  const fp = path.join(PUBLIC_DIR, it.url.replace(/^\/+/, ""));
  if (fs.existsSync(fp)) existingHashes.add(sha256File(fp));
}

const supportedExts = new Set([".mp3", ".wav", ".m4a", ".ogg", ".mp4", ".mov", ".webm"]);
const inboxFiles = fs
  .readdirSync(inboxDir)
  .filter((f) => supportedExts.has(path.extname(f).toLowerCase()))
  .sort();

if (!inboxFiles.length) {
  console.log("No audio/video files found in", inboxDir);
  process.exit(0);
}

const added = [];
const skipped = [];

for (const rawFile of inboxFiles) {
  const srcPath = path.join(inboxDir, rawFile);
  const srcExt = path.extname(rawFile).toLowerCase();
  const isVideo = [".mp4", ".mov", ".webm"].includes(srcExt);
  const slug = slugify(rawFile);
  const niceName = slug.replace(/-/g, " ");

  if (!slug) {
    skipped.push({ file: rawFile, reason: "invalid filename" });
    continue;
  }

  // 1. Exact slug check
  if (existingSlugs.has(slug)) {
    skipped.push({ file: rawFile, reason: `duplicate slug (${slug})` });
    continue;
  }

  // 2. Exact SHA-256 check
  const srcHash = sha256File(srcPath);
  if (existingHashes.has(srcHash)) {
    skipped.push({ file: rawFile, reason: "identical SHA-256 already in library" });
    continue;
  }

  // 3. Duration + waveform acoustic similarity check (catches re-encoded duplicates)
  const dur = probeDuration(srcPath);
  const wf = extractWaveformHex(srcPath);
  const nearDupe = manifest.find((it) => {
    if (it.type !== (isVideo ? "video" : "audio")) return false;
    if (dur !== null && it.dur !== null && Math.abs(it.dur - dur) > 0.25) return false;
    return waveformSimilarity(wf, it.wf) >= 0.985;
  });
  if (nearDupe) {
    skipped.push({ file: rawFile, reason: `near-identical waveform to ${nearDupe.id}` });
    continue;
  }

  const outExt = isVideo ? ".mp4" : packId === "wyzowl" || packId === "remotion" ? ".wav" : ".mp3";
  const outFile = `${slug}${outExt}`;
  const subDir = packId === "wyzowl" ? path.join(packCfg.dir, category) : packCfg.dir;
  const relUrl = `/${subDir}/${outFile}`;
  const outPath = path.join(PUBLIC_DIR, subDir, outFile);
  const thumbRel = isVideo ? `/thumb/${slug}.jpg` : null;
  const thumbPath = thumbRel ? path.join(PUBLIC_DIR, "thumb", `${slug}.jpg`) : null;

  if (dryRun) {
    console.log(`[DRY-RUN] WOULD ADD: ${rawFile} -> ${relUrl} (${dur}s)`);
    added.push({ url: relUrl, slug });
    continue;
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  // EBU R128 loudness normalization via ffmpeg
  if (isVideo) {
    execFileSync("ffmpeg", [
      "-y", "-v", "error", "-i", srcPath,
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "24", "-movflags", "+faststart",
      "-af", "loudnorm=I=-14:TP=-1.5:LRA=11",
      "-c:a", "aac", "-b:a", "128k",
      outPath,
    ]);
    fs.mkdirSync(path.dirname(thumbPath), { recursive: true });
    execFileSync("ffmpeg", [
      "-y", "-v", "error", "-i", outPath,
      "-ss", String(Math.min(1, (dur || 2) / 3)),
      "-vframes", "1", "-vf", "scale=480:-2", "-q:v", "4",
      thumbPath,
    ]);
  } else if (outExt === ".wav") {
    execFileSync("ffmpeg", [
      "-y", "-v", "error", "-i", srcPath,
      "-af", "loudnorm=I=-14:TP=-1.5:LRA=11",
      "-ar", "44100", "-ac", "2",
      outPath,
    ]);
  } else {
    execFileSync("ffmpeg", [
      "-y", "-v", "error", "-i", srcPath,
      "-af", "loudnorm=I=-14:TP=-1.5:LRA=11",
      "-ar", "44100", "-b:a", "160k",
      outPath,
    ]);
  }

  const finalDur = probeDuration(outPath);
  const finalWf = extractWaveformHex(outPath);
  const kb = Number((fs.statSync(outPath).size / 1024).toFixed(1));
  const id = packId === "wyzowl" ? `${packId}/${category}/${outFile}` : `${packId}/${outFile}`;

  const entry = {
    id,
    type: isVideo ? "video" : "audio",
    pack: packCfg.pack,
    packId,
    category,
    name: niceName,
    file: outFile,
    ext: outExt.slice(1).toUpperCase(),
    url: relUrl,
    kb,
    dur: finalDur,
    license,
    cc0,
    wf: finalWf,
    ...(thumbRel ? { thumb: thumbRel } : {}),
  };

  manifest.push(entry);
  existingSlugs.add(slug);
  existingHashes.add(sha256File(outPath));
  added.push(entry);
  console.log(`+ Added ${entry.id} (${kb} KB, ${finalDur}s)`);
}

if (!dryRun && added.length) {
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest));
  console.log(`\nUpdated manifest.json: ${manifest.length} total assets (+${added.length} new).`);

  if (shouldDeploy) {
    console.log("Deploying updated library to Cloudflare Workers...");
    execFileSync("wrangler", ["deploy"], {
      cwd: ROOT,
      stdio: "inherit",
      env: { ...process.env, NODE_OPTIONS: "--dns-result-order=ipv4first", CI: "1" },
    });

    // Ping IndexNow with new canonical asset URLs so Bing & ChatGPT Search index immediately
    const keyFile = fs.readdirSync(PUBLIC_DIR).find((f) => /^[a-f0-9a-z]{20,}\.txt$/i.test(f));
    if (keyFile) {
      const key = fs.readFileSync(path.join(PUBLIC_DIR, keyFile), "utf8").trim();
      const urlList = [
        "https://sfx.soupup.ai/",
        `https://sfx.soupup.ai/pack/${packId}`,
        ...added.map((it) => `https://sfx.soupup.ai/asset/${it.url.replace(/^\/(audio|video)\//, "").replace(/\.[^.]+$/, "")}`),
      ];
      try {
        execFileSync("curl", [
          "-4", "-sS", "-X", "POST", "https://api.indexnow.org/indexnow",
          "-H", "Content-Type: application/json",
          "-d", JSON.stringify({ host: "sfx.soupup.ai", key, keyLocation: `https://sfx.soupup.ai/${keyFile}`, urlList }),
        ]);
        console.log(`✓ Pinged IndexNow with ${urlList.length} URLs.`);
      } catch (e) {
        console.warn("IndexNow ping warning:", e.message);
      }
    }
  }
}

console.log(`\nSummary: ${added.length} added, ${skipped.length} skipped.`);
if (skipped.length) {
  for (const s of skipped) console.log(`  - skipped ${s.file}: ${s.reason}`);
}
