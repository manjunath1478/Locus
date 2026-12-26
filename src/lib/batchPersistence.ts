import type {
  Batch,
  BatchVideo,
  RevisionQueueItem,
  VideoNote,
} from '@/types/database';

export const BATCH_SNAPSHOT_SCHEMA_VERSION = 2;
export const LEGACY_BATCH_CACHE_KEY = 'locus_batches_cache_v1';
const SCOPED_BATCH_CACHE_PREFIX = 'locus_batches_cache_v2';

export type BatchSyncState =
  | 'idle'
  | 'loading'
  | 'saving'
  | 'saved'
  | 'offline'
  | 'migration-pending'
  | 'error';

export interface MicroRecallEntry {
  answer: string;
  confidence: number;
  prompt?: string;
  linkedNoteId?: string | null;
  revisionItemId?: string | null;
  updatedAt: string;
}

export interface PersistedBatchSnapshot {
  version: number;
  ownerUserId: string;
  batches: Record<string, Batch>;
  batchOrder: string[];
  videosByBatch: Record<string, BatchVideo[]>;
  notesByVideo: Record<string, VideoNote[]>;
  revisionQueue: RevisionQueueItem[];
  upNextBatchIds: string[];
  autoAdvanceUpNext: boolean;
  microRecallByModule: Record<string, MicroRecallEntry>;
  codingPracticeByBatch?: Record<string, number>;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Strictly isolates local batch snapshots per authenticated user ID vs guest scope (B-01).
 * Account A and Account B can never read or overwrite each other's local cache.
 */
export function getBatchCacheKey(userId: string, isDemoMode: boolean): string {
  const cleanId = userId.trim();
  if (isDemoMode || !cleanId || cleanId === 'local-guest' || cleanId === 'guest') {
    return `${SCOPED_BATCH_CACHE_PREFIX}:guest`;
  }
  return `${SCOPED_BATCH_CACHE_PREFIX}:user:${encodeURIComponent(cleanId)}`;
}

/**
 * Single centralized snapshot builder so silent checkpoints and explicit mutations
 * ALWAYS preserve every Batchify field including Up Next, Auto-Advance, and Micro-Recall (B-03).
 */
export function buildPersistedBatchSnapshot(
  state: {
    ownerUserId: string | null;
    batches: Record<string, Batch>;
    batchOrder: string[];
    videosByBatch: Record<string, BatchVideo[]>;
    notesByVideo: Record<string, VideoNote[]>;
    revisionQueue: RevisionQueueItem[];
    upNextBatchIds: string[];
    autoAdvanceUpNext: boolean;
    microRecallByModule: Record<string, MicroRecallEntry>;
    codingPracticeByBatch?: Record<string, number>;
  },
  overrides?: Partial<Omit<PersistedBatchSnapshot, 'version'>>,
): PersistedBatchSnapshot {
  const ownerUserId = overrides?.ownerUserId ?? state.ownerUserId ?? 'local-guest';
  return {
    version: BATCH_SNAPSHOT_SCHEMA_VERSION,
    ownerUserId,
    batches: overrides?.batches ?? state.batches,
    batchOrder: overrides?.batchOrder ?? state.batchOrder,
    videosByBatch: overrides?.videosByBatch ?? state.videosByBatch,
    notesByVideo: overrides?.notesByVideo ?? state.notesByVideo,
    revisionQueue: overrides?.revisionQueue ?? state.revisionQueue,
    upNextBatchIds: overrides?.upNextBatchIds ?? state.upNextBatchIds,
    autoAdvanceUpNext:
      overrides?.autoAdvanceUpNext !== undefined
        ? Boolean(overrides.autoAdvanceUpNext)
        : Boolean(state.autoAdvanceUpNext),
    microRecallByModule:
      overrides?.microRecallByModule ?? state.microRecallByModule,
    codingPracticeByBatch:
      overrides?.codingPracticeByBatch ?? state.codingPracticeByBatch ?? {},
  };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Validates and normalizes any parsed local snapshot before hydration.
 * Rejects malformed payloads and enforces ownerUserId isolation for signed-in accounts.
 */
export function validatePersistedBatchSnapshot(
  raw: unknown,
  expectedUserId?: string,
  isDemoMode = false,
): PersistedBatchSnapshot | null {
  if (!isPlainRecord(raw)) return null;
  if (!isPlainRecord(raw.batches) || !Array.isArray(raw.batchOrder)) {
    return null;
  }

  const rawOwner =
    typeof raw.ownerUserId === 'string' && raw.ownerUserId.trim()
      ? raw.ownerUserId.trim()
      : null;

  // Never allow Account A's cached snapshot to hydrate into Account B
  if (!isDemoMode && expectedUserId && rawOwner && rawOwner !== expectedUserId) {
    return null;
  }

  const batches = raw.batches as Record<string, Batch>;
  const batchOrder = raw.batchOrder.filter(
    (id): id is string => typeof id === 'string' && Boolean(batches[id]),
  );

  // Include any batch keys present in map but missing from order
  for (const id of Object.keys(batches)) {
    if (!batchOrder.includes(id)) {
      batchOrder.push(id);
    }
  }

  const videosByBatch: Record<string, BatchVideo[]> = {};
  if (isPlainRecord(raw.videosByBatch)) {
    for (const [bId, list] of Object.entries(raw.videosByBatch)) {
      if (Array.isArray(list)) {
        videosByBatch[bId] = (list as BatchVideo[]).map((v, idx) => ({
          ...v,
          position: Number.isFinite(v.position) ? v.position : idx,
          original_position:
            v.original_position !== undefined && v.original_position !== null
              ? v.original_position
              : Number.isFinite(v.position)
                ? v.position
                : idx,
          duration_sec:
            Number.isFinite(v.duration_sec) && v.duration_sec > 0
              ? v.duration_sec
              : 0,
          last_watched_sec:
            Number.isFinite(v.last_watched_sec) && v.last_watched_sec > 0
              ? v.last_watched_sec
              : 0,
          watched_seconds:
            Number.isFinite(v.watched_seconds) && (v.watched_seconds ?? 0) > 0
              ? (v.watched_seconds as number)
              : 0,
        }));
      }
    }
  }

  const notesByVideo: Record<string, VideoNote[]> = {};
  if (isPlainRecord(raw.notesByVideo)) {
    for (const [vId, list] of Object.entries(raw.notesByVideo)) {
      if (Array.isArray(list)) {
        notesByVideo[vId] = list as VideoNote[];
      }
    }
  }

  const revisionQueue = Array.isArray(raw.revisionQueue)
    ? (raw.revisionQueue as RevisionQueueItem[])
    : [];

  const upNextBatchIds = Array.isArray(raw.upNextBatchIds)
    ? raw.upNextBatchIds.filter(
        (id): id is string => typeof id === 'string' && Boolean(batches[id]),
      )
    : [];

  const microRecallByModule: Record<string, MicroRecallEntry> = {};
  if (isPlainRecord(raw.microRecallByModule)) {
    for (const [key, entry] of Object.entries(raw.microRecallByModule)) {
      if (isPlainRecord(entry) && typeof entry.answer === 'string') {
        microRecallByModule[key] = {
          answer: entry.answer,
          confidence:
            typeof entry.confidence === 'number' && Number.isFinite(entry.confidence)
              ? Math.max(1, Math.min(5, Math.round(entry.confidence)))
              : 3,
          prompt: typeof entry.prompt === 'string' ? entry.prompt : undefined,
          linkedNoteId:
            typeof entry.linkedNoteId === 'string' ? entry.linkedNoteId : null,
          revisionItemId:
            typeof entry.revisionItemId === 'string' ? entry.revisionItemId : null,
          updatedAt:
            typeof entry.updatedAt === 'string'
              ? entry.updatedAt
              : new Date().toISOString(),
        };
      }
    }
  }

  const codingPracticeByBatch: Record<string, number> = {};
  if (isPlainRecord(raw.codingPracticeByBatch)) {
    for (const [bId, secs] of Object.entries(raw.codingPracticeByBatch)) {
      if (typeof secs === 'number' && Number.isFinite(secs) && secs > 0) {
        codingPracticeByBatch[bId] = Math.round(secs);
      }
    }
  }

  return {
    version: BATCH_SNAPSHOT_SCHEMA_VERSION,
    ownerUserId: expectedUserId ?? rawOwner ?? 'local-guest',
    batches,
    batchOrder,
    videosByBatch,
    notesByVideo,
    revisionQueue,
    upNextBatchIds,
    autoAdvanceUpNext: Boolean(raw.autoAdvanceUpNext),
    microRecallByModule,
    codingPracticeByBatch,
  };
}

export function loadScopedBatchSnapshot(
  userId: string,
  isDemoMode: boolean,
  storage: StorageLike | null = getDefaultStorage(),
): PersistedBatchSnapshot | null {
  if (!storage) return null;
  const scopedKey = getBatchCacheKey(userId, isDemoMode);
  try {
    const rawText = storage.getItem(scopedKey);
    if (rawText) {
      const parsed = JSON.parse(rawText) as unknown;
      return validatePersistedBatchSnapshot(parsed, userId, isDemoMode);
    }

    // One-time legacy migration strictly for guest/demo scope — NEVER leak legacy unscoped cache into signed-in users
    if (isDemoMode) {
      const legacyText = storage.getItem(LEGACY_BATCH_CACHE_KEY);
      if (legacyText) {
        const parsed = JSON.parse(legacyText) as unknown;
        const validated = validatePersistedBatchSnapshot(parsed, userId, true);
        if (validated) {
          storage.setItem(scopedKey, JSON.stringify(validated));
          return validated;
        }
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function saveScopedBatchSnapshot(
  userId: string,
  isDemoMode: boolean,
  snapshot: PersistedBatchSnapshot,
  storage: StorageLike | null = getDefaultStorage(),
): { ok: true } | { ok: false; error: string } {
  if (!storage) return { ok: true };
  const scopedKey = getBatchCacheKey(userId, isDemoMode);
  try {
    storage.setItem(
      scopedKey,
      JSON.stringify({
        ...snapshot,
        version: BATCH_SNAPSHOT_SCHEMA_VERSION,
        ownerUserId: userId,
      }),
    );
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Local storage quota reached while saving course progress.',
    };
  }
}

export function clearScopedBatchSnapshot(
  userId: string,
  isDemoMode: boolean,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(getBatchCacheKey(userId, isDemoMode));
  } catch {
    // Non-fatal
  }
}

/**
 * Detects Postgres / PostgREST errors indicating migration 005 has not been applied yet on remote Supabase.
 */
export function isSchemaMigrationMissingError(
  error: { code?: string; message?: string; details?: string } | null | undefined,
): boolean {
  if (!error) return false;
  const code = String(error.code ?? '').toUpperCase();
  if (
    code === '42P01' || // undefined_table
    code === '42703' || // undefined_column
    code === 'PGRST204' || // PostgREST schema cache missing column
    code === 'PGRST205' // PostgREST schema cache missing table
  ) {
    return true;
  }
  const msg = `${error.message ?? ''} ${error.details ?? ''}`.toLowerCase();
  return (
    msg.includes('does not exist') ||
    msg.includes('could not find the') ||
    msg.includes('schema cache')
  );
}
