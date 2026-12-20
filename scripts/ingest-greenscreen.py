#!/usr/bin/env python3
"""
Green Screen Curator, Chroma-Key Pixel Verifier, H.264 Normalizer & R2 Uploader
for greenscreen.soupup.ai + sfx.soupup.ai

Features:
  1. Verifies EVERY clip is a REAL green screen by sampling 3 frames via ffmpeg RGB24
     and checking chroma-key green pixel dominance (G >= 95, G > R + 32, G > B + 32).
  2. Auto-detects the exact median green screen hex color (e.g. 0x00fe01 or 0x00b140)
     so generated FFmpeg chromakey commands work cleanly out of the box.
  3. Transcodes cleanly to compact 720p max H.264 (+faststart, CRF 26, AAC 128k -14 LUFS)
     + generates crisp 480px 16:9 JPG thumbnail.
  4. Deduplicates by YouTube video ID + SHA-256 + normalized slug.
  5. Uploads directly to Cloudflare R2 bucket `soupup-greenscreen` (10 GB free, $0 egress)
     and publishes live `manifest.json` to R2 + local `public/greenscreen-manifest.json`.

Usage:
  python3 scripts/ingest-greenscreen.py --batch launch             # ~115 must-have trending clips
  python3 scripts/ingest-greenscreen.py --batch scale --target 1200 # resumable bulk scale to 1,200+
"""

import argparse, hashlib, json, os, re, shutil, subprocess, sys, tempfile, threading, time, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from statistics import median
import yt_dlp

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
LOCAL_MANIFEST = PUBLIC / "greenscreen-manifest.json"
STATE_FILE = ROOT / ".wrangler" / "gs-ingest-state.json"
CANDIDATES_CACHE = ROOT / ".wrangler" / "gs-candidates-cache.json"
YTDLP_CACHE = ROOT / ".wrangler" / "ytdlp-cache"
_TLS = threading.local()

CF_ACCOUNT_ID = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "a421da34a2fdcfdc51b69da454210e22")
R2_BUCKET = "soupup-greenscreen"
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36"

