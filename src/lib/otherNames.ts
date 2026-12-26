import alternateTitles from "@/data/alternateTitles.json";
import suggestionCatalog from "@/data/suggestionCatalog.json";
import { simpleEditDistance, typoTolerance } from "@/lib/answerNormalize";
import {
  alternateTitlesKey,
  looseTitleKey,
  numberedShortTitle,
  titleKey,
} from "@/lib/titleMatch";

/** Server-side only: loads the full film catalog. */

interface Film {
  title: string;
  year: number;
}

/** Names people use that TMDB doesn't list, keyed by title. */
const POPULAR_NAMES: Record<string, string[]> = {
  "Star Wars": ["A New Hope", "Star Wars: A New Hope", "Star Wars: Episode IV - A New Hope"],
  "Terminator 2: Judgment Day": ["T2", "T2: Judgment Day"],
  "The Silence of the Lambs": ["Silence of the Lamb"],
  "One Flew Over the Cuckoo's Nest": ["Cuckoo's Nest"],
  "Monty Python and the Holy Grail": ["Holy Grail"],
  "National Lampoon's Animal House": ["Animal House"],
  "National Lampoon's Vacation": ["Vacation"],
  "National Lampoon's Christmas Vacation": ["Christmas Vacation"],
  "Ferris Bueller's Day Off": ["Ferris Bueller"],
  "Who Framed Roger Rabbit": ["Roger Rabbit"],
  "Butch Cassidy and the Sundance Kid": ["Butch Cassidy"],
  "Willy Wonka & the Chocolate Factory": ["Willy Wonka"],
  "The Rocky Horror Picture Show": ["Rocky Horror"],
  "The Shawshank Redemption": ["Shawshank"],
  "Talladega Nights: The Ballad of Ricky Bobby": ["Ricky Bobby"],
  "O Brother, Where Art Thou?": ["Oh Brother Where Art Thou"],
  "Harry Potter and the Philosopher's Stone": ["Harry Potter and the Sorcerer's Stone"],
};

/** Subtitles too generic to name one film on their own. */
const GENERIC_SUBTITLE = /^(the )?(movie|beginning|sequel|next generation|final chapter|(part|chapter|volume|episode) \w+)$/i;

const films = suggestionCatalog.items as Film[];

type Claims = Map<string, Set<string>>;
/** Films each key could mean by their own title or part of it. */
const titleClaims: Claims = new Map();
/** Films each key could mean by a listed name. Weaker: TMDB lists "Star Trek 2" for a 2013 film. */
const listedClaims: Claims = new Map();
/** Earliest year of the films whose title starts with a series name ("Pirates of the Caribbean"). */
const firstYearInSeries = new Map<string, number>();

function subtitleParts(title: string): { base: string; subtitle: string }[] {
  return [...title.matchAll(/:\s|\s[-–]\s|,?\s+or:?\s+\(?/g)].map((b) => ({
    base: title.slice(0, b.index),
    subtitle: title.slice(b.index + b[0].length).replace(/\)$/, ""),
  }));
}

function claim(claims: Claims, name: string, film: Film): void {
  const key = titleKey(name);
  const owners = claims.get(key) ?? new Set<string>();
  owners.add(titleKey(film.title));
  claims.set(key, owners);
}

function listedNames(film: Film): string[] {
  const listed = alternateTitles as Record<string, string[]>;
  // Release years differ by one between sources.
  const names = [0, -1, 1]
    .map((offset) => listed[alternateTitlesKey(film.title, film.year + offset)])
    .find(Boolean);
  return [...(names ?? []), ...(POPULAR_NAMES[film.title] ?? [])];
}

function shortNames(film: Film): { series: string[]; own: string[] } {
  const parts = subtitleParts(film.title);
  const numbered = numberedShortTitle(film.title);
  return {
    series: parts.map((p) => p.base).filter((base) => titleKey(base).length >= 4),
    own: [
      ...(numbered ? [numbered] : []),
      ...parts
        .map((p) => p.subtitle)
        .filter((s) => titleKey(s).length >= 5 && !GENERIC_SUBTITLE.test(s)),
    ],
  };
}

for (const film of films) {
  const { series, own } = shortNames(film);
  for (const name of [film.title, ...own]) claim(titleClaims, name, film);
  for (const name of listedNames(film)) claim(listedClaims, name, film);
  for (const name of series) {
    const key = titleKey(name);
    firstYearInSeries.set(key, Math.min(firstYearInSeries.get(key) ?? Infinity, film.year));
  }
}

function noOtherFilmClaims(claims: Claims, name: string, film: Film): boolean {
  return [...(claims.get(titleKey(name)) ?? [])].every((k) => k === titleKey(film.title));
}

/**
 * Other names that can only mean this film: listed alternate titles, "Terminator 2", "Fury Road",
 * and the bare series name for the first film in a series ("Pirates of the Caribbean").
 */
export function otherNames(title: string, year: number): string[] {
  const film = { title, year };
  const { series, own } = shortNames(film);
  const seriesNames = series.filter((name) => year <= (firstYearInSeries.get(titleKey(name)) ?? year));
  const candidates = [
    ...[...own, ...seriesNames].filter((name) => noOtherFilmClaims(titleClaims, name, film)),
    ...listedNames(film).filter(
      (name) =>
        noOtherFilmClaims(titleClaims, name, film) && noOtherFilmClaims(listedClaims, name, film)
    ),
  ];
  const seen = new Set([titleKey(title)]);
  return candidates.filter((name) => {
    const key = titleKey(name);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const catalogKeys = [...new Map(films.map((f) => [titleKey(f.title), f.title])).entries()].map(
  ([key, title]) => ({ key, title, loose: looseTitleKey(title) })
);

/** Other catalog films a slightly wrong spelling of these names could mean. */
export function confusableTitles(names: string[]): string[] {
  const answers = names.map((name) => ({ key: titleKey(name), loose: looseTitleKey(name) }));
  const answerKeys = new Set(answers.map((a) => a.key));
  return catalogKeys
    .filter(({ key }) => !answerKeys.has(key))
    .filter(({ key, loose }) =>
      answers.some((a) => {
        if (a.loose === loose) return true;
        const reach = 2 * typoTolerance(a.key);
        return Math.abs(a.key.length - key.length) <= reach && simpleEditDistance(a.key, key) <= reach;
      })
    )
    .map(({ title }) => title);
}
