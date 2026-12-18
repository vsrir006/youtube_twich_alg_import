import { describe, expect, it, vi } from "vitest";
import {
  candidateLogins,
  chunk,
  confidenceForUserHit,
  extractTwitchLogins,
  isValidTwitchLogin,
  linksBackToYoutube,
  matchChannels,
  normalizeHandle,
  normalizeTitle,
  sortMatches,
  type Match,
  type TwitchLookups,
  type TwitchUser,
} from "./match";
import { validateMatchRequest } from "./validate";

const user = (login: string, description = ""): TwitchUser => ({
  login,
  displayName: login.toUpperCase(),
  profileImageUrl: `https://img/${login}.png`,
  description,
});

describe("normalization", () => {
  it("normalizes titles to a-z0-9_", () => {
    expect(normalizeTitle("Some Creator!")).toBe("somecreator");
    expect(normalizeTitle("Ünïcode Gamer_99")).toBe("ncodegamer_99");
    expect(normalizeTitle("   ")).toBe("");
  });

  it("normalizes handles: drop @, dots and dashes, lowercase", () => {
    expect(normalizeHandle("@Some.Creator-TV")).toBe("somecreatortv");
    expect(normalizeHandle("plainhandle")).toBe("plainhandle");
  });

  it("validates Twitch login rules", () => {
    expect(isValidTwitchLogin("abcd")).toBe(true);
    expect(isValidTwitchLogin("abc")).toBe(false);
    expect(isValidTwitchLogin("a".repeat(26))).toBe(false);
    expect(isValidTwitchLogin("Has_Upper")).toBe(false);
    expect(isValidTwitchLogin("with-dash")).toBe(false);
  });
});

describe("extractTwitchLogins", () => {
  it("finds lowercased, deduplicated logins in description links", () => {
    const desc =
      "Live at https://www.twitch.tv/CoolStreamer and twitch.tv/coolstreamer!\nAlso http://twitch.tv/other_one/videos";
    expect(extractTwitchLogins(desc)).toEqual(["coolstreamer", "other_one"]);
  });

  it("ignores too-short logins and non-twitch links", () => {
    expect(extractTwitchLogins("twitch.tv/abc youtube.com/abcdef")).toEqual([]);
  });
});

describe("candidateLogins", () => {
  it("orders description > handle > title and dedupes", () => {
    expect(
      candidateLogins({
        youtubeId: "UC1",
        title: "Cool Streamer",
        handle: "@cool.streamer",
        descriptionTwitchLogins: ["CoolStreamer", "other_one"],
      }),
    ).toEqual([
      { login: "coolstreamer", source: "description" },
      { login: "other_one", source: "description" },
    ]);
  });

  it("drops candidates that break login rules", () => {
    expect(candidateLogins({ youtubeId: "UC1", title: "AB", handle: "@x" })).toEqual([]);
    expect(candidateLogins({ youtubeId: "UC1", title: "Gaming Channel", handle: "@gc-tv" })).toEqual([
      { login: "gctv", source: "handle" },
      { login: "gamingchannel", source: "title" },
    ]);
  });
});

describe("confidence", () => {
  const ch = { youtubeId: "UCabc123", title: "Creator", handle: "@Creator.Name" };

  it("description link is confirmed", () => {
    expect(confidenceForUserHit("description", user("creator"), ch)).toBe("confirmed");
  });

  it("handle/title hit is likely, unless Twitch bio links back", () => {
    expect(confidenceForUserHit("handle", user("creatorname"), ch)).toBe("likely");
    expect(
      confidenceForUserHit("title", user("creator", "my yt: https://youtube.com/@creator.name"), ch),
    ).toBe("confirmed");
    expect(
      confidenceForUserHit("title", user("creator", "youtube.com/channel/UCABC123"), ch),
    ).toBe("confirmed");
  });

  it("link-back requires the whole handle", () => {
    expect(linksBackToYoutube("youtube.com/@creator.namesake", ch)).toBe(false);
    expect(linksBackToYoutube("youtube.com/@creator.name/videos", ch)).toBe(true);
  });
});

