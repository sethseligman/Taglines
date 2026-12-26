import { normalizeForAutocompleteMatch } from "@/lib/answerNormalize";
import { otherNames } from "@/lib/otherNames";
import { looseTitleKey, titleKey } from "@/lib/titleMatch";
import type { SuggestionCatalogItem } from "@/types/suggestion";

/** Minimum characters before any suggestions appear (after normalization). */
const MIN_QUERY_LEN = 2;

/** Maximum suggestions to show; only high-confidence. */
const MAX_SUGGESTIONS = 5;

/** Minimum score (0–100) to show a suggestion. Weak matches are excluded. */
const MIN_SCORE_THRESHOLD = 60;

/** The query is this title in another spelling ("Rocky 3" for "Rocky III"): always ranks first. */
const SAME_TITLE_SCORE = 300;
/** The query is another name of this film ("The Road Warrior" for "Mad Max 2"). */
const OTHER_NAME_SCORE = 250;
/** The query only leaves out small words ("Three Men and Baby"). */
const LOOSE_TITLE_SCORE = 240;
/** The query starts a name of this film in another spelling ("3 men" for "Three Men and a Baby"). */
const NAME_PREFIX_SCORE = 100;
const MIN_NAME_PREFIX_LEN = 4;

interface TitleKeys {
  full: string;
  loose: string;
  others: string[];
}

const titleKeys = new Map<string, TitleKeys>();

function keysFor({ title, year }: SuggestionCatalogItem): TitleKeys {
  const id = `${title}::${year}`;
  let keys = titleKeys.get(id);
  if (!keys) {
    keys = {
      full: titleKey(title),
      loose: looseTitleKey(title),
      others: otherNames(title, year).map(titleKey),
    };
    titleKeys.set(id, keys);
  }
  return keys;
}

/** Generic words that should not trigger broad suggestions. */
const BLOCKLIST = new Set(
  ["the", "a", "an", "movie", "film", "it", "is", "in", "on", "to", "of", "and", "or", "so", "go", "no", "be", "me", "we", "do", "see", "my", "by", "at", "as", "he", "she", "his", "her", "him", "man", "men", "day", "way", "say", "may", "new", "old", "big", "one", "two", "all", "get", "can", "run", "out", "up", "us", "am", "if", "so"].map((w) =>
    w.toLowerCase()
  )
);

/**
 * Levenshtein distance between two strings.
 */
function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[][] = Array(m + 1)
    .fill(null)
    .map(() => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i]![0] = i;
  for (let j = 0; j <= n; j++) dp[0]![j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i]![j] = Math.min(
        dp[i - 1]![j]! + 1,
        dp[i]![j - 1]! + 1,
        dp[i - 1]![j - 1]! + cost
      );
    }
  }
  return dp[m]![n]!;
}

/**
 * Fuzzy similarity 0–1 (1 = identical). Uses edit distance.
 */
function fuzzySimilarity(a: string, b: string): number {
  if (a === b) return 1;
  const maxLen = Math.max(a.length, b.length, 1);
  const dist = editDistance(a, b);
  return 1 - dist / maxLen;
}

/**
 * Minimum prefix length required before a title can be suggested via word-level prefix match.
 * Full title prefix matches are always allowed (e.g. "2001" → "2001: A Space Odyssey").
 */
function requiredPrefixLength(normalizedTitleLength: number): number {
  return Math.max(3, Math.min(6, Math.ceil(normalizedTitleLength * 0.3)));
}

function getPrefixMode(titleNorm: string, queryNorm: string): "none" | "full" | "word" {
  if (titleNorm.startsWith(queryNorm) || queryNorm.startsWith(titleNorm)) return "full";
  if (titleNorm.split(" ").some((token) => token.startsWith(queryNorm))) return "word";
  return "none";
}

/** Query tokens appear in order as title token prefixes (skips words like "the", "a"). */
function queryTokensMatchTitle(queryNorm: string, titleNorm: string): boolean {
  const qTokens = queryNorm.split(" ").filter(Boolean);
  const tTokens = titleNorm.split(" ").filter(Boolean);
  if (qTokens.length === 0) return false;

  let ti = 0;
  for (const q of qTokens) {
    let matched = false;
    while (ti < tTokens.length) {
      const t = tTokens[ti]!;
      if (t === q || t.startsWith(q) || q.startsWith(t)) {
        matched = true;
        ti++;
        break;
      }
      ti++;
    }
    if (!matched) return false;
  }
  return true;
}

