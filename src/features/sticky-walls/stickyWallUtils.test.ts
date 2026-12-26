import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampAndSnapRotation,
  clampNoteCoordinates,
  computeOrganizedGridPositions,
  computePointerRotationAngle,
  computeThreadCurve,
  cycleStickyPriority,
  findOpenStickySlot,
  getNotePushpinAnchor,
  getStickyStorageKeys,
  isSafeBackdropUrl,
  pickNaturalRandomTilt,
  pruneOrphanedThreads,
  sanitizeThreadLabel,
  STICKY_FONTS,
  STICKY_INK_COLORS,
  STICKY_PAPER_COLOR_LIST,
  STICKY_THREAD_COLORS,
  WALL_BACKDROP_PRESETS,
  type WallStickyNote,
} from './stickyWallUtils';
import { formatTotalDuration, QUICK_FOCUS_STREAMS } from '../../lib/musicUtils';

test('catalog completeness: 7 fonts, 6 paper colors, 6 ink colors, 5 wall presets', () => {
  assert.equal(STICKY_FONTS.length, 7);
  assert.equal(STICKY_PAPER_COLOR_LIST.length, 6);
  assert.equal(STICKY_INK_COLORS.length, 6);
  assert.equal(WALL_BACKDROP_PRESETS.length, 5);
  assert.ok(STICKY_FONTS.some((f) => f.id === 'caveat' && f.familyName === 'Caveat'));
  assert.ok(STICKY_FONTS.some((f) => f.id === 'architects'));
  assert.ok(STICKY_FONTS.some((f) => f.id === 'kalam'));
  assert.ok(STICKY_FONTS.some((f) => f.id === 'patrick'));
  assert.ok(STICKY_FONTS.some((f) => f.id === 'lora'));
  assert.ok(STICKY_FONTS.some((f) => f.id === 'mono'));
  assert.ok(STICKY_FONTS.some((f) => f.id === 'sans'));
});

test('clampAndSnapRotation clamps to [-25, +25] and magnetically snaps within ±2° to 0°', () => {
  assert.equal(clampAndSnapRotation(0), 0);
  assert.equal(clampAndSnapRotation(1.8), 0);
  assert.equal(clampAndSnapRotation(-2.0), 0);
  assert.equal(clampAndSnapRotation(2.4), 2.4);
  assert.equal(clampAndSnapRotation(-6.5), -6.5);
  assert.equal(clampAndSnapRotation(42), 25);
  assert.equal(clampAndSnapRotation(-99), -25);
});

test('computePointerRotationAngle computes smooth clockwise and counter-clockwise angles around center', () => {
  // Center at (100, 100), handle starts at right (200, 100) -> 0 rad
  // Moving down to (198, 120) is atan2(20, 98) ≈ +11.5° clockwise
  const angleCw = computePointerRotationAngle({
    centerX: 100,
    centerY: 100,
    startX: 200,
    startY: 100,
    currentX: 198,
    currentY: 120,
    initialRotation: 0,
  });
  assert.ok(angleCw > 10.5 && angleCw < 12.5, `Expected ~11.5 deg, got ${angleCw}`);

  // Moving up to (198, 80) is atan2(-20, 98) ≈ -11.5° counter-clockwise
  const angleCcw = computePointerRotationAngle({
    centerX: 100,
    centerY: 100,
    startX: 200,
    startY: 100,
    currentX: 198,
    currentY: 80,
    initialRotation: 0,
  });
  assert.ok(angleCcw < -10.5 && angleCcw > -12.5, `Expected ~-11.5 deg, got ${angleCcw}`);

  // Moving very slightly within ±2° snaps cleanly to 0°
  const snapped = computePointerRotationAngle({
    centerX: 100,
    centerY: 100,
    startX: 200,
    startY: 100,
    currentX: 200,
    currentY: 102,
    initialRotation: 0,
  });
  assert.equal(snapped, 0);
});

test('pickNaturalRandomTilt stays within [-9, +9] and avoids flat 0°', () => {
  for (let i = 0; i < 20; i++) {
    const val = pickNaturalRandomTilt(() => (i * 0.049) % 1);
    assert.ok(Math.abs(val) >= 2.5 && Math.abs(val) <= 9.0);
  }
});

test('findOpenStickySlot places 12+ consecutive notes with zero overlapping bounding boxes', () => {
  const placed: Array<{ x: number; y: number }> = [];
  const noteW = 256;
  const noteH = 272;
  const boardW = 1080;

  for (let i = 0; i < 14; i++) {
    const slot = findOpenStickySlot(placed, boardW, noteW, noteH);
    placed.push(slot);
  }

  assert.equal(placed.length, 14);

  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      const a = placed[i]!;
      const b = placed[j]!;
      const overlaps = !(
        a.x + noteW <= b.x ||
        a.x >= b.x + noteW ||
        a.y + noteH <= b.y ||
        a.y >= b.y + noteH
      );
      assert.equal(
        overlaps,
        false,
        `Note ${i} (${a.x},${a.y}) overlapped Note ${j} (${b.x},${b.y})`,
      );
    }
  }
});

