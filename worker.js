import {
  assetKey,
  assetSlug,
  renderAgentCard,
  renderAssetPage,
  renderCollectionPage,
  renderLlmsTxt,
  renderSitemapXml,
} from "./seo.js";

const SERVER_INFO = {
  name: "soupup-sfx-mcp",
  version: "1.0.0",
  title: "soupup.ai SFX & Indian Meme Videos MCP",
  description:
    "Free, zero-auth, EBU R128 normalized SFX & Indian meme video library (583+ curated assets) for video editors and AI video-making agents (FFmpeg, Remotion, Reels, Shorts, YouTube).",
};

const PROTOCOL_VERSION = "2025-03-26";

const SCENE_KEYWORDS = {
  transition: ["whoosh", "swipe", "swish", "zip", "whip", "reverse-whoosh"],
  punchline: ["vine-boom", "boom", "rimshot", "fah", "bruh", "abe-sale", "baigan", "chalo"],
  hook: ["cinematic", "boom-hit", "bass-808", "riser", "vine-boom", "impact-heavy"],
  tension: ["riser", "rumble", "inception", "dundun", "shocked", "cid", "gadbad"],
  fail: ["fail", "error", "bruh", "sad", "nope", "oof", "cricket", "fah"],
  celebration: ["celebration", "applause", "confetti", "yay", "yippee", "success", "ding"],
  indian_comedy: ["cid", "abe-sale", "baigan", "chalo", "aayein", "puneet", "lekin", "maza", "sheru", "ek-second"],
  indian_reaction_video: ["indian-meme-videos"],
  glitch: ["glitch", "corrupt", "digital", "loading-lag", "triggered", "record-scratch"],
  money: ["money", "coin", "register", "cash"],
  notification: ["notification", "ding", "snapchat", "phone", "pop", "message"],
  bass_drop: ["808", "sub-drop", "boom-drop", "vine-boom", "cinematic-slam"],
  typing: ["keyboard", "typing", "click", "mouse", "writing"],
  camera: ["shutter", "snap", "flash"],
};

const TOOLS = [
  {
    name: "list_categories",
    description:
      "List all available SFX & video packs (Indian SFX, Indian Meme Videos, Remotion Reels/YT, Studio CC0 Kit, Global Memes) and categories with exact counts and license details.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "search_sfx",
    description:
      "Search 506 curated, EBU R128 loudness-normalized SFX (WAV/MP3) and Indian meme video templates (MP4) for video editing. Returns direct CDN URLs, durations, and license metadata.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Keywords to match against name, filename, or category (e.g. 'vine boom', 'whoosh', '808', 'cid', 'puneet', 'shutter', 'glitch').",
        },
        type: {
          type: "string",
          enum: ["all", "audio", "video"],
          description: "Filter by media type: 'audio' (SFX), 'video' (Indian meme MP4s), or 'all'. Default: 'all'.",
        },
        pack: {
          type: "string",
          enum: ["indian-sfx", "indian-videos", "remotion", "wyzowl", "memes"],
          description: "Optional pack filter.",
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
    name: "get_asset_details",
    description:
      "Get full metadata, direct CDN URL, download URL, and ready-to-use FFmpeg & Remotion code snippets for a specific SFX or meme video ID.",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: {
          type: "string",
          description: "Asset ID from search_sfx (e.g. 'remotion/vine-boom.wav', 'wyzowl/whooshes/whoosh-fast-hard.wav', 'indian-videos/chalo.mp4').",
        },
      },
      additionalProperties: false,
    },
  },
];

let cachedManifest = null;

async function getManifest(env, origin) {
  if (cachedManifest) return cachedManifest;
  const resp = await env.ASSETS.fetch(new Request(`${origin}/manifest.json`));
  if (!resp.ok) throw new Error("Failed to load manifest.json");
  cachedManifest = await resp.json();
  return cachedManifest;
}

function enrichItem(it, origin) {
  const encodedPath = encodeURI(it.url);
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
    stream_url: `${origin}${encodedPath}?v=2`,
    download_url: `${origin}${encodedPath}?dl=1&v=2`,
  };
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

