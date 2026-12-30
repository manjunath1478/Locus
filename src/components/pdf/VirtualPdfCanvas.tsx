import { useLayoutEffect } from 'react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { GlobalWorkerOptions, TextLayer, getDocument, type PDFDocumentProxy } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { AlertCircle, Loader2 } from 'lucide-react';
import {
  computeFitWidthScale,
  computePinchScale,
  getPdfFilterStyle,
  getPdfStageBackground,
  type NormalizedRect,
  type PageAnnotationPayload,
  type PdfCommentPin,
  type PdfReadingMode,
  type PdfRotation,
  type PdfSearchMatch,
  type PdfShapeType,
  type PdfToolMode,
  type PdfViewLayout,
} from '@/lib/pdfUtils';
import { cn } from '@/lib/utils';
import { useThemeStore } from '@/stores/useThemeStore';

// Configure Vite-bundled hermetic pdfjs-dist Web Worker once
if (typeof window !== 'undefined' && !GlobalWorkerOptions.workerSrc) {
  GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

// Lazy-loaded annotation overlay — minimal cost during pure reading
const LazyPdfAnnotationLayer = lazy(() => import('@/components/pdf/PdfAnnotationLayer'));

export interface PdfOutlineEntry {
  title: string;
  pageNumber: number;
}

export interface PdfTextSelectionInfo {
  pageNumber: number;
  text: string;
  rects: NormalizedRect[];
  anchorRect: {
    left: number;
    top: number;
    right: number;
    bottom: number;
  };
}

/**
 * Extracts case-insensitive full-text matches across all pages of a loaded pdfjs-dist document.
 */
export async function extractDocumentSearchMatches(
  pdfDoc: PDFDocumentProxy,
  rawQuery: string,
  maxMatches = 250,
): Promise<PdfSearchMatch[]> {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];

  const matches: PdfSearchMatch[] = [];
  for (let p = 1; p <= pdfDoc.numPages; p += 1) {
    if (matches.length >= maxMatches) break;
    try {
      const page = await pdfDoc.getPage(p);
      const content = await page.getTextContent();
      let pageMatchCount = 0;

      for (let itemIdx = 0; itemIdx < content.items.length; itemIdx += 1) {
        const item = content.items[itemIdx] as { str?: string };
        const str = item.str ?? '';
        if (!str) continue;
        const lower = str.toLowerCase();
        let searchFrom = 0;
        while (searchFrom < lower.length) {
          const foundIdx = lower.indexOf(q, searchFrom);
          if (foundIdx === -1) break;
          matches.push({
            pageNumber: p,
            matchIndexInPage: pageMatchCount,
            globalIndex: matches.length,
            itemIndex: itemIdx,
            charOffset: foundIdx,
            charLength: q.length,
            snippet: str.trim().slice(0, 80),
          });
          pageMatchCount += 1;
          searchFrom = foundIdx + Math.max(1, q.length);
          if (matches.length >= maxMatches) break;
        }
        if (matches.length >= maxMatches) break;
      }
    } catch {
      // Skip malformed page text stream
    }
  }
  return matches;
}

/**
 * Crops a normalized rectangle from the rendered high-DPI PDF page canvas into a compressed WebP data URL.
 */
export function capturePdfPageSnip(
  pageNumber: number,
  rect: NormalizedRect,
  stageRoot?: HTMLElement | null,
): { dataUrl: string; width: number; height: number } | null {
  const scope = stageRoot ?? document;
  const pageEl = scope.querySelector<HTMLElement>(`[data-pdf-page="${pageNumber}"]`);
  const srcCanvas = pageEl?.querySelector<HTMLCanvasElement>('canvas');
  if (!srcCanvas || srcCanvas.width === 0 || srcCanvas.height === 0) {
    return null;
  }

  const sx = Math.max(0, Math.floor(rect.x * srcCanvas.width));
  const sy = Math.max(0, Math.floor(rect.y * srcCanvas.height));
  const sw = Math.max(4, Math.min(srcCanvas.width - sx, Math.ceil(rect.w * srcCanvas.width)));
  const sh = Math.max(4, Math.min(srcCanvas.height - sy, Math.ceil(rect.h * srcCanvas.height)));

  const scaleDown = sw > 1400 ? 1400 / sw : 1;
  const outW = Math.max(4, Math.round(sw * scaleDown));
  const outH = Math.max(4, Math.round(sh * scaleDown));

  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, outW, outH);

  let dataUrl = '';
  try {
    dataUrl = out.toDataURL('image/webp', 0.9);
  } catch {
    dataUrl = out.toDataURL('image/png');
  }
  return { dataUrl, width: outW, height: outH };
}

export interface VirtualPdfCanvasProps {
  bytes: Uint8Array | null;
  readingMode: PdfReadingMode;
  zoom: number;
  rotation?: PdfRotation;
  viewLayout?: PdfViewLayout;
  maxPageWidth?: number;
  tool: PdfToolMode;
  shapeType?: PdfShapeType;
  penColor: string;
  penThickness: number;
  highlightColor: string;
  jumpToPage: number | null;
  jumpNonce: number;
  compact?: boolean;
  fillHeight?: boolean;
  searchMatches?: PdfSearchMatch[];
  activeSearchGlobalIndex?: number;
  getPageAnnotation: (pageNumber: number) => PageAnnotationPayload;
  onCommitPageAnnotation: (pageNumber: number, next: PageAnnotationPayload) => void;
  onAddCommentPin: (pageNumber: number, x: number, y: number) => void;
  onSelectCommentPin?: (pageNumber: number, pin: PdfCommentPin) => void;
  onSnipRegion?: (pageNumber: number, rect: NormalizedRect) => void;
  onTextSelection?: (selection: PdfTextSelectionInfo | null) => void;
  onZoomChange?: (nextZoom: number) => void;
  onDocumentReady?: (info: {
    numPages: number;
    outline: PdfOutlineEntry[];
    pdfDoc: PDFDocumentProxy;
  }) => void;
  onActivePageChange?: (pageNumber: number) => void;
  singlePage?: number;
  onScrollDirection?: (down: boolean) => void;
  onStageTap?: () => void;
}

interface ComputedSearchRect extends NormalizedRect {
  isActive: boolean;
}

const TILE_ZOOM_THRESHOLD = 1.5;
const TILE_OVERSCAN_PX = 100;
const TILE_SETTLE_DEBOUNCE_MS = 135;
const MAX_CANVAS_PIXELS_MOBILE = 4_000_000;
const MAX_CANVAS_PIXELS_DESKTOP = 12_000_000;

