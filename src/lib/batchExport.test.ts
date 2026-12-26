import assert from 'node:assert/strict';
import test from 'node:test';
import type { Batch, BatchVideo } from '@/types/database';
import {
  buildPlaylistJsonPayload,
  formatPlaylistsAsMarkdown,
  formatPlaylistsAsUrlList,
} from './batchExport';

test('playlist exporters include 100% of videos with zero truncation (e.g. 42 lectures)', () => {
  const now = '2026-11-27T00:00:00.000Z';
  const batch: Batch = {
    id: 'batch-42',
    user_id: 'u1',
    workspace_ids: ['ws-exam'],
    playlist_id: 'PL-42',
    title: 'Full Operating Systems Lecture Series',
    channel_title: 'CS Dept',
    thumbnail_url: null,
    linked_folder_id: null,
    created_at: now,
    updated_at: now,
  };

  const videos: BatchVideo[] = Array.from({ length: 42 }, (_, idx) => ({
    id: `v-${idx}`,
    user_id: 'u1',
    batch_id: batch.id,
    source_type: 'youtube',
    youtube_id: `ytVid_${String(idx).padStart(5, '0')}`,
    storage_path: null,
    title: `Lecture ${idx + 1}: Topic ${idx + 1}`,
    position: idx,
    duration_sec: 900 + idx,
    last_watched_sec: 0,
    is_completed: idx < 3,
    linked_material_id: null,
    created_at: now,
    updated_at: now,
  }));

  const json = buildPlaylistJsonPayload([{ batch, videos }]);
  assert.equal(json.batches[0]?.videoCount, 42);
  assert.equal(json.batches[0]?.lectures.length, 42);
  assert.equal(
    json.batches[0]?.lectures[41]?.url,
    'https://www.youtube.com/watch?v=ytVid_00041',
  );

  const md = formatPlaylistsAsMarkdown([{ batch, videos }]);
  assert.ok(md.includes('42. [ ] [Lecture 42: Topic 42](https://www.youtube.com/watch?v=ytVid_00041)'));
  assert.ok(md.includes('1. [x] [Lecture 1: Topic 1]'));

  const urls = formatPlaylistsAsUrlList([{ batch, videos }]).split('\n');
  assert.equal(urls.length, 42);
  assert.equal(urls[0], 'https://www.youtube.com/watch?v=ytVid_00000');
  assert.equal(urls[41], 'https://www.youtube.com/watch?v=ytVid_00041');
});
