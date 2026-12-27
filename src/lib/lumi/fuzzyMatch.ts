const MISHEARING_REPLACEMENTS: ReadonlyArray<[RegExp, string]> = [
  [/\bbatch\s*(?:if\s*i|fly|fy|fi)\b/gi, 'batchify'],
  [/\b(?:lock\s*us|low\s*cus|locust)\b/gi, 'locus'],
  [/\b(?:pomo\s*doro|pomdoro|pomodro|pomadoro)\b/gi, 'pomodoro'],
  [/\bflash\s+card(s?)\b/gi, 'flashcard$1'],
  [/\bsee\s+plus\s+plus\b/gi, 'c++'],
  [/\bc\s+plus\s+plus\b/gi, 'c++'],
  [/\bd\s*\.?\s*s\s*\.?\s*a\b/gi, 'dsa'],
  [/\blo[\s-]*fi\b/gi, 'lofi'],
  [/\bhi[\s-]*fi\b/gi, 'lofi'],
  [/\bmadu\b|\bmado\b/gi, 'maadu'],
  [/\b(?:thorsu|torsi|thorsi)\b/gi, 'toorisu'],
  [/\bkolo\b|\bkhol\b/gi, 'kholo'],
  [/\baagide\b|\baaythu\b|\baithu\b/gi, 'aaytu'],
  [/\b(?:shuru\s*kar|chalu\s*karo?)\b/gi, 'shuru karo'],
  [/\bcode\s*studio\b/gi, 'code studio'],
  [/\bai\s*studio\b/gi, 'ai studio'],
  [/\bsticky\s*wall(?:s)?\b/gi, 'sticky walls'],
  [/\bmind\s*map(?:s)?\b/gi, 'mind map'],
];

const SPOKEN_DURATION_REPLACEMENTS: ReadonlyArray<[RegExp, string]> = [
  [/\b(?:dedh|one\s+and\s+(?:a\s+)?half)\s*(?:ghant[ae]?|gante|hours?|hrs?)\b/gi, '90 minutes'],
  [/\b(?:half\s+(?:an\s+)?hour|aadha\s+ghant[ae]?|ardha\s+gante)\b/gi, '30 minutes'],
  [/\b(?:quarter\s+(?:of\s+)?(?:an\s+)?hour)\b/gi, '15 minutes'],
  [/\b(?:an|one)\s+hour\b/gi, '1 hour'],
  [/\btwo\s+hours?\b/gi, '2 hours'],
  [/\bthree\s+hours?\b/gi, '3 hours'],
  [/\b(?:twenty[\s-]+five)\b/gi, '25'],
  [/\b(?:forty[\s-]+five)\b/gi, '45'],
  [/\b(?:thirty[\s-]+five)\b/gi, '35'],
  [/\b(?:fifteen)\b/gi, '15'],
  [/\b(?:twenty)\b/gi, '20'],
  [/\b(?:thirty)\b/gi, '30'],
  [/\b(?:forty)\b/gi, '40'],
  [/\b(?:fifty)\b/gi, '50'],
  [/\b(?:sixty)\b/gi, '60'],
  [/\b(?:ninety)\b/gi, '90'],
  [/\b(?:ten)\s+(?=(?:min|minute|sec|second|hour|hr))/gi, '10 '],
  [/\b(?:five)\s+(?=(?:min|minute|sec|second|hour|hr))/gi, '5 '],
];

const LEADING_FILLER_RE =
  /^(?:(?:um+|uh+|erm+|like|please|plz|bro|yaar|macha|machaa|can\s+you|could\s+you|would\s+you|just)\s*,?\s+)+/i;

/**
 * Normalizes common Indian-English Web Speech API mishearings, spoken durations,
 * leading fillers, and wake words while keeping Unicode scripts (Hindi Devanagari / Kannada) intact.
 */
export function normalizeTranscript(raw: string): string {
  let text = raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^(?:hey\s+|ok(?:ay)?\s+)?(?:lumi|jarvis)\s*[,:]?\s+/i, '')
    .replace(LEADING_FILLER_RE, '');

  for (const [pattern, replacement] of MISHEARING_REPLACEMENTS) {
    text = text.replace(pattern, replacement);
  }

  for (const [pattern, replacement] of SPOKEN_DURATION_REPLACEMENTS) {
    text = text.replace(pattern, replacement);
  }

  return text.replace(/\s+/g, ' ').trim();
}

