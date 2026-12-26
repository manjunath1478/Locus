import { bhagavadGitaCorpus } from '@/data/bhagavadGitaCorpus';
import {
  computeQuoteHash,
  resolveQuoteContext,
  type QuoteContextSignals,
} from '@/lib/quoteUtils';
import type { LumiCheckIn } from '@/lib/local-ai/types';
export const mixes = ['Balanced Mix', 'Bhagavad Gita Focus', 'Stoic & Science'] as const;
export type Mix = (typeof mixes)[number];
export interface QuoteContextPayload {
  timeBucket: string;
  isWeekend: boolean;
  workspace: string;
  themeId: string;
  customTheme?: { name: string; greeting?: string };
  studyStats: {
    streakDays: number;
    todayFocusMins: number;
    dailyGoalMins: number;
    openTaskCount: number;
    nearestExamDaysLeft: number | null;
  };
  lumiContext: Pick<LumiCheckIn, 'moodTag' | 'topicSummary'> | null;
}
const thinkers = [
  [
    'Marcus Aurelius',
    'The soul becomes dyed with the colour of its thoughts.',
    'mindfulness evening wisdom',
  ],
  [
    'Seneca',
    'We suffer more often in imagination than in reality.',
    'pressure overwhelmed exam',
  ],
  ['Richard Feynman', 'What I cannot create, I do not understand.', 'code science learning'],
  ['APJ Abdul Kalam', 'Learning gives creativity.', 'learning inspiration morning'],
  [
    'Swami Vivekananda',
    'Take up one idea. Make that one idea your life.',
    'discipline motivation focus',
  ],
];
const library = [
  ...bhagavadGitaCorpus.map((v) => ({
    id: v.id,
    text: v.text,
    tags: v.tags,
    author: 'Bhagavad Gita ' + v.id + ' · Paraphrase',
    gita: true,
  })),
  ...thinkers.map(([author, text, tags]) => ({
    id: author,
    text,
    tags: tags.split(' '),
    author,
    gita: false,
  })),
].map((q) => ({ ...q, hash: computeQuoteHash(q.text), source: 'seed' as const }));
const semantic = new Map<string, string[]>();
export async function warmQuoteSearch(payload: QuoteContextPayload) {
  const key = JSON.stringify(payload);
  if (semantic.has(key)) return;
  const terms = [...new Set(key.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [])];
  const hits = library
    .map((quote, index) => ({
      index,
      score: quote.tags.reduce((sum, tag) => sum + Number(terms.includes(tag.toLowerCase())), 0) * 2 +
        terms.reduce((sum, term) => sum + Number(quote.text.toLowerCase().includes(term)), 0),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((item) => item.index);
  if (semantic.size > 20) semantic.clear();
  semantic.set(
    key,
    hits.map((i) => library[i].hash),
  );
}
export function pickStudyQuote(
  signals: QuoteContextSignals,
  mix: Mix,
  recent: ReadonlySet<string>,
  dismissed: ReadonlySet<string>,
) {
  const ctx = resolveQuoteContext(signals),
    p = signals.payload;
  const tags = new Set([
    ...ctx.tags,
    p?.timeBucket,
    p?.lumiContext?.moodTag,
    ...(p?.workspace ?? signals.workspaceName).toLowerCase().split(/\W+/),
  ]);
  if ((p?.studyStats.nearestExamDaysLeft ?? 90) < 5) tags.add('exam');
  if (p?.isWeekend) tags.add('growth');
  if (p && p.studyStats.openTaskCount > 5) tags.add('overwhelmed');
  const hits = semantic.get(JSON.stringify(p)) ?? [];
  const allowed = library.filter(
    (q) =>
      !dismissed.has(q.hash) &&
      (mix === 'Balanced Mix' || q.gita === (mix === 'Bhagavad Gita Focus')),
  );
  const fresh = allowed.filter((q) => !recent.has(q.hash));
  const pool = fresh.length
    ? fresh
    : allowed.length
      ? allowed
      : library.filter((q) => !dismissed.has(q.hash));
  const order = new Map([...recent].map((hash, i) => [hash, i]));
  let best: (typeof library)[number] | undefined,
    max = -Infinity;
  for (const q of pool) {
    const score =
      q.tags.filter((t) => tags.has(t)).length * 2 +
      (hits.includes(q.hash) ? 3 : 0) +
      (mix === 'Balanced Mix' && !q.gita && recent.size % 3 === 1 ? 4 : 0) -
      (recent.has(q.hash) ? (order.get(q.hash)! + 1) * 10 : 0);
    if (score > max) {
      max = score;
      best = q;
    }
  }
  return best;
}
