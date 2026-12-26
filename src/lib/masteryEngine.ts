import type { MasteryState, TopicMastery } from '@/lib/local-ai/types';
const day = 86400000;
export function computeNodeMasteryState(r: TopicMastery, nowMs = Date.now()): MasteryState {
  const passed =
    (r.dppScore ?? 100) >= 80 &&
    r.codeTestsPassed !== false &&
    (r.flashcardAccuracy ?? 100) >= 80;
  if (
    (r.nextReviewAt != null && nowMs >= r.nextReviewAt) ||
    (r.lastReviewedAt != null && nowMs - r.lastReviewedAt >= 14 * day) ||
    !passed
  )
    return 'needs-refresh';
  if (
    r.skipped ||
    r.dppScore !== null ||
    r.codeTestsPassed === true ||
    r.flashcardAccuracy !== null
  )
    return 'mastered';
  if (r.watchPct >= 90) return 'watched';
  return r.watchPct > 0 ? 'in-progress' : 'upcoming';
}
export function confidence(r: TopicMastery) {
  const state = computeNodeMasteryState(r);
  if (state === 'upcoming') return 'neutral';
  const n = Math.min(
    r.dppScore ?? 100,
    r.flashcardAccuracy ?? 100,
    r.codeTestsPassed === false ? 0 : 100,
  );
  if (n < 50 || r.codeTestsPassed === false) return 'rose';
  if (state === 'needs-refresh' || state === 'watched') return 'amber';
  return state === 'mastered' || r.watchPct >= 80
    ? 'emerald'
    : r.watchPct >= 50
      ? 'amber'
      : 'rose';
}
export function computeParetoCriticalPath(
  nodes: readonly {
    id: string;
    tag: string;
    isHighYield: boolean;
    durationSec: number;
    requires: string[];
    skip?: boolean;
    watchPct?: number;
  }[],
) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const criticalNodeIds = new Set<string>();
  const stack = nodes
    .filter((n) => n.isHighYield || ['core', 'high-yield', 'exam-high-yield'].includes(n.tag))
    .map((n) => n.id);
  while (stack.length) {
    const id = stack.pop()!,
      node = byId.get(id);
    if (!node || criticalNodeIds.has(id)) continue;
    criticalNodeIds.add(id);
    stack.push(...node.requires);
  }
  let totalHours = 0,
    crunchHours = 0;
  for (const n of nodes) {
    if (n.skip) continue;
    const hours = (n.durationSec * Math.max(0, 1 - (n.watchPct ?? 0) / 100)) / 3600;
    totalHours += hours;
    if (criticalNodeIds.has(n.id)) crunchHours += hours;
  }
  return { criticalNodeIds, totalHours, crunchHours, savedHours: totalHours - crunchHours };
}
export function computeWeaknessRadar(
  records: TopicMastery[],
  batches: Record<string, unknown>,
  now = Date.now(),
) {
  const rank = (r: TopicMastery) =>
    Math.min(
      r.dppScore ?? 100,
      r.flashcardAccuracy ?? 100,
      r.codeTestsPassed === false ? 0 : 100,
    ) - Math.min(20, Math.max(0, (now - (r.nextReviewAt ?? now)) / day));
  return records
    .filter(
      (r) =>
        !r.skipped &&
        batches[r.batchId] &&
        computeNodeMasteryState(r, now) === 'needs-refresh',
    )
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, 3);
}
