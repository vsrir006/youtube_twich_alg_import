// Umbrella interests: franchises that span many games, shows and videos.
// `aliases` are matched as whole words in a liked video's normalized title and tags.
// `categoryMatch` picks this franchise's Twitch categories by name
// ("star wars" -> "STAR WARS Battlefront II", "STAR WARS Jedi: Survivor", "LEGO Star Wars...").
// The list is deliberately small and easy to extend.

export interface Franchise {
  id: string;
  name: string;
  /** What to search Twitch categories for. */
  search: string;
  categoryMatch: string[];
  aliases: string[];
}

export const FRANCHISES: Franchise[] = [
  {
    id: "star-wars",
    name: "Star Wars",
    search: "star wars",
    categoryMatch: ["star wars"],
    aliases: [
      "star wars", "jedi", "sith", "mandalorian", "andor", "darth vader", "skywalker", "kyber", "clone wars",
      "boba fett", "ahsoka", "lightsaber", "battlefront", "kotor", "knights of the old republic", "obi wan",
    ],
  },
  {
    id: "marvel",
    name: "Marvel",
    search: "marvel",
    categoryMatch: ["marvel", "spider man", "x men", "avengers", "guardians of the galaxy", "wolverine"],
    aliases: [
      "marvel", "mcu", "avengers", "spider man", "spiderman", "x men", "wolverine", "deadpool", "iron man",
      "captain america", "guardians of the galaxy", "fantastic four", "black panther", "thanos", "marvel rivals",
    ],
  },
  {
    id: "dc",
    name: "DC",
    search: "batman",
    categoryMatch: ["batman", "dc", "suicide squad", "gotham", "injustice", "superman"],
    aliases: ["batman", "superman", "dc comics", "justice league", "joker", "gotham", "harley quinn", "suicide squad", "arkham"],
  },
  {
    id: "pokemon",
    name: "Pokémon",
    search: "pokemon",
    categoryMatch: ["pokemon"],
    aliases: ["pokemon", "pikachu", "pokedex", "nuzlocke", "shiny hunting"],
  },
  {
    id: "zelda",
    name: "Zelda",
    search: "zelda",
    categoryMatch: ["zelda"],
    aliases: ["zelda", "hyrule", "tears of the kingdom", "breath of the wild", "totk", "botw", "ocarina of time"],
  },
  {
    id: "mario",
    name: "Mario",
    search: "mario",
    categoryMatch: ["mario"],
    aliases: ["mario", "luigi", "bowser", "mario kart", "smash bros"],
  },
  {
    id: "call-of-duty",
    name: "Call of Duty",
    search: "call of duty",
    categoryMatch: ["call of duty"],
    aliases: ["call of duty", "cod", "warzone", "modern warfare", "black ops"],
  },
  {
    id: "final-fantasy",
    name: "Final Fantasy",
    search: "final fantasy",
    categoryMatch: ["final fantasy"],
    aliases: ["final fantasy", "ffxiv", "ff14", "ff7", "ffvii", "ff16", "ffxvi"],
  },
  {
    id: "warhammer",
    name: "Warhammer",
    search: "warhammer",
    categoryMatch: ["warhammer"],
    aliases: ["warhammer", "40k", "space marine", "space marines", "imperium", "ultramarines"],
  },
  {
    id: "lotr",
    name: "The Lord of the Rings",
    search: "lord of the rings",
    categoryMatch: ["lord of the rings", "middle earth", "hobbit"],
    aliases: ["lord of the rings", "lotr", "middle earth", "tolkien", "hobbit", "gandalf"],
  },
  {
    id: "harry-potter",
    name: "Harry Potter",
    search: "harry potter",
    categoryMatch: ["harry potter", "hogwarts"],
    aliases: ["harry potter", "hogwarts", "wizarding world", "quidditch"],
  },
  {
    id: "halo",
    name: "Halo",
    search: "halo",
    categoryMatch: ["halo"],
    aliases: ["halo", "master chief", "halo infinite"],
  },
  {
    id: "souls",
    name: "Souls-likes",
    search: "souls",
    categoryMatch: ["dark souls", "elden ring", "sekiro", "bloodborne", "demons souls", "lies of p"],
    aliases: ["dark souls", "elden ring", "sekiro", "bloodborne", "soulslike", "souls like", "fromsoftware", "lies of p"],
  },
];

export const FRANCHISE_IDS = new Set(FRANCHISES.map((f) => f.id));

/** Whole-phrase test on already-normalized text ("a b c" contains "b c"). */
export function containsPhrase(normalizedText: string, phrase: string): boolean {
  return ` ${normalizedText} `.includes(` ${phrase} `);
}

/** Franchises mentioned in normalized text (title + tags). */
export function franchisesInText(normalizedText: string): string[] {
  return FRANCHISES.filter((f) => f.aliases.some((a) => containsPhrase(normalizedText, a))).map((f) => f.id);
}

/** Franchises a Twitch category belongs to, by its normalized name. */
export function franchisesOfCategory(normalizedCategoryName: string): string[] {
  return FRANCHISES.filter((f) => f.categoryMatch.some((m) => containsPhrase(normalizedCategoryName, m))).map(
    (f) => f.id,
  );
}

export function franchiseById(id: string): Franchise | undefined {
  return FRANCHISES.find((f) => f.id === id);
}