describe("sortMatches", () => {
  const m = (p: Partial<Match>): Match => ({
    youtubeId: "x",
    youtubeTitle: "x",
    twitchLogin: "x",
    twitchDisplayName: "x",
    profileImageUrl: "",
    confidence: "likely",
    isLive: false,
    ...p,
  });
  it("live first, then confidence", () => {
    const sorted = sortMatches([
      m({ youtubeTitle: "possible", confidence: "possible" }),
      m({ youtubeTitle: "likely" }),
      m({ youtubeTitle: "liveLikely", isLive: true, viewerCount: 5 }),
      m({ youtubeTitle: "confirmed", confidence: "confirmed" }),
      m({ youtubeTitle: "livePossible", isLive: true, confidence: "possible", viewerCount: 900 }),
    ]);
    expect(sorted.map((x) => x.youtubeTitle)).toEqual([
      "liveLikely",
      "livePossible",
      "confirmed",
      "likely",
      "possible",
    ]);
  });
});

describe("chunk", () => {
  it("splits into batches", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});

describe("matchChannels", () => {
  function fakeTwitch(): TwitchLookups & { searched: string[] } {
    const known: Record<string, TwitchUser> = {
      coolstreamer: user("coolstreamer"),
      handlematch: user("handlematch"),
      titlematch: user("titlematch", "videos at youtube.com/channel/UCbacklink"),
    };
    const searched: string[] = [];
    return {
      searched,
      getUsers: vi.fn(async (logins: string[]) => logins.map((l) => known[l]).filter(Boolean)),
      searchChannels: vi.fn(async (q: string) => {
        searched.push(q);
        return q === "Fuzzy Person"
          ? [
              { login: "fuzzyperson_ttv", displayName: "NotThem", thumbnailUrl: "" },
              { login: "fuzzyperson_ttv2", displayName: "FuzzyPerson", thumbnailUrl: "t.png" },
            ]
          : [];
      }),
      getStreams: vi.fn(async (logins: string[]) =>
        logins.includes("handlematch")
          ? [{ login: "handlematch", gameName: "Chess", viewerCount: 42 }]
          : [],
      ),
    };
  }

  it("runs users -> search -> streams and labels confidence", async () => {
    const twitch = fakeTwitch();
    const result = await matchChannels(
      [
        { youtubeId: "UC1", title: "Cool", descriptionTwitchLogins: ["coolstreamer"] },
        { youtubeId: "UC2", title: "Something Else", handle: "@handle-match" },
        { youtubeId: "UCbacklink", title: "Title Match" },
        { youtubeId: "UC4", title: "Fuzzy Person" },
        { youtubeId: "UC5", title: "Nobody Here" },
      ],
      twitch,
    );
    expect(result.map((r) => [r.youtubeId, r.twitchLogin, r.confidence, r.isLive])).toEqual([
      ["UC2", "handlematch", "likely", true],
      ["UC1", "coolstreamer", "confirmed", false],
      ["UCbacklink", "titlematch", "confirmed", false],
      ["UC4", "fuzzyperson_ttv2", "possible", false],
    ]);
    expect(result[0]).toMatchObject({ gameName: "Chess", viewerCount: 42 });
    expect(twitch.searched).toEqual(["Fuzzy Person", "Nobody Here"]);
  });

  it("batches Get Users at 100 and caps searches", async () => {
    const twitch = fakeTwitch();
    const channels = Array.from({ length: 250 }, (_, i) => ({
      youtubeId: `UC${i}`,
      title: `Unknown Channel ${i}`,
    }));
    await matchChannels(channels, twitch, { maxSearches: 10 });
    expect(twitch.getUsers).toHaveBeenCalledTimes(3);
    expect(twitch.searched).toHaveLength(10);
  });
});

describe("validateMatchRequest", () => {
  it("accepts a well-formed body", () => {
    const r = validateMatchRequest({ channels: [{ youtubeId: "UC1", title: "T", handle: "@h" }] });
    expect(r.ok).toBe(true);
  });
  it("rejects bad shapes and oversize input", () => {
    expect(validateMatchRequest(null).ok).toBe(false);
    expect(validateMatchRequest({ channels: [{ title: "T" }] }).ok).toBe(false);
    expect(
      validateMatchRequest({ channels: [{ youtubeId: "UC1", title: "T", descriptionTwitchLogins: [1] }] }).ok,
    ).toBe(false);
    const many = Array.from({ length: 1001 }, () => ({ youtubeId: "a", title: "b" }));
    expect(validateMatchRequest({ channels: many }).ok).toBe(false);
  });
});