test('computeOrganizedGridPositions leaves pinned notes untouched and avoids overlapping them', () => {
  const pinned: WallStickyNote = {
    id: 'pinned-1',
    text: 'Stay here',
    color: 'pink',
    x: 24,
    y: 96, // occupies slot (0,0)
    priority: 'Low',
    pinned: true,
    fontFamily: 'architects',
    zIndex: 10,
    rotation: 0,
  };
  const freeA: WallStickyNote = {
    id: 'free-a',
    text: 'Note A',
    color: 'yellow',
    x: 400,
    y: 350,
    priority: 'Medium',
    pinned: false,
    fontFamily: 'caveat',
    zIndex: 11,
    rotation: -4,
  };
  const freeB: WallStickyNote = {
    id: 'free-b',
    text: 'Note B',
    color: 'blue',
    x: 50,
    y: 120,
    priority: 'High',
    pinned: false,
    fontFamily: 'kalam',
    zIndex: 12,
    rotation: 5,
  };

  const organized = computeOrganizedGridPositions([pinned, freeA, freeB], 1000);
  const resPinned = organized.find((n) => n.id === 'pinned-1')!;
  const resA = organized.find((n) => n.id === 'free-a')!;
  const resB = organized.find((n) => n.id === 'free-b')!;

  // Pinned note stays exact
  assert.equal(resPinned.x, 24);
  assert.equal(resPinned.y, 96);

  // Unpinned notes must not overlap pinned or each other
  const noteW = 256;
  const noteH = 272;
  const overlaps = (a: WallStickyNote, b: WallStickyNote) =>
    !(a.x + noteW <= b.x || a.x >= b.x + noteW || a.y + noteH <= b.y || a.y >= b.y + noteH);

  assert.equal(overlaps(resPinned, resA), false);
  assert.equal(overlaps(resPinned, resB), false);
  assert.equal(overlaps(resA, resB), false);
  // Preserves individual tilt rotations
  assert.equal(resA.rotation, -4);
  assert.equal(resB.rotation, 5);
});

test('clampNoteCoordinates keeps spawned notes strictly inside board boundaries', () => {
  const topLeft = clampNoteCoordinates(-40, -10, 1000, 700);
  assert.equal(topLeft.x, 20);
  assert.equal(topLeft.y, 88);

  const bottomRight = clampNoteCoordinates(2000, 2000, 1000, 700);
  assert.ok(bottomRight.x <= 1000 - 256);
  assert.ok(bottomRight.y <= 700 - 272);
});

test('isSafeBackdropUrl accepts https/http/data:image and rejects javascript/invalid', () => {
  assert.equal(isSafeBackdropUrl('https://example.com/desk.jpg'), true);
  assert.equal(isSafeBackdropUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isSafeBackdropUrl('javascript:alert(1)'), false);
  assert.equal(isSafeBackdropUrl('not-a-url'), false);
  assert.equal(isSafeBackdropUrl(''), false);
});

test('getStickyStorageKeys scopes notes and threads by userId and activeWorkspaceId', () => {
  const keys = getStickyStorageKeys('user-42', 'ws-exam');
  assert.equal(keys.notesKey, 'locus_sticky_notes_user-42_ws-exam');
  assert.equal(keys.threadsKey, 'locus_sticky_threads_user-42_ws-exam');
  assert.equal(keys.bgKey, 'locus_sticky_wall_bg_user-42');
});

test('corkboard thread palette, pushpin anchor, Bezier droop curve, label cap, and orphan pruning', () => {
  assert.equal(STICKY_THREAD_COLORS.length, 5);
  assert.ok(STICKY_THREAD_COLORS.some((c) => c.id === 'red' && c.hex === '#C84B4B'));
  assert.ok(STICKY_THREAD_COLORS.some((c) => c.id === 'gold' && c.hex === '#C99A3B'));

  const anchorA = getNotePushpinAnchor({ x: 100, y: 40 }, { x: 20, y: -10 });
  assert.deepEqual(anchorA, { x: 248, y: 34 });

  // Clockwise tilt shifts top-center pushpin anchor to the right
  const rotatedCw = getNotePushpinAnchor({ x: 100, y: 40, rotation: 15 });
  assert.ok(rotatedCw.x > 228, 'Clockwise rotation shifts top pushpin right');

  const curve = computeThreadCurve({ x: 100, y: 50 }, { x: 400, y: 50 });
  assert.equal(curve.distance, 300);
  assert.ok(curve.path.startsWith('M 100 50 Q 250 '));
  assert.ok(curve.midY > 50, 'Gravity droop should pull curve midpoint below straight line');
  assert.equal(curve.midX, 250);

  assert.equal(
    sanitizeThreadLabel('   Prerequisite for Chapter 3 Final Exam   ').length,
    24,
  );

  const pruned = pruneOrphanedThreads(
    [
      {
        id: 't1',
        workspaceId: 'ws-exam',
        fromNoteId: 'n1',
        toNoteId: 'n2',
        color: 'red',
        createdAt: '2026-01-01',
      },
      {
        id: 't2',
        workspaceId: 'ws-exam',
        fromNoteId: 'n1',
        toNoteId: 'deleted-note',
        color: 'gold',
        createdAt: '2026-01-01',
      },
      {
        id: 't3',
        workspaceId: 'ws-exam',
        fromNoteId: 'n1',
        toNoteId: 'n1',
        color: 'sage',
        createdAt: '2026-01-01',
      },
    ],
    new Set(['n1', 'n2']),
  );
  assert.equal(pruned.length, 1);
  assert.equal(pruned[0]?.id, 't1');
});

test('cycleStickyPriority cycles Low -> Medium -> High -> Low', () => {
  assert.equal(cycleStickyPriority('Low'), 'Medium');
  assert.equal(cycleStickyPriority('Medium'), 'High');
  assert.equal(cycleStickyPriority('High'), 'Low');
});

test('musicUtils formatTotalDuration & QUICK_FOCUS_STREAMS work cleanly', () => {
  assert.equal(formatTotalDuration(0), 'Live & Ambient');
  assert.equal(formatTotalDuration(45), '45 sec');
  assert.equal(formatTotalDuration(60 * 24), '24 min');
  assert.equal(formatTotalDuration(3600 + 18 * 60), '1 hr 18 min');
  assert.ok(QUICK_FOCUS_STREAMS.length >= 3);
});
