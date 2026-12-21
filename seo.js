// Dynamic zero-duplication SEO, Sitemap, llms.txt & A2A Agent Card generator
// Single source of truth: public/manifest.json (zero duplicate HTML files in git).

const PACK_META = {
  "indian-videos": {
    title: "Indian Meme Videos for Reels & YouTube (Free MP4 Download)",
    shortTitle: "Indian Meme Videos",
    description:
      "Download free trending Indian meme video templates (MP4) for Instagram Reels, YouTube Shorts, and video editing. Zero ads, zero watermarks, instant preview.",
  },
  "indian-sfx": {
    title: "Indian Meme Sound Effects (Free MP3 Download for Reels)",
    shortTitle: "Indian SFX",
    description:
      "Free trending Indian meme sound effects and viral dialogue clips (MP3) normalized for Reels, Shorts, and YouTube videos. No login, zero ads.",
  },
  remotion: {
    title: "Trending Reels & YouTube Editing SFX (Free WAV Download)",
    shortTitle: "Trending Reels & YT SFX",
    description:
      "Essential whooshes, vine booms, record scratches, risers, and bass drops in loudness-normalized WAV format for Premiere, CapCut, DaVinci, and Remotion.",
  },
  wyzowl: {
    title: "Studio CC0 Public Domain Sound Effects Kit (Free Commercial WAVs)",
    shortTitle: "Studio CC0 Kit",
    description:
      "Commercial-safe CC0 1.0 Public Domain sound effects (whooshes, pops, clicks, UI, risers, impacts) in crisp normalized WAV format. Free for commercial projects.",
  },
  memes: {
    title: "Global Meme Sound Effects (Free MP3 Download)",
    shortTitle: "Global Meme SFX",
    description:
      "Classic internet meme sound effects (bruh, vine boom, fail, anime, glitch) in loudness-normalized MP3 format for Reels, Shorts, and YouTube.",
  },
  greenscreen: {
    title: "Free Green Screen Memes, VFX Overlays & Templates (MP4 Download)",
    shortTitle: "Green Screen Templates",
    description:
      "Pixel-verified chroma-key green screen meme templates, VFX overlays, Indian meme green screens, and subscribe buttons (MP4) with auto-detected FFmpeg chromakey commands.",
  },
};

