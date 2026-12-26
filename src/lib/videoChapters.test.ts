import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeChapterSegments,
  formatChaptersAsText,
  getActiveChapter,
  getAdjacentChapter,
  getCuratedYouTubeChapters,
  parseYouTubeChapters,
} from './videoChapters';

test('parseYouTubeChapters parses standard, bracketed, hyphenated, and trailing timestamp formats', () => {
  const description = `
    0:00 Introduction
    01:30 - Core Theorem & Intuition
    [04:15] Geometric Proof
    Worked Example 08:00
    1:05:10 — Final Summary
    01:30 Duplicate Should Be Ignored
  `;
  const chapters = parseYouTubeChapters(description, 4500);
  assert.equal(chapters.length, 5);
  assert.deepEqual(
    chapters.map((c) => ({ startSec: c.startSec, endSec: c.endSec, title: c.title })),
    [
      { startSec: 0, endSec: 90, title: 'Introduction' },
      { startSec: 90, endSec: 255, title: 'Core Theorem & Intuition' },
      { startSec: 255, endSec: 480, title: 'Geometric Proof' },
      { startSec: 480, endSec: 3910, title: 'Worked Example' },
      { startSec: 3910, endSec: 4500, title: 'Final Summary' },
    ],
  );
});

test('getActiveChapter and getAdjacentChapter resolve current, previous, and next chapters', () => {
  const chapters = parseYouTubeChapters(
    '0:00 Intro\n2:00 Vectors\n5:00 Matrices',
    600,
  );
  assert.equal(getActiveChapter(chapters, 0)?.title, 'Intro');
  assert.equal(getActiveChapter(chapters, 119)?.title, 'Intro');
  assert.equal(getActiveChapter(chapters, 120)?.title, 'Vectors');
  assert.equal(getActiveChapter(chapters, 420)?.title, 'Matrices');

  // Next chapter from Intro -> Vectors
  assert.equal(getAdjacentChapter(chapters, 45, 1)?.title, 'Vectors');
  // Next chapter from final chapter -> null
  assert.equal(getAdjacentChapter(chapters, 420, 1), null);
  // Prev chapter early inside Vectors (<= 4s into chapter) -> Intro
  assert.equal(getAdjacentChapter(chapters, 122, -1)?.title, 'Intro');
  // Prev chapter deep inside Vectors (> 4s into chapter) -> restarts Vectors
  assert.equal(getAdjacentChapter(chapters, 180, -1)?.title, 'Vectors');
});

test('computeChapterSegments returns ordered non-overlapping segments spanning 0-100%', () => {
  const chapters = parseYouTubeChapters(
    '0:00 Part 1\n1:00 Part 2\n3:00 Part 3',
    240,
  );
  const segments = computeChapterSegments(chapters, 240);
  assert.equal(segments.length, 3);
  assert.equal(segments[0].leftPct, 0);
  assert.ok(segments[0].widthPct > 24 && segments[0].widthPct <= 25);
  assert.ok(segments[1].leftPct > segments[0].leftPct + segments[0].widthPct);
  assert.ok(segments[2].leftPct + segments[2].widthPct <= 100.01);
});

test('curated YouTube chapters load and round-trip cleanly via formatChaptersAsText', () => {
  const curated = getCuratedYouTubeChapters('fNk_zzaMoSs', 592);
  assert.ok(curated.length >= 5);
  assert.equal(curated[0].startSec, 0);

  const text = formatChaptersAsText(curated);
  const reparsed = parseYouTubeChapters(text, 592);
  assert.equal(reparsed.length, curated.length);
  assert.equal(reparsed[1].title, curated[1].title);
});
