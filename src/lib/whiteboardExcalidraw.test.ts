import assert from 'node:assert/strict';
import test from 'node:test';
import { convertLegacyWhiteboardToExcalidrawElements } from './whiteboardExcalidraw';

test('convertLegacyWhiteboardToExcalidrawElements converts AI boxes, arrows, and strokes accurately', () => {
  const elements = convertLegacyWhiteboardToExcalidrawElements(
    {
      boxes: [
        { id: 'b1', x: 0.1, y: 0.1, width: 0.2, height: 0.15, label: 'Input', color: '#8B5CF6' },
        { id: 'b2', x: 0.5, y: 0.1, width: 0.2, height: 0.15, label: 'Hidden', color: '#10B981' },
      ],
      arrows: [{ from: 'b1', to: 'b2' }],
      strokes: [
        {
          id: 's1',
          color: '#F59E0B',
          width: 4,
          mode: 'pen',
          points: [
            { x: 0.2, y: 0.4 },
            { x: 0.35, y: 0.5 },
          ],
        },
        {
          id: 's-erase',
          color: '#000',
          width: 8,
          mode: 'eraser',
          points: [{ x: 0.1, y: 0.1 }],
        },
      ],
    },
    1000,
    600,
  );

  // 2 rectangles + 2 bound texts + 1 arrow + 1 freedraw = 6 elements
  assert.equal(elements.length, 6);
  assert.equal(elements.filter((e) => e.type === 'rectangle').length, 2);
  assert.equal(elements.filter((e) => e.type === 'text').length, 2);
  assert.equal(elements.filter((e) => e.type === 'arrow').length, 1);
  assert.equal(elements.filter((e) => e.type === 'freedraw').length, 1);
});

test('preserves native excalidrawElements when already stored', () => {
  const existing = [{ id: 'native-1', type: 'ellipse', x: 10, y: 20 }];
  const res = convertLegacyWhiteboardToExcalidrawElements({
    excalidrawElements: existing,
  });
  assert.deepEqual(res, existing);
});
