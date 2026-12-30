import { expect, it, vi } from 'vitest';
import { useBatchStore } from '@/stores/useBatchStore';
import { getBatchCacheKey } from '@/lib/batchPersistence';
import type { Batch } from '@/types/database';

const response = vi.hoisted(() => vi.fn<typeof fetch>());
vi.mock('@/lib/supabase', async () => {
  const { createClient } = await import('@supabase/supabase-js');
  return {
    isSupabaseConfigured: true,
    supabase: createClient('https://test.invalid', 'fake', {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { fetch: response },
    }),
  };
});

it('replays offline deletes after rehydration, rejects stale catalog rows and retains other owners', async () => {
  const owner = crypto.randomUUID(), id = crypto.randomUUID();
  const batch: Batch = {
    id, user_id: owner, title: 'Test', channel_title: null, playlist_id: null,
    thumbnail_url: null, linked_folder_id: null, workspace_ids: [],
    created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  };
  const key = 'locus_deleted_courses_v1';
  const other = Array.from({ length: 205 }, (_, i) => 'other:' + i);
  const data = new Map([[key, JSON.stringify(other)]]);
  const storage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
  };
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('window', { localStorage: storage, requestIdleCallback: () => 0 });
  vi.stubGlobal('navigator', { onLine: false });
  const store = useBatchStore;
  try {
    store.setState({ isDemoMode: false, ownerUserId: owner, batches: { [id]: batch }, batchOrder: [id] });
    await store.getState().deleteBatch(id);
    expect(store.getState().batches[id]).toBeUndefined();
    expect(JSON.parse(data.get(key)!)).toEqual([...other, owner + ':' + id]);
    expect(data.get(getBatchCacheKey(owner, false))).not.toContain(id);
    store.getState().resetBatches();
    vi.stubGlobal('navigator', { onLine: true });
    let denied = true;
    response.mockImplementation(async (url, init) => {
      if (init?.method === 'DELETE') return denied
        ? Response.json({ code: '42501', message: 'Denied' }, { status: 403 })
        : Response.json([{ id }]);
      return Response.json(String(url).includes('/batches?') ? [batch] : []);
    });
    await store.getState().loadBatches(owner, false);
    expect(store.getState().batchOrder).toEqual([]);
    expect(store.getState().syncError).toContain('permissions');
    denied = false;
    await store.getState().retryPendingSync();
    expect(JSON.parse(data.get(key)!)).toEqual(other);
    expect(store.getState().pendingSyncCount).toBe(0);
    await store.getState().loadBatches(owner, false);
    expect(store.getState().batchOrder).toEqual([]);
  } finally {
    store.getState().resetBatches();
    vi.unstubAllGlobals();
  }
});
