// Pure matching logic: YouTube channel -> Twitch channel.
// No network access here; the Twitch lookups are passed in (see lib/twitch.ts),
// so everything in this file can be unit-tested with fakes.

export type Confidence = "confirmed" | "likely" | "possible";

export interface YoutubeChannelInput {
  youtubeId: string;
  title: string;
  handle?: string;
  /** Twitch logins the browser extracted from the channel description. */
  descriptionTwitchLogins?: string[];
}

export interface TwitchUser {
  login: string;
  displayName: string;
  profileImageUrl: string;
  description: string;
}

export interface TwitchSearchResult {
  login: string;
  displayName: string;
  thumbnailUrl: string;
}

export interface TwitchStream {
  login: string;
  gameName: string;
  viewerCount: number;
}

export interface Match {
  youtubeId: string;
  youtubeTitle: string;
  twitchLogin: string;
  twitchDisplayName: string;
  profileImageUrl: string;
  confidence: Confidence;
  isLive: boolean;
  gameName?: string;
  viewerCount?: number;
}

export interface TwitchLookups {
  getUsers(logins: string[]): Promise<TwitchUser[]>;
  searchChannels(query: string): Promise<TwitchSearchResult[]>;
  getStreams(logins: string[]): Promise<TwitchStream[]>;
}

export type CandidateSource = "description" | "handle" | "title";

export interface Candidate {
  login: string;
  source: CandidateSource;
}

const LOGIN_RE = /^[a-z0-9_]{4,25}$/;
const TWITCH_LINK_RE = /twitch\.tv\/([A-Za-z0-9_]{4,25})/gi;

/** Max fuzzy searches per request (Twitch app-token limit is ~800 req/min). */
export const MAX_SEARCHES = 150;
export const HELIX_BATCH = 100;

export function isValidTwitchLogin(s: string): boolean {
  return LOGIN_RE.test(s);
}

/** Lowercase and strip everything except a-z, 0-9 and underscore. */
export function normalizeTitle(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9_]/g, "");
}

/** "@Some.Creator-TV" -> "somecreatortv" */
export function normalizeHandle(handle: string): string {
  return handle.trim().replace(/^@/, "").replace(/[.-]/g, "").toLowerCase();
}

/** Twitch logins linked from free text (e.g. a YouTube channel description). */
export function extractTwitchLogins(text: string): string[] {
  const found = new Set<string>();
  for (const m of text.matchAll(TWITCH_LINK_RE)) {
    const login = m[1].toLowerCase();
    if (isValidTwitchLogin(login)) found.add(login);
  }
  return [...found];
}

/** Candidate logins for one channel, strongest source first, deduplicated. */
export function candidateLogins(ch: YoutubeChannelInput): Candidate[] {
  const out: Candidate[] = [];
  const seen = new Set<string>();
  const add = (login: string, source: CandidateSource) => {
    const l = login.toLowerCase();
    if (!isValidTwitchLogin(l) || seen.has(l)) return;
    seen.add(l);
    out.push({ login: l, source });
  };
  for (const l of ch.descriptionTwitchLogins ?? []) add(l, "description");
  if (ch.handle) add(normalizeHandle(ch.handle), "handle");
  add(normalizeTitle(ch.title), "title");
  return out;
}

/** Does a Twitch bio link back to this YouTube channel (by id or handle)? */
export function linksBackToYoutube(
  twitchDescription: string,
  ch: Pick<YoutubeChannelInput, "youtubeId" | "handle">,
): boolean {
  const desc = twitchDescription.toLowerCase();
  if (ch.youtubeId && desc.includes(`youtube.com/channel/${ch.youtubeId.toLowerCase()}`)) {
    return true;
  }
  if (ch.handle) {
    const h = ch.handle.trim().replace(/^@/, "").toLowerCase();
    if (h) {
      const re = new RegExp(`youtube\\.com/@${escapeRegExp(h)}(?![a-z0-9._-])`);
      if (re.test(desc)) return true;
    }
  }
  return false;
}

