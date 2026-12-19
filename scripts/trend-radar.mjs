#!/usr/bin/env node
/**
 * Automated Weekly Trend & Demand Gap Radar for sfx.soupup.ai
 *
 * Pulls live demand from 3 zero-cost sources and cross-checks against public/manifest.json
 * so you only see HIGH-DEMAND GAPS you don't already have:
 *   1. Your own D1 zero-result searches & user sound requests (/api/stats)
 *   2. Google Autocomplete (India + Global) for video editor SFX & meme queries
 *   3. Google Trends India daily RSS (pop culture / viral phrases)
 *
 * Usage:
 *   node scripts/trend-radar.mjs
 *   node scripts/trend-radar.mjs --telegram    # sends crisp shortlist to @soupup_drop_bot
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const MANIFEST_PATH = path.join(ROOT, "public", "manifest.json");
const SEND_TELEGRAM = process.argv.includes("--telegram");

const AUTOCOMPLETE_SEEDS = [
  { q: "indian meme template ", gl: "in", bucket: "Indian Meme Video" },
  { q: "indian meme sound effect ", gl: "in", bucket: "Indian SFX" },
  { q: "funny meme sound effect ", gl: "in", bucket: "Indian SFX" },
  { q: "reels sound effect ", gl: "in", bucket: "Reels SFX" },
  { q: "trending meme audio ", gl: "in", bucket: "Trending Meme" },
  { q: "youtube editing sound effect ", gl: "us", bucket: "Editing SFX" },
  { q: "viral meme sound effect ", gl: "us", bucket: "Global Meme" },
];

const STOP_WORDS = new Set([
  "download", "free", "mp3", "mp4", "wav", "no", "copyright", "sound", "effect",
  "effects", "sfx", "meme", "memes", "template", "video", "audio", "indian",
  "hindi", "reels", "instagram", "youtube", "shorts", "editing", "funny",
  "trending", "viral", "for", "in", "of", "the", "a", "and", "to", "with", "pack", "2025", "2026",
]);

function fetchText(url) {
  try {
    return execFileSync("curl", ["-4", "-sSL", "--max-time", "8", "-A", "Mozilla/5.0", url], {
      encoding: "utf8",
    });
  } catch {
    return "";
  }
}

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
const corpus = manifest.map((it) => `${it.name} ${it.file} ${it.category} ${it.pack}`.toLowerCase());

function coreTokens(phrase) {
  return phrase
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

function matchCountInLibrary(phrase) {
  const toks = coreTokens(phrase);
  if (!toks.length) return 999; // generic seed with no specific subject
  return corpus.filter((hay) => toks.every((t) => hay.includes(t))).length;
}

// 1. Live D1 zero-result searches + user requests
let d1Stats = {};
try {
  d1Stats = JSON.parse(fetchText("https://sfx.soupup.ai/api/stats") || "{}");
} catch {
  d1Stats = {};
}

const zeroSearches = (d1Stats.zero_result_searches || []).filter(
  (r) => r.query && matchCountInLibrary(r.query) === 0
);
const userRequests = (d1Stats.user_requests || []).filter(
  (r) => r.query && matchCountInLibrary(r.query) === 0
);

// 2. Google Autocomplete rising editor queries (India + Global)
const seen = new Set();
const autocompleteGaps = [];
for (const seed of AUTOCOMPLETE_SEEDS) {
  const url = `https://suggestqueries.google.com/complete/search?client=firefox&gl=${seed.gl}&q=${encodeURIComponent(seed.q)}`;
  const raw = fetchText(url);
  try {
    const parsed = JSON.parse(raw);
    const suggestions = Array.isArray(parsed?.[1]) ? parsed[1] : [];
    for (const s of suggestions) {
      const clean = String(s || "").trim().toLowerCase();
      const toks = coreTokens(clean);
      if (!toks.length || seen.has(clean)) continue;
      seen.add(clean);
      const matches = matchCountInLibrary(clean);
      if (matches === 0) {
        autocompleteGaps.push({ query: clean, bucket: seed.bucket, gl: seed.gl.toUpperCase() });
      }
    }
  } catch {
    // ignore transient parse errors
  }
}

// 3. Google Trends India RSS (viral pop culture / audio / meme signals)
const trendsXml = fetchText("https://trends.google.com/trending/rss?geo=IN");
const trendTitles = [...trendsXml.matchAll(/<title><!\[CDATA\[([^\]]+)\]\]><\/title>|<title>([^<]+)<\/title>/g)]
  .map((m) => (m[1] || m[2] || "").trim())
  .filter((t) => t && t !== "Daily Search Trends")
  .slice(0, 10);

const lines = [];
lines.push(`🎯 SFX Trend & Demand Gap Radar (${new Date().toISOString().slice(0, 10)})`);
lines.push(`Library: ${manifest.length} assets | Live downloads: ${(d1Stats.totals || []).find((t) => t.kind === "download")?.count || "—"}`);
lines.push("");

if (userRequests.length) {
  lines.push("🙋 Direct User Requests (Missing):");
  for (const r of userRequests.slice(0, 8)) lines.push(`  • ${r.query} (${r.count}x)`);
  lines.push("");
}

if (zeroSearches.length) {
  lines.push("🔍 Zero-Result Searches on sfx.soupup.ai:");
  for (const r of zeroSearches.slice(0, 10)) lines.push(`  • ${r.query} (${r.count}x)`);
  lines.push("");
}

lines.push("📈 Missing High-Intent Google Search Suggestions (0 matches in our library):");
if (autocompleteGaps.length) {
  for (const g of autocompleteGaps.slice(0, 15)) {
    lines.push(`  • [${g.bucket} · ${g.gl}] ${g.query}`);
  }
} else {
  lines.push("  • All autocomplete seeds currently covered!");
}

if (trendTitles.length) {
  lines.push("");
  lines.push("🇮🇳 Google Trends India Snapshot (check for viral dialogues/clips):");
  lines.push("  " + trendTitles.slice(0, 8).join(" · "));
}

lines.push("");
lines.push("⚡ Add new files: drop into inbox/ -> node scripts/ingest-sfx.mjs ./inbox --pack indian-videos --deploy");

const report = lines.join("\n");
console.log(report);

if (SEND_TELEGRAM) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID || "5634392752";
  if (!botToken) {
    console.error("Set TELEGRAM_BOT_TOKEN to send via Telegram.");
    process.exit(1);
  }
  execFileSync("curl", [
    "-4", "-sS", "-X", "POST", `https://api.telegram.org/bot${botToken}/sendMessage`,
    "-d", `chat_id=${chatId}`,
    "--data-urlencode", `text=${report}`,
  ]);
  console.log("\n✓ Sent digest to Telegram.");
}