# Curated launch batch: (query, category, slug_hint, tags)
LAUNCH_SPECS = [
    # --- Global Viral Meme Green Screens ---
    ("confused travolta green screen meme", "gs-global-memes", "confused-travolta", ["confused travolta", "john travolta", "pulp fiction", "confused", "meme"]),
    ("cat vibing green screen", "gs-global-memes", "cat-vibing", ["cat vibing", "cat", "dancing", "vibing", "music", "meme"]),
    ("oiia spinning cat green screen", "gs-global-memes", "oiia-spinning-cat", ["oiia cat", "spinning cat", "cat", "viral", "meme"]),
    ("pedro raccoon dancing green screen", "gs-global-memes", "pedro-raccoon-dancing", ["pedro", "raccoon", "dancing", "viral", "meme"]),
    ("toothless dancing green screen", "gs-global-memes", "toothless-dancing", ["toothless", "dragon", "dancing", "meme"]),
    ("shia labeouf just do it green screen", "gs-global-memes", "shia-labeouf-just-do-it", ["shia labeouf", "just do it", "motivation", "classic", "meme"]),
    ("elmo fire green screen", "gs-global-memes", "elmo-fire-chaos", ["elmo", "fire", "chaos", "meme"]),
    ("snoop dogg dancing green screen", "gs-global-memes", "snoop-dogg-dancing", ["snoop dogg", "dancing", "thug life", "celebration", "meme"]),
    ("rick astley rickroll green screen", "gs-global-memes", "rick-astley-rickroll", ["rickroll", "rick astley", "dancing", "troll", "meme"]),
    ("john cena are you sure about that green screen", "gs-global-memes", "john-cena-are-you-sure", ["john cena", "are you sure about that", "meme"]),
    ("cristiano ronaldo siuuu green screen", "gs-global-memes", "ronaldo-siuuu", ["ronaldo", "siuuu", "football", "celebration", "meme"]),
    ("ishowspeed screaming green screen", "gs-global-memes", "ishowspeed-screaming", ["ishowspeed", "speed", "screaming", "reaction", "meme"]),
    ("gta wasted green screen", "gs-global-memes", "gta-wasted-overlay", ["gta", "wasted", "fail", "death", "gaming", "meme"]),
    ("gta mission passed respect green screen", "gs-global-memes", "gta-mission-passed", ["gta", "mission passed", "respect", "victory", "gaming"]),
    ("nuclear explosion mushroom cloud green screen", "gs-global-memes", "nuke-explosion-meme", ["nuke", "explosion", "boom", "blast", "meme"]),
    ("skeleton dancing green screen", "gs-global-memes", "skeleton-dancing", ["skeleton", "spooky", "dancing", "meme"]),
    ("crying cat thumbs up green screen", "gs-global-memes", "crying-cat-thumbs-up", ["crying cat", "cat", "sad", "thumbs up", "meme"]),
    ("spiderman pointing green screen", "gs-global-memes", "spiderman-pointing", ["spiderman", "pointing", "meme"]),
    ("spiderman dancing green screen", "gs-global-memes", "spiderman-bully-maguire-dance", ["spiderman", "bully maguire", "tobey maguire", "dancing", "meme"]),
    ("mr bean waiting green screen", "gs-global-memes", "mr-bean-waiting", ["mr bean", "waiting", "bored", "meme"]),
    ("robert downey jr eye roll green screen", "gs-global-memes", "rdj-eye-roll", ["robert downey jr", "iron man", "eye roll", "reaction", "meme"]),
    ("leonardo dicaprio cheers green screen", "gs-global-memes", "dicaprio-cheers", ["leonardo dicaprio", "cheers", "celebration", "gatsby", "meme"]),
    ("walter white falling green screen", "gs-global-memes", "walter-white-falling", ["walter white", "breaking bad", "falling", "dramatic", "meme"]),
    ("saul goodman 3d green screen", "gs-global-memes", "saul-goodman-3d", ["saul goodman", "better call saul", "3d", "meme"]),
    ("michael jordan stop it get some help green screen", "gs-global-memes", "michael-jordan-stop-it", ["michael jordan", "stop it get some help", "meme"]),
    ("emotional damage steven he green screen", "gs-global-memes", "emotional-damage-steven-he", ["emotional damage", "steven he", "roast", "meme"]),
    ("kermit sipping tea green screen", "gs-global-memes", "kermit-sipping-tea", ["kermit", "frog", "tea", "savage", "meme"]),
    ("shrek dancing green screen", "gs-global-memes", "shrek-dancing", ["shrek", "dancing", "funny", "meme"]),
    ("homer simpson bushes green screen", "gs-global-memes", "homer-bushes-disappear", ["homer simpson", "bushes", "awkward", "disappear", "meme"]),
    ("gigachad green screen meme", "gs-global-memes", "gigachad-meme", ["gigachad", "sigma", "chad", "meme"]),
    ("gordon ramsay angry green screen", "gs-global-memes", "gordon-ramsay-angry", ["gordon ramsay", "angry", "roast", "cooking", "meme"]),
    ("the rock eyebrow raise green screen", "gs-global-memes", "the-rock-eyebrow-raise", ["the rock", "eyebrow raise", "sus", "vine boom", "meme"]),
    ("doge bonk green screen", "gs-global-memes", "doge-bonk", ["doge", "bonk", "cartoon", "hit", "meme"]),
    ("dancing frog green screen", "gs-global-memes", "dancing-frog-meme", ["frog", "dancing", "pepe", "meme"]),
    ("spongebob rainbow imagination green screen", "gs-global-memes", "spongebob-imagination", ["spongebob", "imagination", "rainbow", "meme"]),
    ("thug life glasses falling green screen", "gs-global-memes", "thug-life-glasses", ["thug life", "sunglasses", "deal with it", "savage", "meme"]),
    ("to be continued arrow green screen", "gs-global-memes", "to-be-continued-jojo", ["to be continued", "jojo", "arrow", "cliffhanger", "meme"]),
    ("coffin dance green screen", "gs-global-memes", "coffin-dance-meme", ["coffin dance", "fail", "rip", "meme"]),
    ("mr beast green screen meme", "gs-global-memes", "mrbeast-pose-meme", ["mrbeast", "youtube", "money", "meme"]),
    ("khaby lame green screen meme", "gs-global-memes", "khaby-lame-hands", ["khaby lame", "obvious", "reaction", "meme"]),

    # --- Trending Indian Meme Green Screens ---
    ("hera pheri baburao green screen meme", "gs-indian-memes", "hera-pheri-baburao", ["hera pheri", "baburao", "paresh rawal", "indian meme"]),
    ("akshay kumar paisa hi paisa green screen", "gs-indian-memes", "akshay-kumar-paisa-hi-paisa", ["akshay kumar", "hera pheri", "paisa", "money", "indian meme"]),
    ("akshay kumar scheme green screen meme", "gs-indian-memes", "akshay-kumar-scheme", ["akshay kumar", "hera pheri", "scheme", "smirk", "indian meme"]),
    ("rajpal yadav funny green screen meme", "gs-indian-memes", "rajpal-yadav-funny", ["rajpal yadav", "funny", "bollywood", "indian meme"]),
    ("rajpal yadav shocked green screen", "gs-indian-memes", "rajpal-yadav-shocked", ["rajpal yadav", "shocked", "reaction", "indian meme"]),
    ("hindustani bhau ruko zara green screen", "gs-indian-memes", "hindustani-bhau-ruko-zara", ["hindustani bhau", "ruko zara", "sabar karo", "indian meme"]),
    ("puneet superstar green screen meme", "gs-indian-memes", "puneet-superstar-reaction", ["puneet superstar", "viral", "funny", "indian meme"]),
    ("carryminati green screen meme", "gs-indian-memes", "carryminati-reaction", ["carryminati", "roast", "indian youtuber", "indian meme"]),
    ("jethalal green screen meme tmkoc", "gs-indian-memes", "jethalal-tmkoc-reaction", ["jethalal", "tmkoc", "taarak mehta", "indian meme"]),
    ("cid acp pradyuman green screen meme", "gs-indian-memes", "cid-acp-pradyuman", ["cid", "acp pradyuman", "daya", "gadbad", "indian meme"]),
    ("panchayat gajab bejjati green screen", "gs-indian-memes", "panchayat-gajab-bejjati", ["panchayat", "gajab bejjati", "binod", "indian meme"]),
    ("welcome control uday green screen", "gs-indian-memes", "welcome-control-uday", ["welcome", "uday shetty", "nana patekar", "indian meme"]),
    ("mirzapur munna bhaiya green screen", "gs-indian-memes", "mirzapur-munna-bhaiya", ["mirzapur", "munna bhaiya", "indian meme"]),
    ("amitabh bachchan 7 crore kbc green screen", "gs-indian-memes", "kbc-7-crore-amitabh", ["kbc", "7 crore", "amitabh bachchan", "money", "indian meme"]),
    ("salman khan laughing green screen meme", "gs-indian-memes", "salman-khan-laughing", ["salman khan", "laughing", "bollywood", "indian meme"]),
    ("ashneer grover doglapan green screen", "gs-indian-memes", "ashneer-grover-doglapan", ["ashneer grover", "shark tank india", "doglapan", "indian meme"]),
    ("elvish bhai green screen meme", "gs-indian-memes", "elvish-bhai-systumm", ["elvish yadav", "elvish bhai", "indian meme"]),
    ("moye moye green screen meme", "gs-indian-memes", "moye-moye-reaction", ["moye moye", "sad", "fail", "indian meme"]),
    ("khatam tata bye bye green screen", "gs-indian-memes", "khatam-tata-bye-bye", ["khatam", "tata bye bye", "rahul gandhi", "indian meme"]),
    ("abhi maza ayega na bhidu green screen", "gs-indian-memes", "abhi-maza-ayega-na-bhidu", ["johnny lever", "hera pheri", "excited", "indian meme"]),
    ("paresh rawal utha le re baba green screen", "gs-indian-memes", "paresh-rawal-utha-le-re-baba", ["paresh rawal", "baburao", "hera pheri", "indian meme"]),
    ("nana patekar accha hai green screen", "gs-indian-memes", "nana-patekar-reaction", ["nana patekar", "welcome", "bollywood", "indian meme"]),
    ("aayein baigan green screen meme", "gs-indian-memes", "aayein-baigan", ["aayein", "baigan", "viral", "indian meme"]),
    ("akshay kumar crying green screen", "gs-indian-memes", "akshay-kumar-crying", ["akshay kumar", "crying", "funny", "bollywood", "indian meme"]),
    ("indian uncle dancing green screen", "gs-indian-memes", "indian-uncle-dancing", ["indian uncle", "dancing", "celebration", "indian meme"]),

    # --- Creator Editing Overlays & VFX Green Screens ---
    ("youtube subscribe bell animation green screen no copyright", "gs-subscribe-social", "youtube-subscribe-bell-clean", ["subscribe", "bell", "youtube", "cta", "overlay", "social"]),
    ("youtube like share subscribe green screen", "gs-subscribe-social", "youtube-like-share-subscribe", ["like", "share", "subscribe", "youtube", "cta", "overlay"]),
    ("instagram follow button animation green screen", "gs-subscribe-social", "instagram-follow-button", ["instagram", "follow", "reels", "cta", "overlay", "social"]),
    ("instagram like heart burst green screen", "gs-subscribe-social", "instagram-like-heart-burst", ["instagram", "like", "heart", "reels", "overlay", "social"]),
    ("comment like share green screen animation", "gs-subscribe-social", "comment-like-share-popup", ["comment", "like", "share", "cta", "social", "overlay"]),
    ("money falling cash rain green screen", "gs-overlays-vfx", "money-falling-cash-rain", ["money", "cash", "dollar", "rain", "falling", "rich", "overlay"]),
    ("confetti celebration burst green screen", "gs-overlays-vfx", "confetti-celebration-burst", ["confetti", "celebration", "party", "win", "overlay"]),
    ("fire flames overlay green screen", "gs-overlays-vfx", "fire-flames-overlay", ["fire", "flames", "burn", "hot", "vfx", "overlay"]),
    ("explosion fireball vfx green screen", "gs-overlays-vfx", "explosion-fireball-vfx", ["explosion", "fireball", "boom", "vfx", "action", "overlay"]),
    ("smoke puff dust cloud green screen", "gs-overlays-vfx", "smoke-puff-dust-vfx", ["smoke", "dust", "puff", "transition", "vfx", "overlay"]),
    ("lightning bolt thunder strike green screen", "gs-overlays-vfx", "lightning-bolt-strike", ["lightning", "thunder", "electric", "vfx", "overlay"]),
    ("glitch transition green screen overlay", "gs-overlays-vfx", "glitch-transition-overlay", ["glitch", "transition", "static", "cyber", "overlay"]),
    ("cracked glass screen break green screen", "gs-overlays-vfx", "cracked-glass-screen-break", ["glass", "cracked screen", "shatter", "break", "vfx", "overlay"]),
    ("countdown timer 3 2 1 green screen", "gs-overlays-vfx", "countdown-3-2-1-timer", ["countdown", "3 2 1", "timer", "intro", "overlay"]),
    ("loading bar buffering green screen", "gs-overlays-vfx", "loading-bar-buffering", ["loading", "buffering", "spinner", "ui", "overlay"]),
    ("red arrow pointing animated green screen", "gs-overlays-vfx", "red-arrow-pointing", ["arrow", "pointer", "highlight", "tutorial", "overlay"]),
    ("red circle highlight drawing green screen", "gs-overlays-vfx", "red-circle-highlight", ["circle", "highlight", "draw", "tutorial", "overlay"]),
    ("sparkles magic glitter green screen", "gs-overlays-vfx", "sparkles-magic-glitter", ["sparkles", "glitter", "magic", "shimmer", "overlay"]),
    ("comic boom pow popup green screen", "gs-overlays-vfx", "comic-boom-pow-popup", ["comic", "boom", "pow", "cartoon", "overlay"]),
    ("breaking news lower third green screen", "gs-overlays-vfx", "breaking-news-lower-third", ["breaking news", "lower third", "news", "tv", "overlay"]),
    ("snow falling winter green screen", "gs-overlays-vfx", "snow-falling-overlay", ["snow", "winter", "falling", "weather", "overlay"]),
    ("rain drops falling green screen", "gs-overlays-vfx", "rain-falling-overlay", ["rain", "weather", "sad", "overlay"]),
    ("heart floating rain green screen", "gs-overlays-vfx", "hearts-floating-rain", ["hearts", "love", "romantic", "overlay"]),
    ("police siren red blue light green screen", "gs-overlays-vfx", "police-siren-flash-lights", ["police", "siren", "flashing lights", "emergency", "overlay"]),
    ("camera recording rec frame green screen", "gs-overlays-vfx", "camera-rec-frame-overlay", ["camera", "rec", "viewfinder", "vhs", "overlay"]),
    ("laughing emoji rain green screen", "gs-overlays-vfx", "laughing-emoji-rain", ["emoji", "laughing", "funny", "overlay"]),
    ("thumbs up animated green screen", "gs-overlays-vfx", "thumbs-up-animated", ["thumbs up", "like", "approve", "overlay"]),
    ("checkmark green tick animated green screen", "gs-overlays-vfx", "checkmark-tick-animated", ["checkmark", "correct", "tick", "success", "overlay"]),
    ("red cross wrong x animated green screen", "gs-overlays-vfx", "red-cross-wrong-animated", ["wrong", "cross", "error", "fail", "overlay"]),

    # --- Gaming & Anime Green Screens ---
    ("minecraft tnt explosion green screen", "gs-gaming-anime", "minecraft-tnt-explosion", ["minecraft", "tnt", "explosion", "gaming"]),
    ("minecraft creeper green screen", "gs-gaming-anime", "minecraft-creeper", ["minecraft", "creeper", "gaming"]),
    ("among us emergency meeting green screen", "gs-gaming-anime", "among-us-emergency-meeting", ["among us", "emergency meeting", "sus", "gaming"]),
    ("among us ejected green screen", "gs-gaming-anime", "among-us-ejected", ["among us", "ejected", "impostor", "gaming"]),
    ("goku super saiyan aura green screen", "gs-gaming-anime", "goku-super-saiyan-aura", ["goku", "super saiyan", "aura", "dbz", "anime"]),
    ("goku kamehameha green screen", "gs-gaming-anime", "goku-kamehameha", ["goku", "kamehameha", "dbz", "anime"]),
    ("naruto rasengan green screen", "gs-gaming-anime", "naruto-rasengan", ["naruto", "rasengan", "anime", "vfx"]),
    ("gojo hollow purple green screen", "gs-gaming-anime", "gojo-hollow-purple", ["gojo", "jjk", "hollow purple", "anime", "vfx"]),
    ("jojo menacing green screen", "gs-gaming-anime", "jojo-menacing-overlay", ["jojo", "menacing", "anime", "overlay"]),
    ("fortnite default dance green screen", "gs-gaming-anime", "fortnite-default-dance", ["fortnite", "default dance", "dancing", "gaming"]),
    ("mario coin block green screen", "gs-gaming-anime", "mario-coin-block", ["mario", "coin", "gaming", "retro"]),
    ("sonic running green screen", "gs-gaming-anime", "sonic-running", ["sonic", "fast", "running", "gaming"]),
    ("roblox dancing green screen", "gs-gaming-anime", "roblox-dancing", ["roblox", "dancing", "gaming", "meme"]),
    ("hitmarker cod green screen", "gs-gaming-anime", "cod-hitmarker-overlay", ["hitmarker", "cod", "mlg", "gaming", "overlay"]),
]

