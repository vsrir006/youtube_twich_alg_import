import { describe, expect, it } from "vitest";
import { fetchChannelDetails, fetchSubscriptions, toMatchPayload, YoutubeError } from "./youtube";

type Handler = (url: URL) => { status?: number; body: unknown };

function fakeFetch(handler: Handler) {
  const calls: URL[] = [];
  const impl = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    calls.push(url);
    const { status = 200, body } = handler(url);
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  return { impl, calls };
}

const sub = (id: string, title: string) => ({ snippet: { title, resourceId: { channelId: id } } });

describe("fetchSubscriptions", () => {
  it("follows pageToken until done and reports progress", async () => {
    const { impl, calls } = fakeFetch((url) =>
      url.searchParams.get("pageToken") === "p2"
        ? { body: { items: [sub("UC3", "C")] } }
        : { body: { items: [sub("UC1", "A"), sub("UC2", "B")], nextPageToken: "p2" } },
    );
    const progress: number[] = [];
    const subs = await fetchSubscriptions("tok", (n) => progress.push(n), impl);
    expect(subs.map((s) => s.youtubeId)).toEqual(["UC1", "UC2", "UC3"]);
    expect(progress).toEqual([2, 3]);
    expect(calls[0].searchParams.get("mine")).toBe("true");
    expect(calls[0].searchParams.get("maxResults")).toBe("50");
  });

  it("maps YouTube errors to friendly kinds", async () => {
    const cases: [number, string, string][] = [
      [403, "quotaExceeded", "quota"],
      [403, "subscriptionForbidden", "private"],
      [401, "authError", "auth"],
      [500, "backendError", "unknown"],
    ];
    for (const [status, reason, kind] of cases) {
      const { impl } = fakeFetch(() => ({ status, body: { error: { errors: [{ reason }] } } }));
      const err = await fetchSubscriptions("tok", undefined, impl).catch((e) => e);
      expect(err).toBeInstanceOf(YoutubeError);
      expect((err as YoutubeError).kind).toBe(kind);
    }
  });
});

describe("fetchChannelDetails", () => {
  it("batches 50 ids per call and extracts Twitch logins from descriptions", async () => {
    const subs = Array.from({ length: 60 }, (_, i) => ({ youtubeId: `UC${i}`, title: `T${i}` }));
    const { impl, calls } = fakeFetch((url) => ({
      body: {
        items: url.searchParams
          .get("id")!
          .split(",")
          .filter((id) => id !== "UC59") // simulate a channel YouTube skipped
          .map((id) => ({
            id,
            snippet: {
              title: `Title ${id}`,
              customUrl: id === "UC0" ? "@first.one" : undefined,
              description: id === "UC0" ? "live on https://twitch.tv/FirstOne daily" : "",
            },
          })),
      },
    }));
    const out = await fetchChannelDetails("tok", subs, impl);
    expect(calls).toHaveLength(2);
    expect(calls[0].searchParams.get("id")!.split(",")).toHaveLength(50);
    expect(out).toHaveLength(60);
    expect(out[0]).toEqual({
      youtubeId: "UC0",
      title: "Title UC0",
      handle: "@first.one",
      descriptionTwitchLogins: ["firstone"],
    });
    expect(out[59]).toEqual({ youtubeId: "UC59", title: "T59", descriptionTwitchLogins: [] });
  });
});

describe("toMatchPayload", () => {
  it("drops empty titles, trims long fields, never includes descriptions", () => {
    const out = toMatchPayload([
      { youtubeId: "a", title: "x".repeat(300), handle: "@" + "h".repeat(150) },
      { youtubeId: "b", title: "   " },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].title).toHaveLength(200);
    expect(out[0].handle).toHaveLength(100);
    expect(Object.keys(out[0]).sort()).toEqual(["descriptionTwitchLogins", "handle", "title", "youtubeId"]);
  });
});


describe("liked videos", () => {
  it("parses ISO 8601 durations", async () => {
    const { parseIsoDuration } = await import("./youtube");
    expect(parseIsoDuration("PT1H2M3S")).toBe(3723);
    expect(parseIsoDuration("PT45S")).toBe(45);
    expect(parseIsoDuration("P1DT1S")).toBe(86401);
    expect(parseIsoDuration("P0D")).toBeUndefined(); // live streams
    expect(parseIsoDuration(undefined)).toBeUndefined();
  });

  it("pages through likes up to the cap", async () => {
    const { fetchLikedVideos } = await import("./youtube");
    let page = 0;
    const { impl, calls } = fakeFetch(() => {
      page++;
      return {
        body: {
          nextPageToken: "more",
          items: Array.from({ length: 50 }, (_, i) => ({
            id: `v${page}-${i}`,
            snippet: { title: `Video ${i}`, tags: i === 0 ? ["elden ring"] : undefined },
            contentDetails: { duration: "PT10M" },
          })),
        },
      };
    });
    const likes = await fetchLikedVideos("tok", 120, impl);
    expect(likes).toHaveLength(120);
    expect(calls).toHaveLength(3);
    expect(calls[0].searchParams.get("myRating")).toBe("like");
    expect(likes[0]).toEqual({ id: "v1-0", title: "Video 0", tags: ["elden ring"], durationSec: 600 });
  });
});