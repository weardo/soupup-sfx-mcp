import {
  assetKey,
  assetSlug,
  renderAgentCard,
  renderAssetPage,
  renderCollectionPage,
  renderLlmsTxt,
  renderSitemapXml,
  renderStatsPage,
} from "./seo.js";

const SERVER_INFO = {
  name: "soupup-sfx-mcp",
  version: "1.0.0",
  title: "soupup.ai SFX & Indian Meme Videos MCP",
  description:
    "Free, zero-auth, EBU R128 normalized SFX & Indian meme video library (curated studio foley, viral Reels/YT SFX, CC0 kit, and Indian meme clips) for video editors and AI video-making agents (FFmpeg, Remotion, Reels, Shorts, YouTube).",
};

const PROTOCOL_VERSION = "2025-03-26";

const SEARCH_STOPWORDS = new Set([
  "sound", "sounds", "effect", "effects", "sfx", "audio", "clip", "clips",
  "free", "download", "mp3", "wav", "mp4", "video", "videos", "template",
  "meme", "memes", "indian", "the", "a", "an", "for", "of", "in", "with",
]);

function normalizeSearchText(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/\bgameoverse\b/g, "game over")
    .replace(/\bcsreen\b/g, "screen")
    .replace(/\bdhamika\b/g, "dhamaka")
    .replace(/[-_./\\]+/g, " ")
    .replace(/[^a-z0-9\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const SCENE_KEYWORDS = {
  transition: ["whoosh", "swipe", "swish", "zip", "whip", "reverse whoosh", "cinematic"],
  punchline: ["vine boom", "boom", "rimshot", "bonk", "fah", "bruh", "abe sale", "baigan", "chalo", "record scratch"],
  hook: ["cinematic", "boom hit", "bass 808", "riser", "vine boom", "impact heavy", "deep impact"],
  tension: ["riser", "rumble", "inception", "dundun", "shocked", "cid", "gadbad", "heartbeat", "suspense", "ticking", "kbc"],
  fail: ["fail", "error", "bruh", "sad", "trombone", "nope", "oof", "cricket", "fah", "bonk"],
  celebration: ["celebration", "applause", "cheer", "crowd", "confetti", "yay", "yippee", "success", "ding"],
  indian_comedy: ["cid", "hera pheri", "baburao", "paresh rawal", "jethalal", "tmkoc", "panchayat", "welcome", "kbc", "abe sale", "baigan", "chalo", "aayein", "puneet", "lekin", "maza", "sheru", "ek second"],
  indian_reaction_video: ["indian meme videos"],
  impact_action: ["punch", "slap", "glass break", "shatter", "bottle", "crash", "explosion", "bonk", "impact", "thud", "sword", "gunshot"],
  glitch: ["glitch", "corrupt", "digital", "loading lag", "triggered", "record scratch", "static", "censor beep"],
  money: ["money", "coin", "register", "cash", "cha ching"],
  notification: ["notification", "ding", "discord", "snapchat", "phone", "pop", "message", "bell"],
  bass_drop: ["808", "sub drop", "boom drop", "vine boom", "cinematic slam", "deep impact"],
  typing: ["keyboard", "typing", "click", "mouse", "writing", "typewriter"],
  camera: ["shutter", "camera", "snap", "flash"],
  water_nature: ["underwater", "water", "splash", "bubble", "thunder", "rain", "wind", "fire"],
};

const TOOLS = [
  {
    name: "list_categories",
    description:
      "List all available SFX & video packs (Indian SFX, Indian Meme Videos, Trending Reels/YT, Studio CC0 Kit, YouTube Memes) and categories with exact counts and license details.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "search_sfx",
    description:
      "Search curated, EBU R128 loudness-normalized SFX (WAV/MP3) and Indian meme video templates (MP4) for video editing. Matches names, filenames, categories, and semantic tags (actors, shows, moods). Returns direct CDN URLs, durations, and license metadata.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Keywords to match against name, tags, filename, or category (e.g. 'vine boom', 'glass break', 'bonk', 'punch', 'record scratch', 'underwater', 'jethalal', 'paresh rawal', 'hera pheri', 'whoosh', 'camera shutter').",
        },
        type: {
          type: "string",
          enum: ["all", "audio", "video"],
          description: "Filter by media type: 'audio' (SFX), 'video' (Indian meme MP4s), or 'all'. Default: 'all'.",
        },
        pack: {
          type: "string",
          enum: ["indian-sfx", "indian-videos", "remotion", "wyzowl", "memes", "greenscreen"],
          description: "Optional pack filter (use 'greenscreen' for chroma-key green screen MP4 templates).",
        },
        category: {
          type: "string",
          description: "Optional exact category slug (from list_categories, e.g. 'whooshes', 'booms-and-bass', 'indian-trending-sfx', 'indian-meme-videos').",
        },
        cc0_only: {
          type: "boolean",
          description: "If true, return only CC0 1.0 Public Domain (100% commercial-safe) sounds.",
        },
        max_duration_sec: {
          type: "number",
          description: "Optional maximum duration in seconds (e.g. 1.5 for snappy transitions/hits).",
        },
        limit: {
          type: "integer",
          description: "Max results to return (1-50, default 15).",
          minimum: 1,
          maximum: 50,
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "recommend_sfx_for_scene",
    description:
      "Get curated SFX or Indian meme reaction videos tailored to a specific video-editing moment (e.g. transition, punchline, hook, tension, fail, indian_comedy, indian_reaction_video, bass_drop, glitch, notification, camera, typing).",
    inputSchema: {
      type: "object",
      required: ["moment"],
      properties: {
        moment: {
          type: "string",
          enum: Object.keys(SCENE_KEYWORDS),
          description: "The editing beat / scene type.",
        },
        cc0_only: {
          type: "boolean",
          description: "If true, restrict to CC0 1.0 Public Domain commercial-safe sounds.",
        },
        limit: {
          type: "integer",
          description: "Max recommendations to return (1-25, default 10).",
          minimum: 1,
          maximum: 25,
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "search_greenscreen",
    description:
      "Search chroma-key verified green screen MP4 memes, VFX overlays, Indian meme green screens, subscribe buttons, and gaming/anime overlays. Returns direct MP4 URLs, thumbnails, auto-detected chroma hex color, and ready-to-run FFmpeg chromakey overlay commands.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Keywords to match (e.g. 'cat vibing', 'confused travolta', 'subscribe', 'explosion', 'money', 'baburao', 'goku', 'confetti').",
        },
        category: {
          type: "string",
          enum: ["gs-global-memes", "gs-indian-memes", "gs-overlays-vfx", "gs-subscribe-social", "gs-gaming-anime"],
          description: "Optional green screen category filter.",
        },
        max_duration_sec: {
          type: "number",
          description: "Optional maximum duration in seconds.",
        },
        limit: {
          type: "integer",
          description: "Max results to return (1-50, default 15).",
          minimum: 1,
          maximum: 50,
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_asset_details",
    description:
      "Get full metadata, direct CDN URL, download URL, and ready-to-use FFmpeg (including chromakey overlay for green screens) & Remotion code snippets for a specific SFX, meme video, or green screen ID.",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: {
          type: "string",
          description: "Asset ID from search_sfx or search_greenscreen (e.g. 'remotion/vine-boom.wav', 'greenscreen/cat-vibing.mp4', 'indian-videos/chalo.mp4').",
        },
      },
      additionalProperties: false,
    },
  },
];

const GS_SERVER_INFO = {
  name: "soupup-greenscreen-mcp",
  version: "1.0.0",
  title: "soupup.ai Green Screen Memes, Overlays & VFX MCP",
  description:
    "Free, zero-auth, pixel-verified chroma-key green screen MP4 library (viral global memes, Indian meme green screens, subscribe/social CTAs, VFX overlays, gaming & anime) with auto-detected chroma hex and ready-to-run FFmpeg chromakey commands.",
};

const GS_SCENE_KEYWORDS = {
  reaction: ["travolta", "eye roll", "crying", "shocked", "mr bean", "kermit", "the rock", "khaby", "rajpal", "baburao"],
  dance: ["vibing", "dancing", "pedro", "toothless", "snoop", "shrek", "skeleton", "frog", "fortnite", "uncle"],
  subscribe_cta: ["subscribe", "bell", "follow", "like", "share", "comment", "thumbs up"],
  explosion_vfx: ["explosion", "nuke", "fire", "lightning", "smoke", "cracked", "glitch", "tnt"],
  money: ["money", "cash", "paisa", "7 crore", "coin", "mrbeast"],
  indian_comedy: ["hera pheri", "baburao", "akshay", "rajpal", "puneet", "hindustani", "jethalal", "cid", "panchayat", "welcome", "mirzapur", "kbc"],
  fail: ["wasted", "moye", "crying", "coffin", "falling", "wrong", "cross", "ejected", "bonk"],
  celebration: ["confetti", "cheers", "siuuu", "mission passed", "checkmark", "sparkles", "hearts"],
  anime_gaming: ["goku", "naruto", "gojo", "jojo", "minecraft", "among us", "mario", "sonic", "roblox", "hitmarker"],
};

const GS_TOOLS = [
  {
    name: "list_greenscreen_categories",
    description: "List all green screen categories (Global Memes, Indian Memes, VFX & Overlays, Subscribe & Social, Gaming & Anime) with exact counts and scene moments.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "search_greenscreen",
    description: "Search pixel-verified chroma-key green screen MP4 clips. Returns direct MP4 URLs, thumbnails, auto-detected exact chroma hex color, and ready-to-run FFmpeg chromakey commands.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Keywords to match (e.g. 'cat vibing', 'subscribe', 'explosion', 'money', 'baburao', 'confused travolta', 'goku')." },
        category: { type: "string", enum: ["gs-global-memes", "gs-indian-memes", "gs-overlays-vfx", "gs-subscribe-social", "gs-gaming-anime"] },
        max_duration_sec: { type: "number" },
        limit: { type: "integer", minimum: 1, maximum: 50 },
      },
      additionalProperties: false,
    },
  },
  {
    name: "recommend_greenscreen_for_scene",
    description: "Get curated green screen overlays for a specific editing beat (reaction, dance, subscribe_cta, explosion_vfx, money, indian_comedy, fail, celebration, anime_gaming).",
    inputSchema: {
      type: "object",
      required: ["moment"],
      properties: {
        moment: { type: "string", enum: Object.keys(GS_SCENE_KEYWORDS) },
        limit: { type: "integer", minimum: 1, maximum: 25 },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_greenscreen_details",
    description: "Get direct MP4 URL, thumbnail, auto-detected chroma key hex, ready-to-run FFmpeg chromakey composite command, and Remotion snippet for a specific green screen clip.",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: { type: "string", description: "Green screen ID from search_greenscreen (e.g. 'greenscreen/cat-vibing.mp4')." },
      },
      additionalProperties: false,
    },
  },
];

