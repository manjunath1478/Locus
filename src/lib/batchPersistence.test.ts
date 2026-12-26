import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPersistedBatchSnapshot,
  clearScopedBatchSnapshot,
  getBatchCacheKey,
  isSchemaMigrationMissingError,
  LEGACY_BATCH_CACHE_KEY,
  loadScopedBatchSnapshot,
  saveScopedBatchSnapshot,
  validatePersistedBatchSnapshot,
  type StorageLike,
} from './batchPersistence';
import type { Batch, BatchVideo } from '@/types/database';

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

function makeBatch(id: string, userId: string, title = 'Course A'): Batch {
  const now = '2026-12-05T10:00:00.000Z';
  return {
    id,
    user_id: userId,
    workspace_ids: ['ws-exam'],
    playlist_id: null,
    title,
    channel_title: 'LOCUS',
    thumbnail_url: null,
    linked_folder_id: null,
    created_at: now,
    updated_at: now,
  };
}

function makeVideo(id: string, batchId: string, userId: string): BatchVideo {
  const now = '2026-12-05T10:00:00.000Z';
  return {
    id,
    user_id: userId,
    batch_id: batchId,
    source_type: 'youtube',
    youtube_id: 'Ke90Tje7VS0',
    storage_path: null,
    title: 'Lecture 1',
    position: 0,
    duration_sec: 600,
    last_watched_sec: 120,
    watched_seconds: 120,
    is_completed: false,
    linked_material_id: null,
    created_at: now,
    updated_at: now,
  };
}

test('B-01: getBatchCacheKey strictly isolates Account A, Account B, and guest scopes', () => {
  const keyA = getBatchCacheKey('user-a-uuid', false);
  const keyB = getBatchCacheKey('user-b-uuid', false);
  const keyGuest = getBatchCacheKey('local-guest', true);
  const keyGuestExplicit = getBatchCacheKey('local-guest', false);

  assert.notEqual(keyA, keyB);
  assert.notEqual(keyA, keyGuest);
  assert.equal(keyGuest, keyGuestExplicit);
  assert.ok(keyA.includes('user-a-uuid'));
  assert.ok(keyB.includes('user-b-uuid'));
});

test('B-01: Account A snapshot cannot leak into Account B and legacy v1 only migrates in guest mode', () => {
  const storage = createMemoryStorage();
  const batchA = makeBatch('b-a', 'user-a', 'Private Course A');
  const snapA = buildPersistedBatchSnapshot({
    ownerUserId: 'user-a',
    batches: { [batchA.id]: batchA },
    batchOrder: [batchA.id],
    videosByBatch: { [batchA.id]: [makeVideo('v-a', batchA.id, 'user-a')] },
    notesByVideo: {},
    revisionQueue: [],
    upNextBatchIds: [batchA.id],
    autoAdvanceUpNext: true,
    microRecallByModule: {},
  });

  saveScopedBatchSnapshot('user-a', false, snapA, storage);

  // Account B sees nothing from Account A
  assert.equal(loadScopedBatchSnapshot('user-b', false, storage), null);

  // Even if someone tampers with Account B's key to hold Account A's payload, ownerUserId check rejects it
  const tamperedKeyB = getBatchCacheKey('user-b', false);
  storage.setItem(tamperedKeyB, JSON.stringify(snapA));
  assert.equal(
    validatePersistedBatchSnapshot(snapA, 'user-b', false),
    null,
  );
  assert.equal(loadScopedBatchSnapshot('user-b', false, storage), null);

  // Legacy v1 cache migrates ONLY for guest/demo mode, never for signed-in users
  const legacyBatch = makeBatch('b-legacy', 'local-guest', 'Guest Course');
  storage.setItem(
    LEGACY_BATCH_CACHE_KEY,
    JSON.stringify({
      batches: { [legacyBatch.id]: legacyBatch },
      batchOrder: [legacyBatch.id],
      videosByBatch: {},
      notesByVideo: {},
      revisionQueue: [],
    }),
  );
  assert.equal(loadScopedBatchSnapshot('user-c', false, storage), null);
  const guestLoaded = loadScopedBatchSnapshot('local-guest', true, storage);
  assert.ok(guestLoaded);
  assert.deepEqual(guestLoaded.batchOrder, ['b-legacy']);

  // Clear scoped snapshot removes only that scope
  clearScopedBatchSnapshot('user-a', false, storage);
  assert.equal(loadScopedBatchSnapshot('user-a', false, storage), null);
  assert.ok(loadScopedBatchSnapshot('local-guest', true, storage));
});

test('B-03: buildPersistedBatchSnapshot preserves Up Next, Auto-Advance, and Micro-Recall across silent video progress checkpoints', () => {
  const batch = makeBatch('b1', 'user-1', 'DSA');
  const video = makeVideo('v1', 'b1', 'user-1');
  const baseState = {
    ownerUserId: 'user-1',
    batches: { [batch.id]: batch },
    batchOrder: [batch.id],
    videosByBatch: { [batch.id]: [video] },
    notesByVideo: {},
    revisionQueue: [],
    upNextBatchIds: ['b1'],
    autoAdvanceUpNext: true,
    microRecallByModule: {
      'b1:mod-1': {
        answer: 'Two pointers reduces O(n^2) to O(n).',
        confidence: 4,
        linkedNoteId: 'note-1',
        revisionItemId: null,
        updatedAt: '2026-12-05T10:00:00.000Z',
      },
    },
  };

  // Simulate a 15-second silent checkpoint updating only videosByBatch
  const updatedVideo: BatchVideo = {
    ...video,
    last_watched_sec: 185,
    watched_seconds: 185,
  };
  const checkpointSnapshot = buildPersistedBatchSnapshot(baseState, {
    videosByBatch: { [batch.id]: [updatedVideo] },
  });

  assert.deepEqual(checkpointSnapshot.upNextBatchIds, ['b1']);
  assert.equal(checkpointSnapshot.autoAdvanceUpNext, true);
  assert.equal(
    checkpointSnapshot.microRecallByModule['b1:mod-1']?.answer,
    'Two pointers reduces O(n^2) to O(n).',
  );
  assert.equal(checkpointSnapshot.videosByBatch['b1']?.[0]?.last_watched_sec, 185);
});

test('B-02 / B-04: isSchemaMigrationMissingError detects missing columns/tables without masking network or auth errors', () => {
  assert.equal(isSchemaMigrationMissingError({ code: '42P01', message: 'relation "batch_modules" does not exist' }), true);
  assert.equal(isSchemaMigrationMissingError({ code: '42703', message: 'column "watched_seconds" does not exist' }), true);
  assert.equal(isSchemaMigrationMissingError({ code: 'PGRST204', message: 'Could not find column in schema cache' }), true);
  assert.equal(isSchemaMigrationMissingError({ code: 'PGRST205', message: 'Could not find the table in schema cache' }), true);

  assert.equal(isSchemaMigrationMissingError({ code: '42501', message: 'new row violates row-level security policy' }), false);
  assert.equal(isSchemaMigrationMissingError({ code: 'NETWORK', message: 'Failed to fetch' }), false);
  assert.equal(isSchemaMigrationMissingError(null), false);
});
