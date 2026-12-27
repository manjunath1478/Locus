import {requestTopZIndex} from '@/stores/useWindowManagerStore';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  GripHorizontal,
  Maximize2,
  Minimize2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { VirtualPdfCanvas } from '@/components/pdf/VirtualPdfCanvas';
import { FloatingResizeHandles } from '@/components/ui/FloatingResizeHandles';
import {
  clampFloatingWindowRect,
  resizeFloatingWindowRect,
  type PageAnnotationPayload,
  type ResizeEdge,
} from '@/lib/pdfUtils';
import {
  annotationKey,
  extractPageAnnotationPayload,
  useLibraryStore,
} from '@/stores/useLibraryStore';
import { usePdfWorkbenchStore } from '@/stores/usePdfWorkbenchStore';

export function PdfFloatingWindow() {
  const navigate = useNavigate();

  const popout = usePdfWorkbenchStore((s) => s.popout);
  const updatePopout = usePdfWorkbenchStore((s) => s.updatePopout);
  const togglePopoutMinimized = usePdfWorkbenchStore((s) => s.togglePopoutMinimized);
  const closePopout = usePdfWorkbenchStore((s) => s.closePopout);

  const materialsById = useLibraryStore((s) => s.materialsById);
  const annotationsByKey = useLibraryStore((s) => s.annotationsByKey);
  const resolvePdfBytes = useLibraryStore((s) => s.resolvePdfBytes);
  const savePageAnnotation = useLibraryStore((s) => s.savePageAnnotation);

  const material = popout ? materialsById[popout.materialId] : undefined;

  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [jumpTarget, setJumpTarget] = useState<number | null>(null);
  const [jumpNonce, setJumpNonce] = useState(0);
  const [zIndex,raise]=useState(60);
  const [isInteracting, setIsInteracting] = useState(false);

  const interactionRef = useRef<{
    mode: 'move' | 'resize';
    edge?: ResizeEdge;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!material) {
      setBytes(null);
      return;
    }
    void resolvePdfBytes(material).then((res) => {
      if (!cancelled) setBytes(res.bytes);
    });
    return () => {
      cancelled = true;
    };
  }, [material, resolvePdfBytes]);

  // Re-clamp floating window if browser viewport resizes
  useEffect(() => {
    if (!popout) return;
    const onResize = () => {
      const clamped = clampFloatingWindowRect(
        {
          x: popout.x,
          y: popout.y,
          width: popout.width,
          height: popout.height,
        },
        window.innerWidth,
        window.innerHeight,
        { minWidth: 260, minHeight: 240, margin: 12 },
      );
      updatePopout(clamped);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [popout, updatePopout]);

  // Smooth window-level pointer tracking for move and 8-direction resize
  useEffect(() => {
    if (!isInteracting) return;

    const handleMove = (e: PointerEvent) => {
      const ds = interactionRef.current;
      if (!ds) return;
      const dx = e.clientX - ds.startX;
      const dy = e.clientY - ds.startY;
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      if (ds.mode === 'move') {
        const clamped = clampFloatingWindowRect(
          {
            x: ds.origX + dx,
            y: ds.origY + dy,
            width: ds.origW,
            height: ds.origH,
          },
          vw,
          vh,
          { minWidth: 260, minHeight: 240, margin: 12 },
        );
        updatePopout({ x: clamped.x, y: clamped.y });
      } else if (ds.edge) {
        const next = resizeFloatingWindowRect(
          {
            x: ds.origX,
            y: ds.origY,
            width: ds.origW,
            height: ds.origH,
          },
          ds.edge,
          dx,
          dy,
          vw,
          vh,
          { minWidth: 260, minHeight: 240, margin: 12 },
        );
        updatePopout(next);
      }
    };

    const handleEnd = () => {
      const ds = interactionRef.current;
      interactionRef.current = null;
      setIsInteracting(false);
      if (!ds) return;
      if (ds.mode === 'move' && window.innerWidth < 768) {
        const latest = usePdfWorkbenchStore.getState().popout;
        if (!latest) return;
        const snapped = clampFloatingWindowRect(
          {
            x: latest.x,
            y: latest.y,
            width: latest.width,
            height: latest.height,
          },
          window.innerWidth,
          window.innerHeight,
          { minWidth: 260, minHeight: 240, margin: 12, snapCorner: true },
        );
        updatePopout(snapped);
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleEnd);
    window.addEventListener('pointercancel', handleEnd);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleEnd);
      window.removeEventListener('pointercancel', handleEnd);
    };
  }, [isInteracting, updatePopout]);

  const getPageAnnotation = useCallback(
    (pageNumber: number): PageAnnotationPayload => {
      if (!popout) {
        return { strokes: [], highlights: [], comments: [] };
      }
      return extractPageAnnotationPayload(
        annotationsByKey[annotationKey(popout.materialId, pageNumber)],
      );
    },
    [annotationsByKey, popout],
  );

  const handleCommitAnnotation = useCallback(
    (pageNumber: number, next: PageAnnotationPayload) => {
      if (!popout) return;
      void savePageAnnotation(popout.materialId, pageNumber, next);
    },
    [popout, savePageAnnotation],
  );

  if (!popout || !material) return null;

  const jumpPopoutPage = (target: number) => {
    const clamped = Math.max(1, Math.min(popout.numPages || 1, target));
    updatePopout({ currentPage: clamped });
    setJumpTarget(clamped);
    setJumpNonce((n) => n + 1);
  };

  const expandBackToStudio = () => {
    const targetId = popout.materialId;
    const targetPage = popout.currentPage;
    closePopout();
    void navigate({
      to: '/library',
      search: { materialId: targetId, page: targetPage },
    });
  };

  const handleStartDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement)?.closest('button')) return;
    e.preventDefault();
    interactionRef.current = {
      mode: 'move',
      startX: e.clientX,
      startY: e.clientY,
      origX: popout.x,
      origY: popout.y,
      origW: popout.width,
      origH: popout.height,
    };
    setIsInteracting(true);
  };

  const handleStartResize = (
    edge: ResizeEdge,
    e: ReactPointerEvent<HTMLDivElement>,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    interactionRef.current = {
      mode: 'resize',
      edge,
      startX: e.clientX,
      startY: e.clientY,
      origX: popout.x,
      origY: popout.y,
      origW: popout.width,
      origH: popout.height,
    };
    setIsInteracting(true);
  };

  // Minimized Floating Pill (clear of Fixed Bottom Nav)
  if (popout.minimized) {
    return (
      <div
        data-testid="pdf-floating-pill"
        className="fixed right-3 bottom-[calc(82px+env(safe-area-inset-bottom))] z-50 flex max-w-[90vw] items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-2 shadow-2xl backdrop-blur-xl lg:right-5 lg:bottom-24"
      >
        <FileText
          className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]"
          aria-hidden="true"
        />
        <button
          type="button"
          onClick={togglePopoutMinimized}
          className="flex min-w-0 items-center gap-2 text-left"
        >
          <span className="max-w-[140px] truncate text-xs font-semibold text-[var(--text-primary)]">
            {popout.title.replace(/\.pdf$/i, '')}
          </span>
          <span className="shrink-0 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
            {popout.currentPage}/{popout.numPages}
          </span>
        </button>

        <button
          type="button"
          onClick={expandBackToStudio}
          aria-label="Expand to full PDF Studio"
          title="Back to full studio"
          className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
        >
          <Maximize2 className="h-3 w-3" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={closePopout}
          aria-label="Close floating PDF"
          className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-400"
        >
          <X className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <section
      aria-label="Floating PDF Window"
      data-testid="pdf-floating-window"
      onPointerDownCapture={()=>raise(requestTopZIndex())}
      style={{zIndex,
        left: popout.x,
        top: popout.y,
        width: popout.width,
        height: popout.height,
      }}
      className="fixed z-50 flex flex-col overflow-hidden rounded-locus-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-[0_24px_60px_rgba(0,0,0,0.46)] backdrop-blur-xl"
    >
      {/* 8-Directional Edge & Corner Resize Handles */}
      <FloatingResizeHandles
        testIdPrefix="pdf-floating"
        onResizeStart={handleStartResize}
      />

      {/* Slim Top Drag Bar (Mouse + Touch) */}
      <div
        data-testid="pdf-floating-drag-bar"
        onPointerDown={handleStartDrag}
        style={{ touchAction: 'none' }}
        className="flex h-10 shrink-0 cursor-grab items-center justify-between gap-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 active:cursor-grabbing"
      >
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <GripHorizontal
            className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
            {popout.title.replace(/\.pdf$/i, '')}
          </span>
        </div>

        {/* Zoom + Page Nav + Controls */}
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() =>
              updatePopout({
                zoom: Math.max(0.5, Number((popout.zoom - 0.2).toFixed(2))),
              })
            }
            disabled={popout.zoom <= 0.5}
            aria-label="Zoom out PDF"
            title="Zoom out"
            className="inline-flex h-7 w-6 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] disabled:opacity-35"
          >
            <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => updatePopout({ zoom: 1 })}
            title="Reset zoom to 100%"
            className="rounded-full px-1 font-mono text-[10px] tabular-nums text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
          >
            {Math.round(popout.zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() =>
              updatePopout({
                zoom: Math.min(4.0, Number((popout.zoom + 0.2).toFixed(2))),
              })
            }
            disabled={popout.zoom >= 4.0}
            aria-label="Zoom in PDF"
            title="Zoom in"
            className="inline-flex h-7 w-6 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] disabled:opacity-35"
          >
            <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <span className="mx-0.5 h-3.5 w-px bg-[var(--border-subtle)]" aria-hidden="true" />
          <button
            type="button"
            onClick={() => jumpPopoutPage(popout.currentPage - 1)}
            disabled={popout.currentPage <= 1}
            aria-label="Previous page"
            className="inline-flex h-7 w-6 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] disabled:opacity-35"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <span className="px-0.5 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
            {popout.currentPage}/{popout.numPages}
          </span>
          <button
            type="button"
            onClick={() => jumpPopoutPage(popout.currentPage + 1)}
            disabled={popout.currentPage >= popout.numPages}
            aria-label="Next page"
            className="inline-flex h-7 w-6 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] disabled:opacity-35"
          >
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={togglePopoutMinimized}
            aria-label="Minimize to floating pill"
            title="Minimize"
            data-testid="pdf-floating-minimize-btn"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
          >
            <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={expandBackToStudio}
            aria-label="Expand back to full PDF Studio"
            title="Expand to full studio"
            data-testid="pdf-floating-expand-btn"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--accent-primary)]"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={closePopout}
            aria-label="Close floating PDF window"
            title="Close"
            data-testid="pdf-floating-close-btn"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-400"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Scrollable Compact PDF Canvas */}
      <div
        className={`min-h-0 flex-1 overflow-hidden ${isInteracting ? 'pointer-events-none select-none' : ''}`}
      >
        <VirtualPdfCanvas
          bytes={bytes}
          readingMode={popout.readingMode}
          zoom={popout.zoom}
          rotation={popout.rotation}
          tool="select"
          penColor="#38BDF8"
          penThickness={3}
          highlightColor="#FACC15"
          jumpToPage={jumpTarget}
          jumpNonce={jumpNonce}
          compact
          fillHeight
          getPageAnnotation={getPageAnnotation}
          onCommitPageAnnotation={handleCommitAnnotation}
          onAddCommentPin={() => {}}
          onZoomChange={(nextZoom) => updatePopout({ zoom: nextZoom })}
          onDocumentReady={({ numPages }) => updatePopout({ numPages })}
          onActivePageChange={(p) => updatePopout({ currentPage: p })}
        />
      </div>
    </section>
  );
}
