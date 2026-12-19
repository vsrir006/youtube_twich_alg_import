// Turn liked-video titles into "topic + format" interest signals.
//
// "INSANE Elden Ring Speedrun (Any%)"  -> format: speedrun, topic phrases: "elden ring", ...
// "Helldivers 2 weapon breakdown"      -> format: breakdown, topic phrases: "helldivers 2 weapon",
//                                          "helldivers 2", "helldivers", "weapon", ...
//
// We don't try to guess which words are the game. Every 1-6 word phrase is a
// candidate, the server checks the most common ones against real Twitch category
// names, and for each video the LONGEST phrase that is a real category wins
// ("helldivers 2" beats "helldivers"; "weapon" never matches, so it drops out).
// Phrases that repeat across likes but aren't categories ("kyber") learn the category
// of the likes they appear in, and franchise aliases ("andor", "spider man") feed
// broader umbrella interests. Pure functions only: safe in the browser and in tests.

import { containsPhrase, franchisesInText, franchisesOfCategory } from "./franchises";

export const FORMATS = [
  "speedrun",
  "tierlist",
  "breakdown",
  "guide",
  "review",
  "challenge",
  "ranked",
  "build",
  "playthrough",
  "lore",
  "modded",
  "reaction",
  "highlights",
] as const;
export type Format = (typeof FORMATS)[number];

