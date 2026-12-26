import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCountdownSnapshot,
  COUNTDOWN_MATTE_ACCENTS,
  COUNTDOWN_STICKER_ICONS,
  COUNTDOWN_STICKER_STYLES,
  getDefaultStickerMetaForIndex,
  pickPrimaryCountdown,
  resolveCountdownAccent,
} from './countdownUtils';

test('computes urgency tiers accurately (>14d neutral, 3-14d accent, <72h urgent)', () => {
  const now = Date.UTC(2026, 10, 1, 12, 0, 0);

  const neutral = computeCountdownSnapshot(
    new Date(now + 20 * 24 * 3600 * 1000).toISOString(),
    new Date(now - 5 * 24 * 3600 * 1000).toISOString(),
    now,
  );
  assert.equal(neutral.urgency, 'neutral');
  assert.equal(neutral.days, 20);
  assert.equal(neutral.compactLabel, '20d');

  const accent = computeCountdownSnapshot(
    new Date(now + (4 * 24 + 6) * 3600 * 1000).toISOString(),
    new Date(now - 6 * 24 * 3600 * 1000).toISOString(),
    now,
  );
  assert.equal(accent.urgency, 'accent');
  assert.equal(accent.compactLabel, '4d 6h');

  const urgent = computeCountdownSnapshot(
    new Date(now + 30 * 3600 * 1000).toISOString(),
    new Date(now - 10 * 24 * 3600 * 1000).toISOString(),
    now,
  );
  assert.equal(urgent.urgency, 'urgent');
  assert.equal(urgent.compactLabel, '1d 6h');
});

test('picks pinned countdown in active workspace before non-pinned ones', () => {
  const now = Date.UTC(2026, 10, 1, 12, 0, 0);
  const items = [
    {
      id: 'c1',
      workspace_id: 'ws-exam',
      title: 'Mock Exam',
      target_date: new Date(now + 2 * 24 * 3600 * 1000).toISOString(),
      is_pinned: false,
      created_at: new Date(now - 5 * 24 * 3600 * 1000).toISOString(),
    },
    {
      id: 'c2',
      workspace_id: 'ws-exam',
      title: 'CIE-2',
      target_date: new Date(now + 5 * 24 * 3600 * 1000).toISOString(),
      is_pinned: true,
      created_at: new Date(now - 5 * 24 * 3600 * 1000).toISOString(),
    },
    {
      id: 'c3',
      workspace_id: 'ws-cie',
      title: 'Lab Viva',
      target_date: new Date(now + 1 * 24 * 3600 * 1000).toISOString(),
      is_pinned: true,
      created_at: new Date(now - 5 * 24 * 3600 * 1000).toISOString(),
    },
  ];

  const pickedExam = pickPrimaryCountdown(items, 'ws-exam', now);
  assert.equal(pickedExam?.id, 'c2');

  const pickedCie = pickPrimaryCountdown(items, 'ws-cie', now);
  assert.equal(pickedCie?.id, 'c3');
});

test('OriginOS 7 square sticker catalog includes matte-sticker only, 8 icons, 6 calm matte accents, and normalizes legacy styles', () => {
  assert.deepEqual(
    COUNTDOWN_STICKER_STYLES.map((s) => s.id),
    ['matte-sticker'],
  );
  assert.equal(COUNTDOWN_STICKER_ICONS.length, 8);
  assert.equal(COUNTDOWN_MATTE_ACCENTS.length, 6);

  assert.equal(resolveCountdownAccent('#C98A2E').id, 'amber');
  assert.equal(resolveCountdownAccent('#F43F5E').id, 'rose');
  assert.equal(resolveCountdownAccent('#10B981').id, 'sage');
  assert.equal(resolveCountdownAccent('slate').id, 'slate');

  assert.equal(getDefaultStickerMetaForIndex(0).style, 'matte-sticker');
  assert.equal(getDefaultStickerMetaForIndex(1).style, 'matte-sticker');
  assert.equal(getDefaultStickerMetaForIndex(2).style, 'matte-sticker');
  assert.equal(getDefaultStickerMetaForIndex(3).style, 'matte-sticker');
});

import {
  normalizeDisplay,
  readinessPercent,
  resolveCountdownUrgency,
  displayStyles,
  type CountdownDisplayStyle,
} from './countdownUtils';
test('exam urgency changes at three and fourteen days', () => {
  assert.deepEqual([15, 14, 4, 3, 2, 0].map(resolveCountdownUrgency), [
    'calm',
    'steady',
    'steady',
    'urgent',
    'urgent',
    'urgent',
  ]);
});
test('readiness handles empty, partial, and completed study plans', () => {
  assert.deepEqual(
    [
      [0, 0],
      [2, 3],
      [3, 3],
      [4, 3],
    ].map(([done, total]) => readinessPercent(done, total)),
    [0, 67, 100, 100],
  );
});
test('exam styles survive metadata normalization and old stickers default to 30 days', () => {
  const ids = ['deadline-dots', 'readiness-ring', 'split-flap', 'milestone-bar'] as const;
  assert.deepEqual(Object.keys(displayStyles), ids);
  for (const displayStyle of ids)
    assert.equal(normalizeDisplay({ displayStyle }).displayStyle, displayStyle);
  assert.equal(normalizeDisplay({}).totalSpanDays, 30);
  assert.equal(
    normalizeDisplay({ displayStyle: 'old' as CountdownDisplayStyle }).displayStyle,
    ids[0],
  );
});
