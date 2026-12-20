#!/usr/bin/env node
/**
 * Automated Weekly Trend & Demand Gap Radar for sfx.soupup.ai
 *
 * Pulls live demand from 4 zero-cost sources and cross-checks against public/manifest.json
 * (including semantic tags & normalized hyphens/spaces) so you ONLY see genuine gaps:
 *   1. Cloudflare Workers Analytics Engine (soupup_sfx_events) — live zero_search + user requests
 *      (works 24/7 even if D1 is capped; auto-uses CLOUDFLARE_API_TOKEN or Wrangler OAuth token)
 *   2. /api/stats D1 fallback (when available)
 *   3. Google Autocomplete (India + Global) for video editor SFX & meme queries
 *   4. Google Trends India daily RSS (viral dialogues / pop culture)
 *
 * Usage:
 *   node scripts/trend-radar.mjs
 *   node scripts/trend-radar.mjs --telegram    # sends crisp shortlist to @soupup_drop_bot
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const MANIFEST_PATH = path.join(ROOT, "public", "manifest.json");
const REPORT_PATH = path.join(__dirname, "gap-report.md");
const SEND_TELEGRAM = process.argv.includes("--telegram");
const CF_ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID || "a421da34a2fdcfdc51b69da454210e22";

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

function norm(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[-_./\\]+/g, " ")
    .replace(/[^a-z0-9\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function fetchText(url) {
  try {
    return execFileSync("curl", ["-4", "-sSL", "--max-time", "8", "-A", "Mozilla/5.0", url], {
      encoding: "utf8",
    });
  } catch {
    return "";
  }
}

function getCloudflareToken() {
  if (process.env.CLOUDFLARE_API_TOKEN) return process.env.CLOUDFLARE_API_TOKEN;
  const candidates = [
    path.join(os.homedir(), ".config", ".wrangler", "config", "default.toml"),
    path.join(os.homedir(), ".wrangler", "config", "default.toml"),
  ];
  for (const p of candidates) {
    if (!fs.existsSync(p)) continue;
    const raw = fs.readFileSync(p, "utf8");
    const m = raw.match(/oauth_token\s*=\s*"([^"]+)"/);
    if (m) return m[1];
  }
  return null;
}

function queryAnalyticsEngine(sql) {
  const token = getCloudflareToken();
  if (!token) return [];
  try {
    const out = execFileSync(
      "curl",
      [
        "-4", "-sS", "--max-time", "10",
        "-X", "POST",
        `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/analytics_engine/sql`,
        "-H", `Authorization: Bearer ${token}`,
        "-H", "Content-Type: text/plain",
        "--data-binary", sql,
      ],
      { encoding: "utf8" }
    );
    const parsed = JSON.parse(out);
    return Array.isArray(parsed?.data) ? parsed.data : [];
  } catch {
    return [];
  }
}

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
const corpus = manifest.map((it) =>
  norm(`${it.name} ${(it.tags || []).join(" ")} ${it.file} ${it.category} ${it.pack}`)
);

function coreTokens(phrase) {
  return norm(phrase)
    .split(" ")
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

function matchCountInLibrary(phrase) {
  const toks = coreTokens(phrase);
  if (!toks.length) return 999;
  return corpus.filter((hay) => toks.every((t) => hay.includes(t))).length;
}

// 1. Live Workers Analytics Engine (last 14 days — never blocked by D1!)
const aeZeros = queryAnalyticsEngine(`
  SELECT blob6 AS query, SUM(_sample_interval) AS count
  FROM soupup_sfx_events
  WHERE blob1 = 'zero_search' AND timestamp > NOW() - INTERVAL '14' DAY AND blob6 != ''
  GROUP BY blob6
  ORDER BY count DESC
  LIMIT 30
`);
const aeRequests = queryAnalyticsEngine(`
  SELECT blob6 AS query, SUM(_sample_interval) AS count
  FROM soupup_sfx_events
  WHERE blob1 = 'request' AND timestamp > NOW() - INTERVAL '30' DAY AND blob6 != ''
  GROUP BY blob6
  ORDER BY count DESC
  LIMIT 20
`);
const aeTopMcp = queryAnalyticsEngine(`
  SELECT blob3 AS tool, SUM(_sample_interval) AS count
  FROM soupup_sfx_events
  WHERE blob1 = 'mcp_tool' AND timestamp > NOW() - INTERVAL '14' DAY
  GROUP BY blob3
  ORDER BY count DESC
`);

// 2. Fallback /api/stats
let d1Stats = {};
try {
  d1Stats = JSON.parse(fetchText("https://sfx.soupup.ai/api/stats") || "{}");
} catch {
  d1Stats = {};
}

const mergeRows = (a, b) => {
  const m = new Map();
  for (const r of [...(a || []), ...(b || [])]) {
    const q = String(r.query || "").trim().toLowerCase();
    if (!q) continue;
    m.set(q, Math.max(m.get(q) || 0, Number(r.count || 0)));
  }
  return [...m.entries()]
    .map(([query, count]) => ({ query, count }))
    .filter((r) => matchCountInLibrary(r.query) === 0)
    .sort((x, y) => y.count - x.count);
};

const zeroSearches = mergeRows(aeZeros, d1Stats.zero_result_searches);
const userRequests = mergeRows(aeRequests, d1Stats.user_requests);

// 3. Google Autocomplete rising editor queries (India + Global)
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
      if (matchCountInLibrary(clean) === 0) {
        autocompleteGaps.push({ query: clean, bucket: seed.bucket, gl: seed.gl.toUpperCase() });
      }
    }
  } catch {
    // ignore transient parse errors
  }
}

// 4. Google Trends India RSS
const trendsXml = fetchText("https://trends.google.com/trending/rss?geo=IN");
const trendTitles = [...trendsXml.matchAll(/<title><!\[CDATA\[([^\]]+)\]\]><\/title>|<title>([^<]+)<\/title>/g)]
  .map((m) => (m[1] || m[2] || "").trim())
  .filter((t) => t && t !== "Daily Search Trends")
  .slice(0, 10);

const cc0Total = manifest.filter((x) => x.cc0).length;
const mcpCalls14d = aeTopMcp.reduce((s, r) => s + Number(r.count || 0), 0);

const lines = [];
lines.push(`# SFX Trend & Demand Gap Radar (${new Date().toISOString().slice(0, 10)})`);
lines.push(`Library: ${manifest.length} assets (${cc0Total} CC0 1.0) | 14d MCP tool calls: ${mcpCalls14d}`);
lines.push("");

if (userRequests.length) {
  lines.push("## Direct User Requests (Still Missing)");
  for (const r of userRequests.slice(0, 10)) lines.push(`- ${r.query} (${r.count}x)`);
  lines.push("");
}

if (zeroSearches.length) {
  lines.push("## Zero-Result Agent/API Searches (Still Missing)");
  for (const r of zeroSearches.slice(0, 15)) lines.push(`- ${r.query} (${r.count}x)`);
  lines.push("");
} else {
  lines.push("## Zero-Result Agent/API Searches: All recent queries are now covered!");
  lines.push("");
}

lines.push("## Missing Google Autocomplete Suggestions (0 Matches in Library)");
if (autocompleteGaps.length) {
  for (const g of autocompleteGaps.slice(0, 15)) {
    lines.push(`- [${g.bucket} · ${g.gl}] ${g.query}`);
  }
} else {
  lines.push("- All autocomplete seeds currently covered!");
}

if (trendTitles.length) {
  lines.push("");
  lines.push("## Google Trends India Snapshot");
  lines.push(trendTitles.slice(0, 8).join(" · "));
}

const report = lines.join("\n") + "\n";
fs.writeFileSync(REPORT_PATH, report);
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
  console.log("✓ Sent digest to Telegram.");
}
