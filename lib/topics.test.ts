import { describe, expect, it } from "vitest";
import { matchesFormat, pickStreams, type LiveStream } from "./recommend";
import { franchisesInText, franchisesOfCategory } from "./franchises";
import { nounChunks } from "./nlp";
import {
  attributeVideos,
  candidatePhrases,
  categoryKey,
  matchCategory,
  detectFormats,
  isShort,
  normalizePhrase,
  reasonFor,
  scoreCategories,
  scoreFranchises,
  topicSegments,
  topPhrases,
  videoSignals,
  type Category,
} from "./topics";

const cat = (id: string, name: string): Category => ({ id, name, boxArtUrl: "" });

describe("normalizePhrase", () => {
  it("strips accents, apostrophes and punctuation", () => {
    expect(normalizePhrase("Pokémon: Baldur's Gate 3!")).toBe("pokemon baldurs gate 3");
  });
});

describe("detectFormats", () => {
  it("finds the format words from the examples", () => {
    expect(detectFormats("INSANE Elden Ring Speedrun (Any%)")).toEqual(["speedrun"]);
    expect(detectFormats("Helldivers 2 weapon breakdown")).toEqual(["breakdown"]);
    expect(detectFormats("Ranking every Zelda game - tier list")).toEqual(["tierlist"]);
    expect(detectFormats("Hitless run + build guide")).toEqual(["guide", "challenge", "build"]);
    expect(detectFormats("Just a video about cats")).toEqual([]);
  });
});

describe("topicSegments / candidatePhrases", () => {
  it("drops hype and format words but keeps the game name together", () => {
    expect(topicSegments("INSANE Elden Ring Speedrun (Any%) #shorts")).toEqual(["elden ring"]);
    expect(topicSegments("Helldivers 2 weapon breakdown")).toEqual(["helldivers 2 weapon"]);
    expect(topicSegments("The Legend of Zelda: Tears of the Kingdom | How to beat Ganon")).toEqual([
      "the legend of zelda tears of the kingdom",
      "beat ganon", // "how to" is a guide format, so it's removed
    ]);
  });

  it("builds sub-phrases without dangling filler words or bare numbers", () => {
    const p = candidatePhrases(["helldivers 2 weapon"]);
    expect(p).toEqual(expect.arrayContaining(["helldivers 2 weapon", "helldivers 2", "helldivers", "2 weapon"]));
    expect(p).not.toContain("2");
    expect(p).not.toContain("weapon"); // too generic on its own
    const z = candidatePhrases(["the legend of zelda"]);
    expect(z).toContain("legend of zelda");
    expect(z).not.toContain("the legend");
    expect(z).not.toContain("legend of");
  });
});

describe("isShort", () => {
  it("uses #shorts or a duration of 60 seconds or less", () => {
    expect(isShort({ id: "a", title: "Wow #shorts" })).toBe(true);
    expect(isShort({ id: "a", title: "Clip", durationSec: 45 })).toBe(true);
    expect(isShort({ id: "a", title: "Video", durationSec: 600 })).toBe(false);
    expect(isShort({ id: "a", title: "Unknown length" })).toBe(false);
  });
});

describe("full pipeline: signals -> phrases -> categories", () => {
  const likes = [
    { id: "1", title: "Helldivers 2 weapon breakdown", durationSec: 900 },
    { id: "2", title: "INSANE Elden Ring Speedrun (Any%)", durationSec: 1800 },
    { id: "3", title: "Elden Ring any% world record explained", durationSec: 1200, tags: ["elden ring", "speedrun"] },
    { id: "4", title: "Elden Ring speedrun #shorts", durationSec: 30 },
    { id: "5", title: "Helldivers 2 best loadout", durationSec: 700 },
    { id: "6", title: "Elden Ring Malenia no hit", durationSec: 1500 },
  ];
  const signals = videoSignals(likes);

  it("skips Shorts by default and weights newer likes more", () => {
    expect(signals).toHaveLength(5);
    expect(signals[0].weight).toBeGreaterThan(signals[4].weight);
    expect(videoSignals(likes, { skipShorts: false })).toHaveLength(6);
  });

  it("asks Twitch about the most common phrases first", () => {
    const top = topPhrases(signals, 5);
    expect(top[0]).toBe("elden ring"); // most liked, and multi-word phrases get a boost
    expect(top).toContain("helldivers 2");
    expect(top).not.toContain("weapon");
  });

  it("credits each video to the longest phrase that is a real category", () => {
    const resolved = {
      "helldivers 2": cat("hd2", "HELLDIVERS 2"),
      helldivers: cat("hd1", "Helldivers"),
      "elden ring": cat("er", "ELDEN RING"),
      "helldivers 2 weapon": null,
    };
    const interests = scoreCategories(signals, resolved);
    expect(interests.map((i) => i.category.id)).toEqual(["er", "hd2"]); // never the first Helldivers
    expect(interests[0].format).toBe("speedrun");
    expect(interests[1].format).toBe("breakdown"); // newest Helldivers like outweighs the older "loadout" one
    expect(reasonFor(interests[0].category.name, interests[0].format)).toBe("Because you like ELDEN RING speedruns");
  });

  it("returns nothing when no phrase is a category", () => {
    expect(scoreCategories(signals, {})).toEqual([]);
  });
});

