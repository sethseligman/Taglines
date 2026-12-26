/**
 * Decides when two spellings are the same film title.
 * Both the guess and the answer are reduced to a key; equal keys mean the same title.
 * "Rocky 3", "Rocky III" and "rocky three" share a key. "Rocky" and "Rocky IV" do not.
 */

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19,
};
const TENS_WORDS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const ROMAN_NUMERALS = [
  "", "i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x",
  "xi", "xii", "xiii", "xiv", "xv", "xvi", "xvii", "xviii", "xix", "xx",
];
const ORDINAL_WORDS: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9,
  tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13,
};
/** Words people leave out: "Three Men and Baby". */
const SMALL_WORDS = new Set(["a", "an", "the", "and", "of"]);
/** Words that only introduce a sequel number: "The Godfather Part II" is also "Godfather 2". */
const SEQUEL_MARKERS = new Set(["part", "pt", "volume", "vol", "chapter", "episode"]);
const SAME_WORD: Record<string, string> = {
  doctor: "dr", mister: "mr", saint: "st", versus: "vs",
  // Stylized spellings people type normally.
  se7en: "seven", thir13en: "thirteen", m3gan: "megan", s1m0ne: "simone",
};

function toTokens(title: string): string[] {
  const tokens = title
    .replace(/[¢]/g, "c")
    .normalize("NFKD") // é → e, ² → 2
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/æ/g, "ae")
    .replace(/œ/g, "oe")
    .replace(/ø/g, "o")
    .replace(/ß/g, "ss")
    .replace(/['’‘`]/g, "")
    .replace(/[&+]/g, " and ")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((token) => SAME_WORD[token] ?? token);
  return tokens.length > 1 && tokens[0] === "the" ? tokens.slice(1) : tokens;
}

function romanValue(tokens: string[], i: number): number | null {
  if (i === 0) return null; // "V for Vendetta", "X-Men"
  const value = ROMAN_NUMERALS.indexOf(tokens[i]!);
  if (value < 1) return null;
  const previous = tokens[i - 1]!;
  if (value === 1) return SEQUEL_MARKERS.has(previous) ? 1 : null; // "I" is usually the pronoun
  if (tokens[i]!.length === 1 && previous.length === 1) return null; // initials: "A-X-L"
  return value;
}

/** "101" for "one hundred and one", starting at the word before "hundred". */
function hundredsAt(tokens: string[], i: number): { value: number; length: number } | null {
  const hundreds = tokens[i] === "a" ? 1 : NUMBER_WORDS[tokens[i]!];
  if (hundreds === undefined || tokens[i + 1] !== "hundred") return null;
  const unitAt = tokens[i + 2] === "and" ? i + 3 : i + 2;
  const unit = NUMBER_WORDS[tokens[unitAt] ?? ""];
  return unit === undefined
    ? { value: hundreds * 100, length: 2 }
    : { value: hundreds * 100 + unit, length: unitAt + 1 - i };
}

function dropSmallWords(tokens: string[]): string[] {
  const kept = tokens.filter((token) => !SMALL_WORDS.has(token));
  return kept.length > 0 ? kept : tokens;
}

function numberTokens(title: string): string[] {
  const tokens = toTokens(title ?? "");
  const numbered: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    const hundreds = hundredsAt(tokens, i);
    if (hundreds) {
      numbered.push(String(hundreds.value));
      i += hundreds.length - 1;
      continue;
    }
    const ordinal = ORDINAL_WORDS[token] ?? Number(/^(\d+)(?:st|nd|rd|th)$/.exec(token)?.[1] ?? NaN);
    if (!Number.isNaN(ordinal)) {
      numbered.push(`${ordinal}th`);
      continue;
    }
    const tens = TENS_WORDS[token];
    if (tens !== undefined) {
      const unit = NUMBER_WORDS[tokens[i + 1] ?? ""];
      if (unit !== undefined && unit < 10) {
        numbered.push(String(tens + unit));
        i++;
      } else {
        numbered.push(String(tens));
      }
      continue;
    }
    numbered.push(String(NUMBER_WORDS[token] ?? romanValue(tokens, i) ?? token));
  }
  return numbered.filter((token, i) => {
    const introducesNumber =
      i > 0 && SEQUEL_MARKERS.has(token) && /^\d+$/.test(numbered[i + 1] ?? "");
    return !introducesNumber;
  });
}

/** Comparison key for a title. Empty when there is nothing to compare. */
export function titleKey(title: string): string {
  return numberTokens(title).join("");
}

/**
 * titleKey without a/an/the/and/of. Different films can share it ("Fast & Furious" and "The Fast
 * and the Furious"), so check it against the films it could be confused with.
 */
export function looseTitleKey(title: string): string {
  return dropSmallWords(numberTokens(title)).join("");
}

/**
 * The part before the subtitle when it ends in a number:
 * "Terminator 2: Judgment Day" → "Terminator 2". Null when there is no such short form.
 */
export function numberedShortTitle(title: string): string | null {
  // Try each subtitle break: "John Wick: Chapter 3 - Parabellum" → "John Wick: Chapter 3".
  const breaks = [...title.matchAll(/:\s|\s[-–]\s/g)];
  for (const b of breaks) {
    const base = title.slice(0, b.index);
    if (/\d$/.test(titleKey(base))) return base;
  }
  return null;
}

/** Lookup key for a film in alternateTitles.json. */
export function alternateTitlesKey(title: string, year: number): string {
  return `${titleKey(title)}::${year}`;
}
