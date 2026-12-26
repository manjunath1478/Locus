import assert from 'node:assert/strict';
import test from 'node:test';
import { resizeFloatingWindowRect, type FloatingWindowRect } from './pdfUtils.ts';

const BASE_RECT: FloatingWindowRect = {
  x: 300,
  y: 200,
  width: 480,
  height: 360,
};

test('resizing from east and south expands width and height while keeping origin fixed', () => {
  const east = resizeFloatingWindowRect(BASE_RECT, 'e', 80, 0, 1440, 900);
  assert.deepEqual(east, { x: 300, y: 200, width: 560, height: 360 });

  const south = resizeFloatingWindowRect(BASE_RECT, 's', 0, 100, 1440, 900);
  assert.deepEqual(south, { x: 300, y: 200, width: 480, height: 460 });

  const se = resizeFloatingWindowRect(BASE_RECT, 'se', 50, 40, 1440, 900);
  assert.deepEqual(se, { x: 300, y: 200, width: 530, height: 400 });
});

test('resizing from west and north moves origin while pinning opposite edge', () => {
  const west = resizeFloatingWindowRect(BASE_RECT, 'w', -100, 0, 1440, 900);
  assert.equal(west.x, 200);
  assert.equal(west.width, 580);
  assert.equal(west.x + west.width, BASE_RECT.x + BASE_RECT.width);

  const north = resizeFloatingWindowRect(BASE_RECT, 'n', 0, -60, 1440, 900);
  assert.equal(north.y, 140);
  assert.equal(north.height, 420);
  assert.equal(north.y + north.height, BASE_RECT.y + BASE_RECT.height);

  const nw = resizeFloatingWindowRect(BASE_RECT, 'nw', -40, -50, 1440, 900);
  assert.deepEqual(nw, { x: 260, y: 150, width: 520, height: 410 });
});

test('resizing from ne and sw adjusts respective corners accurately', () => {
  const ne = resizeFloatingWindowRect(BASE_RECT, 'ne', 60, -40, 1440, 900);
  assert.deepEqual(ne, { x: 300, y: 160, width: 540, height: 400 });

  const sw = resizeFloatingWindowRect(BASE_RECT, 'sw', -50, 70, 1440, 900);
  assert.deepEqual(sw, { x: 250, y: 200, width: 530, height: 430 });
});

test('enforces minWidth/minHeight without shifting opposite anchor and clamps to viewport', () => {
  // Dragging west way past minimum width must stop at right - minWidth
  const clampedMinW = resizeFloatingWindowRect(
    BASE_RECT,
    'w',
    400,
    0,
    1440,
    900,
    { minWidth: 280 },
  );
  assert.equal(clampedMinW.width, 280);
  assert.equal(clampedMinW.x, BASE_RECT.x + BASE_RECT.width - 280);

  // Dragging north off top edge clamps to margin
  const clampedTop = resizeFloatingWindowRect(
    BASE_RECT,
    'n',
    0,
    -500,
    1440,
    900,
    { margin: 12 },
  );
  assert.equal(clampedTop.y, 12);
  assert.equal(clampedTop.y + clampedTop.height, BASE_RECT.y + BASE_RECT.height);

  // Dragging east past viewport clamps right edge to viewportWidth - margin
  const clampedRight = resizeFloatingWindowRect(
    BASE_RECT,
    'e',
    2000,
    0,
    1440,
    900,
    { margin: 12 },
  );
  assert.equal(clampedRight.x + clampedRight.width, 1428);
});
