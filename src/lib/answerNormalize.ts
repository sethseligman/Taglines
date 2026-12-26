import { looseTitleKey, titleKey } from "@/lib/titleMatch";

/**
 * Normalize user guess and accepted answers for comparison.
 * - Ignore capitalization
 * - Ignore punctuation (apostrophes, periods, hyphens, etc.)
 * - Collapse whitespace
 * - Optional: strip leading "the", normalize "part i/ii" and subtitle omissions
 */

const PUNCTUATION_REGEX = /[''’.,\-:;!?()\[\]{}"\/\\@#$%^&*+=]/g;
const MULTI_SPACE_REGEX = /\s+/g;
const LEADING_THE_REGEX = /^the\s+/i;

/**
 * Normalize a string for answer comparison.
 * Lowercase, strip punctuation, collapse spaces, optional leading "the" removal.
 */
export function normalizeAnswer(value: string): string {
  if (!value || typeof value !== "string") return "";
  let s = value
    .trim()
    .toLowerCase()
    .replace(PUNCTUATION_REGEX, " ")
    .replace(MULTI_SPACE_REGEX, " ")
    .trim();
  // Optional: treat "the x" same as "x"
  s = s.replace(LEADING_THE_REGEX, "");
  return s.trim();
}

/**
 * Apply subtitle omissions: "e.t. the extra-terrestrial" -> "e t the extra terrestrial"
 * and we also accept "e t" or "et" for short. So when comparing we normalize both sides.
 * Additional: "part i" / "part 1" / "part one" equivalence (optional).
 */
function normalizePartSuffix(s: string): string {
  return s
    .replace(/\bpart\s+i\b/gi, "part 1")
    .replace(/\bpart\s+ii\b/gi, "part 2")
    .replace(/\bpart\s+iii\b/gi, "part 3")
    .replace(/\bpart\s+iv\b/gi, "part 4")
    .replace(/\bpart\s+one\b/gi, "part 1")
    .replace(/\bpart\s+two\b/gi, "part 2");
}

/**
 * Autocomplete-only normalization: strip punctuation entirely (not to spaces),
 * collapse whitespace, lowercase. Display titles stay unchanged; use only when matching.
 */
export function normalizeForAutocompleteMatch(value: string): string {
  if (!value || typeof value !== "string") return "";
  return value
    .trim()
    .toLowerCase()
    .replace(PUNCTUATION_REGEX, "")
    .replace(MULTI_SPACE_REGEX, " ")
    .trim();
}

/**
 * Full normalization for comparison (includes part number variants).
 */
export function normalizeForComparison(value: string): string {
  const step1 = normalizeAnswer(value);
  return normalizePartSuffix(step1);
}

/** Spelling mistakes allowed in a guess. Short titles get none: "Heat" is not "Heart". */
export function typoTolerance(key: string): number {
  if (key.length < 6) return 0;
  return key.length < 10 ? 1 : 2;
}

const digitsOf = (key: string) => key.replace(/\D+/g, " ").trim();

/**
 * Check if a user guess matches any of the accepted answers (or the title).
 * Spelling variants (Rocky 3 / Rocky III) are handled by titleKey. A missing small word or a typo
 * also counts, unless the guess is at least as close to another film (confusableTitles).
 */
export function isGuessCorrect(
  guess: string,
  acceptedAnswers: string[],
  canonicalTitle?: string,
  confusableTitles: string[] = []
): boolean {
  const guessKey = titleKey(guess);
  if (!guessKey) return false;
  const answers = canonicalTitle ? [canonicalTitle, ...acceptedAnswers] : acceptedAnswers;
  const answerKeys = answers.map(titleKey);
  if (answerKeys.includes(guessKey)) return true;

  const otherKeys = confusableTitles.map(titleKey);
  if (otherKeys.includes(guessKey)) return false;

  const guessLoose = looseTitleKey(guess);
  if (answers.some((a) => looseTitleKey(a) === guessLoose)) return true;
  if (confusableTitles.some((t) => looseTitleKey(t) === guessLoose)) return false;

  const distances = answerKeys
    .filter((key) => digitsOf(key) === digitsOf(guessKey))
    .filter((key) => Math.abs(key.length - guessKey.length) <= typoTolerance(key))
    .map((key) => ({ distance: simpleEditDistance(guessKey, key), allowed: typoTolerance(key) }))
    .filter(({ distance, allowed }) => distance <= allowed)
    .map(({ distance }) => distance);
  if (distances.length === 0) return false;
  const nearest = Math.min(...distances);
  return otherKeys.every((key) => simpleEditDistance(guessKey, key) > nearest);
}

/**
 * Returns the closest accepted answer (or title) if the guess is very close.
 * Used for "Did you mean X?" when the guess doesn't match.
 * Checks: exact normalized match (handled elsewhere), contains, or short edit distance.
 */
export function getDidYouMean(
  guess: string,
  acceptedAnswers: string[],
  canonicalTitle?: string
): string | null {
  const normalizedGuess = normalizeForComparison(guess);
  if (!normalizedGuess || normalizedGuess.length < 2) return null;
  const candidates = canonicalTitle
    ? [canonicalTitle, ...acceptedAnswers]
    : acceptedAnswers;
  let best: string | null = null;
  let bestScore = 0;
  for (const c of candidates) {
    const norm = normalizeForComparison(c);
    if (norm === normalizedGuess) return null; // exact match, no "did you mean"
    if (norm.includes(normalizedGuess) || normalizedGuess.includes(norm)) {
      const score = Math.min(norm.length, normalizedGuess.length);
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    } else {
      const distance = simpleEditDistance(normalizedGuess, norm);
      const maxLen = Math.max(normalizedGuess.length, norm.length);
      const similarity = 1 - distance / maxLen;
      if (similarity >= 0.75 && similarity > bestScore) {
        bestScore = similarity;
        best = c;
      }
    }
  }
  return best;
}

export function simpleEditDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current.push(Math.min(previous[j]! + 1, current[j - 1]! + 1, previous[j - 1]! + cost));
    }
    previous = current;
  }
  return previous[b.length]!;
}
