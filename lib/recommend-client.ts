// Browser side of recommendations: liked videos -> topics -> categories -> live streams.
// Titles and tags stay in the browser; the server only sees short topic phrases,
// category ids and the Twitch logins to leave out.

import { franchiseById } from "./franchises";
import { MatchApiError } from "./match-client";
import type { Suggestion } from "./recommend";
import {
  attributeVideos,
  reasonFor,
  scoreCategories,
  scoreFranchises,
  topPhrases,
  videoSignals,
  type Category,
  type CategoryInterest,
  type LikedVideo,
} from "./topics";

export interface SuggestionSection {
  key: string;
  title: string;
  streams: Suggestion[];
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new MatchApiError("Couldn't reach the server. Check your connection.");
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new MatchApiError(data.error ?? "Twitch lookup failed, try again shortly.");
  return data;
}

/** The NLP library is ~340 KB, so it's fetched only once someone actually asks for suggestions. */
async function loadNounChunks(): Promise<((title: string) => string[]) | undefined> {
  try {
    return (await import("./nlp")).nounChunks;
  } catch {
    return undefined; // Suggestions still work without the boost.
  }
}

export async function getSuggestions(
  likes: LikedVideo[],
  excludeLogins: string[],
  onStep?: (step: "topics" | "streams") => void,
): Promise<{ sections: SuggestionSection[]; interests: CategoryInterest[] }> {
  const signals = videoSignals(likes, { nounChunks: await loadNounChunks() });
  const phrases = topPhrases(signals, 40);
  if (phrases.length === 0) return { sections: [], interests: [] };

  onStep?.("topics");
  const { resolved } = await postJson<{ resolved: Record<string, Category | null> }>("/api/categories", {
    phrases,
  });
  const attributed = attributeVideos(signals, resolved);
  const interests = scoreCategories(signals, resolved, 5, attributed);
  const franchises = scoreFranchises(signals, attributed);
  if (interests.length === 0 && franchises.length === 0) return { sections: [], interests };

  onStep?.("streams");
  const { groups } = await postJson<{
    groups: { categoryId?: string; franchiseId?: string; streams: Suggestion[] }[];
  }>("/api/recommend", {
    interests: interests.map((i) => ({ id: i.category.id, weight: i.weight, format: i.format })),
    franchises: franchises.map((f) => ({ id: f.franchiseId, weight: f.weight, format: f.format })),
    excludeLogins: excludeLogins.slice(0, 1000),
  });

  const weighted = [
    ...interests.map((i) => ({
      weight: i.weight,
      key: `c:${i.category.id}`,
      title: reasonFor(i.category.name, i.format),
      streams: groups.find((g) => g.categoryId === i.category.id)?.streams ?? [],
    })),
    ...franchises.map((f) => ({
      weight: f.weight,
      key: `f:${f.franchiseId}`,
      title: reasonFor(franchiseById(f.franchiseId)?.name ?? f.franchiseId, f.format),
      streams: groups.find((g) => g.franchiseId === f.franchiseId)?.streams ?? [],
    })),
  ];
  const sections = weighted
    .filter((s) => s.streams.length > 0)
    .sort((a, b) => b.weight - a.weight)
    .map(({ key, title, streams }) => ({ key, title, streams }));
  return { sections, interests };
}