/** Confidence for an exact Get Users hit. */
export function confidenceForUserHit(
  source: CandidateSource,
  user: TwitchUser,
  ch: YoutubeChannelInput,
): Confidence {
  if (source === "description") return "confirmed";
  if (linksBackToYoutube(user.description, ch)) return "confirmed";
  return "likely";
}

const CONFIDENCE_RANK: Record<Confidence, number> = { confirmed: 0, likely: 1, possible: 2 };

/** Live now -> Confirmed -> Likely -> Possible, then most viewers, then name. */
export function sortMatches(matches: Match[]): Match[] {
  return [...matches].sort((a, b) => {
    if (a.isLive !== b.isLive) return a.isLive ? -1 : 1;
    const c = CONFIDENCE_RANK[a.confidence] - CONFIDENCE_RANK[b.confidence];
    if (c !== 0) return c;
    const v = (b.viewerCount ?? 0) - (a.viewerCount ?? 0);
    if (v !== 0) return v;
    return a.youtubeTitle.localeCompare(b.youtubeTitle);
  });
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Full pipeline: users lookup -> search fallback -> streams. */
export async function matchChannels(
  channels: YoutubeChannelInput[],
  twitch: TwitchLookups,
  opts: { maxSearches?: number } = {},
): Promise<Match[]> {
  const maxSearches = opts.maxSearches ?? MAX_SEARCHES;
  const candidates = channels.map(candidateLogins);

  // 1. Batch Get Users for every candidate login.
  const allLogins = [...new Set(candidates.flat().map((c) => c.login))];
  const users = new Map<string, TwitchUser>();
  for (const batch of chunk(allLogins, HELIX_BATCH)) {
    for (const u of await twitch.getUsers(batch)) users.set(u.login.toLowerCase(), u);
  }

  const matches: Match[] = [];
  const unmatched: YoutubeChannelInput[] = [];

  channels.forEach((ch, i) => {
    let best: { user: TwitchUser; confidence: Confidence } | undefined;
    for (const cand of candidates[i]) {
      const user = users.get(cand.login);
      if (!user) continue;
      const confidence = confidenceForUserHit(cand.source, user, ch);
      if (!best || CONFIDENCE_RANK[confidence] < CONFIDENCE_RANK[best.confidence]) {
        best = { user, confidence };
      }
      if (best.confidence === "confirmed") break;
    }
    if (best) {
      matches.push({
        youtubeId: ch.youtubeId,
        youtubeTitle: ch.title,
        twitchLogin: best.user.login.toLowerCase(),
        twitchDisplayName: best.user.displayName,
        profileImageUrl: best.user.profileImageUrl,
        confidence: best.confidence,
        isLive: false,
      });
    } else {
      unmatched.push(ch);
    }
  });

  // 2. Search fallback for channels with no exact hit (capped).
  for (const ch of unmatched.slice(0, maxSearches)) {
    const norm = normalizeTitle(ch.title);
    if (!norm) continue;
    const results = await twitch.searchChannels(ch.title);
    const hit = results.find((r) => normalizeTitle(r.displayName) === norm);
    if (hit) {
      matches.push({
        youtubeId: ch.youtubeId,
        youtubeTitle: ch.title,
        twitchLogin: hit.login.toLowerCase(),
        twitchDisplayName: hit.displayName,
        profileImageUrl: hit.thumbnailUrl,
        confidence: "possible",
        isLive: false,
      });
    }
  }

  // 3. Batch Get Streams for live status.
  const matchedLogins = [...new Set(matches.map((m) => m.twitchLogin))];
  const live = new Map<string, TwitchStream>();
  for (const batch of chunk(matchedLogins, HELIX_BATCH)) {
    for (const s of await twitch.getStreams(batch)) live.set(s.login.toLowerCase(), s);
  }
  for (const m of matches) {
    const s = live.get(m.twitchLogin);
    if (s) {
      m.isLive = true;
      m.gameName = s.gameName || undefined;
      m.viewerCount = s.viewerCount;
    }
  }

  return sortMatches(matches);
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
