import { matchChannels } from "@/lib/match";
import { helixLookups } from "@/lib/twitch";
import { validateMatchRequest } from "@/lib/validate";

// POST /api/match  { channels: [{ youtubeId, title, handle?, descriptionTwitchLogins? }] }
// -> { matches: Match[] }
// Never logs request bodies: they describe a user's subscriptions.
export async function POST(request: Request) {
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