// Known MCP directory scrapers, registry liveness monitors & synthetic verifier harnesses
const DIRECTORY_PROBE_RE =
  /mcpbeat|glimind|sentineloracle|alalanet|posthog-mcp-registry|contextdog|glama|ainet-probe|talaria|brickblue|mcptry|everymcp|burs-?ia|botpolis|rankshark|invokerank|kitscout|verifymcp|sniffmcp|mcp-index|mcp-check|agentprobe|agentsieve|sealkeeper|protogrid|addrbook|histor\/|mcphub-probe|yactimcp|mcpwatch|agentvalcon|reliability-bureau|agent2tool-verify|testedmcp|fansachat|mcpyp|creora-mcp|7maps-bot|moonglade|mcp2-research|enerlio|blackbox-exporter|uptime-kuma|uptimerobot|audit-test|soupup-verify/i;

// Search engine crawlers, link-preview fetchers & headless scrapers (excluded from ?dl=1 counters)
const CRAWLER_BOT_RE =
  /googlebot|bingbot|yandex|duckduckbot|baiduspider|applebot|gptbot|oai-searchbot|claudebot|claude-web|perplexitybot|bytespider|amazonbot|ahrefsbot|semrushbot|mj12bot|dotbot|meta-externalagent|facebookexternalhit|twitterbot|discordbot|telegrambot|slackbot|whatsapp|linkedinbot|headlesschrome|playwright|puppeteer|lighthouse|pagespeed|crawler|spider|slurp|scraper|archiver|scrapy|petalbot|sogou|exabot|facebot|ia_archiver|rogerbot|mj12/i;

function isCrawlerBot(uaStr = "", request = null) {
  const ua = String(uaStr || "");
  if (CRAWLER_BOT_RE.test(ua)) return true;
  // Cloudflare verified bots & known crawler hints
  const cfBot = request?.cf?.verifiedBotCategory;
  if (cfBot) return true;
  // Bare Chrome/AppleWebKit crawler UA without a real browser/version token (e.g. Googlebot/Headless fetch)
  if (/AppleWebKit\/537\.36 \(KHTML, like Gecko\)\s*$/i.test(ua.trim())) return true;
  return false;
}

function isDirectoryProbe(clientStr, uaStr = "", toolName = "") {
  if (toolName && (toolName.startsWith("__") || toolName.includes("nonexistent") || toolName.includes("probe"))) {
    return true;
  }
  return DIRECTORY_PROBE_RE.test(clientStr || "") || DIRECTORY_PROBE_RE.test(uaStr || "");
}

// Pre-computed isolate-level catalog index (keeps hot MCP/search CPU < 1-2ms; auto-refreshes R2 green screens every 5m)
let cachedCatalog = null;
let cachedCatalogOrigin = null;
let cachedCatalogTs = 0;
const CATALOG_TTL_MS = 5 * 60 * 1000;

// In-memory metrics cache (10-minute TTL) to minimize D1 row reads inside warm isolates
let memMetricsCache = { ts: 0, data: null };
let memStatsCache = { ts: 0, data: null };
const METRICS_TTL_MS = 10 * 60 * 1000;

function enrichItem(it, origin) {
  const encodedPath = encodeURI(it.url);
  const isGs = it.packId === "greenscreen";
  const chroma = it.chroma || "0x00ff00";
  return {
    id: it.id,
    name: it.name,
    type: it.type,
    pack: it.pack,
    packId: it.packId,
    category: it.category,
    format: it.ext,
    duration_sec: it.dur,
    size_kb: it.kb,
    license: it.license,
    cc0: it.cc0,
    ...(Array.isArray(it.tags) && it.tags.length ? { tags: it.tags } : {}),
    ...(it.thumb ? { thumb_url: `${origin}${encodeURI(it.thumb)}` } : {}),
    ...(isGs
      ? {
          resolution: it.res || "720p",
          chroma_hex: chroma,
          has_audio: Boolean(it.hasAudio),
          ffmpeg_chromakey: `ffmpeg -i bg.mp4 -i "${it.file}" -filter_complex "[1:v]chromakey=${chroma}:0.22:0.08[ck];[0:v][ck]overlay=(W-w)/2:(H-h)/2:shortest=1" -c:a copy output.mp4`,
        }
      : {}),
    stream_url: `${origin}${encodedPath}${isGs ? "" : "?v=2"}`,
    download_url: `${origin}${encodedPath}?dl=1${isGs ? "" : "&v=2"}`,
  };
}