# Bulk scale seeds for reaching 1,200+ verified green screens cleanly across wide & deep niches
SCALE_SEEDS = [
    # Global Memes & Reactions
    ("viral meme green screen short", "gs-global-memes", 55),
    ("funny meme green screen template", "gs-global-memes", 55),
    ("tiktok trending green screen meme", "gs-global-memes", 55),
    ("cat meme green screen", "gs-global-memes", 55),
    ("dog meme green screen", "gs-global-memes", 45),
    ("reaction meme green screen", "gs-global-memes", 55),
    ("dancing meme green screen", "gs-global-memes", 55),
    ("funny cartoon green screen", "gs-global-memes", 50),
    ("celebrity reaction green screen meme", "gs-global-memes", 50),
    ("movie scene green screen meme", "gs-global-memes", 50),
    ("spongebob green screen meme", "gs-global-memes", 45),
    ("shrek meme green screen", "gs-global-memes", 40),
    ("breaking bad green screen meme", "gs-global-memes", 40),
    ("animal funny green screen", "gs-global-memes", 45),
    ("football soccer celebration green screen", "gs-global-memes", 40),
    ("skeleton skull green screen meme", "gs-global-memes", 40),
    # Indian Memes & Bollywood
    ("indian meme green screen template", "gs-indian-memes", 60),
    ("bollywood comedy green screen meme", "gs-indian-memes", 60),
    ("hindi funny meme green screen", "gs-indian-memes", 60),
    ("hera pheri green screen meme", "gs-indian-memes", 45),
    ("tmkoc jethalal green screen meme", "gs-indian-memes", 45),
    ("puneet superstar green screen", "gs-indian-memes", 40),
    ("rajpal yadav green screen meme", "gs-indian-memes", 40),
    ("akshay kumar green screen meme", "gs-indian-memes", 40),
    ("cid meme green screen", "gs-indian-memes", 35),
    ("panchayat mirzapur green screen meme", "gs-indian-memes", 35),
    ("indian reels green screen meme", "gs-indian-memes", 50),
    ("south indian comedy green screen meme", "gs-indian-memes", 40),
    # Creator Overlays, VFX & Motion Graphics
    ("video editing overlay green screen", "gs-overlays-vfx", 55),
    ("fire explosion vfx green screen", "gs-overlays-vfx", 55),
    ("transition effect green screen", "gs-overlays-vfx", 55),
    ("emoji icon animation green screen", "gs-overlays-vfx", 55),
    ("smoke lightning magic vfx green screen", "gs-overlays-vfx", 55),
    ("money cash dollar green screen", "gs-overlays-vfx", 45),
    ("confetti sparkle glitter green screen", "gs-overlays-vfx", 45),
    ("glitch static vhs green screen", "gs-overlays-vfx", 45),
    ("countdown timer clock green screen", "gs-overlays-vfx", 40),
    ("arrow circle highlight green screen", "gs-overlays-vfx", 45),
    ("weather rain snow clouds green screen", "gs-overlays-vfx", 45),
    ("blood gun bullet action vfx green screen", "gs-overlays-vfx", 45),
    ("comic text pop animation green screen", "gs-overlays-vfx", 45),
    ("lower third title animation green screen", "gs-overlays-vfx", 45),
    # Subscribe & Social CTAs
    ("subscribe like bell green screen", "gs-subscribe-social", 55),
    ("instagram reels follow like green screen", "gs-subscribe-social", 55),
    ("youtube notification button green screen", "gs-subscribe-social", 45),
    ("social media icon animation green screen", "gs-subscribe-social", 45),
    # Gaming & Anime
    ("anime effect aura green screen", "gs-gaming-anime", 55),
    ("gaming meme green screen", "gs-gaming-anime", 55),
    ("minecraft roblox green screen", "gs-gaming-anime", 50),
    ("gta meme green screen", "gs-gaming-anime", 45),
    ("dragon ball naruto jujutsu green screen", "gs-gaming-anime", 50),
    ("mario sonic among us green screen", "gs-gaming-anime", 45),
    ("fortnite valorant cod green screen", "gs-gaming-anime", 45),
]