describe("matchCategory", () => {
  it("reads roman numerals and symbols the way titles write them", () => {
    expect(categoryKey("STAR WARS Battlefront II")).toBe("star wars battlefront 2");
    expect(categoryKey("Dungeons & Dragons")).toBe("dungeons and dragons");
  });

  it("matches a phrase inside a longer category name", () => {
    const results = [cat("bf1", "STAR WARS Battlefront"), cat("bf2", "STAR WARS Battlefront II")];
    expect(matchCategory("battlefront 2", results)?.id).toBe("bf2");
    expect(matchCategory("battlefront 2", results)?.exact).toBe(false);
  });

  it("prefers an exact name, then the shortest containing name", () => {
    const results = [cat("tml", "tModLoader Terraria"), cat("t", "Terraria")];
    expect(matchCategory("terraria", results)).toMatchObject({ id: "t", exact: true });
    expect(matchCategory("battlefront", [cat("a", "STAR WARS Battlefront II"), cat("b", "STAR WARS Battlefront")])?.id).toBe("b");
  });

  it("doesn't let short single words match inside other names", () => {
    expect(matchCategory("ring", [cat("rf", "Ring Fit Adventure")])).toBeNull();
    expect(matchCategory("war", [cat("gow", "God of War")])).toBeNull();
  });
});

describe("the liked videos that used to miss", () => {
  const likes = [
    { id: "1", title: "So I played Kyber Battlefront 2... and it's AMAZING" },
    { id: "2", title: "Battlefront 2 in 2025 is WILD" },
    { id: "3", title: "Kyber is the best thing to happen to this game" },
    { id: "4", title: "The Battlefront 2 Heroes nobody plays" },
    { id: "5", title: "Dumbest Helldivers 2 LOADOUTS ranked!" },
    { id: "6", title: "Can you Beat Terraria with Boss Loot Only?" },
    { id: "7", title: "Kyber Battlefront 2 heroes vs villains" },
  ];
  const bf2 = cat("bf2", "STAR WARS Battlefront II");
  const resolved = {
    "battlefront 2": bf2,
    "helldivers 2": cat("hd2", "HELLDIVERS 2"),
    terraria: cat("t", "Terraria"),
  };

  it("keeps single-word games like Terraria", () => {
    expect(topPhrases(videoSignals(likes))).toContain("terraria");
  });

  it("learns that kyber means Battlefront 2 from the other likes", () => {
    const signals = videoSignals(likes);
    expect(attributeVideos(signals, resolved)[2]?.id).toBe("bf2");
    const ids = scoreCategories(signals, resolved).map((i) => i.category.id);
    expect(ids[0]).toBe("bf2");
    expect(ids).toEqual(expect.arrayContaining(["hd2", "t"]));
  });

  it("doesn't learn from a single mention", () => {
    const signals = videoSignals([likes[0], { id: "x", title: "Kyber crystals explained" }]);
    expect(attributeVideos(signals, resolved)[1]).toBeUndefined();
  });
});

describe("franchises", () => {
  it("finds franchises by whole-word alias", () => {
    expect(franchisesInText(normalizePhrase("Andor season 2 breakdown"))).toEqual(["star-wars"]);
    expect(franchisesInText(normalizePhrase("Pokémon Nuzlocke"))).toEqual(["pokemon"]);
    expect(franchisesInText("sithlord")).toEqual([]);
    expect(franchisesOfCategory(categoryKey("STAR WARS Jedi: Survivor"))).toEqual(["star-wars"]);
  });

  const bf2 = cat("bf2", "STAR WARS Battlefront II");
  it("adds an umbrella section when interests go beyond one game", () => {
    const signals = videoSignals([
      { id: "1", title: "Battlefront 2 heroes ranked" },
      { id: "2", title: "Andor season 2 lore breakdown" },
      { id: "3", title: "Battlefront 2 is back" },
    ]);
    const attributed = attributeVideos(signals, { "battlefront 2": bf2 });
    expect(scoreFranchises(signals, attributed).map((f) => f.franchiseId)).toEqual(["star-wars"]);
  });

  it("skips it when it would just repeat one category", () => {
    const signals = videoSignals([
      { id: "1", title: "Battlefront 2 heroes ranked" },
      { id: "2", title: "Battlefront 2 is back" },
    ]);
    const attributed = attributeVideos(signals, { "battlefront 2": bf2 });
    expect(scoreFranchises(signals, attributed)).toEqual([]);
  });
});

describe("NLP noun chunks", () => {
  it("pulls game names out of shouty titles", () => {
    const chunks = nounChunks("Dumbest Helldivers 2 LOADOUTS ranked!").map(normalizePhrase);
    expect(chunks.some((c) => c.includes("helldivers 2"))).toBe(true);
  });

  it("boosts the noun-chunk phrases", () => {
    const [s] = videoSignals([{ id: "1", title: "So I played Kyber Battlefront 2" }], { nounChunks });
    expect(s.boosted.has("kyber battlefront 2")).toBe(true);
  });
});

describe("pickStreams", () => {
  const s = (login: string, viewers: number, tags: string[] = [], title = "live"): LiveStream => ({
    login,
    displayName: login,
    title,
    gameId: "er",
    gameName: "ELDEN RING",
    viewerCount: viewers,
    thumbnailUrl: "",
    tags,
  });

  it("puts format matches first, drops known creators, and caps the list", () => {
    const picked = pickStreams(
      [s("big", 50000), s("runner", 300, ["Speedrun", "English"]), s("known", 9000), s("mid", 2000), s("titled", 100, [], "Any% attempts")],
      { format: "speedrun", exclude: new Set(["known"]), perCategory: 3 },
    );
    expect(picked.map((p) => [p.login, p.formatMatch])).toEqual([
      ["runner", true],
      ["titled", true],
      ["big", false],
    ]);
  });

  it("only matches whole words in titles", () => {
    expect(matchesFormat({ tags: [], title: "anyone up for chat" }, "speedrun")).toBe(false);
  });
});