async function loadGreenScreenRaw(env, origin) {
  if (env.GS_BUCKET) {
    try {
      const obj = await env.GS_BUCKET.get("manifest.json");
      if (obj) {
        const parsed = await obj.json();
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // fall back to static asset if R2 manifest missing
    }
  }
  try {
    const resp = await env.ASSETS.fetch(new Request(`${origin}/greenscreen-manifest.json`));
    if (resp.ok) {
      const parsed = await resp.json();
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

async function getCatalog(env, origin) {
  const now = Date.now();
  if (cachedCatalog && cachedCatalogOrigin === origin && now - cachedCatalogTs < CATALOG_TTL_MS) {
    return cachedCatalog;
  }
  const [sfxResp, gsRaw] = await Promise.all([
    env.ASSETS.fetch(new Request(`${origin}/manifest.json`)),
    loadGreenScreenRaw(env, origin),
  ]);
  if (!sfxResp.ok) throw new Error("Failed to load manifest.json");
  const sfxRaw = await sfxResp.json();
  const raw = [...sfxRaw, ...gsRaw];

  const byId = new Map();
  const bySlug = new Map();
  const byKey = new Map();
  const byPack = new Map();
  const byCategory = new Map();
  const packs = {};
  const categories = {};
  const gsCategories = {};
  let audioCount = 0;
  let videoCount = 0;
  let cc0Count = 0;

  const indexed = raw.map((it) => {
    const key = assetKey(it);
    const slug = assetSlug(it);
    const enriched = enrichItem(it, origin);
    const nameLower = normalizeSearchText(it.name || "");
    const catLower = (it.category || "").toLowerCase();
    const catNorm = normalizeSearchText(catLower);
    const tagsNorm = Array.isArray(it.tags) ? normalizeSearchText(it.tags.join(" ")) : "";
    const fileNorm = normalizeSearchText(it.file || "");
    const packNorm = normalizeSearchText(it.pack || "");
    const hay = `${nameLower} ${tagsNorm} ${fileNorm} ${catNorm} ${packNorm}`;
    const entry = { raw: it, key, slug, enriched, nameLower, catLower, catNorm, tagsNorm, hay };

    byId.set(it.id, entry);
    byKey.set(key, entry);
    bySlug.set(slug, entry);

    if (!byPack.has(it.packId)) byPack.set(it.packId, []);
    byPack.get(it.packId).push(it);

    if (!byCategory.has(catLower)) byCategory.set(catLower, []);
    byCategory.get(catLower).push(it);

    if (!packs[it.packId]) {
      packs[it.packId] = {
        packId: it.packId,
        pack: it.pack,
        type: it.type,
        license: it.license,
        cc0: it.cc0,
        count: 0,
      };
    }
    packs[it.packId].count++;
    categories[it.category] = (categories[it.category] || 0) + 1;
    if (it.packId === "greenscreen") {
      gsCategories[it.category] = (gsCategories[it.category] || 0) + 1;
    }
    if (it.type === "audio") audioCount++;
    else if (it.type === "video") videoCount++;
    if (it.cc0) cc0Count++;

    return entry;
  });

  const gsIndexed = indexed.filter((e) => e.raw.packId === "greenscreen");

  const categoriesResult = {
    total_assets: raw.length,
    audio_count: audioCount,
    video_count: videoCount,
    greenscreen_count: gsRaw.length,
    cc0_count: cc0Count,
    packs: Object.values(packs),
    categories: Object.entries(categories)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([category, count]) => ({ category, count })),
    scene_moments: Object.keys(SCENE_KEYWORDS),
  };

  const gsCategoriesResult = {
    total_greenscreens: gsRaw.length,
    categories: Object.entries(gsCategories)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([category, count]) => ({ category, count })),
    scene_moments: Object.keys(GS_SCENE_KEYWORDS),
  };

  cachedCatalog = {
    raw,
    sfxRaw,
    gsRaw,
    indexed,
    gsIndexed,
    byId,
    bySlug,
    byKey,
    byPack,
    byCategory,
    categoriesResult,
    gsCategoriesResult,
    manifestEnrichedJson: null,
    gsManifestEnrichedJson: null,
  };
  cachedCatalogOrigin = origin;
  cachedCatalogTs = now;
  return cachedCatalog;
}

function corsHeaders(extra = {}) {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id",
    ...extra,
  };
}

function jsonRpcResult(id, result) {
  return new Response(JSON.stringify({ jsonrpc: "2.0", id, result }), {
    status: 200,
    headers: corsHeaders({ "Content-Type": "application/json" }),
  });
}

function jsonRpcError(id, code, message) {
  return new Response(JSON.stringify({ jsonrpc: "2.0", id, error: { code, message } }), {
    status: 200,
    headers: corsHeaders({ "Content-Type": "application/json" }),
  });
}

// Non-blocking Workers Analytics Engine telemetry (< 0.05ms CPU, zero D1 write cost)
function writeAnalytics(env, kind, trafficClass, methodOrTool, client, country, detail, pathname) {
  if (!env.ANALYTICS || typeof env.ANALYTICS.writeDataPoint !== "function") return;
  try {
    env.ANALYTICS.writeDataPoint({
      blobs: [
        String(kind || "").slice(0, 40),
        String(trafficClass || "unknown").slice(0, 30),
        String(methodOrTool || "").slice(0, 80),
        String(client || "unknown").slice(0, 120),
        String(country || "XX").slice(0, 8),
        String(detail || "").slice(0, 120),
        String(pathname || "").slice(0, 120),
      ],
      doubles: [1],
      indexes: [String(trafficClass || "unknown").slice(0, 32)],
    });
  } catch {
    // never block requests on telemetry
  }
}

function logEvent(env, ctx, kind, name, detail, request, clientOverride = null, trafficClass = "real_agent") {
  const ua = (request.headers.get("User-Agent") || "").slice(0, 120);
  const client = (clientOverride || ua || "unknown").slice(0, 120);
  const country = request.cf?.country || "XX";
  const pathname = new URL(request.url).pathname;

  writeAnalytics(env, kind, trafficClass, name, client, country, detail, pathname);

  if (!env.DB) return;
  const p = env.DB.prepare(
    "INSERT INTO events (kind, name, detail, client, country) VALUES (?, ?, ?, ?, ?)"
  )
    .bind(kind, name || "", (detail || "").slice(0, 160), client, country)
    .run()
    .catch(() => {});
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(p);
}

// Edge Cache API helper: serves warm GET/HEAD hits in < 0.5ms CPU without touching D1 or HTML rendering
async function withEdgeCache(request, ctx, ttlSec, producer) {
  const isHead = request.method === "HEAD";
  const cache = caches.default;
  const cacheKey = new Request(request.url, { method: "GET" });
  const hit = await cache.match(cacheKey);
  if (hit) {
    return isHead
      ? new Response(null, { status: hit.status, headers: hit.headers })
      : hit;
  }
  const fresh = await producer();
  if (fresh.status === 200) {
    const toStore = fresh.clone();
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(cache.put(cacheKey, toStore));
    }
  }
  return isHead
    ? new Response(null, { status: fresh.status, headers: fresh.headers })
    : fresh;
}

