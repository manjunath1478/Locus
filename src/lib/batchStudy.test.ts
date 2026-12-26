import test from 'node:test';
import assert from 'node:assert/strict';
import {
  coursePace,
  finishDate,
  upstream,
  needsRefresher,
  createRewindDetector,
  typingPause,
  parseFeedback,
} from './batchStudy';
import { resolveAbLoopTarget } from './youtube';
import { usePlayerStore } from '../stores/usePlayerStore';
import {
  parseChapters,
  parseResources,
  timestamps,
  playlistAdditions,
  durationSeconds,
} from './youtube/metaParser';
import { youtubeMeta } from '../../supabase/functions/_shared/youtubeMeta';

test('chapter labels are ordered, unique and seekable, including hour offsets', () => {
  assert.deepEqual(parseChapters('1:02:03 — Proof\n[00:00] Intro\n06:40 - Naive\n6:40 repeated'), [
    { startSec: 0, title: 'Intro' },
    { startSec: 400, title: 'Naive' },
    { startSec: 3723, title: 'Proof' },
  ]);
  assert.deepEqual(
    timestamps('see 02:15, 1:02:09 and 0:67 1:87:23').map((t) => t.seconds),
    [135, 3729],
  );
  assert.equal(durationSeconds('PT1H2M3S'), 3723);
});
test('resource links use real hosts and omit duplicates, punctuation and deceptive hosts', () => {
  const links = parseResources(
    'https://leetcode.com/problems/x, https://leetcode.com/problems/x https://github.com.evil.test/ https://www.geeksforgeeks.org/x https://www.codingninjas.com/studio/a https://hackerrank.com/a https://github.com/org/repo https://drive.google.com/open https://school.edu/lesson.pdf?id=1 https://docs.google.com/doc',
  );
  assert.deepEqual(
    links.map((l) => l.kind),
    ['LeetCode', 'GeeksforGeeks', 'CodeStudio', 'HackerRank', 'GitHub', 'Drive', 'PDF', 'Docs'],
  );
});
test('metadata handles missing keys and disabled comments without dropping lesson data', async () => {
  const body = { action: 'video-meta', videoId: 'abcdefghijk' };
  assert.deepEqual(await youtubeMeta(body, ''), { ok: false, reason: 'YOUTUBE_API_KEY_MISSING' });
  let calls = 0;
  const response = await youtubeMeta(body, 'test', async (u) => {
    calls++;
    const url = new URL(String(u));
    if (url.pathname.endsWith('commentThreads')) {
      assert.equal(url.searchParams.get('maxResults'), '20');
      assert.equal(url.searchParams.get('order'), 'relevance');
      return new Response('{}', { status: 403 });
    }
    return Response.json({
      items: [{ snippet: { description: '00:00 Intro' }, contentDetails: { duration: 'PT10M' } }],
    });
  });
  assert.equal(calls, 2);
  assert.ok(response.ok && response.videoId);
  assert.equal(response.durationSec, 600);
  assert.equal(response.commentsDisabled, true);
  assert.deepEqual(response.topComments, []);
  assert.equal(response.chapters[0].title, 'Intro');
});
test('playlist pagination keeps custom titles and checks and appends only unseen videos', async () => {
  const existing = [{ youtube_id: 'a', title: 'Edited', is_completed: true }];
  const result = await youtubeMeta(
    { action: 'playlist-diff', playlistId: 'PL0123456789' },
    'test',
    async (u) => {
      const second = new URL(String(u)).searchParams.has('pageToken');
      return Response.json({
        items: (second ? ['b', 'c'] : ['a', 'b']).map((videoId) => ({
          snippet: { title: videoId, resourceId: { videoId } },
        })),
        nextPageToken: second ? null : 'next',
      });
    },
  );
  assert.ok(result.ok && result.videos);
  assert.deepEqual(
    playlistAdditions(existing, result.videos).map((v) => v.youtubeId),
    ['b', 'c'],
  );
  assert.deepEqual(existing, [{ youtube_id: 'a', title: 'Edited', is_completed: true }]);
});
test('A–B loop ignores equal bounds, normalizes reversed bounds and wraps at B', () => {
  const p = usePlayerStore.getState();
  p.setLoopA(20);
  p.setLoopB(20);
  assert.equal(usePlayerStore.getState().abLoop.b, null);
  p.setLoopB(10);
  const { a, b } = usePlayerStore.getState().abLoop;
  assert.equal(resolveAbLoopTarget(18, a, b), null);
  assert.equal(resolveAbLoopTarget(20, a, b), 10);
  p.clearAbLoop();
});
test('hotspot fires on second rewind per 30-second segment, never on forward seeks', () => {
  const hit = createRewindDetector();
  assert.deepEqual(
    [hit(50, 41), hit(40, 50), hit(89, 74), hit(59, 48), hit(62, 53), hit(56, 42)],
    [false, false, false, true, false, false],
  );
});
test('auto-pause debounces rapid edits and respects opt-out and paused playback', () => {
  assert.equal(typingPause(true, true, 900, 0), true);
  assert.equal(typingPause(true, true, 1090, 900), false);
  assert.equal(typingPause(false, true, 2000, 900), false);
  assert.equal(typingPause(true, false, 2000, 900), false);
});
test('rolling seven-day pace excludes skips and rewatch activity, forecasts calendar dates', () => {
  const now = new Date(2026, 0, 30, 12);
  const videos = Array.from({ length: 14 }, () => ({
    updated_at: now.toISOString(),
    is_completed: true,
  }));
  const result = coursePace(
    [
      ...videos,
      { updated_at: now.toISOString(), completed_at: '2025-12-31', is_completed: true },
      { updated_at: now.toISOString(), skipped: true, is_completed: false },
    ],
    +now,
  );
  assert.deepEqual(result, { perDay: 2, remaining: 0, streak: 1 });
  assert.equal(finishDate(5, result.perDay, now)?.getDate(), 2);
  assert.equal(finishDate(4, 0, now), null);
});
test('Feynman feedback validates every field and score', () => {
  const data = { score: 9, nailed: 'Idea', gap: 'Base case', analogy: 'A ladder' };
  assert.deepEqual(
    parseFeedback('\x60\x60\x60json\n' + JSON.stringify(data) + '\n\x60\x60\x60'),
    data,
  );
  for (const input of [
    '{}',
    'not JSON',
    JSON.stringify({ ...data, score: 11 }),
    JSON.stringify({ ...data, gap: ' ' }),
  ])
    assert.throws(() => parseFeedback(input));
});
test('prerequisite chain is cycle safe, includes branches, excludes missing and unrelated nodes', () => {
  assert.deepEqual(
    upstream(
      'C',
      new Map([
        ['A', ['C']],
        ['B', []],
        ['C', ['A', 'B', 'missing']],
        ['D', []],
      ]),
    ),
    new Set(['C', 'B', 'A']),
  );
  const now = Date.now(),
    threshold = now - 14 * 86400000;
  assert.ok(needsRefresher(true, threshold, now));
  assert.ok(!needsRefresher(true, threshold + 1, now));
  assert.ok(!needsRefresher(false, threshold, now));
});
