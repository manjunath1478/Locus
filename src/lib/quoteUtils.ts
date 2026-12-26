import type { ColorMode } from '@/types/database';

export type QuoteSource = 'quoteslate' | 'stoic' | 'dummyjson' | 'seed';

export interface QuoteItem {
  id: string;
  hash: string;
  text: string;
  author: string;
  source: QuoteSource;
}

export interface QuoteContextSignals {
  payload?: import('@/lib/quoteContext').QuoteContextPayload;
  hour: number;
  colorMode: ColorMode;
  workspaceName: string;
  themeId: string;
  streakDays: number;
  focusMode?:
    | 'pomodoro'
    | 'deep-work'
    | 'deep-session'
    | 'marathon'
    | 'animedoro'
    | 'stopwatch'
    | 'sprint'
    | 'short-break'
    | 'short_break'
    | 'long-break'
    | 'long_break'
    | 'custom';
}

export interface ResolvedQuoteContext {
  bucketKey: string;
  tags: string[];
  tagsParam: string;
  preferStoic: boolean;
  contextLabel: string;
}

export const MAX_QUOTE_LENGTH = 130;

export const OFFLINE_FALLBACK_QUOTES: ReadonlyArray<{
  text: string;
  author: string;
  bucketHint: 'stoic' | 'courage' | 'growth' | 'general';
}> = [
  {
    text: 'Waste no more time arguing what a good student should be. Be one.',
    author: 'Marcus Aurelius',
    bucketHint: 'stoic',
  },
  {
    text: 'How we spend our days is, of course, how we spend our lives.',
    author: 'Annie Dillard',
    bucketHint: 'general',
  },
  {
    text: 'Discipline is choosing between what you want now and what you want most.',
    author: 'Abraham Lincoln',
    bucketHint: 'stoic',
  },
  {
    text: 'He who has a why to live can bear almost any how.',
    author: 'Friedrich Nietzsche',
    bucketHint: 'stoic',
  },
  {
    text: 'Do not wait to strike till the iron is hot; make it hot by striking.',
    author: 'William Butler Yeats',
    bucketHint: 'courage',
  },
  {
    text: 'Small daily improvements over time lead to stunning results.',
    author: 'Robin Sharma',
    bucketHint: 'growth',
  },
  {
    text: 'The impediment to action advances action. What stands in the way becomes the way.',
    author: 'Marcus Aurelius',
    bucketHint: 'stoic',
  },
  {
    text: 'It is not that we have a short time to live, but that we waste a lot of it.',
    author: 'Seneca',
    bucketHint: 'stoic',
  },
  {
    text: 'Courage is not the absence of fear, but the triumph over it.',
    author: 'Nelson Mandela',
    bucketHint: 'courage',
  },
  {
    text: 'Focus is a matter of deciding what things you are not going to do.',
    author: 'John Carmack',
    bucketHint: 'growth',
  },
  {
    text: 'Start where you are. Use what you have. Do what you can.',
    author: 'Arthur Ashe',
    bucketHint: 'general',
  },
  {
    text: 'Quiet persistence beats loud intensity every single season.',
    author: 'Proverb',
    bucketHint: 'stoic',
  },
  {
    text: 'We are what we repeatedly do. Excellence, then, is not an act, but a habit.',
    author: 'Will Durant',
    bucketHint: 'growth',
  },
  {
    text: 'One hour of deep, undivided study is worth five hours of distracted reading.',
    author: 'Cal Newport',
    bucketHint: 'growth',
  },
  {
    text: 'Steady the mind, honor the craft, and trust the work already done.',
    author: 'Bhagavad Gita',
    bucketHint: 'courage',
  },
];