export function assetKey(it) {
  if ((it.url || "").startsWith("/gs/videos/")) {
    return "greenscreen/" + it.url.slice("/gs/videos/".length);
  }
  return (it.url || "").replace(/^\/(audio|video)\//, "");
}

export function assetSlug(it) {
  return assetKey(it).replace(/\.[^.]+$/, "");
}

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function titleCase(str) {
  return String(str || "")
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatSize(kb) {
  const n = Number(kb || 0);
  return n >= 1024 ? `${(n / 1024).toFixed(1)} MB` : `${n} KB`;
}

function sharedCss() {
  return `
    :root {
      --bg:#080c14; --surface:#101726; --surface-2:#162033; --border:#22304a;
      --text:#f1f5f9; --muted:#94a3b8; --cyan:#00f0ff; --emerald:#10b981;
    }
    * { box-sizing:border-box; }
    body {
      margin:0; font-family:'Plus Jakarta Sans',system-ui,-apple-system,sans-serif;
      background:var(--bg); color:var(--text); line-height:1.6;
    }
    a { color:var(--cyan); text-decoration:none; }
    a:hover { text-decoration:underline; }
    .nav {
      position:sticky; top:0; z-index:20; backdrop-filter:blur(12px);
      background:rgba(8,12,20,.88); border-bottom:1px solid var(--border);
      padding:12px 20px; display:flex; align-items:center; justify-content:space-between; gap:12px;
    }
    .brand { display:inline-flex; align-items:center; gap:9px; color:var(--text); font-weight:700; text-decoration:none; }
    .brand img { width:24px; height:24px; }
    .brand .sub { font-size:11px; padding:2px 7px; border-radius:99px; background:rgba(0,240,255,.12); color:var(--cyan); margin-left:4px; }
    .wrap { max-width:980px; margin:0 auto; padding:28px 20px 64px; }
    .crumbs { font-size:13px; color:var(--muted); display:flex; flex-wrap:wrap; gap:6px; margin-bottom:16px; }
    .crumbs a { color:var(--muted); }
    .crumbs a:hover { color:var(--cyan); }
    h1 { margin:0 0 10px; font-size:clamp(1.6rem,3.4vw,2.35rem); line-height:1.15; letter-spacing:-.02em; }
    .lead { margin:0 0 22px; color:var(--muted); font-size:15px; max-width:70ch; }
    .panel {
      background:var(--surface); border:1px solid var(--border); border-radius:16px;
      padding:20px; margin-bottom:22px;
    }
    .player video { width:100%; max-height:460px; border-radius:12px; background:#05070c; display:block; }
    .player audio { width:100%; display:block; }
    .meta-row {
      display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-top:16px;
      font-family:'JetBrains Mono',ui-monospace,monospace; font-size:12px; color:var(--muted);
    }
    .pill {
      padding:4px 10px; border-radius:99px; background:var(--surface-2); border:1px solid var(--border);
    }
    .pill.cc0 { color:var(--emerald); border-color:rgba(16,185,129,.35); background:rgba(16,185,129,.1); }
    .pill.dl { color:var(--cyan); border-color:rgba(0,240,255,.3); background:rgba(0,240,255,.08); }
    .actions { display:flex; flex-wrap:wrap; gap:10px; margin-top:18px; }
    .btn {
      display:inline-flex; align-items:center; gap:8px; padding:11px 18px; border-radius:10px;
      font-weight:700; font-size:14px; text-decoration:none !important; border:1px solid var(--border);
      background:var(--surface-2); color:var(--text); cursor:pointer;
    }
    .btn.primary { background:var(--cyan); color:#061018; border-color:var(--cyan); }
    .btn.primary:hover { filter:brightness(1.08); }
    .btn:hover { border-color:var(--cyan); }
    .code-grid { display:grid; gap:12px; margin-top:12px; }
    pre {
      margin:0; padding:12px 14px; border-radius:10px; background:#060911; border:1px solid var(--border);
      overflow-x:auto; font-family:'JetBrains Mono',ui-monospace,monospace; font-size:12px; color:#cbd5e1;
    }
    .code-label { font-size:11px; text-transform:uppercase; letter-spacing:.08em; color:var(--muted); margin-bottom:5px; }
    .grid {
      display:grid; grid-template-columns:repeat(auto-fill,minmax(240px,1fr)); gap:12px; margin-top:14px;
    }
    .card {
      background:var(--surface); border:1px solid var(--border); border-radius:12px;
      padding:13px; display:flex; flex-direction:column; gap:8px;
    }
    .card:hover { border-color:rgba(0,240,255,.45); }
    .card-thumb { width:100%; aspect-ratio:16/9; object-fit:cover; border-radius:8px; background:#05070c; }
    .card-title { font-weight:600; font-size:14px; color:var(--text); text-transform:capitalize; }
    .card-meta { font-family:'JetBrains Mono',ui-monospace,monospace; font-size:11px; color:var(--muted); }
    .card-foot { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-top:auto; padding-top:4px; }
    .dl-sm {
      font-size:11.5px; font-weight:700; padding:5px 10px; border-radius:7px;
      background:var(--text); color:#080c14; text-decoration:none !important;
    }
    .dl-sm:hover { background:var(--cyan); }
    footer {
      border-top:1px solid var(--border); margin-top:40px; padding-top:20px;
      font-size:13px; color:var(--muted); display:flex; flex-wrap:wrap; justify-content:space-between; gap:12px;
    }
  `;
}

function gaSnippet() {
  return `
  <script>
    (function(){
      var b=Boolean(navigator.webdriver)||/bot|crawler|spider|slurp|headlesschrome|playwright|puppeteer|curl|wget|lighthouse|pagespeed/i.test(navigator.userAgent||'');
      var h=location.hostname||'';
      if(b||h==='localhost'||h==='127.0.0.1')return;
      var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id=G-2DSMNQGDZB';document.head.appendChild(s);
      window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments);};
      gtag('js',new Date());gtag('config','G-2DSMNQGDZB',{send_page_view:true});
    })();
  </script>`;
}

export function renderAssetPage(item, manifest, dlCount, origin) {
  const slug = assetSlug(item);
  const canonical = `${origin}/asset/${encodeURI(slug)}`;
  const niceName = titleCase(item.name);
  const isVideo = item.type === "video";
  const mediaLabel = isVideo ? "Meme Video Template" : "Sound Effect";
  const pageTitle = `${niceName} — Free ${mediaLabel} Download (${item.ext}) | soupup.ai SFX`;
  const pageDesc = `Download ${niceName} (${item.ext}, ${item.dur ? `${item.dur.toFixed(2)}s, ` : ""}${formatSize(item.kb)}) free with zero ads and no login. Loudness-normalized ${item.pack} asset ready for Reels, Shorts, YouTube, Premiere, CapCut, FFmpeg, and Remotion.`;
  const streamUrl = `${origin}${encodeURI(item.url)}?v=2`;
  const downloadUrl = `${origin}${encodeURI(item.url)}?dl=1&v=2`;
  const ogImage = item.thumb
    ? `${origin}${encodeURI(item.thumb)}`
    : `${origin}/brand/og-soupup-1200x630.png`;

  // Related items: same category first, then same pack
  const related = manifest
    .filter((x) => x.id !== item.id && (x.category === item.category || x.packId === item.packId))
    .sort((a, b) => (a.category === item.category ? 0 : 1) - (b.category === item.category ? 0 : 1))
    .slice(0, 8);

  const schemaObj = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": isVideo ? "VideoObject" : "AudioObject",
        name: niceName,
        description: pageDesc,
        contentUrl: streamUrl,
        encodingFormat: isVideo ? "video/mp4" : item.ext === "WAV" ? "audio/wav" : "audio/mpeg",
        duration: item.dur ? `PT${item.dur.toFixed(2)}S` : undefined,
        thumbnailUrl: isVideo ? ogImage : undefined,
        isAccessibleForFree: true,
        keywords: Array.isArray(item.tags) && item.tags.length ? item.tags.join(", ") : undefined,
        license: item.cc0 ? "https://creativecommons.org/publicdomain/zero/1.0/" : undefined,
        url: canonical,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "SFX Library", item: `${origin}/` },
          { "@type": "ListItem", position: 2, name: item.pack, item: `${origin}/pack/${encodeURIComponent(item.packId)}` },
          { "@type": "ListItem", position: 3, name: titleCase(item.category), item: `${origin}/category/${encodeURIComponent(item.category)}` },
          { "@type": "ListItem", position: 4, name: niceName, item: canonical },
        ],
      },
    ],
  };

  const isGs = item.packId === "greenscreen";
  const chromaHex = item.chroma || "0x00ff00";
  const ffmpegCmd = isGs
    ? `ffmpeg -i bg.mp4 -i "${item.file}" -filter_complex "[1:v]chromakey=${chromaHex}:0.22:0.08[ck];[0:v][ck]overlay=(W-w)/2:(H-h)/2:shortest=1" -c:a copy output.mp4`
    : isVideo
    ? `curl -L "${downloadUrl}" -o "${item.file}"`
    : `ffmpeg -i input.mp4 -i "${item.file}" -filter_complex "[1:a]adelay=2000|2000[sfx];[0:a][sfx]amix=inputs=2:duration=first" -c:v copy output.mp4`;
  const remotionSnippet = isVideo
    ? `<OffthreadVideo src="${streamUrl}" />`
    : `<Audio src="${streamUrl}" volume={0.85} />`;

  const relatedHtml = related
    .map((r) => {
      const rSlug = assetSlug(r);
      return `<article class="card">
        ${r.thumb ? `<a href="/asset/${encodeURI(rSlug)}"><img class="card-thumb" src="${encodeURI(r.thumb)}" alt="${esc(titleCase(r.name))}" loading="lazy" /></a>` : ""}
        <a class="card-title" href="/asset/${encodeURI(rSlug)}">${esc(titleCase(r.name))}</a>
        <div class="card-meta">${esc(r.ext)}${r.dur != null ? ` · ${r.dur.toFixed(2)}s` : ""} · ${formatSize(r.kb)}</div>
        <div class="card-foot">
          <span class="card-meta">${esc(r.license)}</span>
          <a class="dl-sm" rel="nofollow noopener" href="${encodeURI(r.url)}?dl=1&v=2" download="${esc(r.file)}">↓ ${esc(r.ext)}</a>
        </div>
      </article>`;
    })
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${esc(pageTitle)}</title>
  <meta name="description" content="${esc(pageDesc)}" />
  ${Array.isArray(item.tags) && item.tags.length ? `<meta name="keywords" content="${esc(item.tags.join(", "))}" />` : ""}
  <link rel="canonical" href="${esc(canonical)}" />
  <meta property="og:type" content="${isVideo ? "video.other" : "website"}" />
  <meta property="og:title" content="${esc(pageTitle)}" />
  <meta property="og:description" content="${esc(pageDesc)}" />
  <meta property="og:url" content="${esc(canonical)}" />
  <meta property="og:image" content="${esc(ogImage)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="icon" type="image/svg+xml" href="/brand/soupup-symbol-transparent-cyan.svg" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600&family=Plus+Jakarta+Sans:wght@400;600;700&display=swap" rel="stylesheet" />
  <script type="application/ld+json">${JSON.stringify(schemaObj)}</script>
  ${gaSnippet()}
  <style>${sharedCss()}</style>
