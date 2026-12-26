import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import {
  Camera,
  Check,
  FolderOpen,
  Pencil,
  Pin,
  Play,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { VideoScreenshotRecord } from '@/lib/dexie';
import { cn } from '@/lib/utils';

export interface CaptureToastState {
  recordId: string;
  timestampLabel: string;
  folderName: string;
}

export interface LectureFilmstripProps {
  screenshots: VideoScreenshotRecord[];
  captureToast: CaptureToastState | null;
  onDismissToast: () => void;
  onSeekTo: (seconds: number) => void;
  onUpdateCaption: (id: string, caption: string) => Promise<void>;
  onTogglePin: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onAskAiTutor: (shot: VideoScreenshotRecord) => void;
}

function FilmstripThumb({
  shot,
  onSeekTo,
  onUpdateCaption,
  onTogglePin,
  onDelete,
  onAskAiTutor,
}: {
  shot: VideoScreenshotRecord;
  onSeekTo: (seconds: number) => void;
  onUpdateCaption: (id: string, caption: string) => Promise<void>;
  onTogglePin: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onAskAiTutor: (shot: VideoScreenshotRecord) => void;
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

  const commitCaption = async () => {
    setEditing(false);
    await onUpdateCaption(shot.id, draft);
  };

  return (
    <article
      data-testid={`filmstrip-item-${shot.id}`}
      className={cn(
        'group flex w-[212px] shrink-0 flex-col overflow-hidden rounded-locus-sm border bg-[var(--bg-surface)] transition',
        shot.pinned
          ? 'border-[var(--accent-border)] shadow-[var(--glass-rim)]'
          : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
      )}
    >
      <div className="relative aspect-video w-full overflow-hidden bg-black">
        {objectUrl ? (
          <img
            src={objectUrl}
            alt={shot.caption || `Captured frame at ${shot.timestampLabel}`}
            className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.02]"
          />
        ) : null}
        <button
          type="button"
          onClick={() => onSeekTo(shot.timestampSeconds)}
          title={`Seek lecture to ${shot.timestampLabel}`}
          className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-locus-xs border border-white/20 bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white backdrop-blur-md transition hover:bg-[var(--accent-primary)]"
        >
          <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
          <span>{shot.timestampLabel}</span>
        </button>

        <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
          <button
            type="button"
            onClick={() => void onTogglePin(shot.id)}
            aria-label={shot.pinned ? 'Unpin key slide' : 'Pin key slide'}
            title={shot.pinned ? 'Pinned Key Slide' : 'Pin Key Slide'}
            className={cn(
              'flex h-6 w-6 items-center justify-center rounded-locus-xs border backdrop-blur-md transition',
              shot.pinned
                ? 'border-amber-400/50 bg-amber-500/30 text-amber-200'
                : 'border-white/15 bg-black/65 text-white/75 hover:text-white',
            )}
          >
            <Pin className="h-3 w-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => void onDelete(shot.id)}
            aria-label="Delete captured frame"
            title="Delete snapshot"
            className="flex h-6 w-6 items-center justify-center rounded-locus-xs border border-white/15 bg-black/65 text-white/75 backdrop-blur-md transition hover:border-rose-400/50 hover:bg-rose-500/30 hover:text-rose-200"
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-2 p-2">
        {editing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void commitCaption();
            }}
            className="flex items-center gap-1"
          >
            <input
              type="text"
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={() => void commitCaption()}
              placeholder="Add slide caption…"
              className="h-7 min-w-0 flex-1 rounded-locus-xs border border-[var(--accent-primary)] bg-[var(--bg-input)] px-1.5 text-[11px] text-[var(--text-primary)] focus:outline-none"
            />
          </form>
        ) : (
          <button
            type="button"
            onClick={() => {
              setDraft(shot.caption);
              setEditing(true);
            }}
            className="flex items-start justify-between gap-1 text-left"
          >
            <span className="line-clamp-2 text-[11px] leading-snug text-[var(--text-secondary)]">
              {shot.caption || 'Add caption…'}
            </span>
            <Pencil
              className="mt-0.5 h-3 w-3 shrink-0 text-[var(--text-muted)] opacity-60 group-hover:opacity-100"
              aria-hidden="true"
            />
          </button>
        )}

        <button
          type="button"
          data-testid={`filmstrip-ask-tutor-${shot.id}`}
          onClick={() => onAskAiTutor(shot)}
          className="inline-flex min-h-[28px] w-full items-center justify-center gap-1.5 rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 text-[11px] font-semibold text-[var(--accent-primary)] transition hover:brightness-110"
        >
          <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>Ask AI Tutor</span>
        </button>
      </div>
    </article>
  );
}

