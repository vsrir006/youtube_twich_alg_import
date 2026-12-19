import { createRateLimiter } from "@/lib/rate-limit";
import { clientIp, isAllowedOrigin } from "@/lib/request-guard";
import { matchCategory, normalizePhrase, type Category } from "@/lib/topics";
import { searchCategories } from "@/lib/twitch";
import { validateCategoriesRequest } from "@/lib/validate";

// POST /api/categories { phrases: string[] } -> { resolved: { [phrase]: Category | null } }
// A phrase resolves to a category whose name equals it, or failing that, the shortest one
// that contains it as whole words ("battlefront 2" -> "STAR WARS Battlefront II").
// Results are shared by everyone for a day, since category names rarely change.

const rateLimit = createRateLimiter({ limit: 10, windowMs: 60_000 });
const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE = 5000;
const cache = new Map<string, { value: Category | null; at: number }>();

async function resolve(phrase: string): Promise<Category | null> {
  const hit = cache.get(phrase);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const value = matchCategory(phrase, await searchCategories(phrase));
  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value!);
  cache.set(phrase, { value, at: Date.now() });
  return value;
}

/** Run at most `limit` lookups at a time to stay gentle on Twitch's rate limit. */
async function mapLimited<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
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
  const parsed = validateCategoriesRequest(body);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });

  try {
    const values = await mapLimited(parsed.phrases.map(normalizePhrase), 5, resolve);
    const resolved = Object.fromEntries(parsed.phrases.map((p, i) => [p, values[i]]));
    return Response.json({ resolved }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("categories failed:", err instanceof Error ? err.message : "unknown error");
    return Response.json({ error: "Twitch lookup failed, try again shortly" }, { status: 502 });
  }
}
