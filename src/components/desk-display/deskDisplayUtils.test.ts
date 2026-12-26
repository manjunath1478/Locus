import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CLOCK_FACE_CATALOG,
  computeBurnInShift,
  computeDayProgressPercent,
  computeDaysUntilIso,
  DESK_MODULE_CATALOG,
  formatSplitFlapBoard,
  SPLIT_FLAP_COLS,
  SPLIT_FLAP_ROWS,
} from './deskDisplayUtils';
import {
  computeTapeLengthBadge,
  computeTapeSpoolRadii,
  formatCassetteCounter,
} from '@/lib/musicUtils';

test('formatSplitFlapBoard produces exact 6x22 grid with normalized uppercase glyphs', () => {
  const grid = formatSplitFlapBoard([
    'LOCUS DESK',
    '10:42 PM',
    'cie-2 exam in 4 days',
    'a very long line that exceeds twenty-two characters cleanly',
  ]);

  assert.equal(grid.length, SPLIT_FLAP_ROWS);
  for (const row of grid) {
    assert.equal(row.length, SPLIT_FLAP_COLS);
    for (const cell of row) {
      assert.equal(cell.length, 1);
      assert.equal(cell, cell.toUpperCase());
    }
  }
  assert.ok(grid[2].join('').includes('CIE-2 EXAM IN 4 DAYS'));
});

test('computeBurnInShift stays strictly within ±2px and orbits cleanly across ticks', () => {
  const seen = new Set<string>();
  for (let tick = 0; tick < 30; tick += 1) {
    const shift = computeBurnInShift(tick);
    assert.ok(shift.x >= -2 && shift.x <= 2);
    assert.ok(shift.y >= -2 && shift.y <= 2);
    seen.add(`${shift.x},${shift.y}`);
  }
  assert.ok(seen.size >= 8, 'Burn-in shift should visit multiple pixel positions');
});

test('computeDayProgressPercent and computeDaysUntilIso calculate accurately', () => {
  const noon = new Date(2026, 4, 15, 12, 0, 0);
  assert.equal(computeDayProgressPercent(noon), 50);

  const midnight = new Date(2026, 4, 15, 0, 0, 0);
  assert.equal(computeDayProgressPercent(midnight), 0);

  const target = new Date(2026, 4, 19, 9, 0, 0).toISOString();
  assert.equal(computeDaysUntilIso(target, noon), 4);
});

test('Cassette tape spool radii transfer proportionally from left supply to right take-up reel', () => {
  const start = computeTapeSpoolRadii(0, 11, 25);
  const mid = computeTapeSpoolRadii(50, 11, 25);
  const end = computeTapeSpoolRadii(100, 11, 25);

  assert.equal(start.leftRadius, 25);
  assert.equal(start.rightRadius, 11);
  assert.equal(end.leftRadius, 11);
  assert.equal(end.rightRadius, 25);
  assert.ok(mid.leftRadius < start.leftRadius && mid.leftRadius > end.leftRadius);
  assert.ok(mid.rightRadius > start.rightRadius && mid.rightRadius < end.rightRadius);
  // Area conservation check: rL^2 + rR^2 stays constant
  const areaStart = start.leftRadius ** 2 + start.rightRadius ** 2;
  const areaMid = mid.leftRadius ** 2 + mid.rightRadius ** 2;
  assert.ok(Math.abs(areaStart - areaMid) < 1.5);
});

test('Cassette counter formatting and C-60 / C-90 tape badges behave consistently', () => {
  assert.deepEqual(formatCassetteCounter(134, 245, false), {
    elapsed: '02:14',
    total: '04:05',
  });
  assert.deepEqual(formatCassetteCounter(65, 0, true), {
    elapsed: '01:05',
    total: 'LIVE',
  });
  assert.equal(computeTapeLengthBadge(3, 900), 'C-60');
  assert.equal(computeTapeLengthBadge(10, 1800), 'C-90');
  assert.equal(computeTapeLengthBadge(4, 4200), 'C-90');
});

test('StandBy module catalog excludes lumi-visor and keeps 4 flagship clock faces', () => {
  assert.equal(DESK_MODULE_CATALOG.length, 19);
  const types = new Set(DESK_MODULE_CATALOG.map((item) => item.type));
  assert.equal(types.size, DESK_MODULE_CATALOG.length);
  for (const type of ['web-shortcuts', 'daily-concept', 'smart-stack'] as const)
    assert.ok(types.has(type));
  assert.equal(
    DESK_MODULE_CATALOG.some((item) => (item.type as string) === 'lumi-visor'),
    false,
  );
  assert.deepEqual(
    CLOCK_FACE_CATALOG.map((c) => c.id),
    ['flip', 'digital', 'analog', 'pomodoro'],
  );
});