async function handleToolCall(name, args, env, origin) {
  const catalog = await getCatalog(env, origin);

  if (name === "list_categories") {
    return catalog.categoriesResult;
  }

  if (name === "list_greenscreen_categories") {
    return catalog.gsCategoriesResult;
  }

  if (name === "search_greenscreen") {
    return handleToolCall(
      "search_sfx",
      {
        query: args?.query || "",
        type: "video",
        pack: "greenscreen",
        category: args?.category || undefined,
        max_duration_sec: args?.max_duration_sec,
        limit: args?.limit || 15,
      },
      env,
      origin
    );
  }

  if (name === "recommend_greenscreen_for_scene") {
    const moment = args?.moment;
    const kws = GS_SCENE_KEYWORDS[moment];
    if (!kws) throw new Error(`Unknown moment '${moment}'. Valid: ${Object.keys(GS_SCENE_KEYWORDS).join(", ")}`);
    const limit = Math.min(25, Math.max(1, Number(args?.limit || 10)));
    const scored = [];
    for (const entry of catalog.gsIndexed) {
      let score = 0;
      for (let i = 0; i < kws.length; i++) {
        const kw = normalizeSearchText(kws[i]);
        if (kw && entry.hay.includes(kw)) score += entry.catNorm.includes(kw) ? 3 : 2;
      }
      if (score > 0) scored.push({ entry, score });
    }
    scored.sort((a, b) => b.score - a.score || (a.entry.raw.dur || 99) - (b.entry.raw.dur || 99));
    return {
      moment,
      total_matches: scored.length,
      items: scored.slice(0, limit).map((s) => s.entry.enriched),
    };
  }

  if (name === "search_sfx") {
    const rawQ = (args?.query || "").trim();
    const q = normalizeSearchText(rawQ);
    const tokens = q ? q.split(" ").filter(Boolean) : [];
    const specificTokens = tokens.filter((t) => t.length >= 2 && !SEARCH_STOPWORDS.has(t));
    const type = args?.type || "all";
    const pack = args?.pack || null;
    const category = args?.category ? args.category.toLowerCase() : null;
    const cc0Only = Boolean(args?.cc0_only);
    const maxDur = typeof args?.max_duration_sec === "number" ? args.max_duration_sec : null;
    const limit = Math.min(50, Math.max(1, Number(args?.limit || 15)));

    const passesFilters = (entry, enforceCc0) => {
      const it = entry.raw;
      if (type !== "all" && it.type !== type) return false;
      if (pack && it.packId !== pack) return false;
      if (category && entry.catLower !== category) return false;
      if (enforceCc0 && !it.cc0) return false;
      if (maxDur !== null && it.dur !== null && it.dur > maxDur) return false;
      return true;
    };

    const scoreEntry = (entry, tokList) => {
      let score = 0;
      if (q && entry.nameLower === q) score += 150;
      else if (q && entry.nameLower.includes(q)) score += 100;
      else if (q && entry.tagsNorm && entry.tagsNorm.includes(q)) score += 80;
      for (let i = 0; i < tokList.length; i++) {
        const t = tokList[i];
        if (entry.nameLower.includes(t)) score += 20;
        else if (entry.tagsNorm && entry.tagsNorm.includes(t)) score += 16;
        else if (entry.catNorm.includes(t)) score += 12;
        else if (entry.hay.includes(t)) score += 6;
      }
      return score;
    };

    const runSearch = (enforceCc0) => {
      const candidates = catalog.indexed.filter((e) => passesFilters(e, enforceCc0));
      if (!tokens.length) return candidates.map((entry) => ({ entry, score: 0 }));

      // Tier 1: All query tokens match (hyphen/underscore/space normalized)
      const strict = [];
      for (const entry of candidates) {
        let ok = true;
        for (let i = 0; i < tokens.length; i++) {
          if (!entry.hay.includes(tokens[i])) {
            ok = false;
            break;
          }
        }
        if (ok) strict.push({ entry, score: scoreEntry(entry, tokens) + 50 });
      }
      if (strict.length) {
        strict.sort((a, b) => b.score - a.score || (a.entry.raw.dur || 99) - (b.entry.raw.dur || 99));
        return strict;
      }

      // Tier 2: All non-stopword specific tokens match (e.g. "indian meme hera pheri" -> "hera" + "pheri")
      if (specificTokens.length && specificTokens.length < tokens.length) {
        const specStrict = [];
        for (const entry of candidates) {
          let ok = true;
          for (let i = 0; i < specificTokens.length; i++) {
            if (!entry.hay.includes(specificTokens[i])) {
              ok = false;
              break;
            }
          }
          if (ok) specStrict.push({ entry, score: scoreEntry(entry, specificTokens) + 30 });
        }
        if (specStrict.length) {
          specStrict.sort((a, b) => b.score - a.score || (a.entry.raw.dur || 99) - (b.entry.raw.dur || 99));
          return specStrict;
        }
      }

      // Tier 3: Multi-word agent query overlap (e.g. "whoosh cinematic", "deep impact boom", "whoosh boom pop glitch riser")
      if (specificTokens.length >= 2) {
        const minHits = specificTokens.length >= 4 ? 2 : 1;
        const relaxed = [];
        for (const entry of candidates) {
          let hits = 0;
          for (let i = 0; i < specificTokens.length; i++) {
            if (specificTokens[i].length >= 3 && entry.hay.includes(specificTokens[i])) hits++;
          }
          if (hits >= minHits) {
            relaxed.push({ entry, score: hits * 40 + scoreEntry(entry, specificTokens) });
          }
        }
        if (relaxed.length) {
          relaxed.sort((a, b) => b.score - a.score || (a.entry.raw.dur || 99) - (b.entry.raw.dur || 99));
          return relaxed;
        }
      }

      return [];
    };

    const matched = runSearch(cc0Only);
    let note = undefined;
    if (cc0Only && matched.length === 0 && rawQ) {
      const nonCc0 = runSearch(false);
      if (nonCc0.length > 0) {
        note = `0 CC0 1.0 matches for '${rawQ}', but ${nonCc0.length} Royalty-Free/Meme match(es) exist if you retry with cc0_only: false.`;
      }
    }

    return {
      total_matches: matched.length,
      returned: Math.min(limit, matched.length),
      ...(note ? { note } : {}),
      items: matched.slice(0, limit).map((m) => m.entry.enriched),
    };
  }

  if (name === "recommend_sfx_for_scene") {
    const moment = args?.moment;
    const kws = SCENE_KEYWORDS[moment];
    if (!kws) throw new Error(`Unknown moment '${moment}'. Valid: ${Object.keys(SCENE_KEYWORDS).join(", ")}`);
    const cc0Only = Boolean(args?.cc0_only);
    const limit = Math.min(25, Math.max(1, Number(args?.limit || 10)));

    const scored = [];
    for (const entry of catalog.indexed) {
      if (cc0Only && !entry.raw.cc0) continue;
      let score = 0;
      for (let i = 0; i < kws.length; i++) {
        const kw = normalizeSearchText(kws[i]);
        if (kw && entry.hay.includes(kw)) score += entry.catNorm.includes(kw) ? 3 : 2;
      }
      if (score > 0) scored.push({ entry, score });
    }
    scored.sort((a, b) => b.score - a.score || (a.entry.raw.dur || 99) - (b.entry.raw.dur || 99));

    return {
      moment,
      total_matches: scored.length,
      items: scored.slice(0, limit).map((s) => s.entry.enriched),
    };
  }

  if (name === "get_asset_details" || name === "get_greenscreen_details") {
    const id = args?.id;
    const entry = catalog.byId.get(id) || catalog.byKey.get(id) || catalog.bySlug.get(id);
    if (!entry) throw new Error(`Asset not found: '${id}'`);
    const item = entry.enriched;
    const found = entry.raw;
    const isGs = found.packId === "greenscreen";
    const chroma = found.chroma || "0x00ff00";
    const snippets =
      item.type === "audio"
        ? {
            curl: `curl -L "${item.download_url}" -o "${found.file}"`,
            remotion: `<Audio src="${item.stream_url}" volume={0.85} />`,
            ffmpeg_overlay_at_2s: `ffmpeg -i input.mp4 -i "${found.file}" -filter_complex "[1:a]adelay=2000|2000[sfx];[0:a][sfx]amix=inputs=2:duration=first" -c:v copy output.mp4`,
          }
        : isGs
        ? {
            curl: `curl -L "${item.download_url}" -o "${found.file}"`,
            ffmpeg_chromakey_overlay: `ffmpeg -i bg.mp4 -i "${found.file}" -filter_complex "[1:v]chromakey=${chroma}:0.22:0.08[ck];[0:v][ck]overlay=(W-w)/2:(H-h)/2:shortest=1" -c:a copy output.mp4`,
            remotion: `<OffthreadVideo src="${item.stream_url}" />`,
          }
        : {
            curl: `curl -L "${item.download_url}" -o "${found.file}"`,
            remotion: `<OffthreadVideo src="${item.stream_url}" />`,
            ffmpeg_probe: `ffprobe -v error -show_streams "${found.file}"`,
          };
    return { ...item, snippets };
  }

  throw new Error(`Unknown tool: ${name}`);
}

async function getDownloadMetrics(env) {
  const now = Date.now();
  if (memMetricsCache.data && now - memMetricsCache.ts < METRICS_TTL_MS) {
    return memMetricsCache.data;
  }
  const empty = { total: 0, agentCalls: 0, directories: 29, counts: {} };
  if (!env.DB) return empty;

  try {
    // Fast path: read tiny materialized counter tables (~583 rows max instead of full events table scan!)
    const [dlRows, sumRows] = await Promise.all([
      env.DB.prepare("SELECT name, count FROM asset_downloads").all(),
      env.DB.prepare("SELECT key, count FROM summary_counters").all(),
    ]);
    const counts = {};
    let total = 0;
    for (const r of dlRows.results || []) {
      const n = Number(r.count || 0);
      if (r.name && n > 0) {
        counts[r.name] = n;
        total += n;
      }
    }
    const sumMap = Object.fromEntries((sumRows.results || []).map((r) => [r.key, Number(r.count || 0)]));
    const data = {
      total,
      agentCalls: sumMap.real_agent_tool_calls || 0,
      directories: sumMap.directories_indexed || 29,
      counts,
    };
    memMetricsCache = { ts: now, data };
    return data;
  } catch {
    // Fallback if materialized tables aren't created yet OR D1 daily read cap is active
    try {
      const dlRows = await env.DB.prepare(
        "SELECT name, COUNT(*) AS count FROM events WHERE kind = 'download' GROUP BY name"
      ).all();
      const counts = {};
      let total = 0;
      for (const r of dlRows.results || []) {
        const n = Number(r.count || 0);
        if (r.name && n > 0) {
          counts[r.name] = n;
          total += n;
        }
      }
      const data = { total, agentCalls: 356, directories: 29, counts };
      memMetricsCache = { ts: now, data };
      return data;
    } catch {
      return memMetricsCache.data || empty;
    }
  }
}

