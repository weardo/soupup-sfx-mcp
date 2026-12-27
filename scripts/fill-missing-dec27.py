#!/usr/bin/env python3
"""
Fill all remaining zero-result searches & user requests from D1 analytics (Dec 27, 2026)
for BOTH sfx.soupup.ai (audio SFX via ingest-sfx.mjs) and greenscreen.soupup.ai (pixel-verified R2 clips).
"""
import importlib.util, json, os, shutil, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
import yt_dlp

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

# Load existing ingest-greenscreen.py functions directly so R2 upload, pixel check & manifest schema match 100%
spec = importlib.util.spec_from_file_location("ig", str(ROOT / "scripts" / "ingest-greenscreen.py"))
ig = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ig)

# --- 1. MISSING AUDIO SFX SPECS: (pack_id, category, filename_slug, yt_search_query, tags) ---
SFX_SPECS = [
    # Indian viral meme SFX
    ("indian-sfx", "indian-trending-sfx", "aayein-baingan-meme", "aayein baingan meme sound effect", ["aayein", "baingan", "indian meme", "confused", "funny"]),
    ("indian-sfx", "indian-trending-sfx", "faah-scream-meme", "faah meme sound effect", ["faah", "faaah", "scream", "meme", "viral"]),
    ("indian-sfx", "indian-trending-sfx", "daaru-party-meme", "daaru badnaam meme sound effect", ["daaru", "party", "drink", "indian meme"]),
    ("indian-sfx", "indian-trending-sfx", "dhamaal-10-crore-meme", "dhamaal 10 crore meme sound effect", ["dhamaal", "10 crore", "bollywood", "comedy", "indian meme"]),
    ("indian-sfx", "indian-trending-sfx", "ye-dukh-kahe-khatam-nahi-hota", "ye dukh kahe khatam nahi hota bey sound effect", ["dukh", "ye dukh kahe khatam nahi hota", "masaan", "sad", "indian meme"]),
    ("indian-sfx", "indian-trending-sfx", "main-gareeb-hoon-meme", "main gareeb hoon meme sound effect", ["gareeb", "main gareeb hoon", "broke", "money", "indian meme"]),
    ("indian-sfx", "indian-trending-sfx", "gunda-bulla-meme", "mera naam hai bulla gunda dialogue sound effect", ["gunda", "bulla", "bollywood", "indian meme"]),
    ("indian-sfx", "indian-trending-sfx", "so-beautiful-so-elegant-just-looking-like-a-wow", "so beautiful so elegant just looking like a wow sound effect", ["so beautiful so elegant", "just looking like a wow", "wow", "indian meme", "viral"]),
    ("indian-sfx", "indian-trending-sfx", "khamosh-shatrughan-sinha", "khamosh shatrughan sinha sound effect", ["khamosh", "shatrughan sinha", "bollywood", "silence", "indian meme"]),
    ("indian-sfx", "indian-trending-sfx", "50-rupya-kat-overacting-ka", "50 rupya kat overacting ka sound effect", ["overacting", "rupya", "50 rupya", "indian meme", "funny"]),
    ("indian-sfx", "indian-trending-sfx", "yeh-humari-pawri-ho-rahi-hai", "pawri ho rahi hai meme sound effect", ["pawri", "party", "indian meme", "viral"]),
    ("indian-sfx", "indian-trending-sfx", "rasode-mein-kaun-tha", "rasode mein kaun tha meme sound effect", ["rasode", "rasode mein kaun tha", "kokilaben", "indian meme"]),
    ("indian-sfx", "indian-trending-sfx", "tarikh-pe-tarikh-sunny-deol", "tarikh pe tarikh sunny deol sound effect", ["tarikh", "tarikh pe tarikh", "sunny deol", "court", "bollywood", "indian meme"]),
    ("indian-sfx", "indian-trending-sfx", "tauba-tauba-mood-kharab", "tauba tauba sara mood kharab kar diya sound effect", ["tauba tauba", "mood kharab", "indian meme", "funny"]),
    ("indian-sfx", "indian-trending-sfx", "acha-ji-aisa-hai-kya", "acha ji aisa hai kya meme sound effect", ["acha ji", "accha ji", "indian meme", "reaction"]),
    ("indian-sfx", "indian-trending-sfx", "kaun-hai-re-tu-meme", "kaun hai re meme sound effect", ["kaun hai re", "kaun ah ra", "indian meme", "dialogue"]),
    ("indian-sfx", "indian-trending-sfx", "jinda-sala-meme", "jinda hai meme dialogue sound effect", ["jinda", "jida sala", "indian meme", "dialogue"]),
    ("indian-sfx", "indian-trending-sfx", "sunday-ho-ya-monday-meme", "sunday meme sound effect funny", ["sunday", "weekend", "funny", "indian meme"]),
    # Global memes
    ("memes", "youtube-memes", "bada-bing-ba-dum-tss", "ba dum tss rimshot comedy sound effect", ["bada", "ba dum tss", "rimshot", "comedy", "drum"]),
    ("memes", "youtube-memes", "drake-clapping-meme-sfx", "drake meme sound effect", ["drake", "hip hop", "meme", "reaction"]),
    ("memes", "youtube-memes", "skibidi-dop-yes-meme", "skibidi dop yes yes sound effect", ["skibidi", "meme", "viral", "gen z"]),
    ("memes", "youtube-memes", "gyatt-meme-reaction-sfx", "gyatt meme sound effect", ["gyatt", "meme", "reaction", "viral"]),
    # Clean utility / action SFX
    ("remotion", "trending-reels-yt", "rubber-stamp-approved-thud", "rubber ink stamp sound effect", ["stamp", "approved", "office", "thud", "paper"]),
    ("remotion", "trending-reels-yt", "soccer-football-kick-shot", "soccer ball kick sound effect", ["kick", "ball", "shot", "soccer", "football", "sport"]),
    ("remotion", "trending-reels-yt", "notice-chime-notification-alert", "clean notice notification chime sound effect", ["notice", "notification", "alert", "ding", "ui", "chime"]),
]