export interface ScoredMatch {
  item: SuggestionCatalogItem;
  score: number;
}

/**
 * Precision autocomplete: only return suggestions when input is meaningfully
 * close to a title or alias. Validation remains forgiving; suggestions are strict.
 */
export function getPrecisionSuggestions(
  query: string,
  candidates: SuggestionCatalogItem[]
): SuggestionCatalogItem[] {
  const raw = query.trim();
  const norm = normalizeForAutocompleteMatch(raw);
  if (norm.length < MIN_QUERY_LEN) return [];
  if (BLOCKLIST.has(norm)) return [];

  const queryKey = titleKey(raw);
  const looseQueryKey = looseTitleKey(raw);
  const scored: ScoredMatch[] = [];
  for (const item of candidates) {
    const normTitle = normalizeForAutocompleteMatch(item.title);
    if (!normTitle) continue;

    let score = 0;

    const keys = keysFor(item);
    if (queryKey) {
      if (keys.full === queryKey) score = SAME_TITLE_SCORE;
      else if (keys.others.includes(queryKey)) score = OTHER_NAME_SCORE;
      else if (keys.loose === looseQueryKey) score = LOOSE_TITLE_SCORE;
      else if (
        queryKey.length >= MIN_NAME_PREFIX_LEN &&
        [keys.full, ...keys.others].some((name) => name.startsWith(queryKey))
      ) {
        score = NAME_PREFIX_SCORE;
      }
    }

    if (norm === normTitle) {
      const titleWordCount = normTitle.split(" ").filter(Boolean).length;
      score = Math.max(score, titleWordCount > 2 ? 130 : 108);
    }

    const minPrefix = requiredPrefixLength(normTitle.length);
    const prefixModeRaw = getPrefixMode(normTitle, norm);
    const prefixMode =
      prefixModeRaw === "full" || (prefixModeRaw === "word" && norm.length >= minPrefix)
        ? prefixModeRaw
        : "none";
    const prefixMatch = prefixMode !== "none";
    if (prefixMode === "full") {
      const ratio = Math.min(norm.length, normTitle.length) / Math.max(norm.length, normTitle.length, 1);
      score = Math.max(score, 100 + Math.round(ratio * 20)); // 100-120
    } else if (prefixMode === "word") {
      const ratio = Math.min(norm.length, normTitle.length) / Math.max(norm.length, normTitle.length, 1);
      score = Math.max(score, 84 + Math.round(ratio * 14)); // 84-98
    }

    if (queryTokensMatchTitle(norm, normTitle)) {
      const qCount = norm.split(" ").filter(Boolean).length;
      const ratio = qCount / Math.max(normTitle.split(" ").filter(Boolean).length, 1);
      score = Math.max(score, 86 + Math.round(ratio * 12)); // 86-98
    }

    // Strong normalized partials.
    const contains = normTitle.includes(norm) || norm.includes(normTitle);
    const minLen = Math.min(norm.length, normTitle.length);
    const lenRatio = minLen / Math.max(norm.length, normTitle.length, 1);
    if (contains && lenRatio >= 0.35) {
      score = Math.max(score, 74 + Math.round(lenRatio * 15)); // 79-89
    }

    // Strong fuzzy match (typo or close spelling).
    const similarity = fuzzySimilarity(norm, normTitle);
    const allowFuzzy = contains || prefixMatch || similarity >= 0.72;
    if (allowFuzzy && similarity >= 0.58) {
      const fuzzyScore = Math.round(similarity * 88); // up to 88
      score = Math.max(score, fuzzyScore);
    }

    const popBonus = Math.round(Math.log1p(item.popularity) * 4);
    score += popBonus;

    if (score >= MIN_SCORE_THRESHOLD) {
      scored.push({ item, score });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.item.popularity !== a.item.popularity) return b.item.popularity - a.item.popularity;
    return a.item.title.localeCompare(b.item.title, "en", { sensitivity: "base" });
  });
  return scored.slice(0, MAX_SUGGESTIONS).map((s) => s.item);
}