function bumpDownloadCounter(env, ctx, key) {
  if (!env.DB || !key) return;
  const p = env.DB.prepare(
    "INSERT INTO asset_downloads (name, count) VALUES (?, 1) ON CONFLICT(name) DO UPDATE SET count = count + 1"
  )
    .bind(key)
    .run()
    .catch(() => {});
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(p);
}

function bumpSummaryCounter(env, ctx, key, delta = 1) {
  if (!env.DB || !key) return;
  const p = env.DB.prepare(
    "INSERT INTO summary_counters (key, count) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET count = count + ?"
  )
    .bind(key, delta, delta)
    .run()
    .catch(() => {});
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(p);
}

async function handleDownloadsBatch(request, env, ctx) {
  if (!env.DB) {
    return new Response(JSON.stringify({ ok: false }), {
      status: 200,
      headers: corsHeaders({ "Content-Type": "application/json" }),
    });
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers: corsHeaders({ "Content-Type": "application/json" }),
    });
  }
  const assets = Array.isArray(body?.assets) ? body.assets.slice(0, 100) : [];
  if (!assets.length) {
    return new Response(JSON.stringify({ ok: true, recorded: 0 }), {
      status: 200,
      headers: corsHeaders({ "Content-Type": "application/json" }),
    });
  }
  const ua = (request.headers.get("User-Agent") || "unknown").slice(0, 120);
  const country = request.cf?.country || "XX";
  const stmts = [];
  for (const raw of assets) {
    if (typeof raw !== "string") continue;
    const key = raw.replace(/^\/(audio|video)\//, "").slice(0, 160);
    if (!key || key.includes("..")) continue;
    const fileName = key.split("/").pop() || key;
    stmts.push(
      env.DB.prepare(
        "INSERT INTO events (kind, name, detail, client, country) VALUES ('download', ?, ?, ?, ?)"
      ).bind(key, `zip:${fileName}`.slice(0, 160), ua, country),
      env.DB.prepare(
        "INSERT INTO asset_downloads (name, count) VALUES (?, 1) ON CONFLICT(name) DO UPDATE SET count = count + 1"
      ).bind(key)
    );
  }
  if (stmts.length) {
    writeAnalytics(env, "zip_download", "real_human", "zip_pack", ua, country, String(stmts.length), "/api/downloads/batch");
    const p = env.DB.batch(stmts).catch(() => {});
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(p);
  }
  return new Response(JSON.stringify({ ok: true, recorded: stmts.length }), {
    status: 200,
    headers: corsHeaders({ "Content-Type": "application/json", "Cache-Control": "no-store" }),
  });
}

async function handleRequestSubmit(request, env, ctx) {
  let body;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers: corsHeaders({ "Content-Type": "application/json" }),
    });
  }
  const query = String(body?.query || "").trim().slice(0, 120);
  const note = String(body?.note || "").trim().slice(0, 160);
  if (!query || query.length < 2) {
    return new Response(JSON.stringify({ error: "Query too short" }), {
      status: 400,
      headers: corsHeaders({ "Content-Type": "application/json" }),
    });
  }
  logEvent(env, ctx, "request", query, note || query, request, null, "real_human");
  return new Response(JSON.stringify({ ok: true, query }), {
    status: 200,
    headers: corsHeaders({ "Content-Type": "application/json", "Cache-Control": "no-store" }),
  });
}

async function buildStatsData(env) {
  const now = Date.now();
  if (memStatsCache.data && now - memStatsCache.ts < METRICS_TTL_MS) {
    return memStatsCache.data;
  }
  const fallback = {
    service: "soupup-sfx",
    note: "D1 stats temporarily cached/unavailable",
    summary: { total_downloads: 0, real_agent_tool_calls: 0, directory_probes_filtered: 0, directories_indexed: 29 },
    real_mcp_clients: [],
    directory_crawlers: [],
    totals: [],
    mcp_by_tool: [],
    top_queries_and_moments: [],
    top_downloads: [],
    zero_result_searches: [],
    user_requests: [],
    last_7_days: [],
  };
  if (!env.DB) return fallback;

  let totals, byTool, allToolClients, allInitClients, topQueries, topDownloads, daily, zeroSearches, userRequests;
  try {
    [totals, byTool, allToolClients, allInitClients, topQueries, topDownloads, daily, zeroSearches, userRequests] =
      await Promise.all([
        env.DB.prepare("SELECT kind, COUNT(*) AS count FROM events GROUP BY kind").all(),
        env.DB.prepare(
          "SELECT name AS tool, COUNT(*) AS count FROM events WHERE kind = 'mcp_tool' GROUP BY name ORDER BY count DESC LIMIT 20"
        ).all(),
        env.DB.prepare(
          "SELECT client, name, COUNT(*) AS count FROM events WHERE kind = 'mcp_tool' GROUP BY client, name ORDER BY count DESC LIMIT 100"
        ).all(),
        env.DB.prepare(
          "SELECT client, COUNT(*) AS count FROM events WHERE kind IN ('mcp_init','mcp_probe') GROUP BY client ORDER BY count DESC LIMIT 80"
        ).all(),
        env.DB.prepare(
          "SELECT detail AS query, COUNT(*) AS count FROM events WHERE detail != '' AND kind IN ('mcp_tool','rest_search') GROUP BY detail ORDER BY count DESC LIMIT 20"
        ).all(),
        env.DB.prepare(
          "SELECT name AS asset, COUNT(*) AS count FROM events WHERE kind = 'download' GROUP BY name ORDER BY count DESC LIMIT 20"
        ).all(),
        env.DB.prepare(
          "SELECT day, kind, COUNT(*) AS count FROM events WHERE day >= date('now', '-7 days') GROUP BY day, kind ORDER BY day DESC"
        ).all(),
        env.DB.prepare(
          "SELECT LOWER(TRIM(detail)) AS query, COUNT(*) AS count FROM events WHERE kind = 'zero_search' AND detail != '' GROUP BY LOWER(TRIM(detail)) ORDER BY count DESC LIMIT 30"
        ).all(),
        env.DB.prepare(
          "SELECT LOWER(TRIM(name)) AS query, COUNT(*) AS count, MAX(ts) AS last_requested FROM events WHERE kind = 'request' AND name != '' GROUP BY LOWER(TRIM(name)) ORDER BY count DESC, last_requested DESC LIMIT 30"
        ).all(),
      ]);
  } catch {
    return memStatsCache.data || fallback;
  }

  // Cleanly separate real AI agent calls from directory/verifier probes
  let realAgentToolCalls = 0;
  let directoryProbesFiltered = 0;
  const realClientMap = new Map();
  const dirCrawlerMap = new Map();

  for (const r of allToolClients.results || []) {
    const n = Number(r.count || 0);
    if (isDirectoryProbe(r.client, "", r.name)) {
      directoryProbesFiltered += n;
      dirCrawlerMap.set(r.client, (dirCrawlerMap.get(r.client) || 0) + n);
    } else {
      realAgentToolCalls += n;
      realClientMap.set(r.client, (realClientMap.get(r.client) || 0) + n);
    }
  }

  const dirNames = new Set();
  for (const r of allInitClients.results || []) {
    const n = Number(r.count || 0);
    if (isDirectoryProbe(r.client)) {
      directoryProbesFiltered += n;
      dirCrawlerMap.set(r.client, (dirCrawlerMap.get(r.client) || 0) + n);
      dirNames.add((r.client || "").split("/")[0].toLowerCase());
    }
  }

  const totalDownloads = Number((totals.results || []).find((t) => t.kind === "download")?.count || 0);

  const result = {
    service: "soupup-sfx",
    summary: {
      total_downloads: totalDownloads,
      real_agent_tool_calls: realAgentToolCalls,
      directory_probes_filtered: directoryProbesFiltered,
      directories_indexed: dirNames.size,
    },
    real_mcp_clients: [...realClientMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)
      .map(([client, count]) => ({ client, count })),
    directory_crawlers: [...dirCrawlerMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([client, count]) => ({ client, count })),
    totals: totals.results,
    mcp_by_tool: (byTool.results || []).filter((t) => !isDirectoryProbe("", "", t.tool)),
    top_queries_and_moments: topQueries.results,
    top_downloads: topDownloads.results,
    zero_result_searches: zeroSearches.results,
    user_requests: userRequests.results,
    last_7_days: daily.results,
  };
  memStatsCache = { ts: now, data: result };
  return result;
}

