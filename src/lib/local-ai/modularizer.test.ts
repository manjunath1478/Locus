import assert from 'node:assert/strict';
import test from 'node:test';
import { modularize, smartTag } from './modularizer';
const lesson = (title: string, i: number) => ({ id: 'v' + i, title, durationSec: 1500 });
test('315 contiguous lecture IDs, resets, clusters and DP subtopics', () => {
  const playlist = (
    [
      ['Re ', 5, 'Recursion'],
      ['BS-', 27, 'Binary Search'],
      ['L', 38, 'Trees'],
      ['L', 32, 'Linked Lists'],
      ['L', 24, 'Sliding Window'],
      ['L', 27, 'Greedy'],
      ['G-', 56, 'Graphs'],
      ['DP ', 56, 'Dynamic Programming'],
      ['Lab ', 25, 'Lab'],
      ['Exam ', 25, 'Exam'],
    ] as const
  )
    .flatMap(([p, n, t]) =>
      Array.from(
        { length: n },
        (_, i) =>
          p +
          (i + 1) +
          '. ' +
          t +
          (p === 'DP ' ? ' | DP on ' + (i < 28 ? 'Subsequences' : 'Strings') : ''),
      ),
    )
    .map(lesson);
  const { lessons, modules } = modularize(playlist);
  assert.equal(lessons.length, 315);
  assert.deepEqual(
    modules.flatMap((m) => m.videoIds),
    playlist.map((l) => l.id),
  );
  assert.ok(modules.length >= 6 && modules.length <= 18);
  assert.ok(
    modules.every(
      (m) =>
        m.videoIds.length <= 35 &&
        !/Unit \d/.test(m.title) &&
        m.recallPrompts.length >= 2 &&
        m.objective,
    ),
  );
  for (const title of [
    'Trees',
    'Linked Lists',
    'Sliding Window',
    'Greedy',
    'Binary Search',
    'Graphs',
  ])
    assert.ok(
      modules.some((m) => m.title.includes(title)),
      title,
    );
  assert.equal(
    lessons.find((l) => l.title.startsWith('DP 14.'))?.subtopic,
    'DP on Subsequences',
  );
});
test('short, generic and untitled courses have balanced, named groups', () => {
  for (const n of [8, 12, 75, 505]) {
    const input = Array.from({ length: n }, (_, i) =>
      lesson(n === 75 ? '' : 'Lecture ' + i, i),
    );
    const { modules } = modularize(input);
    assert.ok(modules.length <= 18 && modules.length >= 2);
    assert.ok(
      modules.every((m) => m.videoIds.length >= 3 && m.objective && m.recallPrompts.length),
    );
    assert.deepEqual(
      modules.flatMap((m) => m.videoIds),
      input.map((v) => v.id),
    );
  }
});
test('one-shot keeps first ID, spans full three hours with contiguous chapters', () => {
  const { lessons, modules } = modularize([
    { id: 'source', title: 'Statistics', durationSec: 10800, start: 0 },
  ]);
  assert.equal(lessons[0].id, 'source');
  assert.equal(new Set(lessons.map((l) => l.id)).size, lessons.length);
  assert.ok(modules.every((m) => m.objective && m.recallPrompts.length));
  let t = 0;
  for (const l of lessons) {
    assert.equal(l.start, t);
    assert.ok(l.durationSec >= 1200 && l.durationSec <= 1800);
    t += l.durationSec;
  }
  assert.equal(t, 10800);
});
test('offline 500-title timing sample', () => {
  const items = Array.from({ length: 510 }, (_, i) =>
    lesson('Lecture ' + i + '. Example ' + Math.floor(i / 30) + ' | Practice problems', i),
  );
  modularize(items);
  const samples = Array.from({ length: 7 }, () => {
    const t = performance.now();
    const result = modularize(items);
    const ms = performance.now() - t;
    assert.equal(result.lessons.length, 510);
    return ms;
  });
  console.log('510 lessons, median ms', samples.sort((a, b) => a - b)[3]);
});
test('separates exam keywords from ordinary examples', () => {
  assert.equal(smartTag('Implementation example'), 'code-lab');
  assert.equal(smartTag('Example of an exam question'), 'exam-high-yield');
  assert.equal(smartTag('A worked example'), 'core');
});
