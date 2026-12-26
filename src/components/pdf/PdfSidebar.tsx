import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Bookmark, FileText, Highlighter, LayoutGrid, ListTree, Star, X } from 'lucide-react';
import type { PdfOutlineEntry } from '@/components/pdf/VirtualPdfCanvas';
import type { PageAnnotationPayload } from '@/lib/pdfUtils';
import { cn } from '@/lib/utils';

export type PdfSidebarTab = 'thumbnails' | 'outline' | 'bookmarks';

export interface PdfSidebarProps {
  pdfDoc: PDFDocumentProxy | null;
  numPages: number;
  currentPage: number;
  outline: PdfOutlineEntry[];
  bookmarks: number[];
  getPageAnnotation: (pageNumber: number) => PageAnnotationPayload;
  onJumpToPage: (pageNumber: number) => void;
  onToggleBookmark: (pageNumber: number) => void;
  onClose?: () => void;
}

function LazyPageThumbnail({
  pdfDoc,
  pageNumber,
  active,
  bookmarked,
  hasAnnotations,
  onSelect,
}: {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  active: boolean;
  bookmarked: boolean;
  hasAnnotations: boolean;
  onSelect: () => void;
}) {
  const cardRef = useRef<HTMLButtonElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [inView, setInView] = useState(false);
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    const el = cardRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin: '240px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!inView || drawn) return;
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    async function drawThumb() {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const baseVp = page.getViewport({ scale: 1 });
        const targetWidth = 112;
        const scale = targetWidth / Math.max(1, baseVp.width);
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return;

        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        renderTask = page.render({
          canvasContext: ctx,
          viewport,
        }) as unknown as { cancel: () => void; promise: Promise<void> };
        await renderTask.promise;
        if (!cancelled) setDrawn(true);
      } catch {
        // Ignore cancelled thumbnail renders
      }
    }

    void drawThumb();
    return () => {
      cancelled = true;
      try {
        renderTask?.cancel();
      } catch {
        // Ignore cancellation
      }
    };
  }, [inView, drawn, pdfDoc, pageNumber]);

  return (
    <button
      ref={cardRef}
      type="button"
      data-testid={`pdf-thumb-${pageNumber}`}
      onClick={onSelect}
      className={cn(
        'group relative flex flex-col items-center gap-1.5 rounded-locus-sm border p-1.5 transition',
        active
          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]',
      )}
    >
      <div className="relative flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded-locus-sm bg-white shadow-xs">
        <canvas
          ref={canvasRef}
          className="h-full w-full object-contain"
        />
        {bookmarked ? (
          <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow">
            <Star className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
          </span>
        ) : null}
        {hasAnnotations ? (
          <span className="absolute bottom-1 right-1 h-2 w-2 rounded-full bg-[var(--accent-primary)] ring-2 ring-white" />
        ) : null}
      </div>
      <span
        className={cn(
          'font-mono text-[10px] tabular-nums',
          active
            ? 'font-semibold text-[var(--accent-primary)]'
            : 'text-[var(--text-muted)]',
        )}
      >
        {pageNumber}
      </span>
    </button>
  );
}

