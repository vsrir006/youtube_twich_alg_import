import type { YoutubeChannelInput } from "./match";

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
