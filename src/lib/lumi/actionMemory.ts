export type LumiRiskTier = 'instant' | 'undoable' | 'confirm';

export interface RecordedLumiAction {
  id: string;
  actionIds: string[];
  summary: string;
  timestamp: number;
  viewRoute?: string;
  undo?: () => Promise<void>;
}

const MAX_RECENT_ACTIONS = 5;
const IDEMPOTENCY_WINDOW_MS = 10_000;

const recentActions: RecordedLumiAction[] = [];
const recentMutationHashes = new Map<string, number>();

/**
 * Classifies a Lumi action into Meta Muse–style risk tiers:
 * - `confirm`: destructive or bulk high-impact mutations (requires explicit 1-tap Confirm)
 * - `undoable`: single reversible writes (runs immediately with inline Undo toast)
 * - `instant`: safe reads, navigation, playback, timer, and theme controls
 */
export function classifyActionRisk(def: {
  destructive?: boolean;
  undo?: unknown;
  id: string;
}): LumiRiskTier {
  if (def.destructive || def.id === 'tasks.rescheduleOverdue') {
    return 'confirm';
  }
  if (def.undo) {
    return 'undoable';
  }
  return 'instant';
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
}

export function buildActionIdempotencyKey(
  actionId: string,
  params: Record<string, unknown>,
  workspaceId: string,
): string {
  return `${workspaceId}::${actionId}::${stableStringify(params).toLowerCase()}`;
}

/**
 * Returns true if this exact mutation was already executed within the last 10 seconds
 * (guards against double-emitted voice transcripts or accidental double-taps).
 */
export function isDuplicateRecentMutation(
  actionId: string,
  params: Record<string, unknown>,
  workspaceId: string,
  now = Date.now(),
): boolean {
  pruneStaleHashes(now);
  const key = buildActionIdempotencyKey(actionId, params, workspaceId);
  const seenAt = recentMutationHashes.get(key);
  return seenAt !== undefined && now - seenAt < IDEMPOTENCY_WINDOW_MS;
}

export function markMutationExecuted(
  actionId: string,
  params: Record<string, unknown>,
  workspaceId: string,
  now = Date.now(),
): void {
  pruneStaleHashes(now);
  const key = buildActionIdempotencyKey(actionId, params, workspaceId);
  recentMutationHashes.set(key, now);
}

function pruneStaleHashes(now: number): void {
  for (const [key, ts] of recentMutationHashes.entries()) {
    if (now - ts >= IDEMPOTENCY_WINDOW_MS) {
      recentMutationHashes.delete(key);
    }
  }
}

export function recordExecutedActionBatch(entry: Omit<RecordedLumiAction, 'id' | 'timestamp'>): void {
  recentActions.unshift({
    ...entry,
    id: `act-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
  });
  if (recentActions.length > MAX_RECENT_ACTIONS) {
    recentActions.length = MAX_RECENT_ACTIONS;
  }
}

export function getRecentLumiActions(): readonly RecordedLumiAction[] {
  return recentActions;
}

export async function undoLastRecordedAction(): Promise<{ ok: boolean; message: string }> {
  const idx = recentActions.findIndex((item) => typeof item.undo === 'function');
  if (idx === -1) {
    return { ok: false, message: 'Nothing recent to undo.' };
  }
  const [target] = recentActions.splice(idx, 1);
  try {
    await target.undo!();
    return { ok: true, message: `Undid: ${target.summary}` };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Could not undo last action.',
    };
  }
}

export function clearLumiActionMemory(): void {
  recentActions.length = 0;
  recentMutationHashes.clear();
}
