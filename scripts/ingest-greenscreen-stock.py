#!/usr/bin/env python3
"""
Royalty-Free Multi-Source Green Screen Ingestor (Pixabay + Pexels + Mixkit)
for greenscreen.soupup.ai + sfx.soupup.ai

Zero YouTube bot-checks, clean commercial-safe licenses, strict RGB24 pixel
chroma-key verification (green_ratio >= 16%) and auto-detected chroma hex.

Reads API keys from environment OR ~/.config/soupup/media-keys.env:
  PIXABAY_API_KEY=...
  PEXELS_API_KEY=...

Usage:
  python3 -u scripts/ingest-greenscreen-stock.py --sources pixabay,pexels,mixkit --target 1200 --workers 3
"""

import argparse, hashlib, json, os, re, shutil, subprocess, sys, tempfile, time, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

# Reuse core verifier & R2 uploader directly from ingest-greenscreen.py
import importlib.util
_spec = importlib.util.spec_from_file_location(
    "gs_base", str(Path(__file__).resolve().parent / "ingest-greenscreen.py")
)
gs_base = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(gs_base)

ROOT = gs_base.ROOT
LOCAL_MANIFEST = gs_base.LOCAL_MANIFEST
KEYS_FILE = Path.home() / ".config" / "soupup" / "media-keys.env"
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36"

PIXABAY_QUERIES = [
    ("green screen", "gs-overlays-vfx", 100),
    ("green screen effect", "gs-overlays-vfx", 100),
    ("green screen animation", "gs-overlays-vfx", 100),
    ("green screen overlay", "gs-overlays-vfx", 100),
    ("chroma key", "gs-overlays-vfx", 100),
    ("green screen subscribe", "gs-subscribe-social", 80),
    ("green screen like button", "gs-subscribe-social", 60),
    ("green screen social media", "gs-subscribe-social", 60),
    ("green screen fire", "gs-overlays-vfx", 60),
    ("green screen explosion", "gs-overlays-vfx", 60),
    ("green screen smoke", "gs-overlays-vfx", 60),
    ("green screen lightning", "gs-overlays-vfx", 50),
    ("green screen confetti", "gs-overlays-vfx", 60),
    ("green screen money", "gs-overlays-vfx", 60),
    ("green screen heart", "gs-overlays-vfx", 60),
    ("green screen arrow", "gs-overlays-vfx", 60),
    ("green screen countdown", "gs-overlays-vfx", 50),
    ("green screen transition", "gs-overlays-vfx", 60),
    ("green screen glitch", "gs-overlays-vfx", 50),
    ("green screen snow rain", "gs-overlays-vfx", 50),
    ("green screen sparkles", "gs-overlays-vfx", 50),
    ("green screen cartoon", "gs-global-memes", 80),
    ("green screen animal", "gs-global-memes", 80),
    ("green screen cat dog", "gs-global-memes", 60),
    ("green screen dance", "gs-global-memes", 60),
    ("green screen emoji", "gs-global-memes", 60),
    ("green screen gaming", "gs-gaming-anime", 60),
    ("green screen phone laptop", "gs-overlays-vfx", 60),
]

PEXELS_QUERIES = [
    ("green screen", "gs-overlays-vfx", 80),
    ("chroma key", "gs-overlays-vfx", 80),
    ("green screen studio", "gs-overlays-vfx", 60),
    ("green screen animation", "gs-overlays-vfx", 60),
    ("green screen phone", "gs-overlays-vfx", 60),
    ("green screen laptop", "gs-overlays-vfx", 60),
    ("green screen person", "gs-global-memes", 60),
    ("green screen dance", "gs-global-memes", 60),
]

MIXKIT_PAGES = [
    ("https://mixkit.co/free-stock-video/green-screen/", "gs-overlays-vfx", 6),
    ("https://mixkit.co/free-stock-video/chroma-key/", "gs-overlays-vfx", 3),
]


