import type { PointerEvent as ReactPointerEvent } from 'react';
import type { ResizeEdge } from '@/lib/pdfUtils';

export interface FloatingResizeHandlesProps {
  onResizeStart: (edge: ResizeEdge, event: ReactPointerEvent<HTMLDivElement>) => void;
  testIdPrefix: string;
}

const EDGE_HANDLES: ReadonlyArray<{
  edge: ResizeEdge;
  className: string;
  label: string;
}> = [
  {
    edge: 'n',
    className: 'inset-x-4 top-0 h-2 cursor-ns-resize',
    label: 'Resize top edge',
  },
  {
    edge: 's',
    className: 'inset-x-4 bottom-0 h-2 cursor-ns-resize',
    label: 'Resize bottom edge',
  },
  {
    edge: 'w',
    className: 'inset-y-4 left-0 w-2 cursor-ew-resize',
    label: 'Resize left edge',
  },
  {
    edge: 'e',
    className: 'inset-y-4 right-0 w-2 cursor-ew-resize',
    label: 'Resize right edge',
  },
  {
    edge: 'nw',
    className: 'top-0 left-0 h-4 w-4 cursor-nwse-resize',
    label: 'Resize top-left corner',
  },
  {
    edge: 'ne',
    className: 'top-0 right-0 h-4 w-4 cursor-nesw-resize',
    label: 'Resize top-right corner',
  },
  {
    edge: 'sw',
    className: 'bottom-0 left-0 h-4 w-4 cursor-nesw-resize',
    label: 'Resize bottom-left corner',
  },
  {
    edge: 'se',
    className: 'right-0 bottom-0 h-5 w-5 cursor-nwse-resize',
    label: 'Resize bottom-right corner',
  },
];

/**
 * Invisible 8-directional edge & corner pointer-capture resize overlay for
 * floating windows (PDF Viewer, Mini-Player) with a subtle tactile bottom-right grip.
 */
export function FloatingResizeHandles({
  onResizeStart,
  testIdPrefix,
}: FloatingResizeHandlesProps) {
  return (
    <>
      {EDGE_HANDLES.map(({ edge, className, label }) => (
        <div
          key={edge}
          role="separator"
          aria-label={label}
          data-testid={`${testIdPrefix}-resize-${edge}`}
          onPointerDown={(event) => {
            event.stopPropagation();
            onResizeStart(edge, event);
          }}
          className={`group/resize absolute z-30 touch-none select-none ${className}`}
        >
          {edge === 'se' ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-1.5 bottom-1.5 h-2.5 w-2.5 rounded-br-[4px] border-r-2 border-b-2 border-[var(--text-muted)]/45 transition-colors group-hover/resize:border-[var(--accent-primary)]"
            />
          ) : null}
        </div>
      ))}
    </>
  );
}
