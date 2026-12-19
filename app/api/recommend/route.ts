import { franchiseById, franchisesOfCategory } from "@/lib/franchises";
import { createRateLimiter } from "@/lib/rate-limit";
import { pickStreams, type LiveStream, type Suggestion } from "@/lib/recommend";
import { clientIp, isAllowedOrigin } from "@/lib/request-guard";
import { categoryKey } from "@/lib/topics";
import { getStreamsByGame, searchCategories } from "@/lib/twitch";
import { validateRecommendRequest } from "@/lib/validate";

// POST /api/recommend { interests: [{ id, weight, format? }], franchises: [{ id, weight, format? }], excludeLogins }
// -> { groups: [{ categoryId? , franchiseId?, streams }] } in request order (categories, then franchises).
// One Twitch call per category, and per franchise (all its categories in one call).
// Live lists are shared for 60 seconds; franchise category lists for a day.
// A streamer appears in at most one group.

const rateLimit = createRateLimiter({ limit: 10, windowMs: 60_000 });
const LIVE_TTL = 60_000;
const FRANCHISE_TTL = 24 * 60 * 60 * 1000;
const liveCache = new Map<string, { streams: LiveStream[]; at: number }>();
const franchiseCache = new Map<string, { ids: string[]; at: number }>();

async function liveIn(gameIds: string[]): Promise<LiveStream[]> {
  const key = [...gameIds].sort().join(",");
  const hit = liveCache.get(key);
  if (hit && Date.now() - hit.at < LIVE_TTL) return hit.streams;
  const streams = await getStreamsByGame(gameIds, gameIds.length > 1 ? 40 : 20);
  if (liveCache.size > 500) liveCache.clear();
  liveCache.set(key, { streams, at: Date.now() });
  return streams;
}

/** Every Twitch category belonging to a franchise ("star wars" -> Battlefront II, Jedi: Survivor, ...). */
async function franchiseCategoryIds(franchiseId: string): Promise<string[]> {
  const hit = franchiseCache.get(franchiseId);
  if (hit && Date.now() - hit.at < FRANCHISE_TTL) return hit.ids;
  const franchise = franchiseById(franchiseId)!;
  const results = await searchCategories(franchise.search, 100);
  const ids = results
    .filter((c) => franchisesOfCategory(categoryKey(c.name)).includes(franchiseId))
    .slice(0, 50)
    .map((c) => c.id);
  franchiseCache.set(franchiseId, { ids, at: Date.now() });
  return ids;
}

export async function POST(request: Request) {
  if (!isAllowedOrigin(request.headers, process.env.NODE_ENV === "production")) {
    return Response.json({ error: "Requests are only accepted from this site." }, { status: 403 });
  }
  const limit = rateLimit(clientIp(request.headers));
  if (!limit.ok) {
    return Response.json(
      { error: `Too many requests. Try again in ${limit.retryAfter} seconds.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Body must be JSON" }, { status: 400 });
  }
  const parsed = validateRecommendRequest(body);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });

  try {
    const franchiseIds = await Promise.all(parsed.franchises.map((f) => franchiseCategoryIds(f.id)));
    const [categoryLists, franchiseLists] = await Promise.all([
      Promise.all(parsed.interests.map((i) => liveIn([i.id]))),
      Promise.all(franchiseIds.map((ids) => (ids.length ? liveIn(ids) : Promise.resolve([])))),
    ]);

    // Shared across groups so a streamer is only suggested once.
    const exclude = new Set(parsed.exclude);
    const take = (streams: LiveStream[], format: Parameters<typeof pickStreams>[1]["format"]): Suggestion[] => {
      const picked = pickStreams(streams, { format, exclude, perCategory: 3 });
      for (const s of picked) exclude.add(s.login.toLowerCase());
      return picked;
    };

    const groups = [
      ...parsed.interests.map((interest, i) => ({
        categoryId: interest.id,
        streams: take(categoryLists[i], interest.format),
      })),
      ...parsed.franchises.map((f, i) => ({ franchiseId: f.id, streams: take(franchiseLists[i], f.format) })),
    ];
    return Response.json({ groups }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("recommend failed:", err instanceof Error ? err.message : "unknown error");
    return Response.json({ error: "Twitch lookup failed, try again shortly" }, { status: 502 });
  }
}