async function handleToolCall(name, args, env, origin) {
  const manifest = await getManifest(env, origin);

  if (name === "list_categories") {
    const packs = {};
    const categories = {};
    for (const it of manifest) {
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
    }
    return {
      total_assets: manifest.length,
      audio_count: manifest.filter((x) => x.type === "audio").length,
      video_count: manifest.filter((x) => x.type === "video").length,
      cc0_count: manifest.filter((x) => x.cc0).length,
      packs: Object.values(packs),
      categories: Object.entries(categories)
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([category, count]) => ({ category, count })),
      scene_moments: Object.keys(SCENE_KEYWORDS),
    };
  }

  if (name === "search_sfx") {
    const q = (args?.query || "").trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const type = args?.type || "all";
    const pack = args?.pack || null;
    const category = args?.category ? args.category.toLowerCase() : null;
    const cc0Only = Boolean(args?.cc0_only);
    const maxDur = typeof args?.max_duration_sec === "number" ? args.max_duration_sec : null;
    const limit = Math.min(50, Math.max(1, Number(args?.limit || 15)));

    let results = manifest.filter((it) => {
      if (type !== "all" && it.type !== type) return false;
      if (pack && it.packId !== pack) return false;
      if (category && it.category.toLowerCase() !== category) return false;
      if (cc0Only && !it.cc0) return false;
      if (maxDur !== null && it.dur !== null && it.dur > maxDur) return false;
      if (tokens.length) {
        const hay = `${it.name} ${it.file} ${it.category} ${it.pack}`.toLowerCase();
        return tokens.every((t) => hay.includes(t));
      }
      return true;
    });

    // Rank exact name matches higher
    if (q) {
      results.sort((a, b) => {
        const aExact = a.name.toLowerCase().includes(q) ? 0 : 1;
        const bExact = b.name.toLowerCase().includes(q) ? 0 : 1;
        return aExact - bExact;
      });
    }

    return {
      total_matches: results.length,
      returned: Math.min(limit, results.length),
      items: results.slice(0, limit).map((it) => enrichItem(it, origin)),
    };
  }

  if (name === "recommend_sfx_for_scene") {
    const moment = args?.moment;
    const kws = SCENE_KEYWORDS[moment];
    if (!kws) throw new Error(`Unknown moment '${moment}'. Valid: ${Object.keys(SCENE_KEYWORDS).join(", ")}`);
    const cc0Only = Boolean(args?.cc0_only);
    const limit = Math.min(25, Math.max(1, Number(args?.limit || 10)));

    const scored = [];
    for (const it of manifest) {
      if (cc0Only && !it.cc0) continue;
      const hay = `${it.name} ${it.file} ${it.category}`.toLowerCase();
      let score = 0;
      for (const kw of kws) {
        if (hay.includes(kw)) score += it.category.includes(kw) ? 3 : 2;
      }
      if (score > 0) scored.push({ it, score });
    }
    scored.sort((a, b) => b.score - a.score || (a.it.dur || 99) - (b.it.dur || 99));

    return {
      moment,
      total_matches: scored.length,
      items: scored.slice(0, limit).map((s) => enrichItem(s.it, origin)),
    };
  }

  if (name === "get_asset_details") {
    const id = args?.id;
    const found = manifest.find((x) => x.id === id);
    if (!found) throw new Error(`Asset not found: '${id}'`);
    const item = enrichItem(found, origin);
    const snippets =
      item.type === "audio"
        ? {
            curl: `curl -L "${item.download_url}" -o "${found.file}"`,
            remotion: `<Audio src="${item.stream_url}" volume={0.85} />`,
            ffmpeg_overlay_at_2s: `ffmpeg -i input.mp4 -i "${found.file}" -filter_complex "[1:a]adelay=2000|2000[sfx];[0:a][sfx]amix=inputs=2:duration=first" -c:v copy output.mp4`,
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

function logEvent(env, ctx, kind, name, detail, request, clientOverride = null) {
  if (!env.DB) return;
  const ua = (request.headers.get("User-Agent") || "").slice(0, 120);
  const client = (clientOverride || ua || "unknown").slice(0, 120);
  const country = request.cf?.country || "XX";
  const p = env.DB.prepare(
    "INSERT INTO events (kind, name, detail, client, country) VALUES (?, ?, ?, ?, ?)"
  )
    .bind(kind, name || "", (detail || "").slice(0, 160), client, country)
    .run()
    .catch(() => {});
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(p);
}

async function handleDownloadsGet(env) {
  if (!env.DB) {
    return new Response(JSON.stringify({ total: 0, counts: {} }), {
      status: 200,
      headers: corsHeaders({ "Content-Type": "application/json", "Cache-Control": "no-store" }),
    });
  }
  const rows = await env.DB.prepare(
    "SELECT name, COUNT(*) AS count FROM events WHERE kind = 'download' GROUP BY name"
  ).all();
  const counts = {};
  let total = 0;
  for (const r of rows.results || []) {
    const n = Number(r.count || 0);
    if (r.name && n > 0) {
      counts[r.name] = n;
      total += n;
    }
  }
  return new Response(JSON.stringify({ total, counts }), {
    status: 200,
    headers: corsHeaders({
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=30, s-maxage=60",
    }),
  });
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
      ).bind(key, `zip:${fileName}`.slice(0, 160), ua, country)
    );
  }
  if (stmts.length) {
    const p = env.DB.batch(stmts).catch(() => {});
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(p);
  }
  return new Response(JSON.stringify({ ok: true, recorded: stmts.length }), {
    status: 200,
    headers: corsHeaders({ "Content-Type": "application/json", "Cache-Control": "no-store" }),
  });
}

