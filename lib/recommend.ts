// Pick live streams for each interest category. Pure: the Twitch calls are passed in.

import { normalizePhrase, type Category, type Format } from "./topics";

export interface LiveStream {
  login: string;
  displayName: string;
  title: string;
  gameId: string;
  gameName: string;
  viewerCount: number;
  thumbnailUrl: string;
  tags: string[];
}

export interface Suggestion extends LiveStream {
  categoryId: string;
  /** The stream's tags match the user's favourite format for this category. */
  formatMatch: boolean;
}

export interface SuggestionGroup {
  category: Category;
  format?: Format;
  streams: Suggestion[];
}

// Twitch tags (normalized) that signal each format.
const FORMAT_TAGS: Partial<Record<Format, string[]>> = {
  speedrun: ["speedrun", "speedrunning", "speedrunner", "any"],
  guide: ["educational", "guide", "tutorial", "tips", "coaching"],
  breakdown: ["educational", "analysis", "theorycrafting"],
  challenge: ["challenge", "nohit", "hitless", "hardcore", "permadeath"],
  ranked: ["ranked", "competitive", "esports", "tryhard"],
  build: ["builds", "theorycrafting"],
  playthrough: ["blind", "firstplaythrough", "playthrough", "letsplay", "firsttime"],
  lore: ["lore"],
  modded: ["modded", "mods"],
};

const tagKey = (t: string) => normalizePhrase(t).replace(/ /g, "");

export function matchesFormat(stream: Pick<LiveStream, "tags" | "title">, format?: Format): boolean {
  const wanted = format ? FORMAT_TAGS[format] : undefined;
  if (!wanted) return false;
  const tags = new Set(stream.tags.map(tagKey));
  if (wanted.some((t) => tags.has(t))) return true;
  // Many streamers only say it in the title ("Any% speedrun attempts"). Whole words only.
  const titleWords = new Set(normalizePhrase(stream.title).split(" "));
  return wanted.some((t) => titleWords.has(t));
}

/**
 * For one category: drop streams the user already knows about, put streams
 * that match the user's format first, then the rest by viewers.
 */
export function pickStreams(
  streams: LiveStream[],
  opts: { format?: Format; exclude: Set<string>; perCategory?: number },
): Suggestion[] {
  const { format, exclude, perCategory = 3 } = opts;
  return streams
    .filter((s) => !exclude.has(s.login.toLowerCase()))
    .map((s) => ({ ...s, categoryId: s.gameId, formatMatch: matchesFormat(s, format) }))
    .sort((a, b) => Number(b.formatMatch) - Number(a.formatMatch) || b.viewerCount - a.viewerCount)
    .slice(0, perCategory);
}