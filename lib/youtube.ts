// Browser-side YouTube Data API v3 calls, made with the user's own access token.
// User data goes straight from Google to the browser; only titles, handles and
// extracted Twitch logins are later sent to /api/match (never raw descriptions).

import { chunk, extractTwitchLogins, type YoutubeChannelInput } from "./match";

const API = "https://www.googleapis.com/youtube/v3";
const MAX_SUBSCRIPTIONS = 1000; // matches the /api/match cap

export type YoutubeErrorKind = "auth" | "quota" | "private" | "network" | "unknown";

export class YoutubeError extends Error {
  constructor(
    public kind: YoutubeErrorKind,
    message: string,
  ) {
    super(message);
    this.name = "YoutubeError";
  }
}

export interface Subscription {
  youtubeId: string;
  title: string;
}

type Fetch = typeof fetch;

async function ytGet<T>(
  path: string,
  params: Record<string, string>,
  token: string,
  fetchImpl: Fetch,
): Promise<T> {
  let res: Response;
  try {
    res = await fetchImpl(`${API}${path}?${new URLSearchParams(params)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new YoutubeError("network", "Couldn't reach YouTube. Check your connection.");
  }
  if (res.ok) return (await res.json()) as T;

  let reason = "";
  try {
    const body = (await res.json()) as { error?: { errors?: { reason?: string }[] } };
    reason = body.error?.errors?.[0]?.reason ?? "";
  } catch {
    // non-JSON error body
  }
  if (res.status === 401) {
    throw new YoutubeError("auth", "Your Google sign-in expired. Connect again.");
  }
  if (reason === "quotaExceeded" || reason === "dailyLimitExceeded" || reason === "rateLimitExceeded") {
    throw new YoutubeError("quota", "The app hit YouTube's daily limit. Try again tomorrow, or try the demo.");
  }
  if (reason === "subscriptionForbidden") {
    throw new YoutubeError(
      "private",
      "YouTube won't share a private subscription list. Make it public, or upload a Takeout file instead.",
    );
  }
  if (res.status === 403) {
    throw new YoutubeError("auth", "YouTube refused access. Connect again and allow YouTube access.");
  }
  throw new YoutubeError("unknown", `YouTube request failed (${res.status}).`);
}

interface SubscriptionsPage {
  nextPageToken?: string;
  items?: { snippet: { title: string; resourceId: { channelId: string } } }[];
}

/** All of the signed-in user's subscriptions (paged 50 at a time, capped). */
export async function fetchSubscriptions(
  token: string,
  onProgress?: (count: number) => void,
  fetchImpl: Fetch = fetch,
): Promise<Subscription[]> {
  const subs: Subscription[] = [];
  let pageToken: string | undefined;
  do {
    const params: Record<string, string> = { part: "snippet", mine: "true", maxResults: "50" };
    if (pageToken) params.pageToken = pageToken;
    const page = await ytGet<SubscriptionsPage>("/subscriptions", params, token, fetchImpl);
    for (const item of page.items ?? []) {
      subs.push({ youtubeId: item.snippet.resourceId.channelId, title: item.snippet.title });
    }
    onProgress?.(subs.length);
    pageToken = page.nextPageToken;
  } while (pageToken && subs.length < MAX_SUBSCRIPTIONS);
  return subs.slice(0, MAX_SUBSCRIPTIONS);
}

interface ChannelsPage {
  items?: {
    id: string;
    snippet: { title: string; description?: string; customUrl?: string };
  }[];
}

/**
 * Handles and description Twitch links for each subscription (50 ids per call).
 * Descriptions are read here, in the browser, and reduced to Twitch logins.
 */
export async function fetchChannelDetails(
  token: string,
  subs: Subscription[],
  fetchImpl: Fetch = fetch,
): Promise<YoutubeChannelInput[]> {
  const details = new Map<string, YoutubeChannelInput>();
  for (const batch of chunk(subs, 50)) {
    const page = await ytGet<ChannelsPage>(
      "/channels",
      { part: "snippet", id: batch.map((s) => s.youtubeId).join(","), maxResults: "50" },
      token,
      fetchImpl,
    );
    for (const c of page.items ?? []) {
      details.set(c.id, {
        youtubeId: c.id,
        title: c.snippet.title,
        handle: c.snippet.customUrl || undefined,
        descriptionTwitchLogins: extractTwitchLogins(c.snippet.description ?? "").slice(0, 10),
      });
    }
  }
  // Keep every subscription, even if channels.list skipped it (e.g. terminated channel).
  return subs.map(
    (s) => details.get(s.youtubeId) ?? { youtubeId: s.youtubeId, title: s.title, descriptionTwitchLogins: [] },
  );
}

/** Trim to what /api/match accepts (title ≤ 200, handle ≤ 100). */
export function toMatchPayload(channels: YoutubeChannelInput[]): YoutubeChannelInput[] {
  return channels
    .filter((c) => c.title.trim().length > 0)
    .map((c) => ({
      youtubeId: c.youtubeId,
      title: c.title.slice(0, 200),
      handle: c.handle ? c.handle.slice(0, 100) : undefined,
      descriptionTwitchLogins: c.descriptionTwitchLogins ?? [],
    }));
}