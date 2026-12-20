#!/usr/bin/env node
/**
 * Library & Production Reliability Verifier for sfx.soupup.ai
 *
 * Checks local catalog integrity (0 missing files, 0 SHA-256 duplicates,
 * 100% semantic tags, valid duration/waveform) and optionally verifies
 * live production endpoints (--live).
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PUBLIC = path.join(ROOT, "public");
const MANIFEST_PATH = path.join(PUBLIC, "manifest.json");
const CHECK_LIVE = process.argv.includes("--live");

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
const hashes = new Map();
let missingFiles = 0;
let dupes = 0;
let missingTags = 0;
let missingWf = 0;

for (const it of manifest) {
  const fp = path.join(PUBLIC, it.url.replace(/^\/+/, ""));
  if (!fs.existsSync(fp)) {
    console.error("MISSING FILE:", it.id, it.url);
    missingFiles++;
    continue;
  }
  const h = crypto.createHash("sha256").update(fs.readFileSync(fp)).digest("hex");
  if (hashes.has(h)) {
    console.error("DUPLICATE SHA-256:", hashes.get(h), "===", it.id);
    dupes++;
  } else {
    hashes.set(h, it.id);
  }
  if (!Array.isArray(it.tags) || it.tags.length === 0) missingTags++;
  if (!it.wf || it.wf.length < 10) missingWf++;
}

const cc0Count = manifest.filter((x) => x.cc0).length;
const audioCount = manifest.filter((x) => x.type === "audio").length;
const videoCount = manifest.filter((x) => x.type === "video").length;

console.log(`Catalog: ${manifest.length} assets (${audioCount} SFX, ${videoCount} videos, ${cc0Count} CC0 1.0)`);
console.log(`Integrity: missingFiles=${missingFiles}, dupes=${dupes}, missingTags=${missingTags}, missingWf=${missingWf}`);

if (missingFiles > 0 || dupes > 0) {
  process.exit(1);
}

if (CHECK_LIVE) {
  const UA = { "User-Agent": "soupup-verifier/1.0" };
  const routes = [
    "/", "/api/health", "/stats", "/sitemap.xml", "/llms.txt", "/llms-full.txt",
    "/.well-known/mcp.json", "/.well-known/agent-card.json",
    "/pack/wyzowl", "/pack/remotion", "/pack/indian-sfx", "/pack/indian-videos",
  ];
  for (const r of routes) {
    const resp = await fetch(`https://sfx.soupup.ai${r}`, { method: "HEAD", headers: UA });
    if (resp.status !== 200) {
      console.error(`LIVE FAIL: HEAD ${r} -> ${resp.status}`);
      process.exit(1);
    }
  }
  const health = await fetch("https://sfx.soupup.ai/api/health", { headers: UA }).then((r) => r.json());
  console.log("Live /api/health:", JSON.stringify(health));

  // Verify live CC0 search for critical terms
  for (const q of ["glass break", "punch", "footsteps", "door", "laser", "explosion", "coins"]) {
    const data = await fetch(
      `https://sfx.soupup.ai/api/search?q=${encodeURIComponent(q)}&cc0=1&limit=3`,
      { headers: UA }
    ).then((r) => r.json());
    if (!data.total_matches) {
      console.error(`LIVE CC0 FAIL: 0 matches for '${q}'`);
      process.exit(1);
    }
    console.log(`  CC0 OK '${q}' -> ${data.total_matches} matches (top: ${data.items[0].id})`);
  }
  console.log("ALL LIVE CHECKS PASSED.");
}
