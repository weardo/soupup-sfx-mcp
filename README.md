# soupup.ai SFX — Free Public Sound Effects, Indian Meme Videos & MCP Server

[![Live Site](https://img.shields.io/badge/Live-sfx.soupup.ai-00F0FF?style=flat-square)](https://sfx.soupup.ai)
[![MCP Endpoint](https://img.shields.io/badge/MCP-sfx.soupup.ai%2Fmcp-10B981?style=flat-square)](https://sfx.soupup.ai/mcp)
[![Assets](https://img.shields.io/badge/Assets-506%20Normalized-white?style=flat-square)](https://sfx.soupup.ai/manifest.json)
[![License: MIT](https://img.shields.io/badge/Code%20License-MIT-blue?style=flat-square)](LICENSE)

**Free, zero-ads, zero-auth** library of **506 EBU R128 loudness-normalized** sound effects (WAV/MP3) and Indian meme video templates (MP4) built for Instagram Reels, YouTube Shorts, video editors, and **AI video-making agents** (FFmpeg, Remotion, Claude, Cursor, Antigravity, Windsurf, OpenCode).

- **Web App (Interactive Soundwaves + 1-Click WAV/MP3/MP4 & Custom ZIP Downloads):** https://sfx.soupup.ai
- **Remote MCP Server (Streamable HTTP / JSON-RPC 2.0, Zero Auth):** `https://sfx.soupup.ai/mcp`
- **REST Search Fallback:** `https://sfx.soupup.ai/api/search?q=whoosh&cc0=1`
- **LLM Docs:** https://sfx.soupup.ai/llms.txt · https://sfx.soupup.ai/llms-full.txt

---

## Connect via MCP (Zero Auth)

Add this to your MCP client config (**Antigravity, Claude Desktop/Code, Cursor, Windsurf, OpenCode, Cline**):

```json
{
  "mcpServers": {
    "soupup-sfx": {
      "url": "https://sfx.soupup.ai/mcp"
    }
  }
}
```

### Install as an Agent Skill

```bash
npx skills add weardo/soupup-sfx-mcp
```

### MCP Tools

| Tool | Description |
| :--- | :--- |
| `list_categories` | List all 5 packs, 32 categories, asset counts, and licenses. |
| `search_sfx` | Search 506 normalized SFX & MP4s by `query`, `type` (`audio`/`video`/`all`), `pack`, `category`, `cc0_only`, `max_duration_sec`, and `limit`. |
| `recommend_sfx_for_scene` | Scene-aware recommendations for video-editing beats (`transition`, `punchline`, `hook`, `tension`, `fail`, `celebration`, `indian_comedy`, `indian_reaction_video`, `glitch`, `money`, `notification`, `bass_drop`, `typing`, `camera`). |
| `get_asset_details` | Get full metadata, direct CDN `stream_url` / `download_url`, plus copy-paste `curl`, **Remotion**, and **FFmpeg** snippets. |

### MCP Resource
- `soupup-sfx://manifest` — Complete JSON catalog of all 506 assets.

---

## Curated Packs (506 Loudness-Normalized Assets)

All clips `>= 1.5s` and MP4 video audio tracks are normalized to **EBU R128 `-14 LUFS` / `-1.0 dBTP`** (YouTube/Reels standard); short transient SFX (`< 1.5s`) are peak-normalized to **`-1.5 dBFS`** with a transparent limiter.

- **Studio CC0 Kit (`wyzowl`) — 320 WAVs** (`CC0 1.0 Public Domain`, 100% commercial-safe, zero attribution required)
- **Indian SFX (`indian-sfx`) — 83 MP3s** (trending Indian meme & Reels sound effects)
- **Indian Meme Videos (`indian-videos`) — 40 MP4s** (watermark-free Indian meme reaction templates)
- **Trending Reels/YT (`remotion`) — 32 WAVs** (`vine-boom`, `whoosh`, `whip`, `record-scratch`, `shutter-modern`, `bruh`, `windows-xp-error`, etc.)
- **Global Memes (`memes`) — 31 MP3s** (classic YouTube meme SFX)

---

## Quick Test (`curl`)

```bash
curl -s https://sfx.soupup.ai/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"recommend_sfx_for_scene","arguments":{"moment":"transition","cc0_only":true,"limit":5}}}'
```

---

## Architecture

- **Runtime:** Cloudflare Workers + Workers Static Assets ([`worker.js`](worker.js), [`wrangler.jsonc`](wrangler.jsonc))
- **Frontend:** Zero-dependency vanilla HTML/CSS/JS ([`public/index.html`](public/index.html)) with precomputed 40-bar PCM soundwaves, click-to-scrub, inline MP4 previews, and client-side Store-mode ZIP bundling.
- **Discovery:** [`public/llms.txt`](public/llms.txt), [`public/llms-full.txt`](public/llms-full.txt), [`public/robots.txt`](public/robots.txt), [`public/sitemap.xml`](public/sitemap.xml), [`public/.well-known/mcp/server-card.json`](public/.well-known/mcp/server-card.json), and JSON-LD structured data.

---

## Credits & Asset Licenses

- Code in this repository is licensed under **MIT**.
- Audio/video packs are credited to their respective curated sources:
  - [`wyzowl/sfx-kit`](https://github.com/wyzowl/sfx-kit) — CC0 1.0 Universal (Public Domain)
  - [`@remotion/sfx`](https://www.remotion.dev/docs/sfx) — Remotion Curated SFX
  - [`Lexz-08/YouTube-Memes`](https://github.com/Lexz-08/YouTube-Memes) & [`Sidmaz666/meme_board_app`](https://github.com/Sidmaz666/meme_board_app)
  - [MyInstants India](https://www.myinstants.com/en/index/in/) & [IndianMemeTemplates](https://indianmemetemplates.com/)