</head>
<body>
  <nav class="nav">
    <a class="brand" href="/">
      <img src="/brand/soupup-symbol-transparent-cyan.svg" alt="soupup.ai" />
      <span>soupup.ai<span class="sub">SFX</span></span>
    </a>
    <a class="btn" href="/?pack=${encodeURIComponent(item.packId)}">Browse all ${manifest.length} sounds</a>
  </nav>

  <main class="wrap">
    <nav class="crumbs" aria-label="Breadcrumb">
      <a href="/">Library</a> <span>/</span>
      <a href="/pack/${encodeURIComponent(item.packId)}">${esc(item.pack)}</a> <span>/</span>
      <a href="/category/${encodeURIComponent(item.category)}">${esc(titleCase(item.category))}</a>
    </nav>

    <h1>${esc(niceName)}</h1>
    <p class="lead">${esc(pageDesc)}</p>

    <section class="panel">
      <div class="player">
        ${
          isVideo
            ? `<video controls playsinline preload="metadata" poster="${esc(encodeURI(item.thumb || ""))}"><source src="${esc(streamUrl)}" type="video/mp4" /></video>`
            : `<audio controls preload="metadata"><source src="${esc(streamUrl)}" type="${item.ext === "WAV" ? "audio/wav" : "audio/mpeg"}" /></audio>`
        }
      </div>

      <div class="meta-row">
        <span class="pill">${esc(item.ext)}</span>
        ${item.dur != null ? `<span class="pill">${item.dur.toFixed(2)}s</span>` : ""}
        <span class="pill">${formatSize(item.kb)}</span>
        <span class="pill ${item.cc0 ? "cc0" : ""}">${esc(item.license)}</span>
        <span class="pill dl">↓ ${Number(dlCount || 0).toLocaleString()} downloads</span>
      </div>

      <div class="actions">
        <a class="btn primary" rel="nofollow noopener" href="${esc(downloadUrl)}" download="${esc(item.file)}" onclick="if(window.gtag)gtag('event','sfx_download',{asset_id:'${esc(item.id)}',asset_pack:'${esc(item.packId)}',asset_type:'${esc(item.type)}',source:'asset_page'})">↓ Download ${esc(item.ext)} (${formatSize(item.kb)})</a>
        <a class="btn" href="/category/${encodeURIComponent(item.category)}">More in ${esc(titleCase(item.category))}</a>
        <a class="btn" href="/pack/${encodeURIComponent(item.packId)}">All ${esc(item.pack)}</a>
      </div>
    </section>

    <section class="panel">
      <h2 style="margin:0 0 6px;font-size:16px;">Use in FFmpeg, Remotion, or AI Agents (MCP)</h2>
      <div class="code-grid">
        <div>
          <div class="code-label">Direct URL (Zero Auth)</div>
          <pre>${esc(streamUrl)}</pre>
        </div>
        <div>
          <div class="code-label">${isVideo ? "cURL Download" : "FFmpeg Overlay"}</div>
          <pre>${esc(ffmpegCmd)}</pre>
        </div>
        <div>
          <div class="code-label">Remotion</div>
          <pre>${esc(remotionSnippet)}</pre>
        </div>
      </div>
    </section>

    ${
      related.length
        ? `<section>
      <h2 style="margin:26px 0 4px;font-size:18px;">Related ${esc(item.pack)}</h2>
      <div class="grid">${relatedHtml}</div>
    </section>`
        : ""
    }

    <footer>
      <span>100% Freeware · Zero Ads · No Login · EBU R128 Normalized</span>
      <span><a href="/">Interactive Soundboard</a> · <a href="/sitemap.xml">Sitemap</a> · <a href="/llms.txt">llms.txt</a></span>
    </footer>
  </main>
