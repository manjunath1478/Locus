import type { WhiteboardArrow, WhiteboardBox } from '@/utils/smartImportParser';

export interface LegacyStrokePoint {
  x: number;
  y: number;
}

export interface LegacyWhiteboardStroke {
  id: string;
  color: string;
  width: number;
  mode: 'pen' | 'eraser';
  points: LegacyStrokePoint[];
}

export interface ExcalidrawLikeElement {
  id: string;
  type: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  isDeleted?: boolean;
  [key: string]: unknown;
}

export interface LegacyWhiteboardPayload {
  strokes?: LegacyWhiteboardStroke[];
  boxes?: WhiteboardBox[];
  arrows?: WhiteboardArrow[];
  excalidrawElements?: ExcalidrawLikeElement[];
  excalidrawAppState?: Record<string, unknown>;
}

const DEFAULT_CANVAS_W = 1000;
const DEFAULT_CANVAS_H = 620;

function baseElement(
  id: string,
  type: string,
  x: number,
  y: number,
  width: number,
  height: number,
  strokeColor = '#1e293b',
  backgroundColor = 'transparent',
  seed = 1,
) {
  return {
    id,
    type,
    x: Math.round(x),
    y: Math.round(y),
    width: Math.max(8, Math.round(width)),
    height: Math.max(8, Math.round(height)),
    angle: 0,
    strokeColor,
    backgroundColor,
    fillStyle: backgroundColor === 'transparent' ? 'hachure' : 'solid',
    strokeWidth: 2,
    strokeStyle: 'solid',
    roughness: 1,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: type === 'rectangle' ? { type: 3 } : null,
    seed,
    version: 1,
    versionNonce: seed + 17,
    isDeleted: false,
    boundElements: null as null | Array<{ id: string; type: 'text' | 'arrow' }>,
    updated: 1,
    link: null,
    locked: false,
  };
}

/**
 * Converts legacy LOCUS canvas strokes + AI diagram boxes/arrows into valid Excalidraw scene elements.
 */
export function convertLegacyWhiteboardToExcalidrawElements(
  payload: LegacyWhiteboardPayload,
  canvasWidth = DEFAULT_CANVAS_W,
  canvasHeight = DEFAULT_CANVAS_H,
): ExcalidrawLikeElement[] {
  if (
    Array.isArray(payload.excalidrawElements) &&
    payload.excalidrawElements.length > 0
  ) {
    return payload.excalidrawElements;
  }

  const elements: ExcalidrawLikeElement[] = [];
  const boxes = Array.isArray(payload.boxes) ? payload.boxes : [];
  const arrows = Array.isArray(payload.arrows) ? payload.arrows : [];
  const strokes = Array.isArray(payload.strokes) ? payload.strokes : [];

  const boxRectMap = new Map<string, { x: number; y: number; w: number; h: number }>();

  boxes.forEach((box, idx) => {
    const x = (box.x ?? 0.1) * canvasWidth;
    const y = (box.y ?? 0.1) * canvasHeight;
    const w = Math.max(120, (box.width ?? 0.2) * canvasWidth);
    const h = Math.max(64, (box.height ?? 0.12) * canvasHeight);
    const rectId = `rect-${box.id || idx}`;
    const textId = `text-${box.id || idx}`;
    boxRectMap.set(box.id, { x, y, w, h });

    const rect = baseElement(
      rectId,
      'rectangle',
      x,
      y,
      w,
      h,
      box.color || '#6366f1',
      `${box.color || '#6366f1'}22`,
      idx * 10 + 1,
    );
    rect.boundElements = [{ id: textId, type: 'text' }];

    const textEl = {
      ...baseElement(
        textId,
        'text',
        x + 12,
        y + h / 2 - 12,
        Math.max(40, w - 24),
        24,
        box.color || '#1e293b',
        'transparent',
        idx * 10 + 2,
      ),
      text: box.label || 'Node',
      fontSize: 16,
      fontFamily: 1,
      textAlign: 'center',
      verticalAlign: 'middle',
      containerId: rectId,
      originalText: box.label || 'Node',
      autoResize: true,
      lineHeight: 1.25,
    };

    elements.push(rect, textEl);
  });

  arrows.forEach((arrow, idx) => {
    const from = boxRectMap.get(arrow.from);
    const to = boxRectMap.get(arrow.to);
    if (!from || !to) return;
    const x1 = from.x + from.w / 2;
    const y1 = from.y + from.h / 2;
    const x2 = to.x + to.w / 2;
    const y2 = to.y + to.h / 2;
    const minX = Math.min(x1, x2);
    const minY = Math.min(y1, y2);
    const arrowEl = {
      ...baseElement(
        `arrow-${idx}`,
        'arrow',
        minX,
        minY,
        Math.abs(x2 - x1),
        Math.abs(y2 - y1),
        '#64748b',
        'transparent',
        idx * 10 + 300,
      ),
      points: [
        [x1 - minX, y1 - minY],
        [x2 - minX, y2 - minY],
      ],
      startArrowhead: null,
      endArrowhead: 'arrow',
      elbowed: false,
    };
    elements.push(arrowEl);
  });

  strokes.forEach((stroke, idx) => {
    if (stroke.mode === 'eraser' || !Array.isArray(stroke.points) || stroke.points.length === 0) {
      return;
    }
    const pts = stroke.points.map((p) => [p.x * canvasWidth, p.y * canvasHeight] as const);
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const maxX = Math.max(...xs);
    const maxY = Math.max(...ys);

    const drawEl = {
      ...baseElement(
        stroke.id || `freedraw-${idx}`,
        'freedraw',
        minX,
        minY,
        Math.max(4, maxX - minX),
        Math.max(4, maxY - minY),
        stroke.color || '#6366f1',
        'transparent',
        idx * 10 + 700,
      ),
      strokeWidth: Math.max(1, stroke.width || 3),
      points: pts.map(([px, py]) => [px - minX, py - minY]),
      pressures: [],
      simulatePressure: true,
    };
    elements.push(drawEl);
  });

  return elements;
}
