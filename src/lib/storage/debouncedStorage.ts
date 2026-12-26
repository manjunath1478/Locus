import type { StateStorage } from 'zustand/middleware';

const DEBOUNCE_MS = 300;

const pendingWrites = new Map<string, string>();
const pendingDeletes = new Set<string>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let idleHandle: number | null = null;
let listenersBound = false;

function getNativeStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

export function flushDebouncedStorage(): void {
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (idleHandle !== null && typeof cancelIdleCallback === 'function') {
    cancelIdleCallback(idleHandle);
    idleHandle = null;
  }

  if (pendingWrites.size === 0 && pendingDeletes.size === 0) return;

  const storage = getNativeStorage();
  if (!storage) {
    pendingWrites.clear();
    pendingDeletes.clear();
    return;
  }

  for (const key of pendingDeletes) {
    try {
      storage.removeItem(key);
    } catch {
      // Ignore storage errors
    }
  }
  pendingDeletes.clear();

  for (const [key, value] of pendingWrites) {
    try {
      storage.setItem(key, value);
    } catch {
      // Ignore quota / security errors
    }
  }
  pendingWrites.clear();
}

function scheduleFlush(): void {
  bindLifecycleFlush();
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
  }
  flushTimer = setTimeout(() => {
    flushTimer = null;
    if (typeof requestIdleCallback === 'function') {
      idleHandle = requestIdleCallback(
        () => {
          idleHandle = null;
          flushDebouncedStorage();
        },
        { timeout: 1000 },
      );
    } else {
      flushDebouncedStorage();
    }
  }, DEBOUNCE_MS);
}

function bindLifecycleFlush(): void {
  if (listenersBound) return;
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return;
  }
  listenersBound = true;
  window.addEventListener('pagehide', flushDebouncedStorage);
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        flushDebouncedStorage();
      }
    });
  }
}

/**
 * Debounced StateStorage adapter for Zustand & manual store caches.
 * Buffers writes in memory for 300ms, flushes in idle callbacks, and flushes
 * synchronously on pagehide / visibilitychange ('hidden') so zero data is lost.
 */
export const debouncedStorage: StateStorage = {
  getItem: (name: string): string | null => {
    if (pendingDeletes.has(name)) return null;
    if (pendingWrites.has(name)) return pendingWrites.get(name) ?? null;
    const storage = getNativeStorage();
    if (!storage) return null;
    try {
      return storage.getItem(name);
    } catch {
      return null;
    }
  },

  setItem: (name: string, value: string): void => {
    pendingDeletes.delete(name);
    pendingWrites.set(name, value);
    scheduleFlush();
  },

  removeItem: (name: string): void => {
    pendingWrites.delete(name);
    pendingDeletes.add(name);
    scheduleFlush();
  },
};

export function debouncedSetItem(key: string, value: string): void {
  debouncedStorage.setItem(key, value);
}

export function debouncedRemoveItem(key: string): void {
  debouncedStorage.removeItem(key);
}