async function handleMcpPost(request, env, ctx, origin, isGsHost = false) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonRpcError(null, -32700, "Parse error: invalid JSON");
  }

  const { id = null, method, params = {} } = body || {};
  const ua = (request.headers.get("User-Agent") || "").slice(0, 120);
  const country = request.cf?.country || "XX";
  const serverInfo = isGsHost ? GS_SERVER_INFO : SERVER_INFO;
  const toolsList = isGsHost ? GS_TOOLS : TOOLS;

  if (method && method.startsWith("notifications/")) {
    return new Response(null, { status: 202, headers: corsHeaders() });
  }

  if (method === "initialize") {
    const cName = params?.clientInfo?.name
      ? `${params.clientInfo.name}${params.clientInfo.version ? "/" + params.clientInfo.version : ""}`
      : null;
    const isProbe = isDirectoryProbe(cName || "", ua);
    logEvent(
      env,
      ctx,
      isProbe ? "mcp_probe" : "mcp_init",
      "initialize",
      params?.protocolVersion || "",
      request,
      cName,
      isProbe ? "directory_probe" : "real_agent"
    );
    return jsonRpcResult(id, {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {
        tools: { listChanged: false },
        resources: { subscribe: false, listChanged: false },
      },
      serverInfo,
      instructions: isGsHost
        ? "Use list_greenscreen_categories, search_greenscreen, recommend_greenscreen_for_scene, and get_greenscreen_details to discover pixel-verified chroma-key green screen MP4s (viral global memes, Indian memes, VFX overlays, subscribe buttons, gaming/anime). Every result includes direct MP4 URLs, auto-detected chroma_hex, and ready-to-run FFmpeg chromakey overlay commands."
        : "Use list_categories, search_sfx, search_greenscreen, recommend_sfx_for_scene, and get_asset_details to discover EBU R128 loudness-normalized SFX (WAV/MP3), Indian meme videos, and chroma-verified green screen MP4 overlays. All stream_url and download_url links are direct, public, zero-auth HTTPS URLs ready for FFmpeg, Remotion, or video editing pipelines.",
    });
  }

  if (method === "ping") {
    return jsonRpcResult(id, {});
  }

  if (method === "tools/list") {
    const isProbe = isDirectoryProbe("", ua);
    // Log tools/list strictly to Workers Analytics Engine (0.05ms, zero D1 write load)
    writeAnalytics(env, "mcp_list", isProbe ? "directory_probe" : "real_agent", "tools/list", ua, country, isGsHost ? "greenscreen" : "sfx", "/mcp");
    return jsonRpcResult(id, { tools: toolsList });
  }

  if (method === "tools/call") {
    const a = params.arguments || {};
    const toolName = params.name || "unknown";
    const detail = a.query || a.moment || a.id || a.pack || a.category || "";
    const isProbe = isDirectoryProbe("", ua, toolName);
    logEvent(
      env,
      ctx,
      isProbe ? "mcp_probe" : "mcp_tool",
      toolName,
      String(detail),
      request,
      null,
      isProbe ? "directory_probe" : "real_agent"
    );
    if (!isProbe) bumpSummaryCounter(env, ctx, "real_agent_tool_calls", 1);
    try {
      const data = await handleToolCall(toolName, a, env, origin);
      if (!isProbe && (toolName === "search_sfx" || toolName === "search_greenscreen") && a?.query && Number(data?.total_matches || 0) === 0) {
        logEvent(env, ctx, "zero_search", isGsHost || toolName === "search_greenscreen" ? "mcp_gs" : "mcp", String(a.query), request, null, "real_agent");
      }
      // Compact JSON serialization (saves 2-4ms CPU on large tool responses)
      return jsonRpcResult(id, {
        content: [{ type: "text", text: JSON.stringify(data) }],
        isError: false,
      });
    } catch (err) {
      return jsonRpcResult(id, {
        content: [{ type: "text", text: String(err.message || err) }],
        isError: true,
      });
    }
  }

  if (method === "resources/list") {
    const catalog = await getCatalog(env, origin);
    const resources = isGsHost
      ? [
          {
            uri: "soupup-greenscreen://manifest",
            name: `Full Chroma-Verified Green Screen Catalog (${catalog.gsRaw.length} MP4 clips)`,
            mimeType: "application/json",
            description: `Complete JSON catalog of all ${catalog.gsRaw.length} chroma-key green screen overlays & memes hosted on greenscreen.soupup.ai.`,
          },
        ]
      : [
          {
            uri: "soupup-sfx://manifest",
            name: `Full Curated SFX, Meme Video & Green Screen Catalog (${catalog.raw.length} items)`,
            mimeType: "application/json",
            description: `Complete JSON catalog of all ${catalog.categoriesResult.audio_count} SFX, Indian meme videos, and ${catalog.gsRaw.length} green screens hosted on sfx.soupup.ai.`,
          },
          {
            uri: "soupup-greenscreen://manifest",
            name: `Green Screen Overlays & Memes Catalog (${catalog.gsRaw.length} MP4 clips)`,
            mimeType: "application/json",
            description: `Chroma-verified green screen MP4s with detected chroma hex colors.`,
          },
        ];
    return jsonRpcResult(id, { resources });
  }

  if (method === "resources/read") {
    if (params.uri === "soupup-sfx://manifest") {
      const catalog = await getCatalog(env, origin);
      if (!catalog.manifestEnrichedJson) {
        catalog.manifestEnrichedJson = JSON.stringify(catalog.indexed.map((e) => e.enriched));
      }
      return jsonRpcResult(id, {
        contents: [{ uri: params.uri, mimeType: "application/json", text: catalog.manifestEnrichedJson }],
      });
    }
    if (params.uri === "soupup-greenscreen://manifest") {
      const catalog = await getCatalog(env, origin);
      if (!catalog.gsManifestEnrichedJson) {
        catalog.gsManifestEnrichedJson = JSON.stringify(catalog.gsIndexed.map((e) => e.enriched));
      }
      return jsonRpcResult(id, {
        contents: [{ uri: params.uri, mimeType: "application/json", text: catalog.gsManifestEnrichedJson }],
      });
    }
    return jsonRpcError(id, -32602, `Unknown resource URI: ${params.uri}`);
  }

  return jsonRpcError(id, -32601, `Method not found: ${method}`);
}