function clampDprToPixelBudget(
  widthPx: number,
  heightPx: number,
  desiredDpr: number,
  isMobileDevice: boolean,
): number {
  const maxPixels = isMobileDevice ? MAX_CANVAS_PIXELS_MOBILE : MAX_CANVAS_PIXELS_DESKTOP;
  const area = Math.max(1, widthPx * heightPx);
  const maxDpr = Math.sqrt(maxPixels / area);
  return Math.max(0.5, Math.min(desiredDpr, maxDpr));
}

interface PdfPageSlotProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  baseScale: number;
  zoom: number;
  rotation: PdfRotation;
  readingMode: PdfReadingMode;
  tool: PdfToolMode;
  shapeType?: PdfShapeType;
  penColor: string;
  penThickness: number;
  highlightColor: string;
  payload: PageAnnotationPayload;
  pageMatches: PdfSearchMatch[];
  activeSearchGlobalIndex: number;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  isZoomGesturing: boolean;
  tileRefreshSeq: number;
  onCommitPayload: (pageNumber: number, next: PageAnnotationPayload) => void;
  onAddCommentPin: (pageNumber: number, x: number, y: number) => void;
  onSelectCommentPin?: (pageNumber: number, pin: PdfCommentPin) => void;
  onSnipRegion?: (pageNumber: number, rect: NormalizedRect) => void;
}

