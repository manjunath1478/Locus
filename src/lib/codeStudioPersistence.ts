/**
 * Persistent preferences & restoration state for Global Code Studio (/code-studio)
 * and course-linked Code Studio sessions.
 */

export const LAST_CODE_STUDIO_BATCH_KEY = 'locus_last_code_studio_batch_v1';
export const GLOBAL_SCRATCHPAD_BATCH_ID = 'locus-global-scratchpad';

export interface CodeStudioSessionSnapshot {
  batchId: string;
  videoId?: string | null;
  updatedAt: string;
}

export function saveLastCodeStudioSession(
  batchId: string,
  videoId?: string | null,
): void {
  if (typeof window === 'undefined' || !batchId) return;
  try {
    const payload: CodeStudioSessionSnapshot = {
      batchId,
      videoId: videoId ?? null,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(
      LAST_CODE_STUDIO_BATCH_KEY,
      JSON.stringify(payload),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLastCodeStudioSession(): CodeStudioSessionSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LAST_CODE_STUDIO_BATCH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CodeStudioSessionSnapshot>;
    if (typeof parsed.batchId === 'string' && parsed.batchId.trim().length > 0) {
      return {
        batchId: parsed.batchId.trim(),
        videoId: typeof parsed.videoId === 'string' ? parsed.videoId : null,
        updatedAt:
          typeof parsed.updatedAt === 'string'
            ? parsed.updatedAt
            : new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Resolves which workspace ID /code-studio should open automatically without blocking the user:
 * 1. Explicit search batchId if valid
 * 2. Last active Code Studio workspace if still present (or global scratchpad)
 * 3. Most recently accessed course batch
 * 4. Global scratchpad workspace when zero courses exist
 */
export function resolveGlobalCodeStudioTarget(
  availableBatchIds: readonly string[],
  lastSession: CodeStudioSessionSnapshot | null,
  explicitBatchId?: string | null,
): { batchId: string; isScratchpad: boolean; videoId: string | null } {
  const idSet = new Set(availableBatchIds);

  if (explicitBatchId && idSet.has(explicitBatchId)) {
    return {
      batchId: explicitBatchId,
      isScratchpad: false,
      videoId:
        lastSession?.batchId === explicitBatchId
          ? (lastSession.videoId ?? null)
          : null,
    };
  }

  if (lastSession) {
    if (lastSession.batchId === GLOBAL_SCRATCHPAD_BATCH_ID) {
      return {
        batchId: GLOBAL_SCRATCHPAD_BATCH_ID,
        isScratchpad: true,
        videoId: null,
      };
    }
    if (idSet.has(lastSession.batchId)) {
      return {
        batchId: lastSession.batchId,
        isScratchpad: false,
        videoId: lastSession.videoId ?? null,
      };
    }
  }

  if (availableBatchIds.length > 0) {
    return {
      batchId: availableBatchIds[0]!,
      isScratchpad: false,
      videoId: null,
    };
  }

  return {
    batchId: GLOBAL_SCRATCHPAD_BATCH_ID,
    isScratchpad: true,
    videoId: null,
  };
}
