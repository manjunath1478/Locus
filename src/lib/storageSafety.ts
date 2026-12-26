/**
 * Centralized storage error classification and safe persistence helpers (B-21).
 * Prevents silent catch {} data loss on localStorage / IndexedDB quota or privacy errors.
 */

export interface StorageWriteSuccess {
  ok: true;
}

export interface StorageWriteFailure {
  ok: false;
  quotaExceeded: boolean;
  privateModeBlocked: boolean;
  message: string;
}

export type StorageWriteResult = StorageWriteSuccess | StorageWriteFailure;

export function classifyStorageError(err: unknown): StorageWriteFailure {
  if (!err || typeof err !== 'object') {
    return {
      ok: false,
      quotaExceeded: false,
      privateModeBlocked: false,
      message: typeof err === 'string' && err ? err : 'Local storage write failed.',
    };
  }

  const rec = err as {
    name?: string;
    message?: string;
    code?: number;
    inner?: { name?: string; message?: string };
  };
  const name = rec.name ?? rec.inner?.name ?? '';
  const rawMsg = rec.message ?? rec.inner?.message ?? '';

  const quotaExceeded =
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    name.includes('Quota') ||
    rec.code === 22 ||
    rec.code === 1014 ||
    /quota/i.test(rawMsg);

  const privateModeBlocked =
    name === 'SecurityError' ||
    name === 'InvalidStateError' ||
    /access is denied|storage is disabled|private/i.test(rawMsg);

  if (quotaExceeded) {
    return {
      ok: false,
      quotaExceeded: true,
      privateModeBlocked: false,
      message:
        'Browser storage quota is full. Export a backup or remove unused local media to keep saving changes.',
    };
  }

  if (privateModeBlocked) {
    return {
      ok: false,
      quotaExceeded: false,
      privateModeBlocked: true,
      message:
        'Browser storage is blocked in this session (e.g., strict private browsing). Changes remain in memory until exported.',
    };
  }

  return {
    ok: false,
    quotaExceeded: false,
    privateModeBlocked: false,
    message: rawMsg || 'Could not persist data locally.',
  };
}

export function safeLocalStorageWrite(
  key: string,
  value: string,
  storage?: Pick<Storage, 'setItem'> | null,
): StorageWriteResult {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!target) {
    return { ok: true };
  }
  try {
    target.setItem(key, value);
    return { ok: true };
  } catch (err) {
    return classifyStorageError(err);
  }
}

export function safeLocalStorageRead(
  key: string,
  storage?: Pick<Storage, 'getItem'> | null,
): { ok: true; value: string | null } | StorageWriteFailure {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!target) {
    return { ok: true, value: null };
  }
  try {
    return { ok: true, value: target.getItem(key) };
  } catch (err) {
    return classifyStorageError(err);
  }
}