export function PdfSidebar({
  pdfDoc,
  numPages,
  currentPage,
  outline,
  bookmarks,
  getPageAnnotation,
  onJumpToPage,
  onToggleBookmark,
  onClose,
}: PdfSidebarProps) {
  const [tab, setTab] = useState<PdfSidebarTab>('thumbnails');

  const isCurrentBookmarked = bookmarks.includes(currentPage);

  // Collect highlight & comment entries across pages
  const annotationEntries: Array<{
    pageNumber: number;
    kind: 'highlight' | 'comment' | 'note';
    preview: string;
    color?: string;
  }> = [];

  for (let p = 1; p <= numPages; p += 1) {
    const payload = getPageAnnotation(p);
    for (const th of payload.textHighlights ?? []) {
      annotationEntries.push({
        pageNumber: p,
        kind: 'highlight',
        preview: th.text?.trim() || `Highlighted passage on page ${p}`,
        color: th.color,
      });
    }
    for (const c of payload.comments) {
      annotationEntries.push({
        pageNumber: p,
        kind: 'comment',
        preview: c.text,
      });
    }
    for (const tn of payload.textNotes ?? []) {
      annotationEntries.push({
        pageNumber: p,
        kind: 'note',
        preview: tn.text,
        color: tn.color,
      });
    }
  }

  return (
    <div
      data-testid="pdf-left-sidebar"
      className="flex h-full w-full flex-col bg-[var(--bg-elevated)]"
    >
      {/* 3-Tab Header */}
      <div className="flex items-center justify-between gap-1 border-b border-[var(--border-subtle)] px-2 py-2">
        <div
          role="tablist"
          aria-label="Sidebar sections"
          className="grid flex-1 grid-cols-3 gap-0.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-0.5"
        >
          {(
            [
              { id: 'thumbnails' as const, label: 'Pages', icon: LayoutGrid },
              { id: 'outline' as const, label: 'Outline', icon: ListTree },
              { id: 'bookmarks' as const, label: 'Marks', icon: Bookmark },
            ]
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`pdf-sidebar-tab-${item.id}`}
                onClick={() => setTab(item.id)}
                className={cn(
                  'inline-flex h-7 items-center justify-center gap-1 rounded-locus-sm px-1 text-[10.5px] font-medium whitespace-nowrap transition',
                  active
                    ? 'bg-[var(--bg-pill-active)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                )}
              >
                <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-locus-sm text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-2.5">
        {tab === 'thumbnails' ? (
          pdfDoc && numPages > 0 ? (
            <div className="grid grid-cols-2 gap-2">
              {Array.from({ length: numPages }, (_, idx) => idx + 1).map((p) => {
                const ann = getPageAnnotation(p);
                const hasAnn =
                  ann.strokes.length > 0 ||
                  ann.highlights.length > 0 ||
                  ann.comments.length > 0 ||
                  (ann.shapes?.length ?? 0) > 0 ||
                  (ann.textNotes?.length ?? 0) > 0 ||
                  (ann.textHighlights?.length ?? 0) > 0;
                return (
                  <LazyPageThumbnail
                    key={p}
                    pdfDoc={pdfDoc}
                    pageNumber={p}
                    active={p === currentPage}
                    bookmarked={bookmarks.includes(p)}
                    hasAnnotations={hasAnn}
                    onSelect={() => onJumpToPage(p)}
                  />
                );
              })}
            </div>
          ) : (
            <p className="py-8 text-center text-xs text-[var(--text-muted)]">
              Loading pages...
            </p>
          )
        ) : tab === 'outline' ? (
          outline.length > 0 ? (
            <div className="space-y-1">
              {outline.map((entry, idx) => (
                <button
                  key={`${entry.title}-${idx}`}
                  type="button"
                  onClick={() => onJumpToPage(entry.pageNumber)}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-locus-sm px-2.5 py-2 text-left text-xs transition',
                    entry.pageNumber === currentPage
                      ? 'bg-[var(--accent-soft)] font-medium text-[var(--accent-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
                  )}
                >
                  <span className="truncate">{entry.title}</span>
                  <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                    {entry.pageNumber}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <ListTree
                className="h-6 w-6 text-[var(--text-muted)] opacity-50"
                aria-hidden="true"
              />
              <p className="mt-2 text-xs font-medium text-[var(--text-secondary)]">
                No outline found in this PDF
              </p>
              <p className="mt-1 max-w-[190px] text-[11px] text-[var(--text-muted)]">
                Switch to Pages to browse thumbnails or bookmark key sections.
              </p>
            </div>
          )
        ) : (
          <div className="space-y-4">
            <button
              type="button"
              data-testid="pdf-bookmark-page-btn"
              onClick={() => onToggleBookmark(currentPage)}
              className={cn(
                'flex w-full items-center justify-center gap-1.5 rounded-locus-sm border px-3 py-2 text-xs font-semibold transition',
                isCurrentBookmarked
                  ? 'border-amber-400/50 bg-amber-500/15 text-amber-400'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-border)]',
              )}
            >
              <Star
                className={cn('h-3.5 w-3.5', isCurrentBookmarked && 'fill-current')}
                aria-hidden="true"
              />
              <span>
                {isCurrentBookmarked
                  ? `Bookmarked Page ${currentPage}`
                  : `Bookmark Page ${currentPage}`}
              </span>
            </button>

            <div>
              <p className="mb-1.5 font-mono text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                Bookmarks ({bookmarks.length})
              </p>
              {bookmarks.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {bookmarks.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => onJumpToPage(p)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-locus-sm border px-2 py-1 font-mono text-[11px] tabular-nums transition',
                        p === currentPage
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                      <span>p.{p}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-[var(--text-muted)]">
                  Star any page to save quick study bookmarks.
                </p>
              )}
            </div>

            <div>
              <p className="mb-1.5 font-mono text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                Highlights &amp; Notes ({annotationEntries.length})
              </p>
              {annotationEntries.length > 0 ? (
                <div className="space-y-1.5">
                  {annotationEntries.map((item, idx) => (
                    <button
                      key={`${item.pageNumber}-${item.kind}-${idx}`}
                      type="button"
                      onClick={() => onJumpToPage(item.pageNumber)}
                      className="flex w-full items-start gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-left transition hover:border-[var(--accent-border)]"
                    >
                      {item.kind === 'highlight' ? (
                        <Highlighter
                          className="mt-0.5 h-3.5 w-3.5 shrink-0"
                          style={{ color: item.color ?? '#FACC15' }}
                          aria-hidden="true"
                        />
                      ) : (
                        <FileText
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]"
                          aria-hidden="true"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-xs text-[var(--text-primary)]">
                          {item.preview}
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                          Page {item.pageNumber}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-[var(--text-muted)]">
                  Select text to highlight or add page notes.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