</body>
</html>`;
}

export function renderCollectionPage({ kind, slug, items, counts, manifest, origin }) {
  const packInfo = kind === "pack" ? PACK_META[slug] : null;
  const heading = packInfo ? packInfo.shortTitle : `${titleCase(slug)} Sound Effects`;
  const pageTitle = packInfo
    ? `${packInfo.title} | soupup.ai SFX`
    : `${titleCase(slug)} — Free ${items.length} Downloadable SFX & Clips | soupup.ai SFX`;
  const pageDesc = packInfo
    ? packInfo.description
    : `Download ${items.length} free loudness-normalized ${titleCase(slug)} sound effects and clips for Instagram Reels, YouTube Shorts, Premiere, CapCut, and AI video pipelines. Zero ads, no login.`;
  const canonical = `${origin}/${kind}/${encodeURIComponent(slug)}`;

  const sorted = [...items].sort(
    (a, b) => (counts[assetKey(b)] || 0) - (counts[assetKey(a)] || 0)
  );

  const schemaObj = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: pageTitle,
    description: pageDesc,
    url: canonical,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: sorted.length,
      itemListElement: sorted.slice(0, 50).map((it, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        name: titleCase(it.name),
        url: `${origin}/asset/${encodeURI(assetSlug(it))}`,
      })),
    },
  };

  const cardsHtml = sorted
    .map((it) => {
      const aSlug = assetSlug(it);
      const dl = counts[assetKey(it)] || 0;
      return `<article class="card">
        ${it.thumb ? `<a href="/asset/${encodeURI(aSlug)}"><img class="card-thumb" src="${encodeURI(it.thumb)}" alt="${esc(titleCase(it.name))}" loading="lazy" /></a>` : ""}
        <a class="card-title" href="/asset/${encodeURI(aSlug)}">${esc(titleCase(it.name))}</a>
        <div class="card-meta">${esc(it.ext)}${it.dur != null ? ` · ${it.dur.toFixed(2)}s` : ""} · ${formatSize(it.kb)} · ↓${dl}</div>
        <div class="card-foot">
          <a class="card-meta" href="/category/${encodeURIComponent(it.category)}">${esc(it.category)}</a>
          <a class="dl-sm" rel="nofollow noopener" href="${encodeURI(it.url)}?dl=1&v=2" download="${esc(it.file)}">↓ ${esc(it.ext)}</a>
        </div>
      </article>`;
    })
    .join("");

  const interactiveUrl =
    kind === "pack"
      ? `/?pack=${encodeURIComponent(slug)}`
      : `/?cat=${encodeURIComponent(slug)}`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${esc(pageTitle)}</title>
  <meta name="description" content="${esc(pageDesc)}" />
  <link rel="canonical" href="${esc(canonical)}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${esc(pageTitle)}" />
  <meta property="og:description" content="${esc(pageDesc)}" />
  <meta property="og:url" content="${esc(canonical)}" />
  <meta property="og:image" content="${origin}/brand/og-soupup-1200x630.png" />
  <link rel="icon" type="image/svg+xml" href="/brand/soupup-symbol-transparent-cyan.svg" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600&family=Plus+Jakarta+Sans:wght@400;600;700&display=swap" rel="stylesheet" />
  <script type="application/ld+json">${JSON.stringify(schemaObj)}</script>
  ${gaSnippet()}
  <style>${sharedCss()}</style>
</head>
<body>
  <nav class="nav">
    <a class="brand" href="/">
      <img src="/brand/soupup-symbol-transparent-cyan.svg" alt="soupup.ai" />
      <span>soupup.ai<span class="sub">SFX</span></span>
    </a>
    <a class="btn primary" href="${esc(interactiveUrl)}">Open Interactive Soundboard &amp; ZIP</a>
  </nav>

  <main class="wrap">
    <nav class="crumbs" aria-label="Breadcrumb">
      <a href="/">All ${manifest.length} Assets</a> <span>/</span> <span>${esc(heading)}</span>
    </nav>
    <h1>${esc(heading)} (${sorted.length})</h1>
    <p class="lead">${esc(pageDesc)}</p>
    <div class="grid">${cardsHtml}</div>
    <footer>
      <span>100% Freeware · Zero Ads · No Login</span>
      <span><a href="/">Interactive Soundboard</a> · <a href="/sitemap.xml">Sitemap</a> · <a href="/llms.txt">llms.txt</a></span>
    </footer>
  </main>
</body>
</html>`;
}

