---
name: soupup-sfx
description: Source and mix loudness-normalized (-14 LUFS) sound effects (320 CC0 WAVs, 83 Indian meme SFX, 32 Reels/YT WAVs, 31 global memes) and 40 Indian meme MP4 video templates into FFmpeg, Remotion, Reels, Shorts, and YouTube edits via the zero-auth remote MCP server at https://sfx.soupup.ai/mcp (or REST fallback /api/search).
---

# soupup.ai SFX — Video Sound Design & Meme Cutaway Skill

Use this skill whenever an agent is editing or generating videos (FFmpeg, Remotion, MoviePy, CapCut/Premiere scripts, Instagram Reels, YouTube Shorts, or Indian/DHH content) and needs **real, curated, loudness-normalized sound effects or Indian meme reaction clips** instead of generating synthetic beeps.

## Connection (Zero Auth)

- **Remote MCP Server:** `https://sfx.soupup.ai/mcp` (Streamable HTTP / JSON-RPC 2.0)
- **REST Fallback (if MCP isn't connected):** `GET https://sfx.soupup.ai/api/search?q=<query>&cc0=1&limit=10`
- **Full Catalog:** `https://sfx.soupup.ai/manifest.json`

## Workflow for Video-Making Agents

1. **Pick the right commercial safety level first:**
   - For **monetized commercial YouTube / brand ads / client videos**, always pass `cc0_only: true` (320 studio WAVs under CC0 1.0 Public Domain).
   - For **meme edits, Reels, DHH, or Indian comedy/commentary**, search across `indian-sfx` (83 MP3s), `indian-videos` (40 MP4s), `remotion` (32 WAVs), and `memes` (31 MP3s).

2. **Match SFX to editing beats using `recommend_sfx_for_scene`:**
   - `transition` → whooshes, swipes, whips, reverse-whooshes (place 0.15s–0.3s *before* a cut)
   - `punchline` → vine boom, rimshot, fah, Indian comedy hits (land directly on the punchline frame)
   - `hook` → cinematic hits, 808 drops, risers (first 0–2s of a Reel/Short)
   - `tension` → risers, rumbles, CID/Inception stings
   - `indian_comedy` / `indian_reaction_video` → trending Indian meme audio & MP4 reaction cutaways
   - `notification`, `typing`, `camera`, `money`, `glitch`, `fail`, `celebration`, `bass_drop`

3. **Fetch exact URLs & snippets with `get_asset_details`:**
   - Every asset is already **EBU R128 loudness-normalized (`-14 LUFS`, `-1.0 dBTP` for clips `>= 1.5s`; `-1.5 dBFS` peak for short `< 1.5s` transients)**.
   - Use `stream_url` directly in Remotion (`<Audio>` / `<OffthreadVideo>`) or `curl -L "<download_url>" -o <file>` for local FFmpeg pipelines.

## Mixing Rules (Do Not Skip)
- **SFX under voiceover:** Duck SFX volume to `0.25`–`0.45` (`volume=0.35` in FFmpeg / `volume={0.35}` in Remotion) so speech stays crisp.
- **Hard impacts / meme punchlines:** Use `0.65`–`0.85` volume and leave a brief 0.1s voice pause if possible.
- **FFmpeg timestamp placement example (overlay SFX at 2.4s):**
  ```bash
  ffmpeg -i input.mp4 -i whoosh.wav \
    -filter_complex "[1:a]volume=0.4,adelay=2400|2400[sfx];[0:a][sfx]amix=inputs=2:duration=first:normalize=0" \
    -c:v copy -c:a aac -b:a 192k output.mp4
  ```