export function LectureFilmstrip({
  screenshots,
  captureToast,
  onDismissToast,
  onSeekTo,
  onUpdateCaption,
  onTogglePin,
  onDelete,
  onAskAiTutor,
}: LectureFilmstripProps) {
  const [toastCaption, setToastCaption] = useState('');
  const [captionSaved, setCaptionSaved] = useState(false);

  useEffect(() => {
    setToastCaption('');
    setCaptionSaved(false);
  }, [captureToast?.recordId]);

  const handleSaveToastCaption = async () => {
    if (!captureToast || !toastCaption.trim()) return;
    await onUpdateCaption(captureToast.recordId, toastCaption);
    setCaptionSaved(true);
    window.setTimeout(() => {
      onDismissToast();
    }, 900);
  };

  if (!captureToast && screenshots.length === 0) {
    return null;
  }

  return (
    <div className="mt-3 space-y-2.5">
      {/* Subtle Non-Blocking Capture Toast with Inline Quick Caption */}
      {captureToast ? (
        <div
          role="status"
          data-testid="screenshot-saved-toast"
          className="flex flex-col gap-2 rounded-locus-md border border-[var(--accent-border)] bg-[color-mix(in_srgb,var(--bg-elevated)_92%,transparent)] px-3.5 py-2.5 shadow-[var(--shadow-card)] backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex min-w-0 items-center gap-2 text-xs">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-locus-sm bg-[var(--accent-soft)] text-[var(--accent-primary)]">
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <p className="truncate font-medium text-[var(--text-primary)]">
              Saved snapshot{' '}
              <span className="font-mono font-semibold text-[var(--accent-primary)]">
                @ {captureToast.timestampLabel}
              </span>{' '}
              → Library / {captureToast.folderName}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSaveToastCaption();
              }}
              className="flex flex-1 items-center gap-1.5 sm:flex-initial"
            >
              <input
                type="text"
                data-testid="toast-quick-caption-input"
                value={toastCaption}
                onChange={(e) => setToastCaption(e.target.value)}
                placeholder="Quick caption…"
                aria-label="Quick caption for captured frame"
                className="h-7 w-full min-w-[140px] rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none sm:w-44"
              />
              <button
                type="submit"
                disabled={!toastCaption.trim()}
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 text-[11px] font-semibold text-[var(--accent-primary)] transition hover:brightness-110 disabled:opacity-45"
              >
                {captionSaved ? (
                  <Check className="h-3 w-3" aria-hidden="true" />
                ) : null}
                <span>{captionSaved ? 'Saved' : 'Save'}</span>
              </button>
            </form>

            <button
              type="button"
              onClick={onDismissToast}
              aria-label="Dismiss snapshot notification"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-locus-sm text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Live Filmstrip Strip for this Lecture */}
      {screenshots.length > 0 ? (
        <section
          aria-label="Captured lecture frames"
          data-testid="lecture-filmstrip"
          className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 p-3 backdrop-blur-xl"
        >
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Camera
                className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                aria-hidden="true"
              />
              <h3 className="font-mono text-[11px] font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
                Captured Slides ({screenshots.length})
              </h3>
            </div>
            <Link
              to="/library"
              search={{}}
              className="inline-flex items-center gap-1 rounded-locus-sm px-2 py-1 text-[11px] font-medium text-[var(--accent-primary)] transition hover:bg-[var(--accent-soft)]"
            >
              <FolderOpen className="h-3 w-3" aria-hidden="true" />
              <span>View in Library</span>
            </Link>
          </div>

          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {screenshots.map((shot) => (
              <FilmstripThumb
                key={shot.id}
                shot={shot}
                onSeekTo={onSeekTo}
                onUpdateCaption={onUpdateCaption}
                onTogglePin={onTogglePin}
                onDelete={onDelete}
                onAskAiTutor={onAskAiTutor}
              />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
