import {
  ArrowUpRight,
  Circle,
  Crop,
  Eraser,
  Highlighter,
  MessageSquare,
  Minus,
  MousePointer2,
  PenTool,
  Plus,
  Redo2,
  Shapes,
  Square,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import type { PdfShapeType, PdfToolMode } from '@/lib/pdfUtils';
import { cn } from '@/lib/utils';

const PEN_COLORS = ['#38BDF8', '#F43F5E', '#A855F7', '#10B981', '#0F172A'];
const HIGHLIGHT_COLORS = ['#FACC15', '#4ADE80', '#38BDF8', '#F472B6'];

export interface PdfMarkupPillProps {
  tool: PdfToolMode;
  shapeType: PdfShapeType;
  penColor: string;
  penThickness: number;
  highlightColor: string;
  canUndo: boolean;
  canRedo: boolean;
  onSelectTool: (tool: PdfToolMode) => void;
  onSelectShapeType: (shape: PdfShapeType) => void;
  onChangePenColor: (hex: string) => void;
  onChangePenThickness: (px: number) => void;
  onChangeHighlightColor: (hex: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClearPage?: () => void;
  onClose: () => void;
}

export function PdfMarkupPill({
  tool,
  shapeType,
  penColor,
  penThickness,
  highlightColor,
  canUndo,
  canRedo,
  onSelectTool,
  onSelectShapeType,
  onChangePenColor,
  onChangePenThickness,
  onChangeHighlightColor,
  onUndo,
  onRedo,
  onClearPage,
  onClose,
}: PdfMarkupPillProps) {
  const showColorSubbar =
    tool === 'pen' || tool === 'highlight' || tool === 'shape' || tool === 'text';

  return (
    <div
      data-testid="pdf-markup-pill"
      className="pointer-events-auto flex max-w-[94vw] max-sm:[&_button]:min-h-[44px] flex-col items-center gap-2"
    >
      {/* Contextual Color, Shape & Thickness Strip */}
      {showColorSubbar ? (
        <div className="flex flex-wrap items-center justify-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 px-3 py-1.5 text-[var(--text-primary)] shadow-2xl backdrop-blur-xl">
          {(tool === 'highlight' ? HIGHLIGHT_COLORS : PEN_COLORS).map((hex) => {
            const activeColor = tool === 'highlight' ? highlightColor : penColor;
            return (
              <button
                key={hex}
                type="button"
                aria-label={`Select color ${hex}`}
                onClick={() =>
                  tool === 'highlight'
                    ? onChangeHighlightColor(hex)
                    : onChangePenColor(hex)
                }
                style={{ backgroundColor: hex }}
                className={cn(
                  'h-6 w-6 rounded-full border-2 transition sm:h-5 sm:w-5',
                  activeColor === hex
                    ? 'scale-110 border-[var(--text-primary)] shadow-md'
                    : 'border-[var(--border-subtle)] opacity-85 hover:opacity-100',
                )}
              />
            );
          })}

          {tool === 'shape' ? (
            <div className="ml-1 flex items-center gap-0.5 border-l border-[var(--border-subtle)] pl-2">
              {(
                [
                  { id: 'rect' as const, label: 'Rectangle', icon: Square },
                  { id: 'arrow' as const, label: 'Arrow', icon: ArrowUpRight },
                  { id: 'ellipse' as const, label: 'Circle', icon: Circle },
                ]
              ).map((sh) => {
                const Icon = sh.icon;
                const active = shapeType === sh.id;
                return (
                  <button
                    key={sh.id}
                    type="button"
                    aria-label={sh.label}
                    title={sh.label}
                    onClick={() => onSelectShapeType(sh.id)}
                    className={cn(
                      'inline-flex h-7 w-7 items-center justify-center rounded-locus-xs transition',
                      active
                        ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]',
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          ) : null}

          {tool === 'pen' || tool === 'shape' ? (
            <div className="ml-1 flex items-center gap-1 border-l border-[var(--border-subtle)] pl-2">
              <button
                type="button"
                aria-label="Decrease stroke width"
                onClick={() => onChangePenThickness(Math.max(1.5, penThickness - 1))}
                className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
              >
                <Minus className="h-3 w-3" aria-hidden="true" />
              </button>
              <span className="w-7 text-center font-mono text-[10px] tabular-nums text-[var(--text-primary)]">
                {penThickness}px
              </span>
              <button
                type="button"
                aria-label="Increase stroke width"
                onClick={() => onChangePenThickness(Math.min(8, penThickness + 1))}
                className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Contextual Eraser Sub-bar with Clear Page action */}
      {tool === 'eraser' ? (
        <div className="flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 px-3 py-1 text-xs text-[var(--text-secondary)] shadow-2xl backdrop-blur-xl">
          <span>Swipe ink, highlights, or notes to erase</span>
          {onClearPage ? (
            <button
              type="button"
              onClick={onClearPage}
              data-testid="pdf-eraser-clear-page"
              className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-500 transition hover:bg-rose-500/25"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
              <span>Clear Page</span>
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Primary Markup Tool Strip (Eraser placed front-and-center next to Pen) */}
      <div className="flex max-w-full items-center gap-0.5 overflow-x-auto rounded-locus-md border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 px-2 py-1.5 text-[var(--text-primary)] shadow-[0_14px_36px_rgba(0,0,0,0.3)] backdrop-blur-xl">
        {(
          [
            { id: 'select' as const, label: 'Select', icon: MousePointer2 },
            { id: 'highlight' as const, label: 'Highlight', icon: Highlighter },
            { id: 'pen' as const, label: 'Pen', icon: PenTool },
            { id: 'eraser' as const, label: 'Eraser', icon: Eraser },
            { id: 'shape' as const, label: 'Shape', icon: Shapes },
            { id: 'text' as const, label: 'Text', icon: Type },
            { id: 'comment' as const, label: 'Comment', icon: MessageSquare },
            { id: 'snip' as const, label: 'Snip', icon: Crop },
          ]
        ).map((item) => {
          const Icon = item.icon;
          const active = tool === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`pdf-tool-${item.id}`}
              title={item.label}
              aria-label={item.label}
              onClick={() => onSelectTool(item.id)}
              className={cn(
                'inline-flex h-9 shrink-0 items-center gap-1 rounded-locus-sm px-2.5 text-xs font-medium whitespace-nowrap transition sm:h-8 sm:px-2',
                active
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]',
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden xl:inline">{item.label}</span>
            </button>
          );
        })}

        <div className="mx-0.5 h-5 w-px shrink-0 bg-[var(--border-subtle)]" />

        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo"
          aria-label="Undo annotation"
          className="inline-flex h-9 w-8 shrink-0 items-center justify-center rounded-locus-sm text-[var(--text-secondary)] transition hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-35 sm:h-8 sm:w-7"
        >
          <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo"
          aria-label="Redo annotation"
          className="inline-flex h-9 w-8 shrink-0 items-center justify-center rounded-locus-sm text-[var(--text-secondary)] transition hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-35 sm:h-8 sm:w-7"
        >
          <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <div className="mx-0.5 h-5 w-px shrink-0 bg-[var(--border-subtle)]" />

        <button
          type="button"
          onClick={onClose}
          title="Exit markup"
          aria-label="Exit markup mode"
          data-testid="pdf-markup-close"
          className="inline-flex h-9 w-8 shrink-0 items-center justify-center rounded-locus-sm text-[var(--text-muted)] transition hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] sm:h-8 sm:w-7"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