async function getDownloadCountsMap(env) {
  if (!env.DB) return { total: 0, counts: {} };
  const rows = await env.DB.prepare(
    "SELECT name, COUNT(*) AS count FROM events WHERE kind = 'download' GROUP BY name"
  ).all();
  const counts = {};
  let total = 0;
  for (const r of rows.results || []) {
    const n = Number(r.count || 0);
    if (r.name && n > 0) {
      counts[r.name] = n;
      total += n;
    }
  }
  return { total, counts };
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
  logEvent(env, ctx, "request", query, note || query, request);
  return new Response(JSON.stringify({ ok: true, query }), {
    status: 200,
    headers: corsHeaders({ "Content-Type": "application/json", "Cache-Control": "no-store" }),
  });
}

async function handleStats(env) {
  if (!env.DB) {
    return new Response(JSON.stringify({ error: "DB not bound" }), {
      status: 500,
      headers: corsHeaders({ "Content-Type": "application/json" }),
    });
  }
  const [totals, byTool, topClients, topQueries, topDownloads, daily, zeroSearches, userRequests] = await Promise.all([
    env.DB.prepare("SELECT kind, COUNT(*) AS count FROM events GROUP BY kind").all(),
    env.DB.prepare(
      "SELECT name AS tool, COUNT(*) AS count FROM events WHERE kind = 'mcp_tool' GROUP BY name ORDER BY count DESC LIMIT 15"
    ).all(),
    env.DB.prepare(
      "SELECT client, COUNT(*) AS count FROM events WHERE kind IN ('mcp_init','mcp_tool') GROUP BY client ORDER BY count DESC LIMIT 15"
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

  return new Response(
    JSON.stringify(
      {
        service: "soupup-sfx",
        totals: totals.results,
        mcp_by_tool: byTool.results,
        top_mcp_clients: topClients.results,
        top_queries_and_moments: topQueries.results,
        top_downloads: topDownloads.results,
        zero_result_searches: zeroSearches.results,
        user_requests: userRequests.results,
        last_7_days: daily.results,
      },
      null,
      2
    ),
    { status: 200, headers: corsHeaders({ "Content-Type": "application/json", "Cache-Control": "no-store" }) }
  );
}

async function handleMcpPost(request, env, ctx, origin) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonRpcError(null, -32700, "Parse error: invalid JSON");
  }

  const { id = null, method, params = {} } = body || {};

  // Notifications have no id and expect 202 Accepted with empty body
  if (method && method.startsWith("notifications/")) {
    return new Response(null, { status: 202, headers: corsHeaders() });
  }

  if (method === "initialize") {
    const cName = params?.clientInfo?.name
      ? `${params.clientInfo.name}${params.clientInfo.version ? "/" + params.clientInfo.version : ""}`
      : null;
    logEvent(env, ctx, "mcp_init", "initialize", params?.protocolVersion || "", request, cName);
    return jsonRpcResult(id, {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {
        tools: { listChanged: false },
        resources: { subscribe: false, listChanged: false },
      },
      serverInfo: SERVER_INFO,
      instructions:
        "Use list_categories, search_sfx, recommend_sfx_for_scene, and get_asset_details to discover EBU R128 loudness-normalized SFX (WAV/MP3) and Indian meme video templates (MP4). All stream_url and download_url links are direct, public, zero-auth HTTPS URLs ready for FFmpeg, Remotion, or video editing pipelines.",
    });
  }

  if (method === "ping") {
    return jsonRpcResult(id, {});
  }

  if (method === "tools/list") {
    return jsonRpcResult(id, { tools: TOOLS });
  }

  if (method === "tools/call") {
    const a = params.arguments || {};
    const detail = a.query || a.moment || a.id || a.pack || a.category || "";
    logEvent(env, ctx, "mcp_tool", params.name || "unknown", String(detail), request);
    try {
      const data = await handleToolCall(params.name, a, env, origin);
      if (params.name === "search_sfx" && a?.query && Number(data?.total_matches || 0) === 0) {
        logEvent(env, ctx, "zero_search", "mcp", String(a.query), request);
      }
      return jsonRpcResult(id, {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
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
    return jsonRpcResult(id, {
      resources: [
        {
          uri: "soupup-sfx://manifest",
          name: "Full Curated SFX & Meme Video Catalog (506 items)",
          mimeType: "application/json",
          description: "Complete JSON catalog of all 466 SFX and 40 Indian meme videos hosted on sfx.soupup.ai.",
        },
      ],
    });
  }

  if (method === "resources/read") {
    if (params.uri === "soupup-sfx://manifest") {
      const manifest = await getManifest(env, origin);
      return jsonRpcResult(id, {
        contents: [
          {
            uri: params.uri,
            mimeType: "application/json",
            text: JSON.stringify(manifest.map((it) => enrichItem(it, origin))),
          },
        ],
      });
    }
    return jsonRpcError(id, -32602, `Unknown resource URI: ${params.uri}`);
  }

  return jsonRpcError(id, -32601, `Method not found: ${method}`);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = url.origin;

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    // Usage stats endpoint (Cloudflare D1 server-side analytics)
    if (url.pathname === "/api/stats") {
      return handleStats(env);
    }

    // Per-asset download counts (edge-cached 60s), ZIP batch recording & user missing-sound requests
    if (url.pathname === "/api/downloads" && request.method === "GET") {
      return handleDownloadsGet(env);
    }
    if (url.pathname === "/api/downloads/batch" && request.method === "POST") {
      return handleDownloadsBatch(request, env, ctx);
    }
    if (url.pathname === "/api/request" && request.method === "POST") {
      return handleRequestSubmit(request, env, ctx);
    }

    const isRead = request.method === "GET" || request.method === "HEAD";

    // Dynamic zero-duplication XML sitemap, llms.txt & A2A agent card (derived from manifest.json)
    if (url.pathname === "/sitemap.xml" && isRead) {
      const manifest = await getManifest(env, origin);
      return new Response(request.method === "HEAD" ? null : renderSitemapXml(manifest, origin), {
        status: 200,
        headers: {
          "Content-Type": "application/xml; charset=utf-8",
          "Cache-Control": "public, max-age=3600, s-maxage=21600",
        },
      });
    }

    if (url.pathname === "/llms.txt" && isRead) {
      const manifest = await getManifest(env, origin);
      return new Response(request.method === "HEAD" ? null : renderLlmsTxt(manifest, origin), {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "public, max-age=3600, s-maxage=21600",
        },
      });
    }

    if (
      (url.pathname === "/.well-known/agent-card.json" || url.pathname === "/.well-known/agent.json") &&
      isRead
    ) {
      const manifest = await getManifest(env, origin);
      return new Response(
        request.method === "HEAD" ? null : JSON.stringify(renderAgentCard(manifest, origin), null, 2),
        {
          status: 200,
          headers: corsHeaders({
            "Content-Type": "application/json",
            "Cache-Control": "public, max-age=3600, s-maxage=21600",
          }),
        }
      );
    }

    // Programmatic SEO pages: /asset/<slug>, /pack/<packId>, /category/<category>
    if (url.pathname.startsWith("/asset/") && isRead) {
      const rawSlug = decodeURIComponent(url.pathname.slice("/asset/".length)).replace(/\/+$/, "");
      const cleanSlug = rawSlug.replace(/\.[^.]+$/, "");
      const manifest = await getManifest(env, origin);
      const found = manifest.find(
        (it) => assetSlug(it) === cleanSlug || assetKey(it) === rawSlug || it.id === rawSlug
      );
      if (!found) {
        return new Response("Asset not found", { status: 404 });
      }
      const { counts } = await getDownloadCountsMap(env);
      const dlCount = counts[assetKey(found)] || 0;
      return new Response(
        request.method === "HEAD" ? null : renderAssetPage(found, manifest, dlCount, origin),
        {
          status: 200,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "public, max-age=300, s-maxage=3600",
          },
        }
      );
    }

    if (url.pathname.startsWith("/pack/") && isRead) {
      const packId = decodeURIComponent(url.pathname.slice("/pack/".length)).replace(/\/+$/, "");
      const manifest = await getManifest(env, origin);
      const items = manifest.filter((it) => it.packId === packId);
      if (!items.length) return new Response("Pack not found", { status: 404 });
      const { counts } = await getDownloadCountsMap(env);
      return new Response(
        request.method === "HEAD"
          ? null
          : renderCollectionPage({ kind: "pack", slug: packId, items, counts, manifest, origin }),
        {
          status: 200,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "public, max-age=300, s-maxage=3600",
          },
        }
      );
    }

    if (url.pathname.startsWith("/category/") && isRead) {
      const cat = decodeURIComponent(url.pathname.slice("/category/".length)).replace(/\/+$/, "");
      const manifest = await getManifest(env, origin);
      const items = manifest.filter((it) => it.category.toLowerCase() === cat.toLowerCase());
      if (!items.length) return new Response("Category not found", { status: 404 });
      const { counts } = await getDownloadCountsMap(env);
      return new Response(
        request.method === "HEAD"
          ? null
          : renderCollectionPage({ kind: "category", slug: items[0].category, items, counts, manifest, origin }),
        {
          status: 200,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "public, max-age=300, s-maxage=3600",
          },
        }
      );
    }

    // Remote MCP endpoint (Streamable HTTP JSON-RPC 2.0)
    if (url.pathname === "/mcp" || url.pathname === "/mcp/") {
      if (request.method === "POST") {
        return handleMcpPost(request, env, ctx, origin);
      }
      // Per MCP Streamable HTTP (2025-03-26), a stateless server that does not
      // offer an SSE stream on GET MUST return 405 Method Not Allowed. Returning
      // 200 causes MCP clients (e.g. opencode) to treat immediate EOF as a dropped
      // SSE stream and reconnect in a tight loop.
      const accept = (request.headers.get("Accept") || "").toLowerCase();
      if (request.method === "GET" && accept.includes("text/html") && !accept.includes("text/event-stream")) {
        return new Response(
          JSON.stringify(
            {
              ...SERVER_INFO,
              protocol: "MCP Streamable HTTP (JSON-RPC 2.0)",
              protocolVersion: PROTOCOL_VERSION,
              endpoint: `${origin}/mcp`,
              auth: "none (100% public freeware)",
              tools: TOOLS.map((t) => ({ name: t.name, description: t.description })),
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
    if (url.pathname === "/.well-known/mcp.json") {
      return new Response(
        JSON.stringify(
          {
            mcpServers: {
              "soupup-sfx": {
                url: `${origin}/mcp`,
              },
            },
          },
          null,
          2
        ),
        { status: 200, headers: corsHeaders({ "Content-Type": "application/json" }) }
      );
    }

    // Simple REST search endpoint for scripts/agents without MCP
    if (url.pathname === "/api/search") {
      const q = url.searchParams.get("q") || "";
      logEvent(env, ctx, "rest_search", "search", q, request);
      const data = await handleToolCall(
        "search_sfx",
        {
          query: q,
          type: url.searchParams.get("type") || "all",
          pack: url.searchParams.get("pack") || undefined,
          category: url.searchParams.get("category") || undefined,
          cc0_only: url.searchParams.get("cc0") === "1",
          limit: Number(url.searchParams.get("limit") || 20),
        },
        env,
        origin
      );
      if (q.trim() && Number(data?.total_matches || 0) === 0) {
        logEvent(env, ctx, "zero_search", "rest", q.trim(), request);
      }
      return new Response(JSON.stringify(data, null, 2), {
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
        logEvent(env, ctx, "download", url.pathname.replace(/^\/(audio|video)\//, ""), safeName, request);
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
