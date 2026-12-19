import { matchChannels } from "@/lib/match";
import { createRateLimiter } from "@/lib/rate-limit";
import { clientIp, isAllowedOrigin } from "@/lib/request-guard";
import { helixLookups } from "@/lib/twitch";
import { validateMatchRequest } from "@/lib/validate";

// 10 lookups per minute per visitor is plenty for a person, and stops a script
// from draining the shared Twitch rate limit (~800 requests/min).
const rateLimit = createRateLimiter({ limit: 10, windowMs: 60_000 });

// POST /api/match  { channels: [{ youtubeId, title, handle?, descriptionTwitchLogins? }] }
// -> { matches: Match[] }
// Never logs request bodies: they describe a user's subscriptions.
export async function POST(request: Request) {
  if (!isAllowedOrigin(request.headers, process.env.NODE_ENV === "production")) {
    return Response.json({ error: "Requests are only accepted from this site." }, { status: 403 });
  }

  const limit = rateLimit(clientIp(request.headers));
  if (!limit.ok) {
    return Response.json(
      { error: `Too many lookups. Try again in ${limit.retryAfter} seconds.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Body must be JSON" }, { status: 400 });
  }

  const parsed = validateMatchRequest(body);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });

  try {
    const matches = await matchChannels(parsed.channels, helixLookups);
    return Response.json({ matches }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    // Log only the error message (never user data).
    console.error("match failed:", err instanceof Error ? err.message : "unknown error");
    return Response.json({ error: "Twitch lookup failed, try again shortly" }, { status: 502 });
  }
}