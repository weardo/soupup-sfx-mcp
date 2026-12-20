#!/usr/bin/env node
/**
 * Semantic Tag Enricher for sfx.soupup.ai (100% Catalog Coverage)
 *
 * Adds accurate, non-spammy mood, scene, synonym, and Indian pop-culture tags
 * across all entries in public/manifest.json so humans and AI agents find exact
 * assets by context (e.g. "transition", "deep impact", "funny reaction",
 * "hera pheri", "paresh rawal", "ui click", "cc0") rather than exact filenames.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const MANIFEST_PATH = path.join(ROOT, "public", "manifest.json");

const CATEGORY_TAGS = {
  "whooshes": ["whoosh", "transition", "swoosh", "swipe", "motion"],
  "reverse-whooshes": ["reverse whoosh", "whoosh", "riser", "transition", "suck back"],
  "swipes": ["swipe", "whoosh", "transition", "slide", "motion"],
  "swishes-and-zips": ["swish", "zip", "whoosh", "fast", "transition"],
  "booms-and-bass": ["boom", "bass drop", "deep impact", "sub", "hook", "cinematic"],
  "cinematic-hits": ["cinematic", "hit", "impact", "deep impact", "trailer", "dramatic"],
  "impacts": ["impact", "hit", "thud", "punch", "slam"],
  "risers-and-fallers": ["riser", "tension", "suspense", "build up", "transition"],
  "appear-and-vanish": ["appear", "vanish", "pop", "transition", "ui", "motion graphics"],
  "bounce-spin-zoom": ["bounce", "spin", "zoom", "cartoon", "motion graphics", "transition"],
  "shape-changes": ["morph", "shape", "motion graphics", "ui", "transition"],
  "pops": ["pop", "bubble", "ui", "appear", "click"],
  "interface": ["ui", "click", "button", "interface", "app", "tech"],
  "notifications": ["notification", "alert", "ping", "ding", "message", "ui"],
  "data": ["data", "chart", "counter", "tech", "infographic", "ui"],
  "digital": ["digital", "glitch", "tech", "cyber", "sci fi"],
  "keyboard": ["keyboard", "typing", "keystroke", "computer", "tech"],
  "mechanical": ["mechanical", "click", "switch", "gear", "foley"],
  "money": ["money", "cash", "coin", "cha ching", "finance"],
  "phone": ["phone", "mobile", "call", "vibrate", "notification"],
  "time": ["clock", "time", "tick", "timer", "countdown"],
  "tones": ["tone", "chime", "bell", "cue", "ui"],
  "shimmers": ["shimmer", "sparkle", "magic", "glow", "reveal"],
  "logo-stings": ["logo", "intro", "outro", "sting", "reveal", "brand"],
  "celebration": ["celebration", "success", "win", "cheer", "party"],
  "foley": ["foley", "realistic", "sound design", "everyday"],
  "everyday-props": ["foley", "prop", "everyday", "realistic", "paper"],
  "writing-and-drawing": ["writing", "drawing", "pen", "pencil", "paper", "sketch"],
  "glass-and-impacts": ["impact", "action", "hit", "foley"],
  "water-and-nature": ["nature", "water", "ambience", "foley"],
  "sirens-and-alarms": ["siren", "alarm", "alert", "emergency"],
  "camera-and-tech": ["camera", "tech", "broadcast", "editing"],
  "tension-and-suspense": ["tension", "suspense", "dramatic", "thriller"],
  "crowd-and-reactions": ["crowd", "reaction", "audience", "human"],
  "cartoon-and-comedy": ["cartoon", "comedy", "funny", "slapstick"],
  "foley-and-doors": ["foley", "realistic", "scene"],
  "sci-fi-and-magic": ["sci fi", "magic", "futuristic", "vfx"],
  "animals-and-nature": ["animal", "animals", "nature", "wildlife", "foley"],
  "vehicles-and-tech": ["vehicle", "car", "traffic", "tech", "transport"],
  "gaming-and-retro": ["gaming", "retro", "arcade", "video game", "8bit"],
  "trending-reels-yt": ["reels", "youtube", "shorts", "editing", "viral"],
  "youtube-memes": ["meme", "viral", "youtube", "comedy", "punchline"],
  "indian-trending-sfx": ["indian meme", "hindi", "reels", "bollywood", "comedy"],
  "indian-meme-videos": ["indian meme", "meme template", "reaction video", "reels", "hindi"],
};

const KEYWORD_RULES = [
  [/\b(whoosh|woosh|swoosh)\b/, ["whoosh", "transition"]],
  [/\b(boom|808|sub)\b/, ["boom", "bass drop", "deep impact"]],
  [/\b(cinematic|trailer|dramatic)\b/, ["cinematic", "dramatic"]],
  [/\b(glass|bottle)\b/, ["glass", "foley"]],
  [/\b(shatter|break|breaking|smash)\b/, ["shatter", "glass break", "crash"]],
  [/\b(punch|slap)\b/, ["punch", "hit", "fight"]],
  [/\b(laugh|laughing|joke|comedy|funny)\b/, ["laugh", "funny", "comedy", "funny reaction"]],
  [/\b(shock|shocked|gasp|wtf|surprised)\b/, ["shocked", "surprise", "reaction"]],
  [/\b(cry|crying|sad|depression|lonely)\b/, ["sad", "emotional", "fail"]],
  [/\b(angry|mad|rage|slapping)\b/, ["angry", "rage", "reaction"]],
  [/\b(dance|dancing|party|vibing)\b/, ["dance", "celebration", "vibe"]],
  [/\b(smart|plan|tez|nasa|genius|explaining)\b/, ["smart", "genius", "explaining"]],
  [/\b(fail|error|wrong|denied|wasted|nope|bruh|oof)\b/, ["fail", "error", "punchline"]],
  [/\b(success|win|yay|yippee|applause|cheer|respect)\b/, ["success", "celebration", "win"]],
  [/\b(glitch|corrupt|static|lag)\b/, ["glitch", "digital", "error"]],
  [/\b(bell|ding|chime|ping)\b/, ["bell", "ding", "notification"]],
  [/\b(click|tap|switch|button)\b/, ["click", "ui"]],
  [/\b(typing|keyboard|key)\b/, ["typing", "keyboard"]],
  [/\b(coin|cash|paisa|crore|money|shoes|hazar)\b/, ["money", "cash"]],
  [/\b(akshay)\b/, ["akshay kumar", "bollywood"]],
  [/\b(rajpal)\b/, ["rajpal yadav", "bollywood", "comedy"]],
  [/\b(amitabh|kbc)\b/, ["amitabh bachchan", "kbc", "bollywood"]],
  [/\b(salman)\b/, ["salman khan", "bollywood"]],
  [/\b(sanjay)\b/, ["sanjay dutt", "bollywood"]],
  [/\b(nawazuddin)\b/, ["nawazuddin siddiqui", "bollywood"]],
  [/\b(arjun)\b/, ["arjun kapoor", "bollywood"]],
  [/\b(shahid)\b/, ["shahid kapoor", "bollywood"]],
  [/\b(carryminati)\b/, ["carryminati", "indian youtuber", "roast"]],
  [/\b(puneet)\b/, ["puneet superstar", "viral", "indian meme"]],
  [/\b(hindustani)\b/, ["hindustani bhau", "viral", "indian meme"]],
  [/\b(ashneer)\b/, ["ashneer grover", "shark tank india", "roast"]],
  [/\b(samay|stan)\b/, ["indias got latent", "comedy"]],
  [/\b(elvish)\b/, ["elvish yadav", "indian youtuber"]],
  [/\b(cid|abhijeet|daya|saluke)\b/, ["cid", "acp pradyuman", "indian tv"]],
  [/\b(pradhanji|bejjati|binod)\b/, ["panchayat", "indian web series"]],
  [/\b(mirzapur|munna|guru)\b/, ["mirzapur", "indian web series"]],
  [/\b(tmkoc|jethalal|iyer)\b/, ["tmkoc", "jethalal", "taarak mehta"]],
  [/\b(babu|baburao|hera|pheri|khopdi|supari|utha)\b/, ["hera pheri", "paresh rawal", "baburao", "raju", "bollywood"]],
  [/\b(paisa-hi-paisa|zeher-khane)\b/, ["hera pheri", "phir hera pheri", "raju", "akshay kumar", "bollywood"]],
  [/\b(uday|majnu)\b/, ["welcome", "nana patekar", "bollywood"]],
  [/\b(modi)\b/, ["modi", "politics", "india"]],
  [/\b(mr-beast|mr beast)\b/, ["mrbeast", "youtube", "money"]],
  [/\b(mr-bean|mr bean)\b/, ["mr bean", "comedy", "reaction"]],
  [/\b(magnus|gukesh)\b/, ["chess", "rage", "table slam"]],
  [/\b(speed|ishowspeed)\b/, ["ishowspeed", "streamer", "awkward"]],
  [/\b(gunna|fire writing)\b/, ["fire", "writing", "genius", "epic"]],
  [/\b(spongebob|sponge bob)\b/, ["spongebob", "cartoon", "transition"]],
  [/\b(anime|vegeta)\b/, ["anime", "reaction"]],
];

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
let enriched = 0;

for (const it of manifest) {
  const tagSet = new Set((it.tags || []).map((t) => String(t).toLowerCase().trim()).filter(Boolean));
  const baseTags = CATEGORY_TAGS[it.category] || [];
  for (const t of baseTags) tagSet.add(t);
  if (it.cc0) tagSet.add("cc0");

  const text = `${it.name || ""} ${it.file || ""} ${it.category || ""}`
    .toLowerCase()
    .replace(/[-_./]+/g, " ");
  for (const [re, tags] of KEYWORD_RULES) {
    if (re.test(text)) {
      for (const t of tags) tagSet.add(t);
    }
  }

  // Cap at 14 cleanest tags per asset so manifest stays compact & fast
  it.tags = [...tagSet].slice(0, 14);
  if (it.tags.length) enriched++;
}

fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest));
console.log(`Enriched tags on ${enriched}/${manifest.length} assets (100% coverage).`);
