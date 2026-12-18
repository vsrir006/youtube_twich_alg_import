import type { Match, YoutubeChannelInput } from "./match";

export class MatchApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MatchApiError";
  }
}

/** POST channels to /api/match from the browser. */
export async function requestMatches(channels: YoutubeChannelInput[]): Promise<Match[]> {
  let res: Response;
  try {
    res = await fetch("/api/match", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channels }),
    });
  } catch {
    throw new MatchApiError("Couldn't reach the server. Check your connection.");
  }
  const data = (await res.json().catch(() => ({}))) as { matches?: Match[]; error?: string };
  if (!res.ok || !data.matches) {
    throw new MatchApiError(data.error ?? "Twitch lookup failed, try again shortly.");
  }
  return data.matches;
}