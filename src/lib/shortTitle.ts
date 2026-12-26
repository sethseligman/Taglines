import suggestionCatalog from "@/data/suggestionCatalog.json";
import { numberedShortTitle, titleKey } from "@/lib/titleMatch";

/** How many catalog films each key could mean, counting full titles and numbered short titles. */
const filmsPerKey = new Map<string, Set<string>>();

function addFilm(key: string, title: string): void {
  const films = filmsPerKey.get(key) ?? new Set<string>();
  films.add(titleKey(title));
  filmsPerKey.set(key, films);
}

for (const { title } of suggestionCatalog.items) {
  addFilm(titleKey(title), title);
  const short = numberedShortTitle(title);
  if (short) addFilm(titleKey(short), title);
}

/**
 * "Terminator 2" for "Terminator 2: Judgment Day". Null when the short form could mean another
 * film, as with "300" for "300: Rise of an Empire". Server-side only: it loads the full catalog.
 */
export function safeShortTitle(title: string): string | null {
  const short = numberedShortTitle(title);
  if (!short) return null;
  const others = [...(filmsPerKey.get(titleKey(short)) ?? [])].filter((k) => k !== titleKey(title));
  return others.length === 0 ? short : null;
}