# --- 2. MISSING GREEN SCREEN SPECS: (query, category, slug, tags) ---
GS_SPECS = [
    # Indian / Bollywood / User-requested
    ("arjun kapoor meme green screen", "gs-indian-memes", "arjun-kapoor-meme", ["arjun kapoor", "bollywood", "staring", "indian meme"]),
    ("thakur to gayo sholay green screen", "gs-indian-memes", "thakur-to-gayo-sholay", ["thakur to gayo", "sholay", "gabbar", "bollywood", "indian meme"]),
    ("dhamaka boom explosion green screen", "gs-overlays-vfx", "dhamaka-boom-explosion", ["dhamaka", "dhamika", "boom", "explosion", "blast", "vfx"]),
    ("thappad slap meme green screen", "gs-indian-memes", "thappad-slap-meme", ["thappad", "slap", "hit", "comedy", "indian meme"]),
    ("indian shaadi wedding dance green screen", "gs-indian-memes", "indian-shaadi-wedding-dance", ["shaadi", "wedding", "baraat", "dance", "indian meme"]),
    ("ab hum kya kare indian meme green screen", "gs-indian-memes", "ab-hum-kya-kare-indian-meme", ["ab ham khita to kya ha bhia", "ab hum kya kare", "indian meme", "funny"]),
    # Anime
    ("osaragi sakamoto days green screen", "gs-gaming-anime", "osaragi-sakamoto-days", ["osaragi", "sakamoto days", "anime", "green screen"]),
    ("anya forger heh green screen", "gs-gaming-anime", "anya-forger-heh", ["anya", "anya forger", "spy x family", "heh", "anime", "meme"]),
    # Latin American / Spanish viral memes
    ("el risitas laughing green screen", "gs-global-memes", "el-risitas-laughing", ["el risitas", "risitas", "laughing", "espanol", "latino", "meme"]),
    ("el chavo del 8 green screen meme", "gs-global-memes", "el-chavo-del-8-chespirito", ["chavo", "chespirito", "chavo del 8", "mexico", "espanol", "latino", "meme"]),
    ("eso tilin dancing green screen", "gs-global-memes", "eso-tilin-dancing", ["eso tilin", "tilin", "dance", "latino", "espanol", "meme"]),
    ("ibai llanos explaining green screen", "gs-global-memes", "ibai-llanos-explaining", ["ibai", "ibai llanos", "espanol", "explaining", "meme"]),
    ("lionel messi argentina celebration green screen", "gs-global-memes", "messi-argentina-celebration", ["messi", "argentina", "football", "latino", "world cup", "meme"]),
    ("brazil dance meme green screen", "gs-global-memes", "brazil-dance-meme", ["brazil", "brasil", "latino", "dance", "meme"]),
    ("no manches papu meme green screen", "gs-global-memes", "no-manches-papu-meme", ["no manches", "papu", "mexico", "espanol", "latino", "meme"]),
    # Global Creator & Meme Essentials
    ("fbi open up green screen meme", "gs-global-memes", "fbi-open-up-meme", ["fbi", "fbi open up", "police", "door", "meme"]),
    ("thanos snap green screen meme", "gs-global-memes", "thanos-snap-meme", ["thanos", "snap", "marvel", "disappear", "meme"]),
    ("barack obama mic drop green screen", "gs-global-memes", "obama-mic-drop", ["obama", "barack obama", "mic drop", "reaction", "meme"]),
    ("bruh meme reaction green screen", "gs-global-memes", "bruh-reaction-meme", ["bruh", "reaction", "deadpan", "meme"]),
    ("what meme confused green screen", "gs-global-memes", "what-confused-meme", ["what", "confused", "shocked", "wtf", "meme"]),
    ("game over retro green screen", "gs-gaming-anime", "game-over-retro-screen", ["game over", "gameoverse", "gaming", "retro", "fail"]),
    ("censored bar overlay green screen", "gs-overlays-vfx", "censored-bar-overlay", ["censored", "censor", "beep", "overlay", "vfx"]),
    ("whoosh speed lines transition green screen", "gs-overlays-vfx", "whoosh-speed-lines-transition", ["whoosh", "speed lines", "transition", "motion", "vfx"]),
    ("comic punch impact green screen", "gs-overlays-vfx", "comic-punch-impact", ["punch", "hit", "fight", "impact", "vfx"]),
    ("detective magnifying glass green screen", "gs-global-memes", "detective-magnifying-glass", ["detective", "sherlock", "investigate", "clues", "meme"]),
    ("suspicious side eye meme green screen", "gs-global-memes", "suspicious-side-eye", ["suspicious", "sus", "side eye", "doubt", "meme"]),
    ("scared screaming meme green screen", "gs-global-memes", "scared-screaming-meme", ["scared", "afraid", "scream", "horror", "meme"]),
    ("tired sigh exhausted meme green screen", "gs-global-memes", "tired-sigh-exhausted", ["tired", "sigh", "exhausted", "sleepy", "meme"]),
    ("waking up morning shocked green screen", "gs-global-memes", "waking-up-morning-alarm", ["wake", "waking up", "morning", "alarm", "meme"]),
    ("hungry eating meme green screen", "gs-global-memes", "hungry-eating-meme", ["hungry", "eating", "food", "meme"]),
    ("sneaky thief tiptoe green screen", "gs-global-memes", "sneaky-thief-tiptoe", ["thief", "sneaky", "robber", "cartoon", "meme"]),
    ("goofy cartoon run laugh green screen", "gs-global-memes", "goofy-cartoon-run", ["goofy", "cartoon", "funny", "meme"]),
    ("wine glass pour cheers green screen", "gs-overlays-vfx", "wine-glass-cheers", ["wine", "cheers", "glass", "drink", "overlay"]),
]