export function renderSitemapXml(manifest, origin) {
  const today = new Date().toISOString().slice(0, 10);
  const packs = [...new Set(manifest.map((x) => x.packId))];
  const cats = [...new Set(manifest.map((x) => x.category))].sort();
  const urls = [
    { loc: `${origin}/`, prio: "1.0", freq: "weekly" },
    ...packs.map((p) => ({ loc: `${origin}/pack/${encodeURIComponent(p)}`, prio: "0.9", freq: "weekly" })),
    ...cats.map((c) => ({ loc: `${origin}/category/${encodeURIComponent(c)}`, prio: "0.8", freq: "weekly" })),
    ...manifest.map((it) => ({
      loc: `${origin}/asset/${encodeURI(assetSlug(it))}`,
      prio: "0.7",
      freq: "monthly",
    })),
  ];

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) =>
      `  <url><loc>${esc(u.loc)}</loc><lastmod>${today}</lastmod><changefreq>${u.freq}</changefreq><priority>${u.prio}</priority></url>`
  )
  .join("\n")}
</urlset>`;
}

export function renderLlmsTxt(manifest, origin, isGsHost = false) {
  if (isGsHost) {
    const catCounts = {};
    for (const it of manifest) catCounts[it.category] = (catCounts[it.category] || 0) + 1;
    const sitemapTotal = 1 + Object.keys(catCounts).length + manifest.length;
    return `# soupup.ai Green Screen Memes, Overlays & VFX Library

