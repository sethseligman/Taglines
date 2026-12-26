/** Checks title matching: known pairs, then every film in the suggestion catalog for collisions. */
import suggestionCatalog from "../src/data/suggestionCatalog.json";
import { isGuessCorrect } from "../src/lib/answerNormalize";
import { getPrecisionSuggestions } from "../src/lib/autocompleteMatch";
import { confusableTitles, otherNames } from "../src/lib/otherNames";
import { titleKey } from "../src/lib/titleMatch";

const films = suggestionCatalog.items as { title: string; year: number }[];

function answersFor(title: string, year: number) {
  const names = [title, ...otherNames(title, year)];
  return { names, confusable: confusableTitles(names) };
}

/** Same call as the game. For titles shared by remakes, any of the films may accept the guess. */
function accepts(guess: string, title: string): boolean {
  const versions = films.filter((f) => f.title === title);
  if (versions.length === 0) versions.push({ title, year: 0 });
  return versions.some((f) => {
    const { names, confusable } = answersFor(f.title, f.year);
    return isGuessCorrect(guess, names, title, confusable);
  });
}

const SAME: [string, string][] = [
  ["Three men and a baby", "Three Men and a Baby"],
  ["three men and baby", "Three Men and a Baby"],
  ["three men a baby", "Three Men and a Baby"],
  ["3 men and a baby", "Three Men and a Baby"],
  ["Inglorious Basterds", "Inglourious Basterds"],
  ["Inglorious Bastards", "Inglourious Basterds"],
  ["Borat", "Borat: Cultural Learnings of America for Make Benefit Glorious Nation of Kazakhstan"],
  ["Dr Strangelove", "Dr. Strangelove or: How I Learned to Stop Worrying and Love the Bomb"],
  ["Birdman", "Birdman or (The Unexpected Virtue of Ignorance)"],
  ["Fury Road", "Mad Max: Fury Road"],
  ["The Road Warrior", "Mad Max 2"],
  ["The Phantom Menace", "Star Wars: Episode I - The Phantom Menace"],
  ["A New Hope", "Star Wars"],
  ["Empire Strikes Back", "The Empire Strikes Back"],
  ["Pirates of the Caribbean", "Pirates of the Caribbean: The Curse of the Black Pearl"],
  ["Anchorman", "Anchorman: The Legend of Ron Burgundy"],
  ["Christmas Vacation", "National Lampoon's Christmas Vacation"],
  ["Friday the Thirteenth", "Friday the 13th"],
  ["101 Dalmatians", "One Hundred and One Dalmatians"],
  ["Shawshank Redemtion", "The Shawshank Redemption"],
  ["Silence of Lambs", "The Silence of the Lambs"],
  ["Ratatoullie", "Ratatouille"],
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
  ["Alien", "Aliens"],
  ["Aliens", "Alien"],
  ["Fast & Furious", "The Fast and the Furious"],
  ["Mad Max", "Mad Max: Fury Road"],
  ["Pirates of the Caribbean", "Pirates of the Caribbean: Dead Man's Chest"],
  ["Star Wars", "Star Wars: Episode I - The Phantom Menace"],
  ["Night Hunter", "The Night of the Hunter"],
  ["21 Jump Street", "22 Jump Street"],
  ["Heart", "Heat"],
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

const titles = [...new Set(films.map((f) => f.title))];
const byKey = new Map<string, string[]>();
for (const title of titles) {
  const key = titleKey(title);
  if (!key) fail(`"${title}" has no key`);
  byKey.set(key, [...(byKey.get(key) ?? []), title]);
}

// No film may accept another film's exact title. confusableTitles holds every title in typo range.
let extraNames = 0;
for (const { title, year } of films) {
  const { names, confusable } = answersFor(title, year);
  extraNames += names.length - 1;
  for (const name of names) {
    const clash = (byKey.get(titleKey(name)) ?? []).find((t) => titleKey(t) !== titleKey(title));
    if (clash) fail(`"${name}" for "${title}" is also "${clash}"`);
  }
  for (const other of confusable) {
    if (isGuessCorrect(other, names, title, confusable)) fail(`"${title}" accepts "${other}"`);
  }
}
const shared = [...byKey.values()].filter((group) => group.length > 1);
console.log(`${titles.length} titles, ${extraNames} other names`);
console.log("Different spellings treated as one title (review these):");
for (const group of shared) console.log(`  ${group.join(" = ")}`);

for (const [query, expected] of [
  ["Rocky 3", "Rocky III"],
  ["three men and baby", "Three Men and a Baby"],
  ["the road warrior", "Mad Max 2"],
  ["inglorious basterds", "Inglourious Basterds"],
]) {
  const top = getPrecisionSuggestions(query!, suggestionCatalog.items)[0]?.title;
  if (top !== expected) fail(`"${query}" suggests "${top}" first, not "${expected}"`);
}

if (failures > 0) process.exit(1);
console.log("All title checks passed.");
