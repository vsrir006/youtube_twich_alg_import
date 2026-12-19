import "server-only";
import type { LiveStream } from "./recommend";
import type { Category } from "./topics";
import type { TwitchLookups, TwitchSearchResult, TwitchStream, TwitchUser } from "./match";

// Twitch Helix client. Server only: it reads TWITCH_CLIENT_SECRET.

const TOKEN_URL = "https://id.twitch.tv/oauth2/token";
const HELIX_URL = "https://api.twitch.tv/helix";

let cached: { token: string; expiresAt: number } | null = null;

function credentials() {
  const clientId = process.env.TWITCH_CLIENT_ID;
  const clientSecret = process.env.TWITCH_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("TWITCH_CLIENT_ID / TWITCH_CLIENT_SECRET are not set");
  }
  return { clientId, clientSecret };
}

/** App access token (client credentials), cached until a minute before expiry. */
export async function getAppToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh && cached && Date.now() < cached.expiresAt) return cached.token;
  const { clientId, clientSecret } = credentials();
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "client_credentials",
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Twitch token request failed: ${res.status}`);
  const data = (await res.json()) as { access_token: string; expires_in: number };
  cached = {
    token: data.access_token,
    expiresAt: Date.now() + Math.max(0, data.expires_in - 60) * 1000,
  };
  return cached.token;
}

type Params = Record<string, string | string[]>;

/** GET a Helix endpoint. Retries once on 429 (after the reset time) and once on 401. */
export async function helix<T>(path: string, params: Params): Promise<T> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    for (const item of Array.isArray(v) ? v : [v]) qs.append(k, item);
  }
  const url = `${HELIX_URL}${path}?${qs}`;
  const { clientId } = credentials();

  let refreshedToken = false;
  let retried429 = false;
  for (;;) {
    const token = await getAppToken(refreshedToken);
    const res = await fetch(url, {
      headers: { "Client-Id": clientId, Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (res.ok) return (await res.json()) as T;
    if (res.status === 401 && !refreshedToken) {
      refreshedToken = true;
      continue;
    }
    if (res.status === 429 && !retried429) {
      retried429 = true;
      const reset = Number(res.headers.get("Ratelimit-Reset")) * 1000;
      const wait = reset ? Math.min(Math.max(reset - Date.now(), 250), 5000) : 1000;
      await new Promise((r) => setTimeout(r, wait));
      continue;
    }
    throw new Error(`Twitch ${path} failed: ${res.status}`);
  }
}

interface HelixUser {
  login: string;
  display_name: string;
  profile_image_url: string;
  description: string;
}
interface HelixSearch {
  broadcaster_login: string;
  display_name: string;
  thumbnail_url: string;
}
interface HelixStream {
  user_login: string;
  game_name: string;
  viewer_count: number;
  type: string;
}

export const helixLookups: TwitchLookups = {
  async getUsers(logins) {
    if (logins.length === 0) return [];
    const { data } = await helix<{ data: HelixUser[] }>("/users", { login: logins });
    return data.map(
      (u): TwitchUser => ({
        login: u.login,
        displayName: u.display_name,
        profileImageUrl: u.profile_image_url,
        description: u.description ?? "",
      }),
    );
  },
  async searchChannels(query) {
    const { data } = await helix<{ data: HelixSearch[] }>("/search/channels", {
      query,
      first: "5",
    });
    return data.map(
      (r): TwitchSearchResult => ({
        login: r.broadcaster_login,
        displayName: r.display_name,
        thumbnailUrl: r.thumbnail_url,
      }),
    );
  },
  async getStreams(logins) {
    if (logins.length === 0) return [];
    const { data } = await helix<{ data: HelixStream[] }>("/streams", {
      user_login: logins,
      first: "100",
    });
    return data
      .filter((s) => s.type === "live")
      .map(
        (s): TwitchStream => ({
          login: s.user_login,
          gameName: s.game_name,
          viewerCount: s.viewer_count,
        }),
      );
  },
};

interface HelixCategory {
  id: string;
  name: string;
  box_art_url: string;
}

/** Twitch categories (games) matching a search phrase. */
export async function searchCategories(query: string, first = 10): Promise<Category[]> {
  const { data } = await helix<{ data: HelixCategory[] }>("/search/categories", { query, first: String(first) });
  return data.map((c) => ({ id: c.id, name: c.name, boxArtUrl: c.box_art_url }));
}

interface HelixLiveStream {
  user_login: string;
  user_name: string;
  title: string;
  game_id: string;
  game_name: string;
  viewer_count: number;
  thumbnail_url: string;
  tags: string[] | null;
  type: string;
}

/** Top live streams across one or more categories (max 100 ids), most viewers first. */
export async function getStreamsByGame(gameIds: string | string[], first = 20): Promise<LiveStream[]> {
  const { data } = await helix<{ data: HelixLiveStream[] }>("/streams", {
    game_id: Array.isArray(gameIds) ? gameIds.slice(0, 100) : gameIds,
    first: String(first),
    type: "live",
  });
  return data.map((s) => ({
    login: s.user_login,
    displayName: s.user_name,
    title: s.title,
    gameId: s.game_id,
    gameName: s.game_name,
    viewerCount: s.viewer_count,
    thumbnailUrl: s.thumbnail_url.replace("{width}", "440").replace("{height}", "248"),
    tags: s.tags ?? [],
  }));
}