def load_keys():
    keys = {
        "PIXABAY_API_KEY": os.environ.get("PIXABAY_API_KEY", "").strip(),
        "PEXELS_API_KEY": os.environ.get("PEXELS_API_KEY", "").strip(),
    }
    if KEYS_FILE.exists():
        for line in KEYS_FILE.read_text().splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k, v = k.strip(), v.strip().strip('"').strip("'")
            if k in keys and not keys[k]:
                keys[k] = v
    return keys


def http_get_json(url, headers=None, timeout=25):
    hdrs = {"User-Agent": UA, **(headers or {})}
    req = urllib.request.Request(url, headers=hdrs)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def download_file(url, dest, headers=None, timeout=60):
    hdrs = {"User-Agent": UA, **(headers or {})}
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers=hdrs)
            with urllib.request.urlopen(req, timeout=timeout) as r, open(dest, "wb") as f:
                shutil.copyfileobj(r, f)
            return
        except Exception:
            if attempt == 2:
                raise
            time.sleep(2.0 * (attempt + 1))


def harvest_pixabay(api_key, seen_src_ids):
    items = []
    if not api_key:
        print("[pixabay] Skipped (no PIXABAY_API_KEY set)", flush=True)
        return items
    print(f"[pixabay] Harvesting across {len(PIXABAY_QUERIES)} green screen queries...", flush=True)
    for q, cat, per_page in PIXABAY_QUERIES:
        url = f"https://pixabay.com/api/videos/?key={urllib.parse.quote(api_key)}&q={urllib.parse.quote(q)}&per_page={min(per_page, 200)}&safesearch=true"
        try:
            data = http_get_json(url, timeout=25)
        except Exception as e:
            print(f"  [pixabay] query '{q}' err: {str(e)[:80]}", flush=True)
            time.sleep(1.5)
            continue
        for hit in data.get("hits", []):
            src_id = f"pixabay:{hit['id']}"
            if src_id in seen_src_ids:
                continue
            dur = hit.get("duration") or 0
            if dur < 1 or dur > 60:
                continue
            vids = hit.get("videos") or {}
            chosen = vids.get("small") or vids.get("medium") or vids.get("tiny")
            if not chosen or not chosen.get("url"):
                continue
            tags_raw = [t.strip().lower() for t in (hit.get("tags") or "").split(",") if t.strip()]
            title = " ".join(tags_raw[:5]) if tags_raw else f"greenscreen-{hit['id']}"
            seen_src_ids.add(src_id)
            items.append({
                "src_id": src_id,
                "source": "pixabay",
                "title": title,
                "category": cat,
                "url": chosen["url"],
                "tags": tags_raw,
                "license": "Pixabay Free License",
                "cc0": True,
            })
        time.sleep(0.4)
    print(f"[pixabay] Found {len(items)} fresh candidates", flush=True)
    return items


def harvest_pexels(api_key, seen_src_ids):
    items = []
    if not api_key:
        print("[pexels] Skipped (no PEXELS_API_KEY set)", flush=True)
        return items
    print(f"[pexels] Harvesting across {len(PEXELS_QUERIES)} green screen queries...", flush=True)
    for q, cat, per_page in PEXELS_QUERIES:
        url = f"https://api.pexels.com/videos/search?query={urllib.parse.quote(q)}&per_page={min(per_page, 80)}"
        try:
            data = http_get_json(url, headers={"Authorization": api_key}, timeout=25)
        except Exception as e:
            print(f"  [pexels] query '{q}' err: {str(e)[:80]}", flush=True)
            time.sleep(1.5)
            continue
        for v in data.get("videos", []):
            src_id = f"pexels:{v['id']}"
            if src_id in seen_src_ids:
                continue
            dur = v.get("duration") or 0
            if dur < 1 or dur > 60:
                continue
            files = [f for f in (v.get("video_files") or []) if f.get("file_type") == "video/mp4" and f.get("link")]
            if not files:
                continue
            # Prefer crisp 480p-720p MP4 (small & fast)
            files.sort(key=lambda f: abs((f.get("height") or 720) - 720))
            chosen = files[0]
            page_slug = (v.get("url") or "").rstrip("/").split("/")[-1]
            page_slug = re.sub(r"-\d+$", "", page_slug)
            title = page_slug.replace("-", " ") if page_slug else f"pexels-greenscreen-{v['id']}"
            seen_src_ids.add(src_id)
            items.append({
                "src_id": src_id,
                "source": "pexels",
                "title": title,
                "category": cat,
                "url": chosen["link"],
                "tags": [w for w in title.lower().split() if len(w) >= 3],
                "license": "Pexels Free License",
                "cc0": True,
            })
        time.sleep(0.5)
    print(f"[pexels] Found {len(items)} fresh candidates", flush=True)
    return items


