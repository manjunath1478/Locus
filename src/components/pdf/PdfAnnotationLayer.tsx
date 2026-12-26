import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { MessageSquare, X } from 'lucide-react';
import type {
  NormalizedPoint,
  NormalizedRect,
  PageAnnotationPayload,
  PdfCommentPin,
  PdfShapeAnnotation,
  PdfShapeType,
  PdfStroke,
  PdfTextNoteAnnotation,
  PdfToolMode,
} from '@/lib/pdfUtils';
import { cn } from '@/lib/utils';

export interface PdfAnnotationLayerProps {
  pageNumber: number;
  width: number;
  height: number;
  tool: PdfToolMode;
  shapeType?: PdfShapeType;
  penColor: string;
  penThickness: number; // pixel thickness at reference width 612
  highlightColor: string;
  payload: PageAnnotationPayload;
  onCommitPayload: (pageNumber: number, next: PageAnnotationPayload) => void;
  onAddCommentPin: (pageNumber: number, x: number, y: number) => void;
  onSelectCommentPin?: (pageNumber: number, pin: PdfCommentPin) => void;
  onSnipRegion?: (pageNumber: number, rect: NormalizedRect) => void;
}

function makeAnnotationId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function buildSvgPolylinePoints(
  points: NormalizedPoint[],
  width: number,
  height: number,
): string {
  return points
    .map((p) => `${(p.x * width).toFixed(1)},${(p.y * height).toFixed(1)}`)
    .join(' ');
}

function isPointNearStroke(
  pt: NormalizedPoint,
  stroke: PdfStroke,
  threshold = 0.035,
): boolean {
  for (const p of stroke.points) {
    const dx = p.x - pt.x;
    const dy = p.y - pt.y;
    if (dx * dx + dy * dy <= threshold * threshold) {
      return true;
    }
  }
  return false;
}

function isPointNearShape(
  pt: NormalizedPoint,
  shape: PdfShapeAnnotation,
  threshold = 0.035,
): boolean {
  const minX = Math.min(shape.x1, shape.x2) - threshold;
  const maxX = Math.max(shape.x1, shape.x2) + threshold;
  const minY = Math.min(shape.y1, shape.y2) - threshold;
  const maxY = Math.max(shape.y1, shape.y2) + threshold;
  if (pt.x < minX || pt.x > maxX || pt.y < minY || pt.y > maxY) {
    return false;
  }
  if (shape.shape === 'arrow') {
    const dx = shape.x2 - shape.x1;
    const dy = shape.y2 - shape.y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-6) return Math.hypot(pt.x - shape.x1, pt.y - shape.y1) <= threshold;
    const t = Math.max(0, Math.min(1, ((pt.x - shape.x1) * dx + (pt.y - shape.y1) * dy) / lenSq));
    const px = shape.x1 + t * dx;
    const py = shape.y1 + t * dy;
    return Math.hypot(pt.x - px, pt.y - py) <= threshold;
  }
  return true;
}

function renderSvgShape(
  shape: PdfShapeAnnotation,
  width: number,
  height: number,
  key?: string,
) {
  const x1 = shape.x1 * width;
  const y1 = shape.y1 * height;
  const x2 = shape.x2 * width;
  const y2 = shape.y2 * height;
  const strokeW = Math.max(1.8, shape.width * width);

  if (shape.shape === 'rect') {
    const rx = Math.min(x1, x2);
    const ry = Math.min(y1, y2);
    const rw = Math.max(1, Math.abs(x2 - x1));
    const rh = Math.max(1, Math.abs(y2 - y1));
    return (
      <rect
        key={key}
        x={rx}
        y={ry}
        width={rw}
        height={rh}
        rx={4}
        fill="none"
        stroke={shape.color}
        strokeOpacity={shape.opacity}
        strokeWidth={strokeW}
      />
    );
  }

  if (shape.shape === 'ellipse') {
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;
    const rx = Math.max(1, Math.abs(x2 - x1) / 2);
    const ry = Math.max(1, Math.abs(y2 - y1) / 2);
    return (
      <ellipse
        key={key}
        cx={cx}
        cy={cy}
        rx={rx}
        ry={ry}
        fill="none"
        stroke={shape.color}
        strokeOpacity={shape.opacity}
        strokeWidth={strokeW}
      />
    );
  }

  // Arrow
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const headLen = Math.max(10, strokeW * 3.5);
  const ax1 = x2 - headLen * Math.cos(angle - Math.PI / 6);
  const ay1 = y2 - headLen * Math.sin(angle - Math.PI / 6);
  const ax2 = x2 - headLen * Math.cos(angle + Math.PI / 6);
  const ay2 = y2 - headLen * Math.sin(angle + Math.PI / 6);

  return (
    <g key={key} stroke={shape.color} strokeOpacity={shape.opacity} strokeWidth={strokeW} strokeLinecap="round" strokeLinejoin="round" fill="none">
      <line x1={x1} y1={y1} x2={x2} y2={y2} />
      <polyline points={`${ax1.toFixed(1)},${ay1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)} ${ax2.toFixed(1)},${ay2.toFixed(1)}`} />
    </g>
  );
}