export function tokenizeForMatch(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Optimal String Alignment (Damerau-Levenshtein) distance: counts adjacent
 * character transpositions (e.g. "opne" -> "open", "btach" -> "batch") as cost 1.
 */
export function damerauLevenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));

  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;

  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }

  return dp[m][n];
}

export function levenshteinDistance(a: string, b: string): number {
  return damerauLevenshteinDistance(a, b);
}

export function normalizedLevenshtein(a: string, b: string): number {
  const left = a.toLowerCase().trim();
  const right = b.toLowerCase().trim();
  if (!left || !right) return 0;
  if (left === right) return 1;
  const maxLen = Math.max(left.length, right.length);
  return Math.max(0, 1 - damerauLevenshteinDistance(left, right) / maxLen);
}

/**
 * Scores a query against a candidate label using exact substring boost,
 * token-overlap coverage, and Damerau-Levenshtein similarity.
 */
export function scoreFuzzyMatch(query: string, candidate: string): number {
  const qNorm = query.toLowerCase().trim();
  const cNorm = candidate.toLowerCase().trim();
  if (!qNorm || !cNorm) return 0;
  if (qNorm === cNorm) return 1;

  const qTokens = tokenizeForMatch(qNorm);
  const cTokens = tokenizeForMatch(cNorm);
  if (!qTokens.length || !cTokens.length) return 0;

  let matchedTokenWeight = 0;
  for (const qt of qTokens) {
    let bestForToken = 0;
    for (const ct of cTokens) {
      if (ct === qt) {
        bestForToken = 1;
        break;
      }
      if (ct.includes(qt) || qt.includes(ct)) {
        bestForToken = Math.max(bestForToken, 0.86);
      } else {
        const sim = normalizedLevenshtein(qt, ct);
        if (sim >= 0.7) {
          bestForToken = Math.max(bestForToken, sim * 0.9);
        }
      }
    }
    matchedTokenWeight += bestForToken;
  }

  const queryCoverage = matchedTokenWeight / qTokens.length;
  const candidateCoverage = matchedTokenWeight / Math.max(qTokens.length, cTokens.length);
  const substringBonus = cNorm.includes(qNorm) ? 0.18 : 0;
  const wholeSim = normalizedLevenshtein(qNorm, cNorm);

  const combined = Math.max(
    queryCoverage * 0.74 + candidateCoverage * 0.18 + substringBonus,
    wholeSim * 0.92,
  );
  return Math.min(1, combined);
}

export interface FuzzyMatchResult<T> {
  item: T;
  score: number;
}

export interface TopEntityMatchesResult<T> {
  matches: FuzzyMatchResult<T>[];
  isAmbiguous: boolean;
}

/**
 * Returns top-K fuzzy matches above `threshold` and flags `isAmbiguous` when
 * the top two candidates sit within `tieMargin` (default 0.12) of each other.
 */
export function findTopEntityMatches<T>(
  query: string,
  items: readonly T[],
  getLabel: (item: T) => string,
  options: { threshold?: number; limit?: number; tieMargin?: number } = {},
): TopEntityMatchesResult<T> {
  const threshold = options.threshold ?? 0.62;
  const limit = options.limit ?? 3;
  const tieMargin = options.tieMargin ?? 0.12;

  const scored: FuzzyMatchResult<T>[] = [];
  for (const item of items) {
    const score = scoreFuzzyMatch(query, getLabel(item));
    if (score >= threshold) {
      scored.push({ item, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const matches = scored.slice(0, limit);
  const normalizedQuery = query.toLowerCase().trim();
  const topIsExact =
    matches.length > 0 && getLabel(matches[0].item).toLowerCase().trim() === normalizedQuery;
  const isAmbiguous =
    matches.length >= 2 &&
    !topIsExact &&
    matches[0].score - matches[1].score < tieMargin;

  return { matches, isAmbiguous };
}

export function findBestEntityMatch<T>(
  query: string,
  items: readonly T[],
  getLabel: (item: T) => string,
  threshold = 0.62,
): FuzzyMatchResult<T> | null {
  const { matches } = findTopEntityMatches(query, items, getLabel, { threshold, limit: 1 });
  return matches[0] ?? null;
}