export function normalizeQuoteText(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function computeQuoteHash(text: string): string {
  const normalized = normalizeQuoteText(text);
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5 ^ 0x9e3779b9;
  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= code + i;
    h2 = Math.imul(h2, 0x01000193) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function cleanQuoteDisplayText(raw: string): string {
  const stripped = raw
    .replace(/^[\s"“”'‘’]+|[\s"“”'‘’]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Fix Title-Case API apostrophe artifacts like "Won'T", "I'Ve", "Can'T", "It'S"
  return stripped.replace(
    /\b([A-Za-z]+)(['’])(T|Ve|Ll|Re|S|D|M)\b/g,
    (_m, stem: string, apos: string, suffix: string) =>
      `${stem}${apos}${suffix.toLowerCase()}`,
  );
}

export function cleanAuthorText(raw: unknown): string {
  if (typeof raw !== 'string') return 'Unknown';
  const trimmed = raw.replace(/\s+/g, ' ').trim();
  if (!trimmed || /^unknown$/i.test(trimmed)) return 'Unknown';
  return trimmed;
}

export function getTimePeriod(hour: number): {
  periodKey: 'late_night' | 'morning' | 'afternoon' | 'evening';
  label: string;
} {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 22 || h < 5) {
    return { periodKey: 'late_night', label: 'Late Night' };
  }
  if (h >= 5 && h < 12) {
    return { periodKey: 'morning', label: 'Morning' };
  }
  if (h >= 12 && h < 17) {
    return { periodKey: 'afternoon', label: 'Afternoon' };
  }
  return { periodKey: 'evening', label: 'Evening' };
}

function resolveWorkspaceRoute(workspaceName: string): {
  bucket: string;
  tags: string[];
  displayLabel: string | null;
} {
  const clean = workspaceName.trim();
  const lower = clean.toLowerCase();

  if (!clean || lower === 'all workspaces' || lower === 'all') {
    return {
      bucket: 'all',
      tags: ['focus', 'learning'],
      displayLabel: null,
    };
  }

  if (
    lower.includes('exam') ||
    lower.includes('cie') ||
    lower.includes('jee') ||
    lower.includes('neet') ||
    lower.includes('upsc') ||
    lower.includes('gate')
  ) {
    return {
      bucket: 'exam',
      tags: ['perseverance', 'discipline'],
      displayLabel: clean,
    };
  }

  if (lower.includes('upgrade')) {
    return {
      bucket: 'upgrade',
      tags: ['wisdom', 'growth', 'work'],
      displayLabel: clean,
    };
  }

  if (lower.includes('personal')) {
    return {
      bucket: 'personal',
      tags: ['mindfulness', 'life'],
      displayLabel: clean,
    };
  }

  return {
    bucket: normalizeQuoteText(clean).replace(/\s+/g, '_') || 'custom',
    tags: ['focus', 'growth'],
    displayLabel: clean,
  };
}

function resolveThemeRoute(themeId: string): {
  bucket: string;
  tags: string[];
} {
  const lower = themeId.trim().toLowerCase();

  if (
    lower === 'baahubali' ||
    lower === 'rrr' ||
    lower === 'kgf' ||
    lower === 'avengers' ||
    lower === 'spiderman'
  ) {
    return {
      bucket: 'epic_courage',
      tags: ['courage', 'strength', 'leadership'],
    };
  }

  if (lower === 'ramayana') {
    return {
      bucket: 'dharma_wisdom',
      tags: ['wisdom', 'virtue'],
    };
  }

  if (lower === 'cricket') {
    return {
      bucket: 'arena_focus',
      tags: ['perseverance', 'competition'],
    };
  }

  return {
    bucket: 'minimal',
    tags: [],
  };
}

export function resolveQuoteContext(
  signals: QuoteContextSignals,
): ResolvedQuoteContext {
  const { periodKey, label: timeLabel } = getTimePeriod(signals.hour);
  const isLateNight = periodKey === 'late_night';
  const isExtraDark = signals.colorMode === 'extra-dark';
  const preferStoic = isLateNight || isExtraDark;

  const baseTags: string[] = preferStoic
    ? ['perseverance', 'focus', 'wisdom']
    : periodKey === 'morning'
      ? ['motivation', 'success', 'inspiration']
      : ['work', 'learning', 'productivity'];

  const wsRoute = resolveWorkspaceRoute(signals.workspaceName);
  const themeRoute = resolveThemeRoute(signals.themeId);

  const uniqueTags: string[] = [];
  for (const tag of [...baseTags, ...wsRoute.tags, ...themeRoute.tags]) {
    const cleanTag = tag.trim().toLowerCase();
    if (cleanTag && !uniqueTags.includes(cleanTag)) {
      uniqueTags.push(cleanTag);
    }
  }

  const timeBucket = preferStoic
    ? isLateNight
      ? 'late_night_stoic'
      : 'oled_stoic'
    : periodKey;

  const bucketKey = `${timeBucket}::${wsRoute.bucket}::${themeRoute.bucket}`;

  const labelParts: string[] = [timeLabel];
  if (signals.streakDays > 0) {
    labelParts.push(`Day ${signals.streakDays} Streak`);
  }
  if (
    signals.focusMode === 'short-break' ||
    signals.focusMode === 'short_break' ||
    signals.focusMode === 'long_break'
  ) {
    labelParts.push('Break');
  } else if (wsRoute.displayLabel) {
    labelParts.push(wsRoute.displayLabel);
  }

  return {
    bucketKey,
    tags: uniqueTags,
    tagsParam: uniqueTags.join(','),
    preferStoic,
    contextLabel: labelParts.join(' · '),
  };
}

const OFF_TOPIC_QUOTE_RE =
  /\b(capitalist|capitalism|socialis\w*|communis\w*|marx\w*|proletariat|bourgeois\w*|politician\w*|politics|congress|senate|election|voters?|democrat\w*|republican\w*|tax(?:es|ation)?|fleece|adulter\w*|thief|thieves|steal(?:ing|s)?|robber\w*|murder\w*|kill(?:ed|ing|s)?|suicide|death|die|dying|dead|grave|corpse|funeral|grief|sorrow|misery|despair|agony|weapon\w*|guns?|bullet\w*|alcohol|drunk|whiskey|vodka|liquor|wine|beer|cigarettes?|smoking|drugs?|divorce|cheating|betray\w*|revenge|hatred|slave(?:ry|s)?|hell|devil|satan|sinners?)\b/i;

const STUDY_RELEVANCE_RE =
  /\b(focus|study|learn(?:ing|s|ed)?|knowledge|wisdom|wise|disciplin\w*|habit\w*|persist\w*|persever\w*|courag\w*|effort|work|practice|craft|skill|mind(?:ful|set)?|thought\w*|think(?:ing)?|patience|calm|peace|silence|quiet|time|hour\w*|day\w*|moment|action|step\w*|goal\w*|dream\w*|success|excellen\w*|growth|grow(?:ing)?|improv\w*|clarity|begin|start|finish|endure|strength|strong|character|virtue|truth|create|build|mastery|purpose|why)\b/i;

/**
 * Ensures external API quotes fit LOCUS's calm study/focus/discipline environment
 * and filters out political rants, harsh moralizing, or noisy spam.
 */
export function isStudyAppropriateQuote(
  text: string,
  source?: QuoteSource,
): boolean {
  const clean = cleanQuoteDisplayText(text);
  if (clean.length < 10 || clean.length > MAX_QUOTE_LENGTH) return false;
  if (OFF_TOPIC_QUOTE_RE.test(clean)) return false;

  // Reject forced Title Case spam (e.g. "These Capitalists Generally Act Harmoniously...")
  const words = clean.split(/\s+/).filter((w) => /[a-zA-Z]/.test(w));
  if (words.length >= 6) {
    const capitalizedCount = words.filter((w) => /^[A-Z][a-z]/.test(w)).length;
    if (capitalizedCount / words.length >= 0.85) {
      return false;
    }
  }

  // Generic unfiltered external pools must touch study/focus/wisdom/action themes
  if (
    (source === 'dummyjson' || source === 'stoic') &&
    !STUDY_RELEVANCE_RE.test(clean)
  ) {
    return false;
  }

  return true;
}

function buildValidatedQuoteItem(
  rawText: unknown,
  rawAuthor: unknown,
  source: QuoteSource,
  seenHashes: ReadonlySet<string>,
  batchSeenHashes: Set<string>,
  index: number,
  maxLength = MAX_QUOTE_LENGTH,
): QuoteItem | null {
  if (typeof rawText !== 'string') return null;
  const text = cleanQuoteDisplayText(rawText);
  if (text.length < 10 || text.length > maxLength) return null;
  if (!isStudyAppropriateQuote(text, source)) return null;

  const hash = computeQuoteHash(text);
  if (seenHashes.has(hash) || batchSeenHashes.has(hash)) {
    return null;
  }
  batchSeenHashes.add(hash);

  return {
    id: `${source}_${hash}_${index}`,
    hash,
    text,
    author: cleanAuthorText(rawAuthor),
    source,
  };
}

export function parseQuoteSlateResponse(
  payload: unknown,
  seenHashes: ReadonlySet<string>,
  maxLength = MAX_QUOTE_LENGTH,
): QuoteItem[] {
  const list = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object'
      ? [payload]
      : [];
  const batchSeen = new Set<string>();
  const out: QuoteItem[] = [];

  for (let i = 0; i < list.length; i += 1) {
    const entry = list[i] as Record<string, unknown> | null;
    if (!entry || typeof entry !== 'object') continue;
    const item = buildValidatedQuoteItem(
      entry.quote ?? entry.text ?? entry.content,
      entry.author,
      'quoteslate',
      seenHashes,
      batchSeen,
      i,
      maxLength,
    );
    if (item) out.push(item);
  }

  return out;
}

export function parseStoicQuotesResponse(
  payload: unknown,
  seenHashes: ReadonlySet<string>,
  maxLength = MAX_QUOTE_LENGTH,
): QuoteItem[] {
  const list = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object'
      ? [payload]
      : [];
  const batchSeen = new Set<string>();
  const out: QuoteItem[] = [];

  for (let i = 0; i < list.length; i += 1) {
    const entry = list[i] as Record<string, unknown> | null;
    if (!entry || typeof entry !== 'object') continue;
    const item = buildValidatedQuoteItem(
      entry.text ?? entry.quote,
      entry.author,
      'stoic',
      seenHashes,
      batchSeen,
      i,
      maxLength,
    );
    if (item) out.push(item);
  }

  return out;
}

export function parseDummyJsonResponse(
  payload: unknown,
  seenHashes: ReadonlySet<string>,
  maxLength = MAX_QUOTE_LENGTH,
): QuoteItem[] {
  let list: unknown[] = [];
  if (Array.isArray(payload)) {
    list = payload;
  } else if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.quotes)) {
      list = obj.quotes;
    } else if (typeof obj.quote === 'string') {
      list = [obj];
    }
  }

  const batchSeen = new Set<string>();
  const out: QuoteItem[] = [];

  for (let i = 0; i < list.length; i += 1) {
    const entry = list[i] as Record<string, unknown> | null;
    if (!entry || typeof entry !== 'object') continue;
    const item = buildValidatedQuoteItem(
      entry.quote ?? entry.text,
      entry.author,
      'dummyjson',
      seenHashes,
      batchSeen,
      i,
      maxLength,
    );
    if (item) out.push(item);
  }

  return out;
}

export function pickOfflineFallbackQuote(
  ctx: ResolvedQuoteContext,
  seenHashes: ReadonlySet<string>,
): QuoteItem {
  const preferredHint: 'stoic' | 'courage' | 'growth' | 'general' =
    ctx.preferStoic
      ? 'stoic'
      : ctx.tags.includes('courage')
        ? 'courage'
        : ctx.tags.includes('growth') || ctx.tags.includes('wisdom')
          ? 'growth'
          : 'general';

  const matching = OFFLINE_FALLBACK_QUOTES.filter(
    (q) => q.bucketHint === preferredHint,
  );
  const rest = OFFLINE_FALLBACK_QUOTES.filter(
    (q) => q.bucketHint !== preferredHint,
  );
  const candidates = [...matching, ...rest];

  for (let i = 0; i < candidates.length; i += 1) {
    const entry = candidates[i];
    const hash = computeQuoteHash(entry.text);
    if (!seenHashes.has(hash)) {
      return {
        id: `seed_${hash}`,
        hash,
        text: entry.text,
        author: entry.author,
        source: 'seed',
      };
    }
  }

  const fallback = candidates[0] ?? OFFLINE_FALLBACK_QUOTES[0];
  return {
    id: `seed_${computeQuoteHash(fallback.text)}`,
    hash: computeQuoteHash(fallback.text),
    text: fallback.text,
    author: fallback.author,
    source: 'seed',
  };
}
