import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from '@tanstack/react-router';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  Pencil,
  Pin,
  Play,
  Printer,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { FlowButton } from '@/components/ui/FlowButton';
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';
import { GlassCard } from '@/components/ui/GlassCard';
import { pushSmartToast } from '@/components/ui/SmartToast';
import { useStudySidePanelBridge } from '@/features/study-mode/StudySidePanelContext';
import { blobToDataUrl } from '@/features/video-screenshots/captureEngine';
import {
  buildVisualRevisionPrintHtml,
  type RevisionSheetNoteItem,
} from '@/features/video-screenshots/screenshotUtils';
import type { VideoScreenshotRecord } from '@/lib/dexie';
import { cn } from '@/lib/utils';
import { useVideoScreenshotsStore } from '@/stores/useVideoScreenshotsStore';

export interface VideoFolderGalleryProps {
  folderName: string;
  batchName: string;
  screenshots: VideoScreenshotRecord[];
  relatedNotes?: RevisionSheetNoteItem[];
}

function SlideImageCard({
  shot,
  onOpenLightbox,
  onJumpToTimestamp,
  onAskAiTutor,
  onUpdateCaption,
  onTogglePin,
  onDelete,
  onDownload,
}: {
  shot: VideoScreenshotRecord;
  onOpenLightbox: (shot: VideoScreenshotRecord) => void;
  onJumpToTimestamp: (shot: VideoScreenshotRecord) => void;
  onAskAiTutor: (shot: VideoScreenshotRecord) => void;
  onUpdateCaption: (id: string, caption: string) => Promise<void>;
  onTogglePin: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onDownload: (shot: VideoScreenshotRecord) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(shot.caption);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(shot.imageBlob);
    setObjectUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [shot.imageBlob]);

  const commit = async () => {
    setEditing(false);
    await onUpdateCaption(shot.id, draft);
  };

  return (
    <GlassCard
      padding="none"
      data-testid={`library-slide-card-${shot.id}`}
      className={cn(
        'group flex flex-col overflow-hidden transition',
        shot.pinned
          ? 'border-[var(--accent-border)] shadow-[var(--glass-rim)]'
          : 'hover:border-[var(--border-strong)]',
      )}
    >
      <div className="relative aspect-video w-full overflow-hidden bg-black">
        <button
          type="button"
          onClick={() => onOpenLightbox(shot)}
          aria-label={`Zoom slide at ${shot.timestampLabel}`}
          className="block h-full w-full cursor-zoom-in"
        >
          {objectUrl ? (
            <img
              src={objectUrl}
              alt={shot.caption || `Lecture slide at ${shot.timestampLabel}`}
              className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
            />
          ) : null}
        </button>

        {/* Clickable Timestamp Jump-Back Badge */}
        <button
          type="button"
          data-testid={`slide-jump-timestamp-${shot.id}`}
          onClick={() => onJumpToTimestamp(shot)}
          title={`Jump back to ${shot.timestampLabel} in Batchify Player`}
          className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-locus-sm border border-white/25 bg-black/80 px-2 py-1 font-mono text-[11px] font-semibold text-white backdrop-blur-md transition hover:bg-[var(--accent-primary)]"
        >
          <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
          <span>{shot.timestampLabel}</span>
        </button>

        {/* Top-Right Quick Actions */}
        <div className="absolute top-2 right-2 flex items-center gap-1">
          <button
            type="button"
            onClick={() => onOpenLightbox(shot)}
            aria-label="Open Lightbox Zoom"
            title="Zoom"
            className="flex h-7 w-7 items-center justify-center rounded-locus-sm border border-white/20 bg-black/70 text-white/85 backdrop-blur-md transition hover:bg-black hover:text-white"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => void onTogglePin(shot.id)}
            aria-label={shot.pinned ? 'Unpin key slide' : 'Pin key slide'}
            title={shot.pinned ? 'Pinned Key Slide' : 'Pin Key Slide'}
            className={cn(
              'flex h-7 w-7 items-center justify-center rounded-locus-sm border backdrop-blur-md transition',
              shot.pinned
                ? 'border-amber-400/55 bg-amber-500/35 text-amber-200'
                : 'border-white/20 bg-black/70 text-white/80 hover:text-white',
            )}
          >
            <Pin className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-2.5 p-3">
        {editing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void commit();
            }}
          >
            <input
              type="text"
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={() => void commit()}
              placeholder="Write a concise slide caption…"
              className="h-8 w-full rounded-locus-sm border border-[var(--accent-primary)] bg-[var(--bg-input)] px-2 text-xs text-[var(--text-primary)] focus:outline-none"
            />
          </form>
        ) : (
          <button
            type="button"
            onClick={() => {
              setDraft(shot.caption);
              setEditing(true);
            }}
            className="flex items-start justify-between gap-2 text-left"
          >
            <p className="line-clamp-2 text-xs leading-relaxed text-[var(--text-primary)]">
              {shot.caption || (
                <span className="text-[var(--text-muted)]">
                  Click to add caption…
                </span>
              )}
            </p>
            <Pencil
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] opacity-65 group-hover:opacity-100"
              aria-hidden="true"
            />
          </button>
        )}

        <div className="flex items-center justify-between gap-1.5 border-t border-[var(--border-subtle)] pt-2">
          <button
            type="button"
            data-testid={`library-ask-tutor-${shot.id}`}
            onClick={() => onAskAiTutor(shot)}
            className="inline-flex min-h-[30px] items-center gap-1.5 rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 text-[11px] font-semibold text-[var(--accent-primary)] transition hover:brightness-110"
          >
            <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>Ask AI Tutor</span>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onDownload(shot)}
              aria-label="Download slide"
              title="Download slide"
              className="inline-flex h-7 w-7 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] text-[var(--text-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => void onDelete(shot.id)}
              aria-label="Delete slide"
              title="Delete slide"
              className="inline-flex h-7 w-7 items-center justify-center rounded-locus-sm border border-transparent text-[var(--text-muted)] transition hover:border-rose-400/40 hover:bg-rose-500/15 hover:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </GlassCard>
  );
}

