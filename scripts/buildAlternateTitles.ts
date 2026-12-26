/**
 * Builds src/data/alternateTitles.json: other English-market names TMDB lists for each film
 * ("Three Men and a Baby" for "3 Men and a Baby"), minus any name that belongs to another film.
 * Usage: TMDB_ACCESS_TOKEN=... npm run build:alternates
 */
import { readFileSync, writeFileSync } from "node:fs";
import suggestionCatalog from "../src/data/suggestionCatalog.json";
import { alternateTitlesKey, titleKey } from "../src/lib/titleMatch";

const COUNTRIES = new Set(["US", "GB", "AU", "NZ", "IE"]);
/** Names used before release or for something other than the finished film. */
const SKIP_TYPE = /working|script|production|fake|ascii|identifier|re-?release|dvd|blu|tv|series|collection|imax|3d|cut|edition|version|shooting|spoof|nickname/i;
const SKIP_TITLE = /\b(collection|trilogy|edition|director'?s cut|extended|uncut|unrated|remastered|untitled|3d|imax|marathon|double feature)\b|\([^)]*\)|\[[^\]]*\]/i;
const CONCURRENCY = 20;

interface Film { tmdbId: number; title: string; year: number; originalTitle?: string }
interface Alternate { iso_3166_1: string; title: string; type: string }

const token = process.env.TMDB_ACCESS_TOKEN;
if (!token) throw new Error("Set TMDB_ACCESS_TOKEN");

async function tmdb<T>(path: string, attempt = 0): Promise<T | null> {
  const res = await fetch(`https://api.themoviedb.org/3${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.ok) return (await res.json()) as T;
  if (res.status === 404) return null;
  if (attempt >= 5) throw new Error(`TMDB ${res.status} for ${path}`);
  await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
  return tmdb<T>(path, attempt + 1);
}

async function eachConcurrently<T>(items: T[], run: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < items.length) await run(items[next++]!);
    })
  );
}

/** Challenge films outside the popularity-based catalog. */
async function sportsFilms(known: Set<string>): Promise<Film[]> {
  const rows = readFileSync("scripts/sportsChallengePool.csv", "utf8").trim().split("\n").slice(1);
  const wanted = rows
    .map((row) => row.match(/^\d+,"[^"]*","([^"]+)",(\d{4}),/))
    .filter((m): m is RegExpMatchArray => m !== null)
    .map((m) => ({ title: m[1]!, year: Number(m[2]) }))
    .filter((f) => !known.has(alternateTitlesKey(f.title, f.year)));
  const found: Film[] = [];
  await eachConcurrently(wanted, async (f) => {
    const res = await tmdb<{ results: { id: number; title: string }[] }>(
      `/search/movie?query=${encodeURIComponent(f.title)}&year=${f.year}`
    );
    const hit = res?.results.find((r) => titleKey(r.title) === titleKey(f.title));
    if (hit) found.push({ tmdbId: hit.id, ...f });
  });
  return found;
}

async function main() {
  const catalog = suggestionCatalog.items as Film[];
  const known = new Set(catalog.map((f) => alternateTitlesKey(f.title, f.year)));
  const films = [...catalog, ...(await sportsFilms(known))];
  const owners = new Map<string, Set<number>>();
  const own = (key: string, id: number) => owners.set(key, (owners.get(key) ?? new Set()).add(id));
  const raw = new Map<number, string[]>();

  for (const film of films) own(titleKey(film.title), film.tmdbId);
  await eachConcurrently(films, async (film) => {
    const res = await tmdb<{ titles: Alternate[] }>(`/movie/${film.tmdbId}/alternative_titles`);
    const names = (res?.titles ?? [])
      .filter((t) => COUNTRIES.has(t.iso_3166_1) && !SKIP_TYPE.test(t.type) && !SKIP_TITLE.test(t.title))
      .map((t) => t.title.trim());
    if (film.originalTitle) names.push(film.originalTitle);
    const usable = [...new Map(names.map((n) => [titleKey(n), n])).entries()].filter(
      ([key, name]) =>
        key.length >= 3 && key !== titleKey(film.title) && /^[\p{Script=Latin}\p{N}\p{P}\p{S}\s]+$/u.test(name)
    );
    raw.set(film.tmdbId, usable.map(([, name]) => name));
    for (const [key] of usable) own(key, film.tmdbId);
  });

  const output: Record<string, string[]> = {};
  for (const film of films) {
    const names = (raw.get(film.tmdbId) ?? []).filter((n) => owners.get(titleKey(n))!.size === 1);
    if (names.length > 0) output[alternateTitlesKey(film.title, film.year)] = names.sort();
  }
  const sorted = Object.fromEntries(Object.entries(output).sort(([a], [b]) => a.localeCompare(b, "en")));
  writeFileSync("src/data/alternateTitles.json", `${JSON.stringify(sorted, null, 1)}\n`);
  console.log(`${films.length} films checked, ${Object.keys(sorted).length} with other names`);
}

void main();
