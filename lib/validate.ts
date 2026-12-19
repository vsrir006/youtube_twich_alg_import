import type { YoutubeChannelInput } from "./match";
import { FRANCHISE_IDS } from "./franchises";
import { FORMATS, normalizePhrase, type Format } from "./topics";

export const MAX_CHANNELS = 1000;

export type ValidationResult =
  | { ok: true; channels: YoutubeChannelInput[] }
  | { ok: false; error: string };

const isStr = (v: unknown, max: number): v is string =>
  typeof v === "string" && v.length > 0 && v.length <= max;

/** Validate the POST /api/match body. Errors never echo user data back. */
export function validateMatchRequest(body: unknown): ValidationResult {
  if (!body || typeof body !== "object" || !Array.isArray((body as { channels?: unknown }).channels)) {
    return { ok: false, error: "Body must be { channels: [...] }" };
  }
  const raw = (body as { channels: unknown[] }).channels;
  if (raw.length > MAX_CHANNELS) {
    return { ok: false, error: `At most ${MAX_CHANNELS} channels per request` };
  }
  const channels: YoutubeChannelInput[] = [];
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i] as Record<string, unknown> | null;
    if (!c || typeof c !== "object") return { ok: false, error: `channels[${i}] must be an object` };
    if (!isStr(c.youtubeId, 64)) return { ok: false, error: `channels[${i}].youtubeId is invalid` };
    if (!isStr(c.title, 200)) return { ok: false, error: `channels[${i}].title is invalid` };
    if (c.handle !== undefined && c.handle !== null && c.handle !== "" && !isStr(c.handle, 100)) {
      return { ok: false, error: `channels[${i}].handle is invalid` };
    }
    const logins = c.descriptionTwitchLogins ?? [];
    if (!Array.isArray(logins) || logins.length > 10 || !logins.every((l) => isStr(l, 25))) {
      return { ok: false, error: `channels[${i}].descriptionTwitchLogins is invalid` };
    }
    channels.push({
      youtubeId: c.youtubeId,
      title: c.title,
      handle: typeof c.handle === "string" && c.handle ? c.handle : undefined,
      descriptionTwitchLogins: logins as string[],
    });
  }
  return { ok: true, channels };
}

// ---- /api/categories and /api/recommend ----


export const MAX_PHRASES = 40;
export const MAX_INTERESTS = 5;
export const MAX_FRANCHISES = 2;

export function validateCategoriesRequest(body: unknown): { ok: true; phrases: string[] } | { ok: false; error: string } {
  const phrases = (body as { phrases?: unknown } | null)?.phrases;
  if (!Array.isArray(phrases)) return { ok: false, error: "Body must be { phrases: [...] }" };
  if (phrases.length > MAX_PHRASES) return { ok: false, error: `At most ${MAX_PHRASES} phrases` };
  const out = new Set<string>();
  for (const p of phrases) {
    if (typeof p !== "string" || p.length > 80) return { ok: false, error: "Each phrase must be a short string" };
    const n = normalizePhrase(p);
    if (n) out.add(n);
  }
  return { ok: true, phrases: [...out] };
}

export interface InterestInput {
  id: string;
  weight: number;
  format?: Format;
}

export interface FranchiseInput {
  id: string;
  weight: number;
  format?: Format;
}

export function validateRecommendRequest(
  body: unknown,
):
  | { ok: true; interests: InterestInput[]; franchises: FranchiseInput[]; exclude: string[] }
  | { ok: false; error: string } {
  const b = body as { interests?: unknown; franchises?: unknown; excludeLogins?: unknown } | null;
  if (!b || !Array.isArray(b.interests)) return { ok: false, error: "Body must be { interests: [...] }" };
  if (b.interests.length > MAX_INTERESTS) return { ok: false, error: `At most ${MAX_INTERESTS} interests` };
  const interests: InterestInput[] = [];
  for (const raw of b.interests as Record<string, unknown>[]) {
    if (!raw || typeof raw.id !== "string" || !/^\d{1,20}$/.test(raw.id)) {
      return { ok: false, error: "Each interest needs a numeric category id" };
    }
    const weight = typeof raw.weight === "number" && Number.isFinite(raw.weight) ? raw.weight : 1;
    const format = FORMATS.includes(raw.format as Format) ? (raw.format as Format) : undefined;
    interests.push({ id: raw.id, weight, format });
  }
  const rawFranchises = b.franchises ?? [];
  if (!Array.isArray(rawFranchises) || rawFranchises.length > MAX_FRANCHISES) {
    return { ok: false, error: `At most ${MAX_FRANCHISES} franchises` };
  }
  const franchises: FranchiseInput[] = [];
  for (const raw of rawFranchises as Record<string, unknown>[]) {
    if (!raw || typeof raw.id !== "string" || !FRANCHISE_IDS.has(raw.id)) {
      return { ok: false, error: "Unknown franchise" };
    }
    const weight = typeof raw.weight === "number" && Number.isFinite(raw.weight) ? raw.weight : 1;
    const format = FORMATS.includes(raw.format as Format) ? (raw.format as Format) : undefined;
    franchises.push({ id: raw.id, weight, format });
  }
  const exclude = b.excludeLogins ?? [];
  if (!Array.isArray(exclude) || exclude.length > 1000 || !exclude.every((l) => typeof l === "string" && l.length <= 25)) {
    return { ok: false, error: "excludeLogins must be a list of Twitch logins" };
  }
  return { ok: true, interests, franchises, exclude: (exclude as string[]).map((l) => l.toLowerCase()) };
}
