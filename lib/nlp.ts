// Noun chunks from a video title, using compromise (a small rule-based NLP library that
// runs in the browser: no API, no cost, nothing leaves the page).
// Loaded with a dynamic import so it doesn't weigh down the first page load.

import nlp from "compromise";

/** "INSANE Elden Ring Speedrun" -> "Insane Elden Ring Speedrun": shouting confuses the tagger. */
function calmCaps(title: string): string {
  return title.replace(/\b[A-Z]{4,}\b/g, (w) => w[0] + w.slice(1).toLowerCase());
}

export function nounChunks(title: string): string[] {
  const doc = nlp(calmCaps(title));
  const chunks = new Set<string>([
    ...(doc.nouns().out("array") as string[]),
    // Proper names with a trailing number: "Helldivers 2", "Battlefront 2".
    ...(doc.match("#ProperNoun+ #Value?").out("array") as string[]),
  ]);
  return [...chunks].filter((c) => c.trim().length > 1);
}