export default function PdfAnnotationLayer({
  pageNumber,
  width,
  height,
  tool,
  shapeType = 'rect',
  penColor,
  penThickness,
  highlightColor,
  payload,
  onCommitPayload,
  onAddCommentPin,
  onSelectCommentPin,
  onSnipRegion,
}: PdfAnnotationLayerProps) {
  const layerRef = useRef<HTMLDivElement | null>(null);
  const [draftStroke, setDraftStroke] = useState<PdfStroke | null>(null);
  const [draftShape, setDraftShape] = useState<PdfShapeAnnotation | null>(null);
  const [draftSnip, setDraftSnip] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);

  const [editingNote, setEditingNote] = useState<{
    id?: string;
    x: number;
    y: number;
    text: string;
  } | null>(null);

  const isDrawingRef = useRef(false);
  const shapes = payload.shapes ?? [];
  const textNotes = payload.textNotes ?? [];
  const textHighlights = payload.textHighlights ?? [];

  const isInteractive = tool !== 'select';

  useEffect(() => {
    if (tool !== 'text' && editingNote && !editingNote.id) {
      setEditingNote(null);
    }
  }, [tool, editingNote]);

  const getNormalizedPoint = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>): NormalizedPoint | null => {
      const rect = layerRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return null;
      const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
      return { x, y };
    },
    [],
  );

  const commitInlineTextNote = useCallback(() => {
    if (!editingNote) return;
    const trimmed = editingNote.text.trim();
    if (!trimmed) {
      if (editingNote.id) {
        onCommitPayload(pageNumber, {
          ...payload,
          textNotes: textNotes.filter((n) => n.id !== editingNote.id),
        });
      }
      setEditingNote(null);
      return;
    }

    if (editingNote.id) {
      onCommitPayload(pageNumber, {
        ...payload,
        textNotes: textNotes.map((n) =>
          n.id === editingNote.id ? { ...n, text: trimmed } : n,
        ),
      });
    } else {
      const nextNote: PdfTextNoteAnnotation = {
        id: makeAnnotationId('txt'),
        kind: 'text_note',
        x: editingNote.x,
        y: editingNote.y,
        text: trimmed,
        color: penColor,
        fontSize: 12,
      };
      onCommitPayload(pageNumber, {
        ...payload,
        textNotes: [...textNotes, nextNote],
      });
    }
    setEditingNote(null);
  }, [editingNote, onCommitPayload, pageNumber, payload, penColor, textNotes]);

  const eraseAtPoint = useCallback(
    (pt: NormalizedPoint) => {
      const nextStrokes = payload.strokes.filter(
        (s) => !isPointNearStroke(pt, s, 0.036),
      );
      const nextHighlights = payload.highlights.filter(
        (h) => !isPointNearStroke(pt, h, 0.044),
      );
      const nextTextHighlights = textHighlights.filter(
        (th) =>
          !th.rects.some(
            (r) =>
              pt.x >= r.x - 0.02 &&
              pt.x <= r.x + r.w + 0.02 &&
              pt.y >= r.y - 0.02 &&
              pt.y <= r.y + r.h + 0.02,
          ),
      );
      const nextShapes = shapes.filter((sh) => !isPointNearShape(pt, sh, 0.036));
      const nextTextNotes = textNotes.filter((tn) => {
        const dx = tn.x - pt.x;
        const dy = tn.y - pt.y;
        return dx * dx + dy * dy > 0.055 * 0.055;
      });
      const nextComments = payload.comments.filter((c) => {
        const dx = c.x - pt.x;
        const dy = c.y - pt.y;
        return dx * dx + dy * dy > 0.042 * 0.042;
      });

      if (
        nextStrokes.length !== payload.strokes.length ||
        nextHighlights.length !== payload.highlights.length ||
        nextTextHighlights.length !== textHighlights.length ||
        nextShapes.length !== shapes.length ||
        nextTextNotes.length !== textNotes.length ||
        nextComments.length !== payload.comments.length
      ) {
        onCommitPayload(pageNumber, {
          strokes: nextStrokes,
          highlights: nextHighlights,
          comments: nextComments,
          shapes: nextShapes,
          textNotes: nextTextNotes,
          textHighlights: nextTextHighlights,
        });
      }
    },
    [onCommitPayload, pageNumber, payload, shapes, textHighlights, textNotes],
  );

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!isInteractive) return;
    if ((event.target as HTMLElement)?.closest('[data-annotation-interactive="true"]')) {
      return;
    }
    const pt = getNormalizedPoint(event);
    if (!pt) return;

    if (tool === 'comment') {
      event.preventDefault();
      onAddCommentPin(pageNumber, pt.x, pt.y);
      return;
    }

    if (tool === 'text') {
      event.preventDefault();
      if (editingNote) {
        commitInlineTextNote();
      }
      setEditingNote({
        x: Math.min(0.84, pt.x),
        y: Math.min(0.92, pt.y),
        text: '',
      });
      return;
    }

    if (tool === 'eraser') {
      event.preventDefault();
      isDrawingRef.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      eraseAtPoint(pt);
      return;
    }

    if (tool === 'snip') {
      event.preventDefault();
      isDrawingRef.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      setDraftSnip({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
      return;
    }

    if (tool === 'shape') {
      event.preventDefault();
      isDrawingRef.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      setDraftShape({
        id: makeAnnotationId('shp'),
        kind: 'shape',
        shape: shapeType,
        color: penColor,
        width: Math.max(0.0025, Math.min(0.012, penThickness / 612)),
        opacity: 0.96,
        x1: pt.x,
        y1: pt.y,
        x2: pt.x,
        y2: pt.y,
      });
      return;
    }

    if (tool === 'pen' || tool === 'highlight') {
      event.preventDefault();
      isDrawingRef.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      const normalizedWidth =
        tool === 'highlight'
          ? 0.026
          : Math.max(0.0025, Math.min(0.014, penThickness / 612));
      setDraftStroke({
        id: makeAnnotationId(tool === 'highlight' ? 'hl' : 'pen'),
        tool,
        color: tool === 'highlight' ? highlightColor : penColor,
        width: normalizedWidth,
        opacity: tool === 'highlight' ? 0.36 : 0.96,
        points: [pt, pt],
      });
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDrawingRef.current) return;
    const pt = getNormalizedPoint(event);
    if (!pt) return;

    if (tool === 'eraser') {
      eraseAtPoint(pt);
      return;
    }

    if (tool === 'snip') {
      setDraftSnip((prev) => (prev ? { ...prev, x2: pt.x, y2: pt.y } : null));
      return;
    }

    if (tool === 'shape') {
      setDraftShape((prev) => (prev ? { ...prev, x2: pt.x, y2: pt.y } : null));
      return;
    }

    setDraftStroke((prev) => {
      if (!prev) return null;
      const last = prev.points[prev.points.length - 1];
      if (last && Math.hypot(last.x - pt.x, last.y - pt.y) < 0.003) {
        return prev;
      }
      return { ...prev, points: [...prev.points, pt] };
    });
  };

  const finishDrawing = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;

    if (draftSnip) {
      const rx = Math.min(draftSnip.x1, draftSnip.x2);
      const ry = Math.min(draftSnip.y1, draftSnip.y2);
      const rw = Math.abs(draftSnip.x2 - draftSnip.x1);
      const rh = Math.abs(draftSnip.y2 - draftSnip.y1);
      setDraftSnip(null);
      if (rw * width >= 14 && rh * height >= 14) {
        onSnipRegion?.(pageNumber, { x: rx, y: ry, w: rw, h: rh });
      }
      return;
    }

    if (draftShape) {
      if (
        Math.abs(draftShape.x2 - draftShape.x1) * width >= 6 ||
        Math.abs(draftShape.y2 - draftShape.y1) * height >= 6
      ) {
        onCommitPayload(pageNumber, {
          ...payload,
          shapes: [...shapes, draftShape],
        });
      }
      setDraftShape(null);
      return;
    }

    if (draftStroke) {
      if (draftStroke.tool === 'highlight') {
        onCommitPayload(pageNumber, {
          ...payload,
          highlights: [...payload.highlights, draftStroke],
        });
      } else {
        onCommitPayload(pageNumber, {
          ...payload,
          strokes: [...payload.strokes, draftStroke],
        });
      }
      setDraftStroke(null);
    }
  };

  const snipBoxStyle = draftSnip
    ? {
        left: `${Math.min(draftSnip.x1, draftSnip.x2) * 100}%`,
        top: `${Math.min(draftSnip.y1, draftSnip.y2) * 100}%`,
        width: `${Math.abs(draftSnip.x2 - draftSnip.x1) * 100}%`,
        height: `${Math.abs(draftSnip.y2 - draftSnip.y1) * 100}%`,
      }
    : null;

  return (
    <div
      ref={layerRef}
      data-testid={`pdf-annotation-layer-${pageNumber}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrawing}
      onPointerCancel={finishDrawing}
      style={{
        width,
        height,
        touchAction:
          tool === 'pen' ||
          tool === 'highlight' ||
          tool === 'shape' ||
          tool === 'eraser' ||
          tool === 'snip'
            ? 'none'
            : 'auto',
      }}
      className={cn(
        'absolute inset-0 z-10 select-none',
        isInteractive ? 'pointer-events-auto' : 'pointer-events-none',
        (tool === 'pen' || tool === 'shape' || tool === 'snip') && 'cursor-crosshair',
        (tool === 'highlight' || tool === 'text') && 'cursor-text',
        tool === 'comment' && 'cursor-copy',
        tool === 'eraser' && 'cursor-cell',
      )}
    >
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="h-full w-full overflow-visible"
      >
        {/* Text-selection highlight rectangles */}
        {textHighlights.map((th) =>
          th.rects.map((r, rIdx) => (
            <rect
              key={`${th.id}-${rIdx}`}
              x={r.x * width}
              y={r.y * height}
              width={Math.max(2, r.w * width)}
              height={Math.max(4, r.h * height)}
              rx={2}
              fill={th.color}
              fillOpacity={0.38}
              style={{ mixBlendMode: 'multiply' }}
            />
          )),
        )}

        {/* Freehand Highlights rendered underneath pen strokes */}
        {payload.highlights.map((hl) => (
          <polyline
            key={hl.id}
            fill="none"
            stroke={hl.color}
            strokeOpacity={hl.opacity}
            strokeWidth={Math.max(8, hl.width * width)}
            strokeLinecap="round"
            strokeLinejoin="round"
            points={buildSvgPolylinePoints(hl.points, width, height)}
            style={{ mixBlendMode: 'multiply' }}
          />
        ))}

        {/* Pen strokes */}
        {payload.strokes.map((st) => (
          <polyline
            key={st.id}
            fill="none"
            stroke={st.color}
            strokeOpacity={st.opacity}
            strokeWidth={Math.max(1.8, st.width * width)}
            strokeLinecap="round"
            strokeLinejoin="round"
            points={buildSvgPolylinePoints(st.points, width, height)}
          />
        ))}

        {/* Vector Shapes */}
        {shapes.map((sh) => renderSvgShape(sh, width, height, sh.id))}

        {/* Live active stroke / shape */}
        {draftStroke ? (
          <polyline
            fill="none"
            stroke={draftStroke.color}
            strokeOpacity={draftStroke.opacity}
            strokeWidth={Math.max(
              draftStroke.tool === 'highlight' ? 8 : 1.8,
              draftStroke.width * width,
            )}
            strokeLinecap="round"
            strokeLinejoin="round"
            points={buildSvgPolylinePoints(draftStroke.points, width, height)}
            style={
              draftStroke.tool === 'highlight'
                ? { mixBlendMode: 'multiply' }
                : undefined
            }
          />
        ) : null}

        {draftShape ? renderSvgShape(draftShape, width, height, 'draft-shape') : null}
      </svg>

      {/* Live Area Snip Marquee */}
      {snipBoxStyle ? (
        <div
          style={snipBoxStyle}
          className="pointer-events-none absolute border-2 border-dashed border-[var(--accent-primary)] bg-[var(--accent-soft)] shadow-sm"
        >
          <span className="absolute -top-5 left-0 rounded bg-[var(--accent-primary)] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-white">
            Snip
          </span>
        </div>
      ) : null}

      {/* Inline Text Notes */}
      {textNotes.map((tn) => {
        const isEditingThis = editingNote?.id === tn.id;
        return isEditingThis ? null : (
          <div
            key={tn.id}
            data-annotation-interactive="true"
            style={{
              left: `${tn.x * 100}%`,
              top: `${tn.y * 100}%`,
              color: tn.color,
              fontSize: `${Math.max(10, Math.round((tn.fontSize / 612) * width))}px`,
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (tool === 'eraser') {
                eraseAtPoint({ x: tn.x, y: tn.y });
                return;
              }
              setEditingNote({ id: tn.id, x: tn.x, y: tn.y, text: tn.text });
            }}
            className="pointer-events-auto absolute max-w-[46%] cursor-text rounded-locus-xs border border-black/15 bg-white/92 px-1.5 py-0.5 font-sans leading-snug font-medium shadow-sm backdrop-blur-xs"
          >
            {tn.text}
          </div>
        );
      })}

      {/* Active Text Note Editor */}
      {editingNote ? (
        <div
          data-annotation-interactive="true"
          style={{
            left: `${editingNote.x * 100}%`,
            top: `${editingNote.y * 100}%`,
          }}
          className="pointer-events-auto absolute z-20 flex items-center gap-1 rounded-locus-sm border border-[var(--accent-primary)] bg-white p-1 shadow-xl"
        >
          <input
            type="text"
            autoFocus
            value={editingNote.text}
            placeholder="Type note..."
            onChange={(e) =>
              setEditingNote((prev) => (prev ? { ...prev, text: e.target.value } : null))
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitInlineTextNote();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                setEditingNote(null);
              }
            }}
            onBlur={commitInlineTextNote}
            style={{ color: penColor }}
            className="w-40 bg-transparent px-1.5 py-0.5 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          {editingNote.id ? (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onCommitPayload(pageNumber, {
                  ...payload,
                  textNotes: textNotes.filter((n) => n.id !== editingNote.id),
                });
                setEditingNote(null);
              }}
              aria-label="Delete text note"
              className="rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-500"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Sticky Comment Pins (Always clickable even in select mode) */}
      {payload.comments.map((pin, idx) => (
        <button
          key={pin.id}
          type="button"
          data-annotation-interactive="true"
          title={pin.text}
          aria-label={`Sticky comment ${idx + 1}: ${pin.text}`}
          onClick={(e) => {
            e.stopPropagation();
            if (tool === 'eraser') {
              eraseAtPoint({ x: pin.x, y: pin.y });
              return;
            }
            onSelectCommentPin?.(pageNumber, pin);
          }}
          style={{
            left: `${pin.x * 100}%`,
            top: `${pin.y * 100}%`,
          }}
          className="pointer-events-auto absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-amber-300/70 bg-amber-400 text-slate-950 shadow-md transition hover:scale-110"
        >
          <MessageSquare className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