def harvest_mixkit(seen_src_ids):
    items = []
    print("[mixkit] Harvesting free stock green screen catalog...", flush=True)
    for base_url, cat, max_pages in MIXKIT_PAGES:
        for page in range(1, max_pages + 1):
            url = base_url if page == 1 else f"{base_url}?page={page}"
            try:
                req = urllib.request.Request(url, headers={"User-Agent": UA})
                html = urllib.request.urlopen(req, timeout=25).read().decode("utf-8", "ignore")
            except Exception as e:
                print(f"  [mixkit] {url} err: {str(e)[:80]}", flush=True)
                continue
            # Extract video cards with title + mp4 URL
            matches = re.findall(
                r'href="/free-stock-video/([a-z0-9-]+)/"[^>]*>.*?https://assets\.mixkit\.co/videos/(\d+)/\2-(?:360|720)\.mp4',
                html,
                flags=re.S,
            )
            if not matches:
                # Fallback: grab raw mp4 IDs directly
                ids = sorted(set(re.findall(r'https://assets\.mixkit\.co/videos/(\d+)/\1-(?:360|720)\.mp4', html)))
                matches = [(f"mixkit-greenscreen-{mid}", mid) for mid in ids]
            for slug_part, mid in matches:
                src_id = f"mixkit:{mid}"
                if src_id in seen_src_ids:
                    continue
                seen_src_ids.add(src_id)
                clean_title = re.sub(r"-\d+$", "", slug_part).replace("-", " ")
                items.append({
                    "src_id": src_id,
                    "source": "mixkit",
                    "title": clean_title,
                    "category": cat,
                    "url": f"https://assets.mixkit.co/videos/{mid}/{mid}-720.mp4",
                    "fallback_url": f"https://assets.mixkit.co/videos/{mid}/{mid}-360.mp4",
                    "tags": [w for w in clean_title.lower().split() if len(w) >= 3],
                    "license": "Mixkit Free License",
                    "cc0": True,
                })
            time.sleep(0.4)
    print(f"[mixkit] Found {len(items)} fresh candidates", flush=True)
    return items