function PdfPageSlot({
  pdfDoc,
  pageNumber,
  scale,
  baseScale,
  zoom,
  rotation,
  readingMode,
  tool,
  shapeType,
  penColor,
  penThickness,
  highlightColor,
  payload,
  pageMatches,
  activeSearchGlobalIndex,
  scrollContainerRef,
  isZoomGesturing,
  tileRefreshSeq,
  onCommitPayload,
  onAddCommentPin,
  onSelectCommentPin,
  onSnipRegion,
}: PdfPageSlotProps) {
  const batterySaverMode = useThemeStore((s) => s.batterySaverMode);
  const pageWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tileCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const textDivsRef = useRef<HTMLElement[]>([]);

  const [pageSize, setPageSize] = useState<{ width: number; height: number }>(() => {
    const swapped = rotation === 90 || rotation === 270;
    return {
      width: Math.round((swapped ? 792 : 612) * scale),
      height: Math.round((swapped ? 612 : 792) * scale),
    };
  });
  const [rendered, setRendered] = useState(false);
  const [textLayerReadySeq, setTextLayerReadySeq] = useState(0);
  const [searchRects, setSearchRects] = useState<ComputedSearchRect[]>([]);

  // Base canvas + settled TextLayer render (base canvas stays visible at 1.0x backdrop above 1.5x zoom)
  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;
    let textLayerInstance: TextLayer | null = null;

    async function renderPage() {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const viewport = page.getViewport({ scale, rotation });
        const isMobileDevice = window.innerWidth < 768;
        const cssWidth = Math.max(1, Math.floor(viewport.width));
        const cssHeight = Math.max(1, Math.floor(viewport.height));

        setPageSize({ width: cssWidth, height: cssHeight });

        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.style.width = `${cssWidth}px`;
        canvas.style.height = `${cssHeight}px`;

        // Above 1.5x zoom, render an instant 1.0x-equivalent base backdrop while the viewport tile renders razor-sharp
        const rawDesiredDpr =
          zoom > TILE_ZOOM_THRESHOLD
            ? Math.min(1, baseScale / Math.max(0.1, scale)) *
              (batterySaverMode ? 1 : isMobileDevice ? 1.2 : 1.35)
            : batterySaverMode
              ? 1
              : isMobileDevice
                ? Math.min(window.devicePixelRatio || 1, 1.5)
                : Math.min(window.devicePixelRatio || 1, 1.85);
        const dpr = clampDprToPixelBudget(cssWidth, cssHeight, rawDesiredDpr, isMobileDevice);

        const targetW = Math.max(1, Math.floor(cssWidth * dpr));
        const targetH = Math.max(1, Math.floor(cssHeight * dpr));
        const offscreen = document.createElement('canvas');
        offscreen.width = targetW;
        offscreen.height = targetH;
        const offCtx = offscreen.getContext('2d', { alpha: false });
        if (!offCtx) return;

        offCtx.fillStyle = '#FFFFFF';
        offCtx.fillRect(0, 0, targetW, targetH);

        renderTask = page.render({
          canvasContext: offCtx,
          viewport,
          transform: [dpr, 0, 0, dpr, 0, 0],
        }) as unknown as { cancel: () => void; promise: Promise<void> };

        await renderTask.promise;
        if (cancelled) return;

        const visibleCanvas = canvasRef.current;
        if (!visibleCanvas) return;
        visibleCanvas.width = targetW;
        visibleCanvas.height = targetH;
        visibleCanvas.style.width = `${cssWidth}px`;
        visibleCanvas.style.height = `${cssHeight}px`;
        const visibleCtx = visibleCanvas.getContext('2d', { alpha: false });
        if (visibleCtx) {
          visibleCtx.drawImage(offscreen, 0, 0);
        }
        setRendered(true);

        // Render selectable pdfjs-dist v4 TextLayer once settled (single --scale-factor update)
        const textContainer = textLayerRef.current;
        if (textContainer && !isZoomGesturing) {
          textContainer.replaceChildren();
          textContainer.style.setProperty('--scale-factor', String(viewport.scale));
          textLayerInstance = new TextLayer({
            textContentSource: page.streamTextContent(),
            container: textContainer,
            viewport,
          });
          await textLayerInstance.render();
          if (!cancelled) {
            textDivsRef.current = textLayerInstance.textDivs ?? [];
            setTextLayerReadySeq((s) => s + 1);
          }
        }
      } catch (err) {
        if (!cancelled && (err as { name?: string })?.name !== 'RenderingCancelledException') {
          setRendered(true);
        }
      }
    }

    void renderPage();

    return () => {
      cancelled = true;
      textDivsRef.current = [];
      try {
        renderTask?.cancel();
      } catch {
        // Ignore cancellation race
      }
      try {
        textLayerInstance?.cancel();
      } catch {
        // Ignore cancellation race
      }
    };
  }, [pdfDoc, pageNumber, scale, baseScale, zoom, rotation, batterySaverMode, isZoomGesturing]);

  // Viewport-only high-res tile overlay above 1.5x zoom (~100px overscan, offscreen double-buffer swap)
  useEffect(() => {
    const tileCanvas = tileCanvasRef.current;
    if (!tileCanvas) return;

    if (zoom <= TILE_ZOOM_THRESHOLD) {
      tileCanvas.style.opacity = '0';
      tileCanvas.width = 0;
      tileCanvas.height = 0;
      return;
    }

    if (isZoomGesturing) {
      return;
    }

    let cancelled = false;
    let tileRenderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    const timer = window.setTimeout(() => {
      async function renderViewportTile() {
        const pageEl = pageWrapRef.current;
        const scrollEl = scrollContainerRef.current;
        if (!pageEl || !scrollEl || cancelled) return;

        const pageRect = pageEl.getBoundingClientRect();
        const scrollRect = scrollEl.getBoundingClientRect();
        const cssWidth = Math.max(1, pageSize.width);
        const cssHeight = Math.max(1, pageSize.height);

        const visLeft = Math.max(0, Math.floor(scrollRect.left - pageRect.left - TILE_OVERSCAN_PX));
        const visTop = Math.max(0, Math.floor(scrollRect.top - pageRect.top - TILE_OVERSCAN_PX));
        const visRight = Math.min(
          cssWidth,
          Math.ceil(scrollRect.right - pageRect.left + TILE_OVERSCAN_PX),
        );
        const visBottom = Math.min(
          cssHeight,
          Math.ceil(scrollRect.bottom - pageRect.top + TILE_OVERSCAN_PX),
        );

        const tileW = visRight - visLeft;
        const tileH = visBottom - visTop;
        if (tileW < 8 || tileH < 8) {
          if (tileCanvasRef.current) {
            tileCanvasRef.current.style.opacity = '0';
          }
          return;
        }

        try {
          const page = await pdfDoc.getPage(pageNumber);
          if (cancelled) return;

          const viewport = page.getViewport({ scale, rotation });
          const isMobileDevice = window.innerWidth < 768;
          const desiredTileDpr = batterySaverMode
            ? Math.min(window.devicePixelRatio || 1, 1.35)
            : Math.min(window.devicePixelRatio || 1, 2.0);
          const tileDpr = clampDprToPixelBudget(tileW, tileH, desiredTileDpr, isMobileDevice);

          const targetW = Math.max(1, Math.floor(tileW * tileDpr));
          const targetH = Math.max(1, Math.floor(tileH * tileDpr));
          const offscreen = document.createElement('canvas');
          offscreen.width = targetW;
          offscreen.height = targetH;
          const offCtx = offscreen.getContext('2d', { alpha: false });
          if (!offCtx) return;

          offCtx.fillStyle = '#FFFFFF';
          offCtx.fillRect(0, 0, targetW, targetH);

          tileRenderTask = page.render({
            canvasContext: offCtx,
            viewport,
            transform: [tileDpr, 0, 0, tileDpr, -visLeft * tileDpr, -visTop * tileDpr],
          }) as unknown as { cancel: () => void; promise: Promise<void> };

          await tileRenderTask.promise;
          if (cancelled) return;

          const visibleTile = tileCanvasRef.current;
          if (!visibleTile) return;
          visibleTile.width = targetW;
          visibleTile.height = targetH;
          visibleTile.style.left = `${visLeft}px`;
          visibleTile.style.top = `${visTop}px`;
          visibleTile.style.width = `${tileW}px`;
          visibleTile.style.height = `${tileH}px`;
          visibleTile.style.opacity = '1';
          const visibleCtx = visibleTile.getContext('2d', { alpha: false });
          if (visibleCtx) {
            visibleCtx.drawImage(offscreen, 0, 0);
          }
        } catch {
          // Ignore cancellation races cleanly
        }
      }

      void renderViewportTile();
    }, TILE_SETTLE_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      try {
        tileRenderTask?.cancel();
      } catch {
        // Ignore cancellation race
      }
    };
  }, [
    pdfDoc,
    pageNumber,
    scale,
    zoom,
    rotation,
    batterySaverMode,
    isZoomGesturing,
    tileRefreshSeq,
    pageSize.width,
    pageSize.height,
    scrollContainerRef,
  ]);

  // Compute exact normalized bounding boxes for search matches on this page
  useEffect(() => {
    const pageEl = pageWrapRef.current;
    if (!pageEl || pageMatches.length === 0 || textDivsRef.current.length === 0) {
      setSearchRects([]);
      return;
    }

    const pageRect = pageEl.getBoundingClientRect();
    if (pageRect.width <= 0 || pageRect.height <= 0) {
      setSearchRects([]);
      return;
    }

    const nextRects: ComputedSearchRect[] = [];
    for (const m of pageMatches) {
      const span = textDivsRef.current[m.itemIndex];
      if (!span) continue;

      let clientBoxes: DOMRect[] = [];
      const firstChild = span.firstChild;
      if (firstChild && firstChild.nodeType === Node.TEXT_NODE) {
        const len = firstChild.textContent?.length ?? 0;
        const start = Math.max(0, Math.min(len, m.charOffset));
        const end = Math.max(start, Math.min(len, m.charOffset + m.charLength));
        if (end > start) {
          try {
            const range = document.createRange();
            range.setStart(firstChild, start);
            range.setEnd(firstChild, end);
            clientBoxes = Array.from(range.getClientRects());
          } catch {
            clientBoxes = [span.getBoundingClientRect()];
          }
        }
      }
      if (clientBoxes.length === 0) {
        clientBoxes = [span.getBoundingClientRect()];
      }

      for (const box of clientBoxes) {
        if (box.width <= 0 || box.height <= 0) continue;
        nextRects.push({
          x: Math.max(0, Math.min(1, (box.left - pageRect.left) / pageRect.width)),
          y: Math.max(0, Math.min(1, (box.top - pageRect.top) / pageRect.height)),
          w: Math.max(0.004, Math.min(1, box.width / pageRect.width)),
          h: Math.max(0.008, Math.min(1, box.height / pageRect.height)),
          isActive: m.globalIndex === activeSearchGlobalIndex,
        });
      }
    }

    setSearchRects(nextRects);
  }, [pageMatches, activeSearchGlobalIndex, textLayerReadySeq, pageSize]);

  const hasExistingAnnotations =
    payload.strokes.length > 0 ||
    payload.highlights.length > 0 ||
    payload.comments.length > 0 ||
    (payload.shapes?.length ?? 0) > 0 ||
    (payload.textNotes?.length ?? 0) > 0 ||
    (payload.textHighlights?.length ?? 0) > 0;
  const shouldMountAnnotationLayer = tool !== 'select' || hasExistingAnnotations;

  return (
    <div
      ref={pageWrapRef}
      data-pdf-page={pageNumber}
      style={{ width: pageSize.width, height: pageSize.height }}
      className="relative shrink-0 overflow-hidden rounded-locus-sm bg-white shadow-[0_14px_38px_rgba(0,0,0,0.28)]"
    >
      <canvas
        ref={canvasRef}
        data-testid={`pdf-canvas-page-${pageNumber}`}
        style={{
          filter: getPdfFilterStyle(readingMode, true),
          transition: 'filter 300ms ease',
        }}
        className="block max-w-none"
      />

      {/* Viewport-only high-res sharp tile overlay above 1.5x zoom */}
      <canvas
        ref={tileCanvasRef}
        data-testid={`pdf-tile-page-${pageNumber}`}
        style={{
          filter: getPdfFilterStyle(readingMode, true),
          transition: 'filter 300ms ease',
          opacity: 0,
        }}
        className="pointer-events-none absolute z-[2] block max-w-none"
      />

      {/* Search match highlight overlays */}
      {searchRects.length > 0 ? (
        <div className="pointer-events-none absolute inset-0 z-[4]">
          {searchRects.map((r, idx) => (
            <div
              key={idx}
              className={cn('pdf-search-match-rect', r.isActive && 'is-active')}
              style={{
                left: `${r.x * 100}%`,
                top: `${r.y * 100}%`,
                width: `${r.w * 100}%`,
                height: `${r.h * 100}%`,
              }}
            />
          ))}
        </div>
      ) : null}

      {/* Selectable pdfjs-dist v4 TextLayer (frozen during active zoom gestures) */}
      <div
        ref={textLayerRef}
        data-testid={`pdf-text-layer-${pageNumber}`}
        className={cn(
          'pdf-text-layer textLayer',
          !isZoomGesturing && tool === 'select' ? 'pointer-events-auto' : 'pointer-events-none',
        )}
      />

      {!rendered ? (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-slate-900/10">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-primary)]" />
        </div>
      ) : null}

      {shouldMountAnnotationLayer ? (
        <div className={cn('contents', isZoomGesturing && 'pointer-events-none')}>
          <Suspense fallback={null}>
            <LazyPdfAnnotationLayer
              pageNumber={pageNumber}
              width={pageSize.width}
              height={pageSize.height}
              tool={tool}
              shapeType={shapeType}
              penColor={penColor}
              penThickness={penThickness}
              highlightColor={highlightColor}
              payload={payload}
              onCommitPayload={onCommitPayload}
              onAddCommentPin={onAddCommentPin}
              onSelectCommentPin={onSelectCommentPin}
              onSnipRegion={onSnipRegion}
            />
          </Suspense>
        </div>
      ) : null}
    </div>
  );
}

