import assert from 'node:assert/strict';
import test from 'node:test';
import { reconcileCurriculum, syncBatchModulesAndPositions } from './batchSync';
import type { BatchVideo } from '../types/database';
test('clear links before delete then use only inserted IDs in batches of 50', async () => {
  const videos = Array.from(
    { length: 315 },
    (_, i) =>
      ({
        id: 'v' + i,
        module_id: crypto.randomUUID(),
        position: i,
        is_completed: true,
      }) as BatchVideo,
  );
  const plan = reconcileCurriculum(
    'batch',
    'user',
    [
      {
        id: 'invalid',
        title: 'Lab',
        recallPrompts: [],
        videoIds: videos.slice(0, 314).map((v) => v.id),
      },
    ],
    videos,
  );
  const calls: string[] = [],
    keys = new Set<string>(),
    sizes: number[] = [];
  const client = {
    from: (name: string) => ({
      update: (row: unknown) => ({
        eq: () => {
          assert.equal(name, 'batch_videos');
          assert.deepEqual(row, { module_id: null });
          calls.push('clear');
          return { error: null };
        },
      }),
      delete: () => ({
        eq: () => ({
          eq: () => {
            assert.equal(name, 'batch_modules');
            calls.push('delete');
            return { error: null };
          },
        }),
      }),
      insert: (rows: { id: string }[]) => {
        assert.equal(name, 'batch_modules');
        calls.push('insert');
        rows.forEach((r) => keys.add(r.id));
        return { error: null };
      },
      upsert: (rows: BatchVideo[]) => {
        assert.equal(name, 'batch_videos');
        calls.push('chunk');
        sizes.push(rows.length);
        for (const row of rows) {
          assert.ok(
            row.module_id === null ||
              (typeof row.module_id === 'string' && keys.has(row.module_id)),
          );
          assert.ok(!('is_completed' in row));
        }
        return { error: null };
      },
    }),
  };
  await syncBatchModulesAndPositions(
    client as unknown as Parameters<typeof syncBatchModulesAndPositions>[0],
    plan,
  );
  assert.deepEqual(calls.slice(0, 4), ['clear', 'delete', 'insert', 'chunk']);
  assert.deepEqual(sizes, [50, 50, 50, 50, 50, 50, 15]);
  assert.match(plan.normalizedModules[0].id, /^[a-f0-9-]{36}$/);
  assert.equal(plan.videos[0].module_id, plan.rows[0].id);
  assert.equal(plan.videos.at(-1)?.module_id, null);
});