> Free, zero-auth, zero-ads public library of ${manifest.length} pixel-verified chroma-key green screen MP4 clips (viral global memes, Indian meme green screens, subscribe/social CTAs, VFX overlays, gaming & anime). Every clip includes an auto-detected exact chroma-key hex color and ready-to-run FFmpeg chromakey overlay command.

## Machine-Readable Endpoints (Zero Auth)
- Remote MCP Server (Streamable HTTP JSON-RPC 2.0, POST): ${origin}/mcp
- MCP Discovery: ${origin}/.well-known/mcp.json
- A2A Agent Card: ${origin}/.well-known/agent-card.json
- REST Search API: ${origin}/api/search?q=cat+vibing&limit=20
- Full Catalog JSON: ${origin}/greenscreen-manifest.json
- Health & Counts: ${origin}/api/health
- XML Sitemap (${sitemapTotal} canonical pages): ${origin}/sitemap.xml

## Categories (${manifest.length} green screens)
${Object.entries(catCounts)
  .map(([id, n]) => `- ${id} (${n}): ${origin}/category/${id}`)
  .join("\n")}

## MCP Tools at POST ${origin}/mcp
- \`list_greenscreen_categories\`: List all green screen categories with counts.
- \`search_greenscreen\`: Search chroma-verified green screen MP4s by query, category, or max duration. Returns direct CDN MP4 URLs, thumbnails, and exact chroma key hex.
- \`recommend_greenscreen_for_scene\`: Curated green screen overlays for editing beats (reaction, subscribe_cta, explosion_vfx, money, indian_comedy, dance, anime_gaming, fail, transition).
- \`get_greenscreen_details\`: Direct MP4 URL + auto-detected pixel-exact FFmpeg \`chromakey\` overlay command and Remotion snippet.
`;
  }

  const audioCount = manifest.filter((x) => x.type === "audio").length;
  const videoCount = manifest.filter((x) => x.type === "video").length;
  const cc0Count = manifest.filter((x) => x.cc0).length;
  const packCounts = {};
  const catSet = new Set();
  for (const it of manifest) {
    packCounts[it.packId] = (packCounts[it.packId] || 0) + 1;
    if (it.category) catSet.add(it.category);
  }
  const sitemapTotal = 1 + Object.keys(packCounts).length + catSet.size + manifest.length;

  return `# soupup.ai SFX, Indian Meme Videos & Green Screen Library

> Free, zero-auth, zero-ads public library of ${manifest.length} loudness-normalized (EBU R128) sound effects (${audioCount} WAV/MP3), Indian meme reaction videos, and chroma-verified green screen overlays (${videoCount} MP4), including ${cc0Count} CC0 1.0 Public Domain commercial-safe sounds.

## Machine-Readable Endpoints (Zero Auth)
- Remote MCP Server (Streamable HTTP JSON-RPC 2.0, POST): ${origin}/mcp
- Dedicated Green Screen MCP: https://greenscreen.soupup.ai/mcp
- MCP Discovery: ${origin}/.well-known/mcp.json
- A2A Agent Card: ${origin}/.well-known/agent-card.json
- REST Search API: ${origin}/api/search?q=whoosh&type=all&cc0=0&limit=20
- Live Download Counts: ${origin}/api/downloads
- Full Catalog JSON: ${origin}/manifest.json (SFX) · ${origin}/greenscreen-manifest.json (Green Screens)
- XML Sitemap (${sitemapTotal} canonical pages): ${origin}/sitemap.xml

## Packs (${manifest.length} total assets)
${Object.entries(packCounts)
  .map(([id, n]) => `- ${PACK_META[id]?.shortTitle || id} (${n}): ${origin}/pack/${id}`)
  .join("\n")}

## MCP Tools at POST ${origin}/mcp
- \`list_categories\`: List all packs, categories, counts, and license details.
- \`search_sfx\`: Search by query, type (\`audio\`/\`video\`/\`all\`), pack, category, \`cc0_only\`, and \`max_duration_sec\`.
- \`search_greenscreen\`: Search chroma-verified green screen MP4s with exact chroma key hex and FFmpeg chromakey commands.
- \`recommend_sfx_for_scene\`: Curated matches for editing beats (transition, punchline, hook, tension, fail, indian_comedy, indian_reaction_video, bass_drop, glitch, etc.).
- \`get_asset_details\`: Direct stream/download URLs + FFmpeg (including \`chromakey\` for green screens) and Remotion snippets.
`;
}