export function VirtualPdfCanvas({
  bytes,
  readingMode,
  zoom,
  rotation = 0,
  viewLayout = 'single',
  maxPageWidth = 840,
  tool,
  shapeType = 'rect',
  penColor,
  penThickness,
  highlightColor,
  jumpToPage,
  jumpNonce,
  compact = false,
  fillHeight = false,
  searchMatches = [],
  activeSearchGlobalIndex = -1,
  getPageAnnotation,
  onCommitPageAnnotation,
  onAddCommentPin,
  onSelectCommentPin,
  onSnipRegion,
  onTextSelection,
  onZoomChange,
  onDocumentReady,
  onActivePageChange,
  singlePage,
  onScrollDirection,
  onStageTap,
}: VirtualPdfCanvasProps) {
  const lastScroll = useRef(0);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [naturalPageSize, setNaturalPageSize] = useState({ width: 612, height: 792 });
  const [containerWidth, setContainerWidth] = useState(compact ? 360 : 760);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoadingDoc, setIsLoadingDoc] = useState(true);
  const [isZoomGesturing, setIsZoomGesturing] = useState(false);
  const [tileRefreshSeq, setTileRefreshSeq] = useState(0);

  // Direct-DOM GPU Pinch/Wheel Zoom ref (zero React re-renders during active gesture)
  const stageInnerRef = useRef<HTMLDivElement | null>(null);
  const pendingTransformClearRef = useRef(false);
  const scrollTileTimerRef = useRef<number | null>(null);

  const onDocumentReadyRef = useRef(onDocumentReady);
  onDocumentReadyRef.current = onDocumentReady;
  const onActivePageChangeRef = useRef(onActivePageChange);
  onActivePageChangeRef.current = onActivePageChange;
  const onZoomChangeRef = useRef(onZoomChange);
  onZoomChangeRef.current = onZoomChange;
  const onTextSelectionRef = useRef(onTextSelection);
  onTextSelectionRef.current = onTextSelection;
  const onStageTapRef = useRef(onStageTap);
  onStageTapRef.current = onStageTap;

  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const toolRef = useRef(tool);
  toolRef.current = tool;

  // Observe container width for fit-width responsiveness
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const measure = () => {
      const nextWidth = Math.floor(el.clientWidth);
      if (nextWidth > 0) {
        setContainerWidth(nextWidth);
      }
    };
    measure();

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Load binary PDF via pdfjs-dist Web Worker
  useEffect(() => {
    if (!bytes || bytes.length === 0) {
      setPdfDoc(null);
      setNumPages(0);
      setIsLoadingDoc(false);
      return;
    }

    let cancelled = false;
    let activeDoc: PDFDocumentProxy | null = null;
    setIsLoadingDoc(true);
    setLoadError(null);

    const loadingTask = getDocument({
      data: bytes.slice(),
      useSystemFonts: true,
    });

    void loadingTask.promise
      .then(async (doc) => {
        if (cancelled) {
          void doc.destroy();
          return;
        }
        activeDoc = doc;
        setPdfDoc(doc);
        setNumPages(doc.numPages);

        try {
          const firstPage = await doc.getPage(1);
          const vp = firstPage.getViewport({ scale: 1 });
          if (!cancelled && vp.width > 0 && vp.height > 0) {
            setNaturalPageSize({ width: vp.width, height: vp.height });
          }
        } catch {
          // Keep default Letter 612x792
        }

        const outlineEntries: PdfOutlineEntry[] = [];
        try {
          const rawOutline = await doc.getOutline();
          if (rawOutline && rawOutline.length > 0) {
            for (const entry of rawOutline.slice(0, 60)) {
              let pageNum = 1;
              if (Array.isArray(entry.dest) && entry.dest[0]) {
                try {
                  const idx = await doc.getPageIndex(entry.dest[0]);
                  pageNum = idx + 1;
                } catch {
                  pageNum = 1;
                }
              }
              outlineEntries.push({
                title: entry.title || `Section ${outlineEntries.length + 1}`,
                pageNumber: pageNum,
              });
            }
          }
        } catch {
          // PDF has no embedded outline
        }

        if (!cancelled) {
          setIsLoadingDoc(false);
          onDocumentReadyRef.current?.({
            numPages: doc.numPages,
            outline: outlineEntries,
            pdfDoc: doc,
          });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : 'Could not open this PDF document.',
          );
          setIsLoadingDoc(false);
        }
      });

    return () => {
      cancelled = true;
      void loadingTask.destroy();
      if (activeDoc) {
        void activeDoc.destroy();
      }
    };
  }, [bytes]);

  // Effective rotated base page dimensions
  const basePageSize = useMemo(() => {
    const swapped = rotation === 90 || rotation === 270;
    return swapped
      ? { width: naturalPageSize.height, height: naturalPageSize.width }
      : naturalPageSize;
  }, [naturalPageSize, rotation]);

  const spreadActive =
    !singlePage && !compact && viewLayout === 'spread' && containerWidth >= 900 && numPages > 1;

  const horizontalPadding = compact ? 12 : containerWidth < 640 ? 12 : 40;
  const baseFitScale = useMemo(() => {
    const availablePerPage = spreadActive
      ? Math.max(240, (containerWidth - horizontalPadding - 20) / 2)
      : containerWidth - horizontalPadding;
    const rawFit = computeFitWidthScale(availablePerPage, basePageSize.width, 1, 0);
    const maxScale =
      !compact && !spreadActive
        ? maxPageWidth / basePageSize.width
        : spreadActive
          ? Math.min(720, availablePerPage) / basePageSize.width
          : Infinity;
    return Math.min(rawFit, maxScale);
  }, [spreadActive, containerWidth, horizontalPadding, basePageSize.width, compact, maxPageWidth]);

  const pageScale = useMemo(() => {
    const availablePerPage = spreadActive
      ? Math.max(240, (containerWidth - horizontalPadding - 20) / 2)
      : containerWidth - horizontalPadding;

    const rawFit = computeFitWidthScale(availablePerPage, basePageSize.width, zoom, 0);
    const maxScale =
      !compact && zoom <= 1 && !spreadActive
        ? maxPageWidth / basePageSize.width
        : spreadActive && zoom <= 1
          ? Math.min(720, availablePerPage) / basePageSize.width
          : Infinity;
    return Math.min(rawFit, maxScale);
  }, [
    spreadActive,
    containerWidth,
    horizontalPadding,
    basePageSize.width,
    zoom,
    compact,
    maxPageWidth,
  ]);

  const pageGap = compact ? 14 : 24;
  const estimatedRowHeight = useMemo(
    () => Math.ceil(basePageSize.height * pageScale) + pageGap,
    [basePageSize.height, pageScale, pageGap],
  );

  // Exact zoomed pixel width so left+right horizontal panning never clips into negative X
  const zoomedContentWidth = useMemo(() => {
    const pageW = Math.ceil(basePageSize.width * pageScale);
    return spreadActive ? pageW * 2 + 16 + horizontalPadding : pageW + horizontalPadding;
  }, [basePageSize.width, pageScale, spreadActive, horizontalPadding]);

  const stageWidth = Math.max(containerWidth, zoomedContentWidth);
  const stageWidthRef = useRef(stageWidth);
  stageWidthRef.current = stageWidth;
  const estimatedRowHeightRef = useRef(estimatedRowHeight);
  estimatedRowHeightRef.current = estimatedRowHeight;
  const pageGapRef = useRef(pageGap);
  pageGapRef.current = pageGap;

  const rowCount =
    singlePage && numPages ? 1 : spreadActive ? Math.ceil(numPages / 2) : numPages;
  const rowCountRef = useRef(rowCount);
  rowCountRef.current = rowCount;

  // Google Drive-style focal-point zoom anchor (preserves exact pixel under fingers/center)
  const zoomAnchorRef = useRef<{
    viewportX: number;
    viewportY: number;
    contentRatioX: number;
    row: number;
    rowOffsetRatio: number;
  } | null>(null);

  // Strict O(1) virtualizer — overscan: 1 mounts only visible row ± 1
  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => estimatedRowHeight,
    overscan: 1,
  });

  const previousMetrics = useRef({
    height: estimatedRowHeight,
    gap: pageGap,
    stageWidth,
  });
  useLayoutEffect(() => {
    const old = previousMetrics.current;
    previousMetrics.current = { height: estimatedRowHeight, gap: pageGap, stageWidth };
    const el = scrollRef.current;
    virtualizer.measure();

    // Clear GPU preview transform synchronously in the exact same layout frame as scroll commit
    if (pendingTransformClearRef.current && stageInnerRef.current) {
      pendingTransformClearRef.current = false;
      stageInnerRef.current.style.transform = '';
      stageInnerRef.current.style.transformOrigin = '';
      stageInnerRef.current.style.willChange = '';
    }

    if (!el || !rowCount) return;
    if (old.height === estimatedRowHeight && old.stageWidth === stageWidth) return;

    const explicitAnchor = zoomAnchorRef.current;
    zoomAnchorRef.current = null;

    const viewportX = explicitAnchor ? explicitAnchor.viewportX : el.clientWidth / 2;
    const viewportY = explicitAnchor ? explicitAnchor.viewportY : el.clientHeight / 2;
    const docY = el.scrollTop + viewportY;
    const row = explicitAnchor
      ? explicitAnchor.row
      : Math.max(0, Math.min(rowCount - 1, Math.floor(docY / Math.max(1, old.height))));
    const rowOffsetRatio = explicitAnchor
      ? explicitAnchor.rowOffsetRatio
      : (docY - row * old.height) / Math.max(1, old.height - old.gap);
    const contentRatioX = explicitAnchor
      ? explicitAnchor.contentRatioX
      : (el.scrollLeft + viewportX) / Math.max(1, old.stageWidth);

    const targetScrollTop = Math.max(
      0,
      row * estimatedRowHeight + rowOffsetRatio * Math.max(1, estimatedRowHeight - pageGap) - viewportY,
    );
    const targetScrollLeft = Math.max(
      0,
      Math.min(
        Math.max(0, stageWidth - el.clientWidth),
        contentRatioX * stageWidth - viewportX,
      ),
    );

    const restore = () => {
      el.scrollTop = targetScrollTop;
      el.scrollLeft = targetScrollLeft;
    };
    restore();
    const frame = requestAnimationFrame(restore);
    return () => cancelAnimationFrame(frame);
  }, [estimatedRowHeight, pageGap, rowCount, stageWidth, virtualizer]);

  const isJumpingRef = useRef(false);

  // Honor external page jumps (?page=N deep-link, TOC click, search match jump)
  useEffect(() => {
    if (singlePage) {
      lastScroll.current = 0;
      scrollRef.current?.scrollTo(0, 0);
      return;
    }
    if (!jumpToPage || numPages === 0) return;
    const clampedPage = Math.max(1, Math.min(numPages, jumpToPage));
    const targetRow = spreadActive ? Math.floor((clampedPage - 1) / 2) : clampedPage - 1;
    isJumpingRef.current = true;
    const raf = window.requestAnimationFrame(() => {
      virtualizer.scrollToIndex(targetRow, { align: 'start' });
      onActivePageChangeRef.current?.(clampedPage);
    });
    const timer = window.setTimeout(() => {
      isJumpingRef.current = false;
    }, 320);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [singlePage, jumpToPage, jumpNonce, numPages, spreadActive, virtualizer]);

  const virtualItems = virtualizer.getVirtualItems();

  useEffect(() => {
    return () => {
      if (scrollTileTimerRef.current !== null) {
        window.clearTimeout(scrollTileTimerRef.current);
      }
    };
  }, []);

  const handleScroll = useCallback(() => {
    if (isJumpingRef.current) return;
    const el = scrollRef.current;
    if (!el || numPages === 0) return;
    if (Math.abs(el.scrollTop - lastScroll.current) > 4) {
      onScrollDirection?.(el.scrollTop > lastScroll.current);
      lastScroll.current = el.scrollTop;
    }
    if (zoomRef.current > TILE_ZOOM_THRESHOLD) {
      if (scrollTileTimerRef.current !== null) {
        window.clearTimeout(scrollTileTimerRef.current);
      }
      scrollTileTimerRef.current = window.setTimeout(() => {
        scrollTileTimerRef.current = null;
        setTileRefreshSeq((s) => s + 1);
      }, TILE_SETTLE_DEBOUNCE_MS);
    }
    if (singlePage) return;
    const centerY = el.scrollTop + 1;
    const estRow = Math.max(
      0,
      Math.min(rowCount - 1, Math.floor(centerY / estimatedRowHeight)),
    );
    const estPage = spreadActive ? estRow * 2 + 1 : estRow + 1;
    onActivePageChangeRef.current?.(Math.max(1, Math.min(numPages, estPage)));
  }, [singlePage, onScrollDirection, estimatedRowHeight, numPages, rowCount, spreadActive]);

  // Search matches grouped by pageNumber
  const matchesByPage = useMemo(() => {
    const map = new Map<number, PdfSearchMatch[]>();
    for (const m of searchMatches) {
      const list = map.get(m.pageNumber);
      if (list) list.push(m);
      else map.set(m.pageNumber, [m]);
    }
    return map;
  }, [searchMatches]);

  // Text selection detection inside TextLayer
  useEffect(() => {
    if (compact) return;

    const evaluateSelection = () => {
      if (toolRef.current !== 'select') {
        onTextSelectionRef.current?.(null);
        return;
      }
      const root = scrollRef.current;
      const sel = window.getSelection();
      if (!root || !sel || sel.isCollapsed) {
        onTextSelectionRef.current?.(null);
        return;
      }
      const text = sel.toString().trim();
      if (!text) {
        onTextSelectionRef.current?.(null);
        return;
      }

      const anchorNode = sel.anchorNode;
      if (!anchorNode || !root.contains(anchorNode)) {
        return;
      }

      const anchorEl =
        anchorNode.nodeType === Node.ELEMENT_NODE
          ? (anchorNode as HTMLElement)
          : anchorNode.parentElement;
      const pageEl = anchorEl?.closest<HTMLElement>('[data-pdf-page]');
      if (!pageEl) return;

      const pageNumber = Number(pageEl.dataset.pdfPage || '1');
      const pageRect = pageEl.getBoundingClientRect();
      if (pageRect.width <= 0 || pageRect.height <= 0) return;

      try {
        const range = sel.getRangeAt(0);
        const rawRects = Array.from(range.getClientRects()).filter(
          (r) => r.width > 1.5 && r.height > 2,
        );
        if (rawRects.length === 0) return;

        const rects: NormalizedRect[] = rawRects.map((r) => ({
          x: Math.max(0, Math.min(1, (r.left - pageRect.left) / pageRect.width)),
          y: Math.max(0, Math.min(1, (r.top - pageRect.top) / pageRect.height)),
          w: Math.max(0.004, Math.min(1, r.width / pageRect.width)),
          h: Math.max(0.008, Math.min(1, r.height / pageRect.height)),
        }));

        const bounds = range.getBoundingClientRect();
        onTextSelectionRef.current?.({
          pageNumber,
          text,
          rects,
          anchorRect: {
            left: bounds.left,
            top: bounds.top,
            right: bounds.right,
            bottom: bounds.bottom,
          },
        });
      } catch {
        onTextSelectionRef.current?.(null);
      }
    };

    let selTimer: number | null = null;
    const handlePointerUp = () => {
      if (selTimer) window.clearTimeout(selTimer);
      selTimer = window.setTimeout(evaluateSelection, 24);
    };
    const handleSelectionChange = () => {
      if (selTimer) window.clearTimeout(selTimer);
      selTimer = window.setTimeout(evaluateSelection, 140);
    };

    document.addEventListener('pointerup', handlePointerUp);
    document.addEventListener('keyup', handlePointerUp);
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      if (selTimer) window.clearTimeout(selTimer);
      document.removeEventListener('pointerup', handlePointerUp);
      document.removeEventListener('keyup', handlePointerUp);
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, [compact]);

  const lastDoubleTapAtRef = useRef(0);
  const lastTouchEndAtRef = useRef(0);
  const singleTapTimerRef = useRef<number | null>(null);

  // Two-Stage GPU Finger Pinch-to-Zoom, Trackpad Ctrl+Wheel, and Double-Tap Smart Zoom
  // Enabled in BOTH full PDF Studio and compact Floating PDF Window whenever onZoomChange is wired
  const canZoom = Boolean(onZoomChange);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !canZoom) return;

    let pinchStartDist = 0;
    let pinchStartZoom = 1;
    let pinchAnchorDocX = 0;
    let pinchAnchorDocY = 0;
    let pinchClientX = 0;
    let pinchClientY = 0;
    let pendingTargetZoom = zoomRef.current;
    let isPinching = false;
    let wheelActive = false;
    let wheelAnchorDocX = 0;
    let wheelAnchorDocY = 0;
    let commitTimer: number | null = null;
    let wheelPendingZoom = zoomRef.current;

    let lastTapTime = 0;
    let lastTapX = 0;
    let lastTapY = 0;
    let touchStartX = 0;
    let touchStartY = 0;
    let touchMoved = false;

    const captureFocalAnchor = (
      clientX: number,
      clientY: number,
      anchorDocX?: number,
      anchorDocY?: number,
    ) => {
      const rect = el.getBoundingClientRect();
      const viewportX = Math.max(0, Math.min(el.clientWidth, clientX - rect.left));
      const viewportY = Math.max(0, Math.min(el.clientHeight, clientY - rect.top));
      const rowH = Math.max(1, estimatedRowHeightRef.current);
      const gap = pageGapRef.current;
      const rows = Math.max(1, rowCountRef.current);
      const docY = anchorDocY ?? el.scrollTop + viewportY;
      const docX = anchorDocX ?? el.scrollLeft + viewportX;
      const row = Math.max(0, Math.min(rows - 1, Math.floor(docY / rowH)));
      const rowOffsetRatio = (docY - row * rowH) / Math.max(1, rowH - gap);
      const contentRatioX = docX / Math.max(1, stageWidthRef.current);
      zoomAnchorRef.current = { viewportX, viewportY, contentRatioX, row, rowOffsetRatio };
    };

    // Single-rAF coalesced GPU translate3d + scale (transform-origin: 0 0)
    let rafTransformId: number | null = null;
    let queuedTransform: { tx: number; ty: number; ratio: number } | null = null;
    const applyVisualTransform = (ratio: number, tx: number, ty: number) => {
      queuedTransform = { tx, ty, ratio };
      if (rafTransformId !== null) return;
      rafTransformId = window.requestAnimationFrame(() => {
        rafTransformId = null;
        const next = queuedTransform;
        queuedTransform = null;
        const node = stageInnerRef.current;
        if (!node || !next) return;
        node.style.transformOrigin = '0 0';
        node.style.transform = `translate3d(${next.tx.toFixed(2)}px, ${next.ty.toFixed(2)}px, 0) scale(${next.ratio.toFixed(5)})`;
        node.style.willChange = 'transform';
      });
    };
    const clearVisualTransform = () => {
      queuedTransform = null;
      if (rafTransformId !== null) {
        window.cancelAnimationFrame(rafTransformId);
        rafTransformId = null;
      }
      const node = stageInnerRef.current;
      if (!node) return;
      node.style.transform = '';
      node.style.transformOrigin = '';
      node.style.willChange = '';
    };

    const commitZoom = (
      nextZoom: number,
      anchorClientX: number,
      anchorClientY: number,
      anchorDocX?: number,
      anchorDocY?: number,
    ) => {
      if (commitTimer !== null) {
        window.clearTimeout(commitTimer);
        commitTimer = null;
      }
      wheelActive = false;
      const roundedZoom = Number(Math.max(0.5, Math.min(4.0, nextZoom)).toFixed(3));
      const zoomChanged = Math.abs(roundedZoom - zoomRef.current) > 0.001;
      setIsZoomGesturing(false);
      if (!zoomChanged) {
        clearVisualTransform();
        return;
      }
      captureFocalAnchor(anchorClientX, anchorClientY, anchorDocX, anchorDocY);
      pendingTransformClearRef.current = true;
      onZoomChangeRef.current?.(roundedZoom);
    };

    const scheduleCommit = (
      nextZoom: number,
      anchorClientX: number,
      anchorClientY: number,
      anchorDocX?: number,
      anchorDocY?: number,
    ) => {
      if (commitTimer !== null) window.clearTimeout(commitTimer);
      commitTimer = window.setTimeout(() => {
        commitZoom(nextZoom, anchorClientX, anchorClientY, anchorDocX, anchorDocY);
      }, TILE_SETTLE_DEBOUNCE_MS);
    };

    const preventBrowserGesture = (e: Event) => {
      e.preventDefault();
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        if (commitTimer !== null) window.clearTimeout(commitTimer);
        if (singleTapTimerRef.current !== null) {
          window.clearTimeout(singleTapTimerRef.current);
          singleTapTimerRef.current = null;
        }
        isPinching = true;
        setIsZoomGesturing(true);
        const t0 = e.touches[0]!;
        const t1 = e.touches[1]!;
        pinchStartDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
        pinchStartZoom = zoomRef.current;
        pinchClientX = (t0.clientX + t1.clientX) / 2;
        pinchClientY = (t0.clientY + t1.clientY) / 2;
        const rect = el.getBoundingClientRect();
        pinchAnchorDocX = pinchClientX - rect.left + el.scrollLeft;
        pinchAnchorDocY = pinchClientY - rect.top + el.scrollTop;
        pendingTargetZoom = pinchStartZoom;
        return;
      }

      if (e.touches.length === 1) {
        const t = e.touches[0]!;
        touchStartX = t.clientX;
        touchStartY = t.clientY;
        touchMoved = false;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && isPinching) {
        e.preventDefault();
        const t0 = e.touches[0]!;
        const t1 = e.touches[1]!;
        pinchClientX = (t0.clientX + t1.clientX) / 2;
        pinchClientY = (t0.clientY + t1.clientY) / 2;
        const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
        const nextZoom = computePinchScale(pinchStartZoom, pinchStartDist, dist, 0.5, 4.0);
        pendingTargetZoom = nextZoom;
        const ratio = nextZoom / Math.max(0.1, zoomRef.current);
        const rect = el.getBoundingClientRect();
        const curDocX = pinchClientX - rect.left + el.scrollLeft;
        const curDocY = pinchClientY - rect.top + el.scrollTop;
        const tx = curDocX - pinchAnchorDocX * ratio;
        const ty = curDocY - pinchAnchorDocY * ratio;
        applyVisualTransform(ratio, tx, ty);
      } else if (e.touches.length === 1) {
        const t = e.touches[0]!;
        if (Math.hypot(t.clientX - touchStartX, t.clientY - touchStartY) > 10) {
          touchMoved = true;
        }
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (isPinching && e.touches.length < 2) {
        isPinching = false;
        commitZoom(
          pendingTargetZoom,
          pinchClientX,
          pinchClientY,
          pinchAnchorDocX,
          pinchAnchorDocY,
        );
        return;
      }

      // Double-tap smart zoom (Fit Width <-> 1.75x) anchored at tap point
      if (!touchMoved && e.changedTouches.length === 1 && toolRef.current === 'select') {
        const target = e.target as HTMLElement | null;
        if (
          target?.closest('button, a, input, textarea, [data-annotation-interactive="true"]')
        ) {
          return;
        }
        const selectedText = window.getSelection()?.toString().trim();
        if (selectedText) return;

        lastTouchEndAtRef.current = Date.now();
        const t = e.changedTouches[0]!;
        const now = Date.now();
        const dt = now - lastTapTime;
        const dist = Math.hypot(t.clientX - lastTapX, t.clientY - lastTapY);

        if (dt > 0 && dt < 270 && dist < 32) {
          if (singleTapTimerRef.current !== null) {
            window.clearTimeout(singleTapTimerRef.current);
            singleTapTimerRef.current = null;
          }
          lastTapTime = 0;
          lastDoubleTapAtRef.current = now;
          const nextZoom = zoomRef.current > 1.15 ? 1 : 1.75;
          captureFocalAnchor(t.clientX, t.clientY);
          onZoomChangeRef.current?.(nextZoom);
        } else {
          lastTapTime = now;
          lastTapX = t.clientX;
          lastTapY = t.clientY;
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      if (commitTimer !== null) window.clearTimeout(commitTimer);
      const rect = el.getBoundingClientRect();
      if (!wheelActive) {
        wheelActive = true;
        wheelPendingZoom = zoomRef.current;
        wheelAnchorDocX = e.clientX - rect.left + el.scrollLeft;
        wheelAnchorDocY = e.clientY - rect.top + el.scrollTop;
        setIsZoomGesturing(true);
      }
      const normalizedDeltaY = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      const clampedDelta = Math.max(-60, Math.min(60, normalizedDeltaY));
      wheelPendingZoom = Math.max(
        0.5,
        Math.min(4.0, Number((wheelPendingZoom * Math.exp(-clampedDelta * 0.008)).toFixed(3))),
      );
      const ratio = wheelPendingZoom / Math.max(0.1, zoomRef.current);
      const curDocX = e.clientX - rect.left + el.scrollLeft;
      const curDocY = e.clientY - rect.top + el.scrollTop;
      const tx = curDocX - wheelAnchorDocX * ratio;
      const ty = curDocY - wheelAnchorDocY * ratio;
      applyVisualTransform(ratio, tx, ty);
      scheduleCommit(wheelPendingZoom, e.clientX, e.clientY, wheelAnchorDocX, wheelAnchorDocY);
    };

    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('gesturestart', preventBrowserGesture, { passive: false });
    el.addEventListener('gesturechange', preventBrowserGesture, { passive: false });

    return () => {
      if (commitTimer !== null) window.clearTimeout(commitTimer);
      if (rafTransformId !== null) window.cancelAnimationFrame(rafTransformId);
      if (singleTapTimerRef.current !== null) window.clearTimeout(singleTapTimerRef.current);
      clearVisualTransform();
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('gesturestart', preventBrowserGesture);
      el.removeEventListener('gesturechange', preventBrowserGesture);
    };
  }, [canZoom]);

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (tool !== 'select') return;
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        'button, a, input, textarea, select, [data-annotation-interactive="true"]',
      )
    ) {
      return;
    }
    const sel = window.getSelection()?.toString().trim();
    if (sel) return;

    const now = Date.now();
    if (now - lastDoubleTapAtRef.current < 360) {
      return;
    }

    // If originating from a recent touch tap, wait briefly to allow double-tap smart zoom
    if (now - lastTouchEndAtRef.current < 300) {
      if (singleTapTimerRef.current !== null) {
        window.clearTimeout(singleTapTimerRef.current);
      }
      singleTapTimerRef.current = window.setTimeout(() => {
        singleTapTimerRef.current = null;
        if (Date.now() - lastDoubleTapAtRef.current >= 360) {
          onStageTapRef.current?.();
        }
      }, 240);
      return;
    }

    onStageTapRef.current?.();
  };

  const stageBg = getPdfStageBackground(readingMode);

  if (loadError) {
    return (
      <div className="flex h-full min-h-[320px] flex-col items-center justify-center gap-3 p-6 text-center">
        <AlertCircle className="h-8 w-8 text-rose-400" aria-hidden="true" />
        <p className="text-sm font-medium text-[var(--text-primary)]">Unable to open PDF</p>
        <p className="max-w-sm text-xs text-[var(--text-muted)]">{loadError}</p>
      </div>
    );
  }

  return (
    <div
      ref={scrollRef}
      data-testid="pdf-virtual-stage"
      data-reading-mode={readingMode}
      data-mounted-canvases={virtualItems.length}
      onScroll={handleScroll}
      onClick={handleStageClick}
      style={{
        backgroundColor: stageBg,
        transition: 'background-color 300ms ease',
        touchAction: canZoom ? 'pan-x pan-y' : undefined,
      }}
      className={cn(
        'relative w-full overflow-y-auto',
        stageWidth > containerWidth ? 'overflow-x-auto' : 'overflow-x-hidden',
        fillHeight
          ? 'h-full py-2.5'
          : compact
            ? 'h-[480px] py-3'
            : 'h-full py-4 sm:py-6',
      )}
    >
      {isLoadingDoc ? (
        <div className="flex h-full min-h-[300px] items-center justify-center gap-2.5 text-xs text-[var(--text-muted)]">
          <Loader2
            className="h-4 w-4 animate-spin text-[var(--accent-primary)]"
            aria-hidden="true"
          />
          <span>Opening document...</span>
        </div>
      ) : pdfDoc && numPages > 0 ? (
        <div
          ref={stageInnerRef}
          style={{
            height: `${virtualizer.getTotalSize()}px`,
            width: `${stageWidth}px`,
            minWidth: '100%',
            position: 'relative',
          }}
        >
          {virtualItems.map((vItem) => {
            const leftPage = singlePage
              ? Math.min(singlePage, numPages)
              : spreadActive
                ? vItem.index * 2 + 1
                : vItem.index + 1;
            const rightPage = spreadActive && leftPage + 1 <= numPages ? leftPage + 1 : null;

            return (
              <div
                key={singlePage ?? vItem.key}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  height: `${vItem.size}px`,
                  transform: `translateY(${vItem.start}px)`,
                }}
                className="flex flex-col items-center"
              >
                <div
                  className={cn('flex items-start justify-center', rightPage ? 'gap-4' : '')}
                >
                  <PdfPageSlot
                    pdfDoc={pdfDoc}
                    pageNumber={leftPage}
                    scale={pageScale}
                    baseScale={baseFitScale}
                    zoom={zoom}
                    rotation={rotation}
                    readingMode={readingMode}
                    tool={tool}
                    shapeType={shapeType}
                    penColor={penColor}
                    penThickness={penThickness}
                    highlightColor={highlightColor}
                    payload={getPageAnnotation(leftPage)}
                    pageMatches={matchesByPage.get(leftPage) ?? []}
                    activeSearchGlobalIndex={activeSearchGlobalIndex}
                    scrollContainerRef={scrollRef}
                    isZoomGesturing={isZoomGesturing}
                    tileRefreshSeq={tileRefreshSeq}
                    onCommitPayload={onCommitPageAnnotation}
                    onAddCommentPin={onAddCommentPin}
                    onSelectCommentPin={onSelectCommentPin}
                    onSnipRegion={onSnipRegion}
                  />
                  {rightPage ? (
                    <PdfPageSlot
                      pdfDoc={pdfDoc}
                      pageNumber={rightPage}
                      scale={pageScale}
                      baseScale={baseFitScale}
                      zoom={zoom}
                      rotation={rotation}
                      readingMode={readingMode}
                      tool={tool}
                      shapeType={shapeType}
                      penColor={penColor}
                      penThickness={penThickness}
                      highlightColor={highlightColor}
                      payload={getPageAnnotation(rightPage)}
                      pageMatches={matchesByPage.get(rightPage) ?? []}
                      activeSearchGlobalIndex={activeSearchGlobalIndex}
                      scrollContainerRef={scrollRef}
                      isZoomGesturing={isZoomGesturing}
                      tileRefreshSeq={tileRefreshSeq}
                      onCommitPayload={onCommitPageAnnotation}
                      onAddCommentPin={onAddCommentPin}
                      onSelectCommentPin={onSelectCommentPin}
                      onSnipRegion={onSnipRegion}
                    />
                  ) : null}
                </div>
                <span className="mt-1.5 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                  {rightPage
                    ? `Pages ${leftPage}–${rightPage} / ${numPages}`
                    : `Page ${leftPage} / ${numPages}`}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
