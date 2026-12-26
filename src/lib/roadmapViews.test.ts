import assert from 'node:assert/strict';
import test from 'node:test';
import { courseGroups, graphItems, branches } from './roadmapViews';
import type { BatchVideo } from '../types/database';
const videos = Array.from(
  { length: 315 },
  (_, i) => ({ id: 'video' + i, title: 'Lecture ' + i, duration_sec: 60 }) as BatchVideo,
);
const groups = courseGroups([], videos);
test('mind map starts with root and collapsed modules only', () => {
  const initial = branches(groups);
  assert.equal(
    initial.reduce((n, b) => n + 1 + b.leaves.length, 1),
    groups.length + 1,
  );
  assert.equal(
    branches(groups, new Set([groups[0].id]))[0].leaves.length,
    groups[0].items.length,
  );
});
test('graph defaults to modules and drills into a single group', () => {
  assert.equal(graphItems(groups).length, groups.length);
  assert.ok(groups.length >= 4 && groups.length <= 18);
  assert.deepEqual(graphItems(groups, groups[1].id), groups[1].items);
});