export function renderAgentCard(manifest, origin, isGsHost = false) {
  if (isGsHost) {
    return {
      name: "soupup-greenscreen-mcp",
      description: `Free, zero-auth library of ${manifest.length} pixel-verified chroma-key green screen meme templates, VFX overlays, and subscribe buttons (MP4) with auto-detected FFmpeg chromakey commands for AI video agents.`,
      url: `${origin}/mcp`,
      version: "1.0.0",
      documentationUrl: `${origin}/llms.txt`,
      provider: { organization: "soupup.ai", url: "https://soupup.ai" },
      capabilities: {
        streaming: false,
        pushNotifications: false,
        mcp: {
          transport: "streamable-http",
          endpoint: `${origin}/mcp`,
          protocolVersion: "2025-03-26",
          auth: "none",
        },
      },
      skills: [
        { id: "list_greenscreen_categories", name: "List Green Screen Categories", description: "Browse all green screen categories (Global Memes, Indian Memes, VFX Overlays, Subscribe/Social, Gaming/Anime)." },
        { id: "search_greenscreen", name: "Search Green Screen MP4s", description: "Search chroma-verified green screen clips with direct MP4 URLs and detected chroma hex." },
        { id: "recommend_greenscreen_for_scene", name: "Recommend Green Screen for Scene", description: "Get curated green screen overlays for editing beats." },
        { id: "get_greenscreen_details", name: "Get Green Screen Details & FFmpeg Chromakey", description: "Fetch direct download URLs plus pixel-exact FFmpeg chromakey overlay and Remotion snippets." },
      ],
    };
  }
  return {
    name: "soupup-sfx-mcp",
    description: `Free, zero-auth library of ${manifest.length} loudness-normalized SFX, Indian meme video templates, and chroma-verified green screen overlays for AI video editing agents (FFmpeg, Remotion, Reels, Shorts, YouTube).`,
    url: `${origin}/mcp`,
    version: "1.0.0",
    documentationUrl: `${origin}/llms.txt`,
    provider: {
      organization: "soupup.ai",
      url: "https://soupup.ai",
    },
    capabilities: {
      streaming: false,
      pushNotifications: false,
      mcp: {
        transport: "streamable-http",
        endpoint: `${origin}/mcp`,
        protocolVersion: "2025-03-26",
        auth: "none",
      },
    },
    skills: [
      { id: "list_categories", name: "List SFX, Meme & Green Screen Packs", description: "Browse all packs and categories with counts and license info." },
      { id: "search_sfx", name: "Search SFX & Meme Videos", description: "Search normalized audio and Indian meme MP4s with direct CDN URLs." },
      { id: "search_greenscreen", name: "Search Green Screen Overlays", description: "Search chroma-verified green screen MP4s with exact FFmpeg chromakey commands." },
      { id: "recommend_sfx_for_scene", name: "Recommend SFX for Scene", description: "Get curated SFX/meme recommendations for editing moments." },
      { id: "get_asset_details", name: "Get Asset Details & Code Snippets", description: "Fetch direct download URLs plus FFmpeg (incl. chromakey) and Remotion snippets." },
    ],
  };
}

