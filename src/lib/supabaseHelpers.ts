export class SupabaseTimeoutError extends Error {
  constructor(label = 'Supabase request', timeoutMs = 5000) {
    super(`${label} timed out after ${Math.round(timeoutMs / 1000)}s`);
    this.name = 'SupabaseTimeoutError';
  }
}

export function withSupabaseTimeout<T>(
  promise: PromiseLike<T>,
  timeoutMs = 5000,
  label = 'Supabase sync',
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new SupabaseTimeoutError(label, timeoutMs));
    }, timeoutMs);

    Promise.resolve(promise).then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export function isMissingTableOrColumnError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: string; message?: string; status?: number };
  const code = String(err.code ?? '');
  const msg = String(err.message ?? '').toLowerCase();
  return (
    err.status === 404 ||
    code === 'PGRST205' ||
    code === '42P01' ||
    code === '42703' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

const MISSING_TABLES_STORAGE_KEY = 'locus_missing_sb_tables_v1';
const missingTables = new Set<string>();

try {
  if (typeof window !== 'undefined') {
    const raw = window.sessionStorage.getItem(MISSING_TABLES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (typeof item === 'string') missingTables.add(item);
        }
      }
    }
  }
} catch {
  // ignore sessionStorage restrictions
}

export function isTableKnownMissing(table: string): boolean {
  return missingTables.has(table);
}

export function markTableMissing(table: string, error?: unknown): void {
  if (!missingTables.has(table)) {
    missingTables.add(table);
    console.warn(`[LOCUS] Optional table "${table}" is unavailable; using local storage.`, error);
    try {
      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem(
          MISSING_TABLES_STORAGE_KEY,
          JSON.stringify(Array.from(missingTables)),
        );
      }
    } catch {
      // ignore sessionStorage restrictions
    }
  }
}