function SlideLightboxModal({
  shots,
  activeIndex,
  onChangeIndex,
  onClose,
  onJumpToTimestamp,
  onAskAiTutor,
  onDownload,
}: {
  shots: VideoScreenshotRecord[];
  activeIndex: number;
  onChangeIndex: (next: number) => void;
  onClose: () => void;
  onJumpToTimestamp: (shot: VideoScreenshotRecord) => void;
  onAskAiTutor: (shot: VideoScreenshotRecord) => void;
  onDownload: (shot: VideoScreenshotRecord) => void;
}) {
  const shot = shots[activeIndex];
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!shot) {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(shot.imageBlob);
    setObjectUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [shot]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && shots.length > 1) {
        onChangeIndex((activeIndex + 1) % shots.length);
      }
      if (e.key === 'ArrowLeft' && shots.length > 1) {
        onChangeIndex((activeIndex - 1 + shots.length) % shots.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIndex, shots.length, onChangeIndex, onClose]);

  if (!shot || !objectUrl || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Lecture slide at ${shot.timestampLabel}`}
      data-testid="slide-lightbox-modal"
      className="fixed inset-0 z-[95] flex flex-col items-center justify-center bg-black/90 p-4 backdrop-blur-xl"
    >
      <div className="mb-3 flex w-full max-w-5xl items-center justify-between gap-3 text-white">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => onJumpToTimestamp(shot)}
            className="inline-flex items-center gap-1.5 rounded-locus-sm border border-white/20 bg-white/10 px-2.5 py-1 font-mono text-xs font-semibold text-white transition hover:bg-[var(--accent-primary)]"
          >
            <Play className="h-3 w-3 fill-current" aria-hidden="true" />
            <span>Jump to {shot.timestampLabel}</span>
          </button>
          <span className="truncate text-xs text-white/75">
            {shot.caption || shot.videoTitle}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onAskAiTutor(shot);
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 text-xs font-semibold text-white"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ask AI Tutor</span>
          </button>
          <button
            type="button"
            onClick={() => onDownload(shot)}
            aria-label="Download image"
            className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm border border-white/20 bg-white/10 text-white hover:bg-white/20"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close lightbox"
            className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm border border-white/20 bg-white/10 text-white hover:bg-white/20"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="relative flex w-full max-w-5xl items-center justify-center">
        {shots.length > 1 ? (
          <button
            type="button"
            onClick={() =>
              onChangeIndex((activeIndex - 1 + shots.length) % shots.length)
            }
            aria-label="Previous slide"
            className="absolute left-2 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/70 text-white transition hover:bg-black"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
        ) : null}

        <img
          src={objectUrl}
          alt={shot.caption || `Lecture slide at ${shot.timestampLabel}`}
          className="max-h-[78dvh] max-w-full rounded-locus-md border border-white/15 object-contain shadow-2xl"
        />

        {shots.length > 1 ? (
          <button
            type="button"
            onClick={() => onChangeIndex((activeIndex + 1) % shots.length)}
            aria-label="Next slide"
            className="absolute right-2 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/70 text-white transition hover:bg-black"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className="mt-3 font-mono text-[11px] text-white/60">
        Slide {activeIndex + 1} of {shots.length}
      </div>
    </div>,
    document.body,
  );
}

export function VideoFolderGallery({
  folderName,
  batchName,
  screenshots,
  relatedNotes = [],
}: VideoFolderGalleryProps) {
  const navigate = useNavigate();
  const { isEmbeddedInStudyPanel, openBatchInPanel } = useStudySidePanelBridge();
  const updateCaption = useVideoScreenshotsStore((s) => s.updateCaption);
  const togglePin = useVideoScreenshotsStore((s) => s.togglePin);
  const deleteScreenshot = useVideoScreenshotsStore((s) => s.deleteScreenshot);
  const queueFrameForAiTutor = useVideoScreenshotsStore(
    (s) => s.queueFrameForAiTutor,
  );

  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [exportingPrint, setExportingPrint] = useState(false);
  const { requestDelete, dialogProps } = useDeleteConfirmation();

  const sortedSlides = useMemo(() => {
    return [...screenshots].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (a.timestampSeconds !== b.timestampSeconds) {
        return a.timestampSeconds - b.timestampSeconds;
      }
      return a.createdAt - b.createdAt;
    });
  }, [screenshots]);

  const handleJumpToTimestamp = (shot: VideoScreenshotRecord) => {
    if (isEmbeddedInStudyPanel) {
      openBatchInPanel({
        batchId: shot.batchId,
        videoId: shot.videoId,
        timestampSec: shot.timestampSeconds,
      });
      return;
    }
    void navigate({
      to: '/batches/$batchId',
      params: { batchId: shot.batchId },
      search: { v: shot.videoId, t: shot.timestampSeconds },
    });
  };

  const handleAskAiTutor = (shot: VideoScreenshotRecord) => {
    queueFrameForAiTutor({
      id: `frame-${shot.id}-${Date.now()}`,
      videoId: shot.videoId,
      batchId: shot.batchId,
      timestampSeconds: shot.timestampSeconds,
      timestampLabel: shot.timestampLabel,
      caption: shot.caption,
      blob: shot.imageBlob,
      promptHint: shot.caption
        ? `Explain "${shot.caption}" shown in this lecture frame at ${shot.timestampLabel}.`
        : `Explain the formula, diagram, or concept shown in this lecture frame at ${shot.timestampLabel}.`,
    });
    if (isEmbeddedInStudyPanel) {
      openBatchInPanel({
        batchId: shot.batchId,
        videoId: shot.videoId,
        timestampSec: shot.timestampSeconds,
      });
      return;
    }
    void navigate({
      to: '/batches/$batchId',
      params: { batchId: shot.batchId },
      search: { v: shot.videoId, t: shot.timestampSeconds },
    });
  };

  const handleDownloadSlide = (shot: VideoScreenshotRecord) => {
    const url = URL.createObjectURL(shot.imageBlob);
    const a = document.createElement('a');
    a.href = url;
    const ext = shot.imageBlob.type.includes('png') ? 'png' : 'webp';
    const slug = shot.folderName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 32);
    a.download = `${slug}-${shot.timestampLabel.replace(/:/g, '-')}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // 1-Click Print / PDF Visual Revision Sheet via hidden iframe (never window.open)
  const handleExportRevisionSheet = async () => {
    if (sortedSlides.length === 0) return;
    setExportingPrint(true);
    try {
      const slideItems = await Promise.all(
        sortedSlides.map(async (s) => ({
          timestampLabel: s.timestampLabel,
          caption: s.caption,
          pinned: s.pinned,
          dataUrl: await blobToDataUrl(s.imageBlob),
        })),
      );

      const html = buildVisualRevisionPrintHtml({
        folderName,
        batchName,
        slides: slideItems,
        notes: relatedNotes,
      });

      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);

      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc || !iframe.contentWindow) {
        iframe.remove();
        throw new Error('Print engine unavailable.');
      }

      doc.open();
      doc.write(html);
      doc.close();

      window.setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } finally {
          window.setTimeout(() => iframe.remove(), 2500);
        }
      }, 250);

      pushSmartToast('Opened Visual Revision Sheet print / Save as PDF view.', 'success');
    } catch (err) {
      pushSmartToast(
        err instanceof Error ? err.message : 'Failed to build revision sheet.',
        'info',
      );
    } finally {
      setExportingPrint(false);
    }
  };

  if (sortedSlides.length === 0) return null;

  return (
    <section
      aria-label="Captured lecture frames gallery"
      data-testid="video-folder-gallery"
      className="mt-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <Camera
            className="h-4 w-4 text-[var(--accent-primary)]"
            aria-hidden="true"
          />
          <h2 className="font-mono text-[11px] font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
            Lecture Slides ({sortedSlides.length})
          </h2>
        </div>

        <FlowButton
          variant="secondary"
          size="sm"
          data-testid="export-visual-revision-sheet-btn"
          disabled={exportingPrint}
          onClick={() => void handleExportRevisionSheet()}
          leadingIcon={<Printer className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          {exportingPrint
            ? 'Preparing Sheet…'
            : 'Export Visual Revision Sheet (PDF)'}
        </FlowButton>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {sortedSlides.map((shot, idx) => (
          <SlideImageCard
            key={shot.id}
            shot={shot}
            onOpenLightbox={() => setLightboxIdx(idx)}
            onJumpToTimestamp={handleJumpToTimestamp}
            onAskAiTutor={handleAskAiTutor}
            onUpdateCaption={updateCaption}
            onTogglePin={togglePin}
            onDelete={async (screenshotId) =>
              requestDelete({
                title: 'Delete captured slide?',
                description: `Remove "${shot.caption || `slide at ${shot.timestampLabel}`}" permanently?`,
                confirmLabel: 'Delete Slide',
                onConfirm: () => deleteScreenshot(screenshotId),
              })
            }
            onDownload={handleDownloadSlide}
          />
        ))}
      </div>

      {lightboxIdx !== null ? (
        <SlideLightboxModal
          shots={sortedSlides}
          activeIndex={lightboxIdx}
          onChangeIndex={setLightboxIdx}
          onClose={() => setLightboxIdx(null)}
          onJumpToTimestamp={handleJumpToTimestamp}
          onAskAiTutor={handleAskAiTutor}
          onDownload={handleDownloadSlide}
        />
      ) : null}
      <ConfirmDeleteDialog {...dialogProps} />
    </section>
  );
}