export function renderStatsPage(stats, manifest, origin) {
  const s = stats.summary || {};
  const topDl = (stats.top_downloads || []).slice(0, 12);
  const topQueries = (stats.top_queries_and_moments || []).slice(0, 12);
  const realClients = (stats.real_mcp_clients || []).slice(0, 10);
  const dirCrawlers = (stats.directory_crawlers || []).slice(0, 10);

  const byKey = new Map(manifest.map((it) => [assetKey(it), it]));

  const dlRows = topDl
    .map((r) => {
      const it = byKey.get(r.asset);
      const href = it ? `/asset/${encodeURI(assetSlug(it))}` : `/`;
      const label = it ? titleCase(it.name) : r.asset;
      return `<tr><td><a href="${href}">${esc(label)}</a></td><td style="text-align:right;font-family:'JetBrains Mono',monospace;color:var(--cyan);font-weight:600;">${Number(r.count).toLocaleString()}</td></tr>`;
    })
    .join("");

  const queryPills = topQueries
    .map((q) => `<a class="pill" href="/?q=${encodeURIComponent(q.query)}" style="color:var(--text);text-decoration:none;">${esc(q.query)} <span style="color:var(--cyan);">(${q.count})</span></a>`)
    .join("");

  const clientRows = realClients
    .map((c) => `<tr><td style="font-family:'JetBrains Mono',monospace;font-size:12px;">${esc(c.client)}</td><td style="text-align:right;font-family:'JetBrains Mono',monospace;color:var(--emerald);">${Number(c.count).toLocaleString()}</td></tr>`)
    .join("");

  const crawlerPills = dirCrawlers
    .map((c) => `<span class="pill">${esc(c.client)} (${c.count})</span>`)
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Live Public Stats — soupup.ai SFX &amp; MCP Server</title>
  <meta name="description" content="Live transparent usage metrics for soupup.ai SFX &amp; MCP server: real AI agent tool calls, asset downloads, top searched sounds, and indexed MCP directories." />
  <link rel="canonical" href="${origin}/stats" />
  <link rel="icon" type="image/svg+xml" href="/brand/soupup-symbol-transparent-cyan.svg" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600&family=Plus+Jakarta+Sans:wght@400;600;700&display=swap" rel="stylesheet" />
  ${gaSnippet()}
  <style>
    ${sharedCss()}
    .kpi-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(190px,1fr)); gap:12px; margin-bottom:22px; }
    .kpi { background:var(--surface); border:1px solid var(--border); border-radius:14px; padding:18px; }
    .kpi .num { font-size:28px; font-weight:700; color:var(--cyan); font-variant-numeric:tabular-nums; }
    .kpi .lbl { font-size:12.5px; color:var(--muted); margin-top:4px; }
    .two-col { display:grid; grid-template-columns:repeat(auto-fit,minmax(320px,1fr)); gap:16px; }
    table { width:100%; border-collapse:collapse; font-size:13.5px; }
    td { padding:8px 0; border-bottom:1px solid rgba(34,48,74,0.55); }
    tr:last-child td { border-bottom:none; }
  </style>
</head>
<body>
  <nav class="nav">
    <a class="brand" href="/">
      <img src="/brand/soupup-symbol-transparent-cyan.svg" alt="soupup.ai" />
      <span>soupup.ai<span class="sub">SFX</span></span>
    </a>
    <a class="btn primary" href="/">← Back to Soundboard</a>
  </nav>

  <main class="wrap">
    <h1>Live Public Usage Stats</h1>
    <p class="lead">Transparent server-side telemetry from Cloudflare D1 &amp; Workers Analytics Engine, cleanly separating real AI agent calls and creator downloads from MCP directory liveness probes.</p>

    <section class="kpi-grid">
      <div class="kpi"><div class="num">${Number(s.total_downloads || 0).toLocaleString()}</div><div class="lbl">Direct asset downloads</div></div>
      <div class="kpi"><div class="num" style="color:var(--emerald);">${Number(s.real_agent_tool_calls || 0).toLocaleString()}</div><div class="lbl">Real AI agent tool calls</div></div>
      <div class="kpi"><div class="num">${Number(s.directories_indexed || 0)}+</div><div class="lbl">MCP directories indexing us</div></div>
      <div class="kpi"><div class="num">${manifest.length}</div><div class="lbl">Normalized SFX &amp; meme clips</div></div>
    </section>

    <div class="two-col">
      <section class="panel">
        <h2 style="margin:0 0 12px;font-size:16px;">Top Downloaded Assets</h2>
        <table>${dlRows || "<tr><td>No downloads yet</td></tr>"}</table>
      </section>

      <section class="panel">
        <h2 style="margin:0 0 12px;font-size:16px;">Active Real Agent Clients (Probes Excluded)</h2>
        <table>${clientRows || "<tr><td>Collecting live data…</td></tr>"}</table>
        <p style="margin:12px 0 0;font-size:12px;color:var(--muted);">Directory/liveness pings filtered out: <strong style="color:var(--text);">${Number(s.directory_probes_filtered || 0).toLocaleString()}</strong></p>
      </section>
    </div>

    <section class="panel">
      <h2 style="margin:0 0 12px;font-size:16px;">Most Searched Sounds &amp; Editing Moments</h2>
      <div class="meta-row" style="margin-top:0;">${queryPills || "<span class='pill'>No queries yet</span>"}</div>
    </section>

    <section class="panel">
      <h2 style="margin:0 0 10px;font-size:16px;">MCP Directories &amp; Registries Indexing sfx.soupup.ai/mcp</h2>
      <div class="meta-row" style="margin-top:0;">${crawlerPills || "<span class='pill'>Indexing…</span>"}</div>
    </section>

    <footer>
      <span>JSON API: <a href="/api/stats">/api/stats</a> · <a href="/api/downloads">/api/downloads</a></span>
      <span><a href="/">Soundboard</a> · <a href="/sitemap.xml">Sitemap</a> · <a href="/llms.txt">llms.txt</a></span>
    </footer>
  </main>
</body>
</html>`;
}
