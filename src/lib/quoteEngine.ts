import { clearAllQuoteData, listSeenQuotes, markQuoteHashSeen, offlineDb } from '@/lib/dexie';
import {
  resolveQuoteContext,
  type QuoteContextSignals,
  type QuoteItem,
} from '@/lib/quoteUtils';
import { mixes, pickStudyQuote, type Mix } from '@/lib/quoteContext';
import type { QuoteFeedback } from '@/lib/local-ai/types';
export { resolveQuoteContext };
export interface ActiveQuoteDisplay extends QuoteItem {
  bucketKey: string;
  contextLabel: string;
}
const recent = new Set<string>(),
  dismissed = new Set<string>();
let mix: Mix = 'Balanced Mix';
try {
  const key = localStorage.getItem('locus-quote-mix') as Mix;
  if (mixes.includes(key)) mix = key;
  const saved = JSON.parse(localStorage.getItem('locus_quote_mirror_v1') ?? '{}');
  for (const hash of saved.seenHashes ?? []) recent.add(hash);
  for (const hash of saved.dismissed ?? []) dismissed.add(hash);
} catch {
  /* private browsing */
}
function save() {
  try {
    localStorage.setItem(
      'locus_quote_mirror_v1',
      JSON.stringify({ seenHashes: [...recent], dismissed: [...dismissed] }),
    );
    localStorage.setItem('locus-quote-mix', mix);
  } catch {
    /* memory only */
  }
}
export const currentMix = () => mix;
export function setMix(value: Mix) {
  mix = value;
  save();
}
export function recordFeedback(hash: string, status: QuoteFeedback['status'], active = true) {
  if (status === 'dismissed') {
    dismissed.add(hash);
    save();
  }
  const table = offlineDb.quoteFeedback;
  void offlineDb
    .transaction('rw', table, async () => {
      const old = await table.get(hash);
      const liked = status === 'liked' ? active : !!old?.liked,
        pinned = status === 'pinned' ? active : !!old?.pinned;
      if (!liked && !pinned && !dismissed.has(hash)) return table.delete(hash);
      await table.put({
        hash,
        status: dismissed.has(hash) ? 'dismissed' : pinned ? 'pinned' : 'liked',
        liked,
        pinned,
        updatedAt: Date.now(),
      });
    })
    .catch(() => {});
}
export async function hydrateQuoteEngine() {
  try {
    const [seen, hidden] = await Promise.all([
      listSeenQuotes(),
      offlineDb.quoteFeedback.where('status').equals('dismissed').primaryKeys(),
    ]);
    for (const h of hidden) dismissed.add(h);
    for (const r of seen.sort((a, b) => a.shownAt - b.shownAt))
      if (!recent.has(r.hash)) recent.add(r.hash);
    save();
  } catch {
    /* instant selection remains available */
  }
}
export const getSeenQuoteCountSync = () => recent.size;
export const isDismissed = (hash: string) => dismissed.has(hash);
export function popNextQuoteSync(signals: QuoteContextSignals): ActiveQuoteDisplay | null {
  const { bucketKey, contextLabel } = resolveQuoteContext(signals);
  const selected = pickStudyQuote(signals, mix, recent, dismissed);
  if (!selected) return null;
  recent.delete(selected.hash);
  recent.add(selected.hash);
  save();
  void markQuoteHashSeen(selected.hash).catch(() => {});
  return { ...selected, bucketKey, contextLabel };
}
export async function resetQuoteHistoryAndRefill(signals: QuoteContextSignals) {
  recent.clear();
  save();
  await clearAllQuoteData().catch(() => {});
  return popNextQuoteSync(signals);
}