def download_one_sfx(spec, inbox_root):
    pack_id, cat, slug, query, tags = spec
    out_dir = inbox_root / f"{pack_id}__{cat}"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_mp3 = out_dir / f"{slug}.mp3"
    try:
        opts = {
            "quiet": True, "no_warnings": True, "skip_download": True,
            "extract_flat": True, "noplaylist": True,
            "default_search": "ytsearch6",
        }
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(f"ytsearch6:{query}", download=False)
        entries = [e for e in (info.get("entries") or []) if e and e.get("id")]
        # Prefer short clips (1s..25s)
        entries.sort(key=lambda e: abs((e.get("duration") or 30) - 5))
        for e in entries[:4]:
            dur = e.get("duration") or 0
            if dur and dur > 60:
                continue
            url = f"https://www.youtube.com/watch?v={e['id']}"
            tmp_raw = out_dir / f"_raw_{slug}.%(ext)s"
            dl_opts = {
                "quiet": True, "no_warnings": True, "noplaylist": True,
                "format": "bestaudio/best",
                "outtmpl": str(tmp_raw),
                "socket_timeout": 15,
            }
            try:
                with yt_dlp.YoutubeDL(dl_opts) as ydl:
                    ydl.download([url])
                found = list(out_dir.glob(f"_raw_{slug}.*"))
                if not found:
                    continue
                raw_file = found[0]
                # Trim to max 10s & convert to crisp MP3
                subprocess.run([
                    "ffmpeg", "-y", "-v", "error", "-i", str(raw_file),
                    "-t", "10", "-vn", "-acodec", "libmp3lame", "-b:a", "192k", str(out_mp3)
                ], check=True)
                raw_file.unlink(missing_ok=True)
                if out_mp3.exists() and out_mp3.stat().st_size > 4000:
                    return ("ok", slug, pack_id, cat, tags)
            except Exception:
                for f in out_dir.glob(f"_raw_{slug}.*"):
                    f.unlink(missing_ok=True)
                continue
        return ("miss", slug, pack_id, cat, tags)
    except Exception as ex:
        return ("err", slug, str(ex)[:80], cat, tags)