// Order matters: earlier patterns claim their words first ("ranked every" is a tier list).
const FORMAT_PATTERNS: [Format, RegExp][] = [
  ["speedrun", /\bspeed ?runs?\b|\bspeedrunn(?:er|ing)\b|\bany ?%|\bworld records?\b|\bwr\b/g],
  ["tierlist", /\btier ?lists?\b|\branking every\b|\branked every\b/g],
  ["breakdown", /\bbreakdowns?\b|\banalysis\b|\bexplained\b|\bdeep dive\b/g],
  ["guide", /\bguides?\b|\bhow to\b|\btutorials?\b|\btips(?: and tricks)?\b|\bbeginners?\b/g],
  ["review", /\breviews?\b|\bworth it\b/g],
  ["challenge", /\bchallenges?\b|\bno ?hits?\b|\bhitless\b|\bpermadeath\b|\bhardcore\b|\bsl1\b/g],
  ["ranked", /\branked\b|\bcompetitive\b|\bto (?:diamond|master|grandmaster|champion|radiant|immortal)\b/g],
  ["build", /\bbuilds?\b|\bloadouts?\b/g],
  ["playthrough", /\bplaythrough\b|\bwalkthrough\b|\blet'?s play\b|\blongplay\b|\bgameplay\b|\bblind\b/g],
  ["lore", /\blore\b/g],
  ["modded", /\bmod(?:s|ded)?\b/g],
  ["reaction", /\breacts?\b|\breactions?\b|\breacting\b/g],
  ["highlights", /\bhighlights?\b|\bbest moments\b|\bfunny moments\b|\bmontage\b/g],
];

// Words that break a topic phrase: hype, filler, pronouns, question words, episode markers.
const BREAK_WORDS = new Set(
  (
    "insane crazy best worst ultimate new epic amazing incredible unbelievable impossible finally actually " +
    "literally really very most top every everything ever only just easy hard broken op overpowered secret " +
    "hidden perfect official full complete part episode ep pt vs versus shorts short live stream streams vod " +
    "i im i'm my me you your we our they how why what when who where is are was were be been it its it's " +
    "did does do can can't will won't this that these those got get getting made make makes so but not no yes " +
    "one first last still again now today day days hours hour minutes minute times time ways way thing things"
  ).split(" "),
);

// Allowed inside a phrase ("the legend of zelda") but never at its start or end.
const INNER_WORDS = new Set("the of and a an in to for with on at from by".split(" "));

// Single words too generic to be a topic on their own.
const GENERIC_WORDS = new Set(
  "game games gaming video videos channel play player players playing win wins lose fight fights boss bosses weapon weapons update patch season".split(
    " ",
  ),
);

export const MAX_PHRASE_WORDS = 6;

/** Lowercase, strip accents and punctuation (but keep spaces), collapse spaces. */
export function normalizePhrase(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Formats mentioned in a title, in FORMATS order, deduplicated. */
export function detectFormats(title: string): Format[] {
  const t = title.toLowerCase();
  return FORMATS.filter((f) => {
    const re = FORMAT_PATTERNS.find(([name]) => name === f)![1];
    re.lastIndex = 0;
    return re.test(t);
  });
}

/** Split a title into phrase segments, cutting at format words, hype words and separators. */
export function topicSegments(title: string): string[] {
  let t = title.toLowerCase();
  t = t.replace(/#\w+/g, " | "); // hashtags (#shorts, #eldenring is caught by tags instead)
  for (const [, re] of FORMAT_PATTERNS) t = t.replace(re, " | ");
  t = t.replace(/[()[\]{}|/\\!?–—•~"]+|\s-\s/g, " | ");

  const segments: string[] = [];
  for (const raw of t.split("|")) {
    let current: string[] = [];
    for (const word of normalizePhrase(raw).split(" ")) {
      if (!word) continue;
      if (BREAK_WORDS.has(word)) {
        if (current.length) segments.push(current.join(" "));
        current = [];
      } else {
        current.push(word);
      }
    }
    if (current.length) segments.push(current.join(" "));
  }
  return segments;
}

function isUsefulPhrase(words: string[]): boolean {
  if (INNER_WORDS.has(words[0]) || INNER_WORDS.has(words[words.length - 1])) return false;
  if (words.every((w) => /^\d+$/.test(w) || INNER_WORDS.has(w))) return false;
  if (words.length === 1) {
    const w = words[0];
    return w.length >= 4 && !GENERIC_WORDS.has(w) && !/^\d+$/.test(w);
  }
  return true;
}

/** Every useful 1..MAX_PHRASE_WORDS word phrase inside the given segments. */
export function candidatePhrases(segments: string[]): string[] {
  const out = new Set<string>();
  for (const seg of segments) {
    const words = seg.split(" ").filter(Boolean);
    for (let i = 0; i < words.length; i++) {
      for (let len = 1; len <= MAX_PHRASE_WORDS && i + len <= words.length; len++) {
        const span = words.slice(i, i + len);
        if (isUsefulPhrase(span)) out.add(span.join(" "));
      }
    }
  }
  return [...out];
}

const ROMAN: Record<string, string> = { ii: "2", iii: "3", iv: "4", v: "5", vi: "6", vii: "7", viii: "8", ix: "9", x: "10", xi: "11", xii: "12", xiii: "13", xiv: "14", xv: "15", xvi: "16" };

/** Normalized form for comparing phrases with category names: "STAR WARS Battlefront II" -> "star wars battlefront 2". */
export function categoryKey(name: string): string {
  return normalizePhrase(name.replace(/&/g, " and "))
    .split(" ")
    .map((w) => ROMAN[w] ?? w)
    .join(" ");
}

export interface Category {
  id: string;
  name: string;
  boxArtUrl: string;
  /** Set by the server: the phrase equals the whole category name (vs. appearing inside it). */
  exact?: boolean;
}

/**
 * Pick the category a phrase refers to from Twitch's search results.
 * Exact name first; otherwise the shortest category whose name contains the phrase
 * as whole words ("battlefront 2" -> "STAR WARS Battlefront II"). Single words must be
 * at least 5 letters to match inside a longer name, so "ring" can't grab "Ring Fit Adventure".
 */
export function matchCategory(phrase: string, results: Category[]): Category | null {
  const key = categoryKey(phrase);
  if (!key) return null;
  const exact = results.find((c) => categoryKey(c.name) === key);
  if (exact) return { ...exact, exact: true };
  if (!key.includes(" ") && key.length < 5) return null;
  const partial = results
    .filter((c) => containsPhrase(categoryKey(c.name), key))
    .sort((a, b) => a.name.length - b.name.length)[0];
  return partial ? { ...partial, exact: false } : null;
}

export interface LikedVideo {
  id: string;
  title: string;
  tags?: string[];
  durationSec?: number;
}

export interface VideoSignal {
  phrases: string[];
  formats: Format[];
  weight: number;
  /** Phrases the NLP pass saw as noun chunks; they rank higher. */
  boosted: Set<string>;
  /** Franchises named in the title or tags. */
  franchises: string[];
}

export const SHORT_MAX_SECONDS = 60;

export function isShort(v: LikedVideo): boolean {
  if (/#shorts?\b/i.test(v.title)) return true;
  return v.durationSec !== undefined && v.durationSec > 0 && v.durationSec <= SHORT_MAX_SECONDS;
}

/**
 * One signal per liked video. Likes arrive newest first, so earlier videos
 * weigh more (the 50th most recent like counts half as much as the newest).
 */
export function videoSignals(
  videos: LikedVideo[],
  opts: { skipShorts?: boolean; nounChunks?: (title: string) => string[] } = {},
): VideoSignal[] {
  const { skipShorts = true, nounChunks } = opts;
  const kept = skipShorts ? videos.filter((v) => !isShort(v)) : videos;
  return kept.map((v, index) => {
    const segments = topicSegments(v.title);
    // Tags are whole phrases already; creators often put the game name there.
    for (const tag of (v.tags ?? []).slice(0, 15)) {
      const seg = topicSegments(tag);
      segments.push(...seg);
    }
    const phrases = candidatePhrases(segments);
    // Noun chunks from the NLP pass, cleaned the same way ("Insane Elden Ring Speedrun" -> "elden ring").
    const boosted = new Set<string>();
    for (const chunk of nounChunks?.(v.title) ?? []) {
      for (const seg of topicSegments(chunk)) if (phrases.includes(seg)) boosted.add(seg);
    }
    return {
      phrases,
      formats: detectFormats(`${v.title} ${(v.tags ?? []).join(" ")}`),
      weight: 1 / (1 + index / 50),
      boosted,
      franchises: franchisesInText(normalizePhrase(`${v.title} ${(v.tags ?? []).join(" ")}`)),
    };
  });
}

/** The phrases worth checking against Twitch, best first (longer phrases get a small boost). */
export function topPhrases(signals: VideoSignal[], limit = 40): string[] {
  const score = new Map<string, number>();
  for (const s of signals) {
    for (const p of s.phrases) {
      const words = p.split(" ").length;
      const nounBoost = s.boosted.has(p) ? 1.5 : 1;
      score.set(p, (score.get(p) ?? 0) + s.weight * (1 + 0.25 * (words - 1)) * nounBoost);
    }
  }
  return [...score.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([p]) => p);
}

export interface CategoryInterest {
  category: Category;
  weight: number;
  /** Most common format for this category, if any. */
  format?: Format;
}

const wordCount = (p: string) => p.split(" ").length;

function better(a: { phrase: string; category: Category } | undefined, phrase: string, category: Category) {
  if (!a) return true;
  const d = wordCount(phrase) - wordCount(a.phrase);
  return d > 0 || (d === 0 && category.exact === true && a.category.exact !== true);
}

/**
 * The category each video is about (or undefined):
 * 1. the longest of its phrases that resolved to a category (exact names win ties);
 * 2. otherwise a phrase it shares with other likes that DID resolve: if "kyber" shows up
 *    in two or more likes and most of those are Battlefront 2, "kyber" means Battlefront 2.
 */
export function attributeVideos(
  signals: VideoSignal[],
  resolved: Record<string, Category | null>,
): (Category | undefined)[] {
  const direct = signals.map((s) => {
    let best: { phrase: string; category: Category } | undefined;
    for (const p of s.phrases) {
      const cat = resolved[p];
      if (cat && better(best, p, cat)) best = { phrase: p, category: cat };
    }
    return best;
  });

  // Learn what unresolved phrases mean from the likes they appear in.
  const seen = new Map<string, Map<string, { category: Category; count: number }>>();
  const mentions = new Map<string, number>();
  signals.forEach((s, i) => {
    for (const p of s.phrases) {
      if (resolved[p]) continue;
      mentions.set(p, (mentions.get(p) ?? 0) + 1);
      const cat = direct[i]?.category;
      if (!cat) continue;
      const byCat = seen.get(p) ?? new Map();
      const entry = byCat.get(cat.id) ?? { category: cat, count: 0 };
      entry.count++;
      byCat.set(cat.id, entry);
      seen.set(p, byCat);
    }
  });
  const learned = new Map<string, Category>();
  for (const [p, byCat] of seen) {
    const top = [...byCat.values()].sort((a, b) => b.count - a.count)[0];
    const total = mentions.get(p) ?? 0;
    if (top.count >= 2 && top.count / total >= 0.6) learned.set(p, top.category);
  }

  return signals.map((s, i) => {
    if (direct[i]) return direct[i]!.category;
    let best: { phrase: string; category: Category } | undefined;
    for (const p of s.phrases) {
      const cat = learned.get(p);
      if (cat && better(best, p, cat)) best = { phrase: p, category: cat };
    }
    return best?.category;
  });
}

function topFormat(formats: Map<Format, number>, weight: number): Format | undefined {
  const top = [...formats.entries()].sort((a, b) => b[1] - a[1])[0];
  // Only call it "your format" if at least a third of the likes in this group have it.
  return top && top[1] >= weight / 3 ? top[0] : undefined;
}

/** Total each video's weight into its category. Strongest interests first. */
export function scoreCategories(
  signals: VideoSignal[],
  resolved: Record<string, Category | null>,
  limit = 5,
  attributed = attributeVideos(signals, resolved),
): CategoryInterest[] {
  const totals = new Map<string, { category: Category; weight: number; formats: Map<Format, number> }>();
  signals.forEach((s, i) => {
    const category = attributed[i];
    if (!category) return;
    const entry = totals.get(category.id) ?? { category, weight: 0, formats: new Map() };
    entry.weight += s.weight;
    for (const f of s.formats) entry.formats.set(f, (entry.formats.get(f) ?? 0) + s.weight);
    totals.set(category.id, entry);
  });
  return [...totals.values()]
    .sort((a, b) => b.weight - a.weight || a.category.name.localeCompare(b.category.name))
    .slice(0, limit)
    .map(({ category, weight, formats }) => ({
      category,
      weight: Math.round(weight * 100) / 100,
      format: topFormat(formats, weight),
    }));
}

export interface FranchiseInterest {
  franchiseId: string;
  weight: number;
  format?: Format;
}

/**
 * Umbrella interests. A video counts toward a franchise if its title/tags name it
 * ("andor", "jedi") or its category belongs to it ("STAR WARS Battlefront II").
 * A franchise is only worth its own section when it's broader than one category:
 * it covers 2+ categories, or likes that have no category at all (shows, lore, news).
 */
export function scoreFranchises(
  signals: VideoSignal[],
  attributed: (Category | undefined)[],
  opts: { minWeight?: number; limit?: number } = {},
): FranchiseInterest[] {
  const { minWeight = 1.5, limit = 2 } = opts;
  const totals = new Map<
    string,
    { weight: number; categories: Set<string>; uncategorized: number; formats: Map<Format, number> }
  >();
  signals.forEach((s, i) => {
    const cat = attributed[i];
    const ids = new Set([...s.franchises, ...(cat ? franchisesOfCategory(categoryKey(cat.name)) : [])]);
    for (const id of ids) {
      const t = totals.get(id) ?? { weight: 0, categories: new Set(), uncategorized: 0, formats: new Map() };
      t.weight += s.weight;
      if (cat) t.categories.add(cat.id);
      else t.uncategorized++;
      for (const f of s.formats) t.formats.set(f, (t.formats.get(f) ?? 0) + s.weight);
      totals.set(id, t);
    }
  });
  return [...totals.entries()]
    .filter(([, t]) => t.weight >= minWeight && (t.categories.size >= 2 || t.uncategorized >= 1))
    .sort((a, b) => b[1].weight - a[1].weight)
    .slice(0, limit)
    .map(([franchiseId, t]) => ({
      franchiseId,
      weight: Math.round(t.weight * 100) / 100,
      format: topFormat(t.formats, t.weight),
    }));
}

const FORMAT_LABELS: Record<Format, string> = {
  speedrun: "speedruns",
  tierlist: "tier lists",
  breakdown: "breakdowns",
  guide: "guides",
  review: "reviews",
  challenge: "challenge runs",
  ranked: "ranked play",
  build: "builds",
  playthrough: "playthroughs",
  lore: "lore",
  modded: "modded play",
  reaction: "reactions",
  highlights: "highlights",
};

/** "Because you like ELDEN RING speedruns" / "Because you like Star Wars" */
export function reasonFor(name: string, format?: Format): string {
  return `Because you like ${name}${format ? ` ${FORMAT_LABELS[format]}` : ""}`;
}