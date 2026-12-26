/** Checks title matching: known pairs, then every film in the suggestion catalog for collisions. */
import suggestionCatalog from "../src/data/suggestionCatalog.json";
import { isGuessCorrect } from "../src/lib/answerNormalize";
import { getPrecisionSuggestions } from "../src/lib/autocompleteMatch";
import { safeShortTitle } from "../src/lib/shortTitle";
import { titleKey } from "../src/lib/titleMatch";

const accepts = (guess: string, title: string) =>
  isGuessCorrect(guess, [safeShortTitle(title) ?? title], title);

const SAME: [string, string][] = [
  ["Rocky 3", "Rocky III"],
  ["rocky three", "Rocky III"],
  ["Rocky V", "Rocky 5"],
  ["godfather 2", "The Godfather Part II"],
  ["The Godfather Part Two", "The Godfather Part II"],
  ["Back to the Future 3", "Back to the Future Part III"],
  ["Star Wars Episode 1 The Phantom Menace", "Star Wars: Episode I - The Phantom Menace"],
  ["Star Trek 2", "Star Trek II: The Wrath of Khan"],
  ["terminator 2", "Terminator 2: Judgment Day"],
  ["madagascar 3", "Madagascar 3: Europe's Most Wanted"],
  ["john wick 3", "John Wick: Chapter 3 - Parabellum"],
  ["kill bill 1", "Kill Bill: Vol. 1"],
  ["oceans 11", "Ocean's Eleven"],
  ["12 monkeys", "Twelve Monkeys"],
  ["seven", "Se7en"],
  ["twenty eight days later", "28 Days Later"],
  ["ET the extraterrestrial", "E.T. the Extra-Terrestrial"],
  ["spiderman 2", "Spider-Man 2"],
  ["Mr and Mrs Smith", "Mr. & Mrs. Smith"],
  ["Doctor Strangelove or How I Learned to Stop Worrying and Love the Bomb",
    "Dr. Strangelove or: How I Learned to Stop Worrying and Love the Bomb"],
  ["amelie", "Amélie"],
  ["alien 3", "Alien³"],
  ["VHS", "V/H/S"],
  ["AXL", "A-X-L"],
];
const DIFFERENT: [string, string][] = [
  ["Rocky", "Rocky III"],
  ["Rocky 2", "Rocky III"],
  ["Rocky 4", "Rocky III"],
  ["Rocky 3", "Rocky"],
  ["Madagascar 2", "Madagascar 3: Europe's Most Wanted"],
  ["The Godfather", "The Godfather Part II"],
  ["Kill Bill", "Kill Bill: Vol. 2"],
  ["300", "300: Rise of an Empire"],
  ["Breaking Dawn Part 1", "The Twilight Saga: Breaking Dawn - Part 2"],
  ["28 Days Later", "28 Weeks Later"],
  ["", "Rocky III"],
];

let failures = 0;
const fail = (message: string) => {
  failures++;
  console.error(`FAIL ${message}`);
};

for (const [guess, title] of SAME) if (!accepts(guess, title)) fail(`"${guess}" should match "${title}"`);
for (const [guess, title] of DIFFERENT) if (accepts(guess, title)) fail(`"${guess}" must not match "${title}"`);

const titles = [...new Set(suggestionCatalog.items.map((m) => m.title))];
const byKey = new Map<string, string[]>();
let shortForms = 0;
for (const title of titles) {
  const key = titleKey(title);
  if (!key) fail(`"${title}" has no key`);
  byKey.set(key, [...(byKey.get(key) ?? []), title]);
}
for (const title of titles) {
  const short = safeShortTitle(title);
  if (!short) continue;
  shortForms++;
  const clash = (byKey.get(titleKey(short)) ?? []).find((t) => titleKey(t) !== titleKey(title));
  if (clash) fail(`short form "${short}" of "${title}" is also "${clash}"`);
}
const shared = [...byKey.values()].filter((group) => group.length > 1);
console.log(`${titles.length} titles, ${shortForms} numbered short forms`);
console.log("Different spellings treated as one title (review these):");
for (const group of shared) console.log(`  ${group.join(" = ")}`);

const top = getPrecisionSuggestions("Rocky 3", suggestionCatalog.items)[0]?.title;
if (top !== "Rocky III") fail(`"Rocky 3" suggests "${top}" first`);

if (failures > 0) process.exit(1);
console.log("All title checks passed.");