def run_sfx_fill():
    manifest = json.loads((ROOT / "public" / "manifest.json").read_text())
    existing_slugs = {Path(a["file"]).stem.lower() for a in manifest}
    todo = [s for s in SFX_SPECS if s[2] not in existing_slugs]
    print(f"=== PART 1: SFX FILL ({len(todo)}/{len(SFX_SPECS)} needed) ===", flush=True)
    if not todo:
        return {}
    inbox_root = Path(tempfile.mkdtemp(prefix="sfx_fill_"))
    tags_by_slug = {}
    ok_count = 0
    try:
        with ThreadPoolExecutor(max_workers=5) as ex:
            futs = [ex.submit(download_one_sfx, s, inbox_root) for s in todo]
            for f in as_completed(futs):
                st, slug, pack_id, cat, tags = f.result()
                if st == "ok":
                    ok_count += 1
                    tags_by_slug[slug] = tags
                    print(f"  [SFX OK] {pack_id}/{slug}.mp3", flush=True)
                else:
                    print(f"  [SFX {st.upper()}] {slug}", flush=True)
        # Ingest each pack__cat folder via official ingest-sfx.mjs
        for folder in sorted(inbox_root.iterdir()):
            if not folder.is_dir() or not list(folder.glob("*.mp3")):
                continue
            pack_id, cat = folder.name.split("__", 1)
            print(f"  Ingesting {folder.name} via ingest-sfx.mjs...", flush=True)
            subprocess.run(
                ["node", str(ROOT / "scripts" / "ingest-sfx.mjs"), str(folder), "--pack", pack_id, "--category", cat],
                cwd=str(ROOT), check=True
            )
        # Attach custom semantic tags to newly added entries in manifest.json
        if tags_by_slug:
            m = json.loads((ROOT / "public" / "manifest.json").read_text())
            patched = 0
            for item in m:
                stem = Path(item["file"]).stem.lower()
                if stem in tags_by_slug:
                    cur = list(item.get("tags") or [])
                    for t in tags_by_slug[stem]:
                        if t not in cur:
                            cur.append(t)
                    item["tags"] = cur
                    patched += 1
            (ROOT / "public" / "manifest.json").write_text(json.dumps(m, indent=2) + "\n")
            print(f"  Enriched tags on {patched} newly added SFX items.", flush=True)
    finally:
        shutil.rmtree(inbox_root, ignore_errors=True)
    print(f"=== PART 1 DONE: +{ok_count} SFX downloaded & ingested ===\n", flush=True)

def run_gs_fill():
    manifest = json.loads(ig.LOCAL_MANIFEST.read_text()) if ig.LOCAL_MANIFEST.exists() else []
    seen_slugs = {m["file"].replace(".mp4", "") for m in manifest}
    seen_sha = {m.get("sha256") for m in manifest if m.get("sha256")}
    seen_yt = {m.get("ytId") for m in manifest if m.get("ytId")}
    todo = [s for s in GS_SPECS if s[2] not in seen_slugs]
    print(f"=== PART 2: GREEN SCREEN FILL ({len(todo)}/{len(GS_SPECS)} needed) ===", flush=True)
    if not todo:
        return
    workdir = Path(tempfile.mkdtemp(prefix="gs_fill_"))
    added = 0
    missed = []
    try:
        def process_spec(spec):
            q, cat, slug, tags = spec
            hits = ig.yt_search(q, 6)
            for h in hits:
                if h["id"] in seen_yt:
                    continue
                res = ig.process_one_video(h, cat, slug, tags, workdir)
                if res and res[0] == "ok":
                    return ("ok", slug, res[1])
            return ("miss", slug, None)

        with ThreadPoolExecutor(max_workers=4) as ex:
            futs = [ex.submit(process_spec, s) for s in todo]
            for fut in as_completed(futs):
                st, slug, entry = fut.result()
                if st == "ok" and entry:
                    if slug not in seen_slugs and entry["sha256"] not in seen_sha and entry["ytId"] not in seen_yt:
                        manifest.append(entry)
                        seen_slugs.add(slug)
                        seen_sha.add(entry["sha256"])
                        seen_yt.add(entry["ytId"])
                        added += 1
                        print(f"  [GS OK] +{added} {entry['category']}/{entry['file']} ({entry['kb']} KB, {entry['dur']}s, green={int(entry['greenRatio']*100)}%)", flush=True)
                        if added % 8 == 0:
                            ig.save_manifest(manifest)
                else:
                    missed.append(slug)
                    print(f"  [GS MISS] {slug}", flush=True)
    finally:
        ig.save_manifest(manifest)
        shutil.rmtree(workdir, ignore_errors=True)
    print(f"=== PART 2 DONE: +{added} verified Green Screens uploaded to R2 (total={len(manifest)}, missed={len(missed)}) ===", flush=True)
    if missed:
        print("  Missed GS:", ", ".join(missed), flush=True)

if __name__ == "__main__":
    run_sfx_fill()
    run_gs_fill()
