import { DEMO_CHANNELS } from "@/lib/demo-channels";
import { matchChannels, type Match } from "@/lib/match";
import { helixLookups } from "@/lib/twitch";

// GET /api/demo -> { matches: Match[] } for the fixed demo list.
// The list is the same for every visitor, so one Twitch lookup is shared by
// everyone for 60 seconds (per server instance). Busy traffic to /demo then
// costs about one lookup a minute instead of one per visit.

const TTL_MS = 60_000;
let cached: { matches: Match[]; at: number } | null = null;
let inFlight: Promise<Match[]> | null = null;

async function demoMatches(): Promise<Match[]> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.matches;
  inFlight ??= matchChannels(DEMO_CHANNELS, helixLookups)
    .then((matches) => {
      cached = { matches, at: Date.now() };
      return matches;
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

export async function GET() {
  try {
    const matches = await demoMatches();
    return Response.json({ matches }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("demo failed:", err instanceof Error ? err.message : "unknown error");
    // Serve slightly stale results rather than an error if we have them.
    if (cached) return Response.json({ matches: cached.matches });
    return Response.json({ error: "Twitch lookup failed, try again shortly" }, { status: 502 });
  }
}