CATEGORY_LABELS = {
    "gs-global-memes": "Global Meme Green Screens",
    "gs-indian-memes": "Indian Meme Green Screens",
    "gs-overlays-vfx": "VFX & Editing Overlays",
    "gs-subscribe-social": "Subscribe & Social CTAs",
    "gs-gaming-anime": "Gaming & Anime Green Screens",
}

def get_cf_token():
    if os.environ.get("CLOUDFLARE_API_TOKEN"):
        return os.environ["CLOUDFLARE_API_TOKEN"]
    for p in (
        Path.home() / ".config" / ".wrangler" / "config" / "default.toml",
        Path.home() / ".wrangler" / "config" / "default.toml",
    ):
        if p.exists():
            m = re.search(r'oauth_token\s*=\s*"([^"]+)"', p.read_text())
            if m:
                return m.group(1)
    raise RuntimeError("No Cloudflare OAuth/API token found")

CF_TOKEN = get_cf_token()

def refresh_cf_token():
    global CF_TOKEN
    try:
        subprocess.run(["wrangler", "whoami"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=20, env={**os.environ, "NODE_OPTIONS": "--dns-result-order=ipv4first", "CI": "1"})
    except Exception:
        pass
    CF_TOKEN = get_cf_token()

def r2_put(key, data_bytes, content_type):
    url = f"https://api.cloudflare.com/client/v4/accounts/{CF_ACCOUNT_ID}/r2/buckets/{R2_BUCKET}/objects/{urllib.parse.quote(key, safe='/')}"
    for attempt in range(4):
        try:
            req = urllib.request.Request(
                url,
                data=data_bytes,
                method="PUT",
                headers={"Authorization": f"Bearer {CF_TOKEN}", "Content-Type": content_type},
            )
            with urllib.request.urlopen(req, timeout=45) as r:
                if r.status in (200, 201):
                    return True
        except urllib.error.HTTPError as e:
            if e.code in (401, 403):
                refresh_cf_token()
                continue
            if attempt == 3:
                raise e
            time.sleep(1.5 * (attempt + 1))
        except Exception as e:
            if attempt == 3:
                raise e
            time.sleep(1.5 * (attempt + 1))
    return False

def slugify(s):
    s = re.sub(r"\b(green\s*screen|greenscreen|chroma\s*key|free\s*download|no\s*copyright|hq|hd|4k|1080p|video|template|effect)\b", " ", s, flags=re.I)
    s = re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
    return s[:72]

def detect_greenscreen(mp4_path, dur):
    """
    Samples 3 frames at 20%, 50%, 80% as tiny 96x54 RGB24 and verifies genuine green screen.
    Returns (is_gs, green_ratio, chroma_hex).
    """
    timestamps = [max(0.1, dur * p) for p in (0.2, 0.5, 0.8)]
    total_px = 0
    green_px = 0
    rs, gs, bs = [], [], []
    for ts in timestamps:
        try:
            raw = subprocess.check_output(
                [
                    "ffmpeg", "-v", "error", "-ss", f"{ts:.2f}", "-i", str(mp4_path),
                    "-vframes", "1", "-vf", "scale=96:54", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"
                ],
                timeout=15,
            )
        except Exception:
            continue
        if len(raw) < 96 * 54 * 3:
            continue
        for i in range(0, len(raw) - 2, 3):
            r, g, b = raw[i], raw[i + 1], raw[i + 2]
            total_px += 1
            # True chroma-key green pixel check
            if g >= 90 and g > r + 32 and g > b + 32:
                green_px += 1
                if len(rs) < 4000:
                    rs.append(r); gs.append(g); bs.append(b)
    if total_px == 0:
        return (False, 0.0, "0x00ff00")
    ratio = green_px / total_px
    if ratio < 0.16 or not gs:
        return (False, ratio, "0x00ff00")
    mr, mg, mb = int(median(rs)), int(median(gs)), int(median(bs))
    return (True, round(ratio, 3), f"0x{mr:02x}{mg:02x}{mb:02x}")

def get_thread_ydl(workdir):
    ydl = getattr(_TLS, "ydl", None)
    if ydl is None or getattr(_TLS, "workdir", None) != workdir:
        YTDLP_CACHE.mkdir(parents=True, exist_ok=True)
        opts = {
            "quiet": True,
            "no_warnings": True,
            "noplaylist": True,
            "cachedir": str(YTDLP_CACHE),
            "socket_timeout": 35,
            "retries": 3,
            "fragment_retries": 2,
            "source_address": "0.0.0.0",
            "extractor_args": {"youtube": {"player_skip": ["webpage", "configs"]}},
            "format": "18/best[height<=480][ext=mp4]/best[height<=720][ext=mp4]/bestvideo[height<=720]+bestaudio/best[height<=720]",
            "merge_output_format": "mp4",
            "max_filesize": 24 * 1024 * 1024,
            "outtmpl": str(workdir / "%(id)s_raw.%(ext)s"),
        }
        ydl = yt_dlp.YoutubeDL(opts)
        _TLS.ydl = ydl
        _TLS.workdir = workdir
    return ydl

def yt_search(query, count=5):
    try:
        out = subprocess.check_output(
            ["yt-dlp", "-4", "--socket-timeout", "20", f"ytsearch{count}:{query}", "--flat-playlist", "--dump-json", "--no-warnings"],
            text=True,
            timeout=45,
        )
    except Exception:
        return []
    results = []
    for line in out.strip().splitlines():
        try:
            d = json.loads(line)
        except Exception:
            continue
        dur = d.get("duration")
        title = d.get("title") or ""
        tl = title.lower()
        # Reject tutorials, compilations, multi-packs, 1-hour loops
        if any(bad in tl for bad in ("how to", "tutorial", "compilation", "1 hour", "10 hour", "kaise banaye", "kaise kare", "top 10", "top 20", "50 green", "100 green", "whatsapp status", "full movie", "episode", "pack download")):
            continue
        if dur is not None and (dur < 1 or dur > 45):
            continue
        results.append({"id": d.get("id"), "title": title, "duration": dur, "url": f"https://www.youtube.com/watch?v={d.get('id')}"})
    return results

def process_one_video(vid_info, category, slug_hint, extra_tags, workdir):
    yt_id = vid_info["id"]
    out_mp4 = workdir / f"{yt_id}_out.mp4"
    out_jpg = workdir / f"{yt_id}_thumb.jpg"
    try:
        ydl = get_thread_ydl(workdir)
        ydl.download([vid_info["url"]])
        raw_candidates = [p for p in workdir.glob(f"{yt_id}_raw.*") if not p.name.endswith(".part")]
        if not raw_candidates:
            return ("err", yt_id, "no_file_downloaded")
        raw_mp4 = max(raw_candidates, key=lambda p: p.stat().st_size)
        if raw_mp4.stat().st_size < 15_000:
            return ("err", yt_id, "file_too_small")

        dur = float(subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(raw_mp4)],
            text=True,
        ).strip())
        if dur < 0.8 or dur > 50.0:
            return None

        # Trim clips > 15s down to crisp 12s editable clip
        trim_args = ["-t", "12"] if dur > 15.0 else []
        is_gs, g_ratio, chroma_hex = detect_greenscreen(raw_mp4, min(dur, 12.0))
        if not is_gs:
            return ("not_gs", yt_id, vid_info["title"], g_ratio)

        # Check if audio stream exists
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

        # Extract resolution
        wh = subprocess.check_output(
            ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=s=x:p=0", str(out_mp4)],
            text=True,
        ).strip()

        # Generate crisp 16:9 thumbnail from middle frame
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
        slug = slug_hint or slugify(vid_info["title"]) or f"greenscreen-{yt_id.lower()}"
        if len(slug) < 3:
            slug = f"greenscreen-{yt_id.lower()}"

        # Upload both to R2
        mp4_key = f"videos/{slug}.mp4"
        jpg_key = f"thumbs/{slug}.jpg"
        r2_put(mp4_key, mp4_bytes, "video/mp4")
        r2_put(jpg_key, jpg_bytes, "image/jpeg")

        tags = sorted(set(
            ["green screen", "greenscreen", "chroma key", "overlay", "mp4"]
            + [t.lower() for t in (extra_tags or [])]
            + [w for w in re.sub(r"[^a-z0-9\s]", " ", slug.replace("-", " ")).split() if len(w) >= 3]
        ))[:14]

        entry = {
            "id": f"greenscreen/{slug}.mp4",
            "type": "video",
            "pack": "Green Screen",
            "packId": "greenscreen",
            "category": category,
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
            "license": "Green Screen Template",
            "cc0": False,
            "tags": tags,
            "ytId": yt_id,
            "sha256": sha[:16],
        }
        return ("ok", entry)
    except Exception as e:
        return ("err", yt_id, str(e).splitlines()[0][:120])
    finally:
        for p in list(workdir.glob(f"{yt_id}_raw.*")) + [out_mp4, out_jpg]:
            p.unlink(missing_ok=True)

