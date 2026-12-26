import test from 'node:test';
import assert from 'node:assert/strict';
import {
  weeklyProgress,
  validRange,
  validStream,
  shuffleBag,
  removeBranch,
  isUuidString,
} from './qaRules';
import { isLiveMaterial, parseNoteMeta, serializeNoteDocument } from './noteStudioUtils';
test('Thursday ritual only counts elapsed eligible days', () => {
  const week = ['21', '22', '23', '24', '25', '26', '27'].map((s) => '2026-12-' + s);
  assert.deepEqual(weeklyProgress(week, week[3], '2026-12-24T23:30', 7, new Set([week[0]])), {
    due: 1,
    done: 0,
  });
});
test('same-day schedule', () => {
  assert.ok(validRange('09:00', '10:00'));
  assert.ok(!validRange('09:00', '08:30') && !validRange('09:00', '09:00'));
});
test('track URL and shuffle cycles', () => {
  assert.ok(
    validStream('https://example.org/a.mp3') &&
      !validStream('xyznoturl') &&
      !validStream('javascript:1'),
  );
  const ids = ['a', 'b', 'c'];
  const first = shuffleBag(ids, 'a', true);
  assert.deepEqual(first.slice().sort(), ['b', 'c']);
  const next = shuffleBag(ids, first[1], false);
  assert.notEqual(next[0], first[1]);
  assert.deepEqual(next.sort(), ids);
});
test('subtree snapshot restores grandchildren', () => {
  const nodes = [
    { id: 'a', parentId: null },
    { id: 'b', parentId: 'a' },
    { id: 'c', parentId: 'b' },
  ];
  const result = removeBranch(nodes, 'b');
  assert.deepEqual(result.after, [nodes[0]]);
  assert.deepEqual(result.before, nodes);
});
test('trash excluded from live library', () => {
  const content_md = serializeNoteDocument(
    { ...parseNoteMeta(''), trashedAt: new Date().toISOString() },
    [],
  );
  assert.ok(!isLiveMaterial({ file_type: 'note', content_md }));
});
test('demo material never qualifies for UUID sync', () => {
  assert.ok(
    !isUuidString('mat-dsa-cheatsheet') && isUuidString('80a7d8f3-20b7-4873-9717-4eef1159eb8b'),
  );
});
