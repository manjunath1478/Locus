const MISHEARING_REPLACEMENTS: ReadonlyArray<[RegExp, string]> = [
  [/\bbatch\s*(?:if\s*i|fly|fy|fi)\b/gi, 'batchify'],
  [/\bsee\s+plus\s+plus\b/gi, 'c++'],
  [/\bc\s+plus\s+plus\b/gi, 'c++'],
  [/\blo[\s-]*fi\b/gi, 'lofi'],
  [/\bhi[\s-]*fi\b/gi, 'lofi'],
  [/\bmadu\b|\bmado\b/gi, 'maadu'],
  [/\bkolo\b|\bkhol\b/gi, 'kholo'],
  [/\baagide\b|\baaythu\b|\baithu\b/gi, 'aaytu'],
  [/\bshuru\s*kar\b/gi, 'shuru karo'],
  [/\bcode\s*studio\b/gi, 'code studio'],
  [/\bai\s*studio\b/gi, 'ai studio'],
  [/\bsticky\s*wall(?:s)?\b/gi, 'sticky walls'],
  [/\bmind\s*map(?:s)?\b/gi, 'mind map'],
];

/**
 * Normalizes common Indian-English Web Speech API mishearings and punctuation
 * while keeping Unicode letters (Hindi Devanagari / Kannada script) intact.
 */
export function normalizeTranscript(raw: string): string {
  let text = raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^(?:hey\s+|ok(?:ay)?\s+)?(?:lumi|jarvis)\s*[,:]?\s+/i, '');

  for (const [pattern, replacement] of MISHEARING_REPLACEMENTS) {
    text = text.replace(pattern, replacement);
  }

  return text.trim();
}

export function tokenizeForMatch(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j];
  }
  return prev[b.length];
}

export function normalizedLevenshtein(a: string, b: string): number {
  const left = a.toLowerCase().trim();
  const right = b.toLowerCase().trim();
  if (!left || !right) return 0;
  if (left === right) return 1;
  const maxLen = Math.max(left.length, right.length);
  return Math.max(0, 1 - levenshteinDistance(left, right) / maxLen);
}

/**
 * Scores a query against a candidate label using exact substring boost,
 * token-overlap coverage, and normalized Levenshtein similarity.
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
        if (sim >= 0.72) {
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

export function findBestEntityMatch<T>(
  query: string,
  items: readonly T[],
  getLabel: (item: T) => string,
  threshold = 0.62,
): FuzzyMatchResult<T> | null {
  let best: FuzzyMatchResult<T> | null = null;
  for (const item of items) {
    const label = getLabel(item);
    const score = scoreFuzzyMatch(query, label);
    if (score >= threshold && (!best || score > best.score)) {
      best = { item, score };
    }
  }
  return best;
}