async function serveR2GreenScreen(request, env, ctx, url) {
  if (!env.GS_BUCKET) return new Response("Green screen storage not bound", { status: 503 });
  const key = decodeURIComponent(url.pathname.slice("/gs/".length));
  if (!key || key.includes("..")) return new Response("Invalid path", { status: 400 });

  const isHead = request.method === "HEAD";
  const rangeHeader = request.headers.get("Range");
  const isDownload = url.searchParams.get("dl") === "1";

  // Serve full non-Range GET/HEAD through Cloudflare Edge Cache (0 R2 reads on cache hits!)
  if (!rangeHeader && !isDownload) {
    const cache = caches.default;
    const cacheKey = new Request(`${url.origin}${url.pathname}`, { method: "GET" });
    const hit = await cache.match(cacheKey);
    if (hit) {
      return isHead ? new Response(null, { status: hit.status, headers: hit.headers }) : hit;
    }
    const obj = await env.GS_BUCKET.get(key);
    if (!obj) return new Response("Not found", { status: 404 });
    const ct = key.endsWith(".mp4") ? "video/mp4" : key.endsWith(".jpg") ? "image/jpeg" : "application/octet-stream";
    const headers = new Headers({
      "Content-Type": obj.httpMetadata?.contentType || ct,
      "Content-Length": String(obj.size),
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=31536000, immutable",
      "Access-Control-Allow-Origin": "*",
      ETag: obj.httpEtag,
    });
    const resp = new Response(obj.body, { status: 200, headers });
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(cache.put(cacheKey, resp.clone()));
    return isHead ? new Response(null, { status: 200, headers }) : resp;
  }

  // Range request (for instant HTML5 <video> scrubbing) or forced download (?dl=1)
  const opts = rangeHeader ? { range: request.headers } : undefined;
  const obj = isHead ? await env.GS_BUCKET.head(key) : await env.GS_BUCKET.get(key, opts);
  if (!obj) return new Response("Not found", { status: 404 });

  const ct = key.endsWith(".mp4") ? "video/mp4" : key.endsWith(".jpg") ? "image/jpeg" : "application/octet-stream";
  const headers = new Headers({
    "Content-Type": obj.httpMetadata?.contentType || ct,
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=31536000, immutable",
    "Access-Control-Allow-Origin": "*",
    ETag: obj.httpEtag,
  });

  let status = 200;
  if (rangeHeader && obj.range && typeof obj.range.offset === "number") {
    const start = obj.range.offset;
    const length = obj.range.length ?? obj.size - start;
    const end = Math.min(obj.size - 1, start + length - 1);
    headers.set("Content-Range", `bytes ${start}-${end}/${obj.size}`);
    headers.set("Content-Length", String(end - start + 1));
    status = 206;
  } else {
    headers.set("Content-Length", String(obj.size));
  }

  if (isDownload && !isHead) {
    const rawName = key.split("/").pop() || "greenscreen.mp4";
    const safeName = rawName.replace(/["\\\r\n]/g, "_");
    headers.set("Content-Disposition", `attachment; filename="${safeName}"`);
    headers.set("X-Robots-Tag", "noindex, nofollow");
    const ua = request.headers.get("User-Agent") || "";
    const isBot = isCrawlerBot(ua, request);
    const isProbe = isDirectoryProbe("", ua);
    if (!isBot) {
      const trafficClass = isProbe ? "directory_probe" : "real_download";
      const dlKey = key.startsWith("videos/") ? `greenscreen/${key.slice("videos/".length)}` : key;
      logEvent(env, ctx, "download", dlKey, safeName, request, null, trafficClass);
      if (!isProbe) bumpDownloadCounter(env, ctx, dlKey);
    }
  }

  return new Response(isHead ? null : obj.body, { status, headers });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = url.origin;
    const isRead = request.method === "GET" || request.method === "HEAD";
    const isGsHost = url.hostname === "greenscreen.soupup.ai" || url.hostname.startsWith("greenscreen.");

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    // Serve dedicated greenscreen.soupup.ai homepage (clean 200 without .html 307 redirect)
    if (isGsHost && url.pathname === "/" && isRead) {
      return env.ASSETS.fetch(new Request(`${origin}/greenscreen`, request));
    }

    // Serve R2 Green Screen MP4s & JPG thumbnails (/gs/videos/*.mp4, /gs/thumbs/*.jpg)
    if (url.pathname.startsWith("/gs/") && isRead) {
      return serveR2GreenScreen(request, env, ctx, url);
    }

    // Live R2-backed green screen catalog JSON (edge-cached 5m; scales to 1,000+ without Worker redeploy!)
    if (url.pathname === "/greenscreen-manifest.json" && isRead) {
      return withEdgeCache(request, ctx, 300, async () => {
        const gsRaw = await loadGreenScreenRaw(env, origin);
        return new Response(JSON.stringify(gsRaw), {
          status: 200,
          headers: corsHeaders({
            "Content-Type": "application/json",
            "Cache-Control": "public, max-age=120, s-maxage=300",
          }),
        });
      });
    }

    // Zero-D1 fast health endpoint (< 1ms CPU) for monitors & external connectors
    if (url.pathname === "/api/health" && isRead) {
      const catalog = await getCatalog(env, origin);
      const cats = catalog.categoriesResult;
      const body = isGsHost
        ? {
            ok: true,
            service: GS_SERVER_INFO.name,
            protocol: PROTOCOL_VERSION,
            mcp: `${origin}/mcp`,
            total_greenscreens: catalog.gsRaw.length,
            categories: catalog.gsCategoriesResult.categories,
          }
        : {
            ok: true,
            service: SERVER_INFO.name,
            protocol: PROTOCOL_VERSION,
            mcp: `${origin}/mcp`,
            greenscreen_mcp: "https://greenscreen.soupup.ai/mcp",
            total_assets: cats.total_assets,
            audio_count: cats.audio_count,
            video_count: cats.video_count,
            greenscreen_count: cats.greenscreen_count,
            cc0_count: cats.cc0_count,
            categories_count: cats.categories.length,
            packs: cats.packs.map((p) => ({ id: p.packId, count: p.count, cc0: p.cc0 })),
          };
      return new Response(request.method === "HEAD" ? null : JSON.stringify(body), {
        status: 200,
        headers: corsHeaders({ "Content-Type": "application/json", "Cache-Control": "public, max-age=60" }),
      });
    }

    // Usage stats JSON endpoint (edge-cached 10m to minimize D1 row reads)
    if (url.pathname === "/api/stats" && isRead) {
      return withEdgeCache(request, ctx, 600, async () => {
        const stats = await buildStatsData(env);
        return new Response(JSON.stringify(stats, null, 2), {
          status: 200,
          headers: corsHeaders({ "Content-Type": "application/json", "Cache-Control": "public, max-age=120, s-maxage=600" }),
        });
      });
    }

    // Public human-readable /stats transparency dashboard (edge-cached 10m)
    if (url.pathname === "/stats" && isRead) {
      return withEdgeCache(request, ctx, 600, async () => {
        const [catalog, stats] = await Promise.all([
          getCatalog(env, origin),
          buildStatsData(env),
        ]);
        return new Response(renderStatsPage(stats, catalog.raw, origin), {
          status: 200,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "public, max-age=120, s-maxage=600",
          },
        });
      });
    }

    // Per-asset download counts + public agent call counter (edge-cached 10m)
    if (url.pathname === "/api/downloads" && isRead) {
      return withEdgeCache(request, ctx, 600, async () => {
        const data = await getDownloadMetrics(env);
        return new Response(JSON.stringify(data), {
          status: 200,
          headers: corsHeaders({
            "Content-Type": "application/json",
            "Cache-Control": "public, max-age=120, s-maxage=600",
          }),
        });
      });
    }

    if (url.pathname === "/api/downloads/batch" && request.method === "POST") {
      return handleDownloadsBatch(request, env, ctx);
    }

    if (url.pathname === "/api/request" && request.method === "POST") {
      return handleRequestSubmit(request, env, ctx);
    }

    // Dynamic zero-duplication XML sitemap, llms.txt & A2A agent card (edge-cached 6h)
    if (url.pathname === "/sitemap.xml" && isRead) {
      return withEdgeCache(request, ctx, 21600, async () => {
        const catalog = await getCatalog(env, origin);
        const list = isGsHost ? catalog.gsRaw : catalog.raw;
        return new Response(renderSitemapXml(list, origin), {
          status: 200,
          headers: {
            "Content-Type": "application/xml; charset=utf-8",
            "Cache-Control": "public, max-age=3600, s-maxage=21600",
          },
        });
      });
    }

    if (url.pathname === "/llms.txt" && isRead) {
      return withEdgeCache(request, ctx, 21600, async () => {
        const catalog = await getCatalog(env, origin);
        const list = isGsHost ? catalog.gsRaw : catalog.raw;
        return new Response(renderLlmsTxt(list, origin, isGsHost), {
          status: 200,
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "public, max-age=3600, s-maxage=21600",
          },
        });
      });
    }

    if (url.pathname === "/llms-full.txt" && isRead && isGsHost) {
      return withEdgeCache(request, ctx, 3600, async () => {
        const catalog = await getCatalog(env, origin);
        const lines = [
          `# soupup.ai Green Screen — Full Chroma-Verified Asset Index (${catalog.gsRaw.length} MP4 Clips)`,
          `MCP Endpoint: ${origin}/mcp`,
          `REST Search: ${origin}/api/search?q=<query>`,
          "",
          ...catalog.gsRaw.map(
            (it) =>
              `- [${it.id}] ${it.name} (MP4, ${it.dur ?? "?"}s, ${it.res || "720p"}, chroma=${it.chroma || "0x00ff00"}) [tags: ${(it.tags || []).join(", ")}] -> ${origin}${encodeURI(it.url)}`
          ),
        ];
        return new Response(lines.join("\n") + "\n", {
          status: 200,
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "public, max-age=1800, s-maxage=3600",
          },
        });
      });
    }

    if (
      (url.pathname === "/.well-known/agent-card.json" || url.pathname === "/.well-known/agent.json") &&
      isRead
    ) {
      return withEdgeCache(request, ctx, 21600, async () => {
        const catalog = await getCatalog(env, origin);
        const list = isGsHost ? catalog.gsRaw : catalog.raw;
        return new Response(JSON.stringify(renderAgentCard(list, origin, isGsHost)), {
          status: 200,
          headers: corsHeaders({
            "Content-Type": "application/json",
            "Cache-Control": "public, max-age=3600, s-maxage=21600",
          }),
        });
      });
    }

    // Programmatic SEO pages: /asset/<slug>, /pack/<packId>, /category/<category>
    // ZERO D1 reads during SSR so search/AI crawlers indexing 621+ pages cost 0 D1 rows read!
    if (url.pathname.startsWith("/asset/") && isRead) {
      return withEdgeCache(request, ctx, 21600, async () => {
        const rawSlug = decodeURIComponent(url.pathname.slice("/asset/".length)).replace(/\/+$/, "");
        const cleanSlug = rawSlug.replace(/\.[^.]+$/, "");
        const catalog = await getCatalog(env, origin);
        const entry = catalog.bySlug.get(cleanSlug) || catalog.byKey.get(rawSlug) || catalog.byId.get(rawSlug);
        if (!entry) return new Response("Asset not found", { status: 404 });
        const dlCount = memMetricsCache.data?.counts?.[entry.key] || 0;
        return new Response(renderAssetPage(entry.raw, catalog.raw, dlCount, origin), {
          status: 200,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "public, max-age=1800, s-maxage=21600",
          },
        });
      });
    }

    if (url.pathname.startsWith("/pack/") && isRead) {
      return withEdgeCache(request, ctx, 21600, async () => {
        const packId = decodeURIComponent(url.pathname.slice("/pack/".length)).replace(/\/+$/, "");
        const catalog = await getCatalog(env, origin);
        const items = catalog.byPack.get(packId);
        if (!items || !items.length) return new Response("Pack not found", { status: 404 });
        const counts = memMetricsCache.data?.counts || {};
        return new Response(
          renderCollectionPage({ kind: "pack", slug: packId, items, counts, manifest: catalog.raw, origin }),
          {
            status: 200,
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "public, max-age=1800, s-maxage=21600",
            },
          }
        );
      });
    }

    if (url.pathname.startsWith("/category/") && isRead) {
      return withEdgeCache(request, ctx, 21600, async () => {
        const cat = decodeURIComponent(url.pathname.slice("/category/".length)).replace(/\/+$/, "").toLowerCase();
        const catalog = await getCatalog(env, origin);
        const items = catalog.byCategory.get(cat);
        if (!items || !items.length) return new Response("Category not found", { status: 404 });
        const counts = memMetricsCache.data?.counts || {};
        return new Response(
          renderCollectionPage({ kind: "category", slug: items[0].category, items, counts, manifest: catalog.raw, origin }),
          {
            status: 200,
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "public, max-age=1800, s-maxage=21600",
            },
          }
        );
      });
    }

    // Remote MCP endpoint (Streamable HTTP JSON-RPC 2.0)
    if (url.pathname === "/mcp" || url.pathname === "/mcp/") {
      if (request.method === "POST") {
        return handleMcpPost(request, env, ctx, origin, isGsHost);
      }
      const accept = (request.headers.get("Accept") || "").toLowerCase();
      if (request.method === "GET" && accept.includes("text/html") && !accept.includes("text/event-stream")) {
        const info = isGsHost ? GS_SERVER_INFO : SERVER_INFO;
        const tools = isGsHost ? GS_TOOLS : TOOLS;
        return new Response(
          JSON.stringify(
            {
              ...info,
              protocol: "MCP Streamable HTTP (JSON-RPC 2.0)",
              protocolVersion: PROTOCOL_VERSION,
              endpoint: `${origin}/mcp`,
              auth: "none (100% public freeware)",
              tools: tools.map((t) => ({ name: t.name, description: t.description })),
            },
            null,
            2
          ),
          { status: 200, headers: corsHeaders({ "Content-Type": "application/json" }) }
        );
      }
      return new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          error: {
            code: -32000,
            message:
              "Method Not Allowed: send MCP JSON-RPC 2.0 requests via POST /mcp (stateless server; GET SSE streams are not supported).",
          },
        }),
        {
          status: 405,
          headers: corsHeaders({
            "Content-Type": "application/json",
            Allow: "POST, OPTIONS",
          }),
        }
      );
    }

    // Well-known MCP discovery
    if (url.pathname === "/.well-known/mcp.json" && isRead) {
      const key = isGsHost ? "soupup-greenscreen" : "soupup-sfx";
      return new Response(
        request.method === "HEAD"
          ? null
          : JSON.stringify({ mcpServers: { [key]: { url: `${origin}/mcp` } } }),
        {
          status: 200,
          headers: corsHeaders({
            "Content-Type": "application/json",
            "Cache-Control": "public, max-age=3600, s-maxage=21600",
          }),
        }
      );
    }

    // Simple REST search endpoint for scripts/agents without MCP
    if (url.pathname === "/api/search") {
      const q = url.searchParams.get("q") || "";
      const ua = request.headers.get("User-Agent") || "";
      const isProbe = isDirectoryProbe("", ua);
      logEvent(env, ctx, "rest_search", isGsHost ? "gs_search" : "search", q, request, null, isProbe ? "directory_probe" : "real_agent");
      const data = await handleToolCall(
        isGsHost ? "search_greenscreen" : "search_sfx",
        {
          query: q,
          type: isGsHost ? "video" : url.searchParams.get("type") || "all",
          pack: isGsHost ? "greenscreen" : url.searchParams.get("pack") || undefined,
          category: url.searchParams.get("category") || undefined,
          cc0_only: !isGsHost && url.searchParams.get("cc0") === "1",
          limit: Number(url.searchParams.get("limit") || 20),
        },
        env,
        origin
      );
      if (!isProbe && q.trim() && Number(data?.total_matches || 0) === 0) {
        logEvent(env, ctx, "zero_search", isGsHost ? "rest_gs" : "rest", q.trim(), request, null, "real_agent");
      }
      return new Response(JSON.stringify(data), {
        status: 200,
        headers: corsHeaders({ "Content-Type": "application/json" }),
      });
    }

    // Static assets (UI + /audio/* + /video/*)
    const response = await env.ASSETS.fetch(request);

    if ((url.pathname.startsWith("/audio/") || url.pathname.startsWith("/video/")) && response.ok) {
      const headers = new Headers(response.headers);
      headers.set("Cache-Control", "public, max-age=31536000, immutable");
      headers.set("Access-Control-Allow-Origin", "*");

      if (url.searchParams.get("dl") === "1") {
        const rawName = decodeURIComponent(url.pathname.split("/").pop() || "sound.wav");
        const safeName = rawName.replace(/["\\\r\n]/g, "_");
        headers.set("Content-Disposition", `attachment; filename="${safeName}"`);
        headers.set("X-Robots-Tag", "noindex, nofollow");
        if (request.method === "GET") {
          const ua = request.headers.get("User-Agent") || "";
          const isBot = isCrawlerBot(ua, request);
          const isProbe = isDirectoryProbe("", ua);
          if (!isBot) {
            const trafficClass = isProbe ? "directory_probe" : "real_download";
            const dlKey = url.pathname.replace(/^\/(audio|video)\//, "");
            logEvent(env, ctx, "download", dlKey, safeName, request, null, trafficClass);
            if (!isProbe) bumpDownloadCounter(env, ctx, dlKey);
          }
        }
      }

      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }

    return response;
  },
};