def process_stock_item(item, slug, workdir):
    safe_id = re.sub(r"[^a-zA-Z0-9_-]", "_", item["src_id"])
    raw_mp4 = workdir / f"{safe_id}_raw.mp4"
    out_mp4 = workdir / f"{safe_id}_out.mp4"
    out_jpg = workdir / f"{safe_id}_thumb.jpg"
    try:
        try:
            download_file(item["url"], raw_mp4, timeout=55)
        except Exception:
            if item.get("fallback_url"):
                download_file(item["fallback_url"], raw_mp4, timeout=55)
            else:
                raise
        if not raw_mp4.exists() or raw_mp4.stat().st_size < 15_000:
            return ("err", item["src_id"], "file_too_small")

        dur = float(subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(raw_mp4)],
            text=True,
        ).strip())
        if dur < 0.8 or dur > 90.0:
            return ("err", item["src_id"], f"bad_dur_{dur:.1f}s")

        trim_args = ["-t", "12"] if dur > 15.0 else []
        is_gs, g_ratio, chroma_hex = gs_base.detect_greenscreen(raw_mp4, min(dur, 12.0))
        if not is_gs:
            return ("not_gs", item["src_id"], item["title"], g_ratio)

        has_audio = bool(subprocess.check_output(
            ["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=codec_type", "-of", "csv=p=0", str(raw_mp4)],
            text=True,
        ).strip())

        ff_cmd = [
            "ffmpeg", "-y", "-v", "error", "-i", str(raw_mp4),
            *trim_args,
            "-vf", "scale='min(854,iw)':-2",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        ]
        if has_audio:
            ff_cmd += ["-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-c:a", "aac", "-b:a", "96k"]
        else:
            ff_cmd += ["-an"]
        ff_cmd.append(str(out_mp4))
        subprocess.run(ff_cmd, check=True, timeout=60)

        final_dur = round(float(subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(out_mp4)],
            text=True,
        ).strip()), 2)
        wh = subprocess.check_output(
            ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=s=x:p=0", str(out_mp4)],
            text=True,
        ).strip()

        subprocess.run(
            [
                "ffmpeg", "-y", "-v", "error", "-ss", f"{min(1.5, final_dur * 0.4):.2f}", "-i", str(out_mp4),
                "-vframes", "1", "-vf", "scale=480:-2", "-q:v", "4", str(out_jpg),
            ],
            check=True,
            timeout=20,
        )

        mp4_bytes = out_mp4.read_bytes()
        jpg_bytes = out_jpg.read_bytes()
        sha = hashlib.sha256(mp4_bytes).hexdigest()

        gs_base.r2_put(f"videos/{slug}.mp4", mp4_bytes, "video/mp4")
        gs_base.r2_put(f"thumbs/{slug}.jpg", jpg_bytes, "image/jpeg")

        tags = sorted(set(
            ["green screen", "greenscreen", "chroma key", "overlay", "mp4", "royalty free", item["source"]]
            + [t.lower() for t in (item.get("tags") or [])]
            + [w for w in re.sub(r"[^a-z0-9\s]", " ", slug.replace("-", " ")).split() if len(w) >= 3]
        ))[:14]

        entry = {
            "id": f"greenscreen/{slug}.mp4",
            "type": "video",
            "pack": "Green Screen",
            "packId": "greenscreen",
            "category": item["category"],
            "name": slug.replace("-", " "),
            "file": f"{slug}.mp4",
            "ext": "MP4",
            "url": f"/gs/videos/{slug}.mp4",
            "thumb": f"/gs/thumbs/{slug}.jpg",
            "kb": round(len(mp4_bytes) / 1024.0, 1),
            "dur": final_dur,
            "res": wh,
            "chroma": chroma_hex,
            "greenRatio": g_ratio,
            "hasAudio": has_audio,
            "license": item["license"],
            "cc0": bool(item.get("cc0", True)),
            "tags": tags,
            "ytId": item["src_id"],
            "sha256": sha[:16],
        }
        return ("ok", entry)
    except Exception as e:
        return ("err", item["src_id"], str(e).splitlines()[0][:120])
    finally:
        for p in (raw_mp4, out_mp4, out_jpg):
            p.unlink(missing_ok=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sources", default="pixabay,pexels,mixkit")
    ap.add_argument("--target", type=int, default=1200)
    ap.add_argument("--workers", type=int, default=3)
    args = ap.parse_args()

    keys = load_keys()
    manifest = json.loads(LOCAL_MANIFEST.read_text()) if LOCAL_MANIFEST.exists() else []
    seen_ids = {it.get("ytId") for it in manifest if it.get("ytId")}
    seen_slugs = {it["file"].replace(".mp4", "") for it in manifest}
    seen_sha = {it.get("sha256") for it in manifest if it.get("sha256")}

    sources = [s.strip().lower() for s in args.sources.split(",") if s.strip()]
    candidates = []
    if "pixabay" in sources:
        candidates.extend(harvest_pixabay(keys["PIXABAY_API_KEY"], seen_ids))
    if "pexels" in sources:
        candidates.extend(harvest_pexels(keys["PEXELS_API_KEY"], seen_ids))
    if "mixkit" in sources:
        candidates.extend(harvest_mixkit(seen_ids))

    # Build unique slugs
    tasks = []
    reserved = set(seen_slugs)
    for item in candidates:
        base = gs_base.slugify(item["title"]) or re.sub(r"[^a-z0-9]+", "-", item["src_id"].lower())
        if len(base) < 3:
            base = re.sub(r"[^a-z0-9]+", "-", item["src_id"].lower())
        uniq = base
        if uniq in reserved:
            suffix = re.sub(r"[^a-z0-9]", "", item["src_id"].lower())[-5:]
            uniq = f"{base[:62]}-{suffix}"
        reserved.add(uniq)
        tasks.append((item, uniq))

    print(f"Loaded {len(manifest)} existing clips. Queued {len(tasks)} royalty-free candidates across {sources} (target={args.target}, workers={args.workers})", flush=True)
    if not tasks:
        return

    workdir = Path(tempfile.mkdtemp(prefix="gs_stock_"))
    added = tried = rejected_not_gs = errors = 0
    last_err = ""
    try:
        with ThreadPoolExecutor(max_workers=args.workers) as ex:
            chunk_size = 24
            for start in range(0, len(tasks), chunk_size):
                if len(manifest) >= args.target:
                    break
                chunk = tasks[start : start + chunk_size]
                futs = {ex.submit(process_stock_item, it, slug, workdir): slug for it, slug in chunk}
                for fut in as_completed(futs):
                    tried += 1
                    res = fut.result()
                    if not res:
                        errors += 1
                    elif res[0] == "not_gs":
                        rejected_not_gs += 1
                    elif res[0] == "err":
                        errors += 1
                        last_err = res[2]
                    else:
                        entry = res[1]
                        slug = entry["file"].replace(".mp4", "")
                        if slug not in seen_slugs and entry["sha256"] not in seen_sha:
                            manifest.append(entry)
                            seen_slugs.add(slug)
                            seen_sha.add(entry["sha256"])
                            added += 1
                            print(
                                f"  + [{len(manifest)}] ({entry['license']}) {entry['category']}/{entry['file']} ({entry['kb']} KB, {entry['dur']}s, chroma={entry['chroma']}, green={int(entry['greenRatio']*100)}%)",
                                flush=True,
                            )
                            if added % 10 == 0:
                                try:
                                    gs_base.save_manifest(manifest)
                                    print(f"  [checkpoint] Synced {len(manifest)} clips to R2 manifest.json", flush=True)
                                except Exception as ce:
                                    print(f"  [checkpoint] Warning (saved locally, will retry R2 next batch): {str(ce)[:80]}", flush=True)
                    if tried % 10 == 0:
                        err_note = f" | last_err={last_err[:60]}" if last_err else ""
                        print(f"  [progress] tried={tried}/{len(tasks)} added=+{added} total={len(manifest)} not_gs={rejected_not_gs} err={errors}{err_note}", flush=True)
                    if len(manifest) >= args.target:
                        break
    finally:
        for _ in range(3):
            try:
                gs_base.save_manifest(manifest)
                break
            except Exception as ce:
                print(f"  [final-sync] Retry R2 manifest sync: {str(ce)[:80]}", flush=True)
                time.sleep(3)
        shutil.rmtree(workdir, ignore_errors=True)

    print(f"\nCOMPLETE: +{added} royalty-free green screens added. Total={len(manifest)} | not_gs={rejected_not_gs} | err={errors}", flush=True)


if __name__ == "__main__":
    main()