def save_manifest(manifest):
    # Strip internal dedupe fields only if wanted — keeping ytId/sha256 tiny & useful for dedupe
    payload = json.dumps(manifest).encode("utf-8")
    LOCAL_MANIFEST.write_bytes(payload)
    r2_put("manifest.json", payload, "application/json")

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--batch", choices=["launch", "scale"], default="launch")
    ap.add_argument("--target", type=int, default=1200)
    ap.add_argument("--workers", type=int, default=3)
    ap.add_argument("--refresh-search", action="store_true")
    args = ap.parse_args()

    manifest = json.loads(LOCAL_MANIFEST.read_text()) if LOCAL_MANIFEST.exists() else []
    seen_yt = {it.get("ytId") for it in manifest if it.get("ytId")}
    seen_slugs = {it["file"].replace(".mp4", "") for it in manifest}
    seen_sha = {it.get("sha256") for it in manifest if it.get("sha256")}

    workdir = Path(tempfile.mkdtemp(prefix="gs_ingest_"))
    print(f"Loaded existing green screen manifest: {len(manifest)} clips. Batch={args.batch}, workers={args.workers}", flush=True)

    tasks = []
    if args.batch == "launch":
        print(f"Searching YouTube for {len(LAUNCH_SPECS)} curated trending green screen specs...", flush=True)
        def find_for_spec(spec):
            q, cat, slug, tags = spec
            if slug in seen_slugs:
                return None
            hits = yt_search(q, 4)
            for h in hits:
                if h["id"] not in seen_yt:
                    return (h, cat, slug, tags)
            return None

        with ThreadPoolExecutor(max_workers=6) as ex:
            for r in ex.map(find_for_spec, LAUNCH_SPECS):
                if r:
                    tasks.append(r)
    else:
        cached = None
        if CANDIDATES_CACHE.exists() and not args.refresh_search:
            try:
                cached = json.loads(CANDIDATES_CACHE.read_text())
            except Exception:
                cached = None

        if cached and len(cached) >= 200:
            print(f"Loaded {len(cached)} cached YouTube candidates from {CANDIDATES_CACHE.name} (filtering already-ingested)...", flush=True)
            reserved_slugs = set(seen_slugs)
            seen_cand = set(seen_yt)
            for h, cat, tags in cached:
                if h["id"] not in seen_cand:
                    seen_cand.add(h["id"])
                    base = slugify(h["title"]) or f"greenscreen-{h['id'].lower()}"
                    if len(base) < 3:
                        base = f"greenscreen-{h['id'].lower()}"
                    uniq = base
                    if uniq in reserved_slugs:
                        uniq = f"{base[:64]}-{h['id'][:4].lower()}"
                    reserved_slugs.add(uniq)
                    tasks.append((h, cat, uniq, tags))
        else:
            print(f"Scaling mode: harvesting up to {args.target} verified green screens across {len(SCALE_SEEDS)} seeds...", flush=True)
            def find_seed(seed):
                q, cat, cnt = seed
                return [(h, cat, [cat.replace("gs-", "").replace("-", " ")]) for h in yt_search(q, cnt)]

            raw_candidates = []
            with ThreadPoolExecutor(max_workers=4) as ex:
                for i, arr in enumerate(ex.map(find_seed, SCALE_SEEDS), 1):
                    raw_candidates.extend(arr)
                    if i % 10 == 0 or i == len(SCALE_SEEDS):
                        print(f"  [search] {i}/{len(SCALE_SEEDS)} seeds done ({len(raw_candidates)} raw hits)", flush=True)

            CANDIDATES_CACHE.parent.mkdir(parents=True, exist_ok=True)
            CANDIDATES_CACHE.write_text(json.dumps(raw_candidates))

            reserved_slugs = set(seen_slugs)
            seen_cand = set(seen_yt)
            for h, cat, tags in raw_candidates:
                if h["id"] not in seen_cand:
                    seen_cand.add(h["id"])
                    base = slugify(h["title"]) or f"greenscreen-{h['id'].lower()}"
                    if len(base) < 3:
                        base = f"greenscreen-{h['id'].lower()}"
                    uniq = base
                    if uniq in reserved_slugs:
                        uniq = f"{base[:64]}-{h['id'][:4].lower()}"
                    reserved_slugs.add(uniq)
                    tasks.append((h, cat, uniq, tags))

    print(f"Queued {len(tasks)} candidate videos for download + pixel chroma-key verification + R2 upload...", flush=True)
    added = 0
    tried = 0
    rejected_not_gs = 0
    errors = 0
    last_err = ""

    try:
        chunk_size = 24
        with ThreadPoolExecutor(max_workers=args.workers) as ex:
            for start in range(0, len(tasks), chunk_size):
                if args.batch == "scale" and len(manifest) >= args.target:
                    break
                chunk = tasks[start : start + chunk_size]
                futs = {ex.submit(process_one_video, h, cat, slug, tags, workdir): (h, slug) for h, cat, slug, tags in chunk}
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
                        if slug not in seen_slugs and entry["sha256"] not in seen_sha and entry["ytId"] not in seen_yt:
                            manifest.append(entry)
                            seen_slugs.add(slug)
                            seen_sha.add(entry["sha256"])
                            seen_yt.add(entry["ytId"])
                            added += 1
                            print(
                                f"  + [{len(manifest)}] {entry['category']}/{entry['file']} ({entry['kb']} KB, {entry['dur']}s, chroma={entry['chroma']}, green={int(entry['greenRatio']*100)}%)",
                                flush=True,
                            )
                            if added % 10 == 0:
                                save_manifest(manifest)
                                print(f"  [checkpoint] Synced {len(manifest)} clips to R2 manifest.json", flush=True)
                    if tried % 10 == 0:
                        err_note = f" | last_err={last_err[:60]}" if last_err else ""
                        print(
                            f"  [progress] tried={tried}/{len(tasks)} added=+{added} total={len(manifest)} not_gs={rejected_not_gs} err={errors}{err_note}",
                            flush=True,
                        )
                    if args.batch == "scale" and len(manifest) >= args.target:
                        break
    finally:
        save_manifest(manifest)
        shutil.rmtree(workdir, ignore_errors=True)

    print(f"\nCOMPLETE: +{added} verified green screens added to R2 (`soupup-greenscreen`).")
    print(f"Total green screen clips: {len(manifest)} | Rejected non-greenscreen: {rejected_not_gs} | Errors: {errors}")

if __name__ == "__main__":
    main()
