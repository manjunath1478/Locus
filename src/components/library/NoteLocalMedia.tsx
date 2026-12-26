import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  Eraser,
  Highlighter,
  Maximize2,
  Mic,
  Pause,
  PenTool,
  Play,
  Redo2,
  RotateCcw,
  Square,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { FlowButton } from '@/components/ui/FlowButton';
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';
import {
  deleteNoteMedia,
  getNoteMedia,
  saveNoteMedia,
  type NoteMediaRecord,
} from '@/lib/dexie';
import { makeNoteBlockId } from '@/lib/noteStudioUtils';
import { cn } from '@/lib/utils';

export async function compressImageFileToWebP(
  fileOrBlob: Blob,
  maxDim = 1200,
): Promise<{ blob: Blob; mimeType: string }> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return { blob: fileOrBlob, mimeType: fileOrBlob.type || 'image/webp' };
  }

  const objectUrl = URL.createObjectURL(fileOrBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = objectUrl;
    });

    const scale = Math.min(
      1,
      maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1),
    );
    const width = Math.max(1, Math.round((img.naturalWidth || 800) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 600) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { blob: fileOrBlob, mimeType: fileOrBlob.type || 'image/webp' };
    }
    ctx.drawImage(img, 0, 0, width, height);

    const webpBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', 0.84),
    );
    if (webpBlob && webpBlob.size > 0) {
      return { blob: webpBlob, mimeType: 'image/webp' };
    }
    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png'),
    );
    return {
      blob: pngBlob ?? fileOrBlob,
      mimeType: pngBlob ? 'image/png' : fileOrBlob.type || 'image/png',
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function saveCompressedNoteImage(
  noteId: string,
  fileOrBlob: Blob,
  kind: 'image' | 'sketch',
  caption = '',
): Promise<NoteMediaRecord> {
  const { blob, mimeType } = await compressImageFileToWebP(fileOrBlob, 1200);
  const record: NoteMediaRecord = {
    id: makeNoteBlockId(kind === 'sketch' ? 'skt' : 'img'),
    noteId,
    kind,
    blob,
    mimeType,
    sizeBytes: blob.size,
    caption,
    createdAt: Date.now(),
  };
  await saveNoteMedia(record);
  return record;
}

export function formatAudioDuration(sec: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function NoteInlineImageBlock({
  mediaId,
  kind,
  caption,
  onChangeCaption,
  onRemove,
  readOnly = false,
}: {
  mediaId: string;
  kind: 'image' | 'sketch';
  caption: string;
  onChangeCaption?: (next: string) => void;
  onRemove?: () => void;
  readOnly?: boolean;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [zoomOpen, setZoomOpen] = useState(false);
  const { requestDelete, dialogProps } = useDeleteConfirmation();

  useEffect(() => {
    let active = true;
    let objUrl: string | null = null;
    void getNoteMedia(mediaId).then((rec) => {
      if (!active || !rec?.blob) return;
      objUrl = URL.createObjectURL(rec.blob);
      setUrl(objUrl);
    });
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [mediaId]);

  return (
    <figure className="group relative my-2 overflow-hidden rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80">
      <div className="relative flex min-h-[120px] items-center justify-center bg-black/[0.03] [[data-mode=extra-dark]_&]:bg-white/[0.02]">
        {url ? (
          <img
            src={url}
            alt={caption || (kind === 'sketch' ? 'Handwritten sketch' : 'Note image')}
            onClick={() => setZoomOpen(true)}
            className="max-h-[360px] w-full cursor-zoom-in object-contain p-2"
          />
        ) : (
          <div className="py-10 text-xs text-[var(--text-muted)]">
            Stored locally on this device
          </div>
        )}

        <div className="absolute top-2 right-2 flex items-center gap-1 opacity-90 transition [@media(hover:hover)]:opacity-0 group-hover:!opacity-100 group-focus-within:!opacity-100">
          {url ? (
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              aria-label="Zoom image"
              className="locus-overlay-safe inline-flex h-8 w-8 items-center justify-center rounded-locus-sm text-[var(--text-primary)]"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
          {!readOnly && onRemove ? (
            <button
              type="button"
              onClick={() =>
                requestDelete({
                  title: kind === 'sketch' ? 'Remove sketch?' : 'Remove image?',
                  description: 'Remove this attachment from the note?',
                  confirmLabel: 'Remove',
                  onConfirm: () => {
                    void deleteNoteMedia(mediaId).catch(() => undefined);
                    onRemove();
                  },
                })
              }
              aria-label="Remove image"
              className="locus-overlay-safe inline-flex h-8 w-8 items-center justify-center rounded-locus-sm text-rose-500"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {readOnly ? (
        caption ? (
          <figcaption className="border-t border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-muted)]">
            {caption}
          </figcaption>
        ) : null
      ) : (
        <input
          type="text"
          value={caption}
          onChange={(e) => onChangeCaption?.(e.target.value)}
          placeholder={kind === 'sketch' ? 'Add sketch label...' : 'Add caption...'}
          className="w-full border-t border-[var(--border-subtle)] bg-transparent px-3 py-1.5 text-xs text-[var(--text-secondary)] placeholder:text-[var(--text-muted)] focus:outline-none"
        />
      )}

      {zoomOpen && url && typeof document !== 'undefined'
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              onClick={() => setZoomOpen(false)}
              className="fixed inset-0 z-[95] flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
            >
              <button
                type="button"
                onClick={() => setZoomOpen(false)}
                aria-label="Close zoom preview"
                className="fixed top-4 right-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
              <img
                src={url}
                alt={caption || 'Zoomed note attachment'}
                onClick={(e) => e.stopPropagation()}
                className="max-h-[88dvh] max-w-[94vw] rounded-locus-md object-contain shadow-2xl"
              />
            </div>,
            document.body,
          )
        : null}
      <ConfirmDeleteDialog {...dialogProps} />
    </figure>
  );
}

export function NoteInlineAudioBlock({
  mediaId,
  durationSec,
  title,
  onChangeTitle,
  onRemove,
  readOnly = false,
}: {
  mediaId: string;
  durationSec: number;
  title: string;
  onChangeTitle?: (next: string) => void;
  onRemove?: () => void;
  readOnly?: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(durationSec);
  const { requestDelete, dialogProps } = useDeleteConfirmation();

  useEffect(() => {
    let active = true;
    let objUrl: string | null = null;
    void getNoteMedia(mediaId).then((rec) => {
      if (!active || !rec?.blob) return;
      objUrl = URL.createObjectURL(rec.blob);
      setUrl(objUrl);
      if (rec.durationSec && rec.durationSec > 0) {
        setTotalDuration(rec.durationSec);
      }
    });
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [mediaId]);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el || !url) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      try {
        await el.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  };

  return (
    <div className="my-2 flex items-center gap-3 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-3.5 py-2.5">
      {url ? (
        <audio
          ref={audioRef}
          src={url}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => {
            if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
              setTotalDuration(e.currentTarget.duration);
            }
          }}
          onEnded={() => {
            setIsPlaying(false);
            setCurrentTime(0);
          }}
        />
      ) : null}

      <button
        type="button"
        disabled={!url}
        onClick={() => void togglePlay()}
        aria-label={isPlaying ? 'Pause voice memo' : 'Play voice memo'}
        className="locus-accent-btn inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full disabled:opacity-50"
      >
        {isPlaying ? (
          <Pause className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Play className="h-4 w-4 translate-x-0.5" aria-hidden="true" />
        )}
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          {readOnly ? (
            <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
              {title || 'Voice Memo'}
            </span>
          ) : (
            <input
              type="text"
              value={title}
              onChange={(e) => onChangeTitle?.(e.target.value)}
              placeholder="Voice Memo"
              className="min-w-0 flex-1 bg-transparent text-xs font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          )}
          <span className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2 py-0.5 font-mono text-[10.5px] font-medium tabular-nums text-[var(--text-secondary)]">
            {formatAudioDuration(isPlaying ? currentTime : totalDuration)}
          </span>
        </div>

        <input
          type="range"
          min={0}
          max={Math.max(1, totalDuration || 1)}
          step={0.1}
          value={Math.min(currentTime, Math.max(1, totalDuration || 1))}
          onChange={(e) => {
            const val = Number(e.target.value);
            setCurrentTime(val);
            if (audioRef.current) {
              audioRef.current.currentTime = val;
            }
          }}
          aria-label="Voice memo playback position"
          className="mt-1.5 h-1.5 w-full cursor-pointer accent-[var(--accent-primary)]"
        />
      </div>

      {!readOnly && onRemove ? (
        <button
          type="button"
          onClick={() =>
            requestDelete({
              title: 'Remove voice memo?',
              description: 'Delete this audio recording from the note?',
              confirmLabel: 'Remove Audio',
              onConfirm: () => {
                void deleteNoteMedia(mediaId).catch(() => undefined);
                onRemove();
              },
            })
          }
          aria-label="Remove voice memo"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-locus-sm text-[var(--text-muted)] hover:bg-rose-500/12 hover:text-rose-500"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}
      <ConfirmDeleteDialog {...dialogProps} />
    </div>
  );
}

/* =============================================================================
   ORIGINOS 6 SMOOTH HANDWRITING / SKETCH CANVAS MODAL
   ============================================================================= */

interface SketchStroke {
  tool: 'pen' | 'highlighter' | 'eraser';
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>;
}

const INK_COLORS = [
  '#111827',
  '#2563EB',
  '#DC2626',
  '#059669',
  '#D97706',
  '#7C3AED',
] as const;

export function NoteSketchModal({
  open,
  onClose,
  onSaveSketch,
}: {
  open: boolean;
  onClose: () => void;
  onSaveSketch: (blob: Blob) => Promise<void> | void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tool, setTool] = useState<'pen' | 'highlighter' | 'eraser'>('pen');
  const [inkColor, setInkColor] = useState<string>(INK_COLORS[0]);
  const [penSize, setPenSize] = useState<number>(3);
  const [strokes, setStrokes] = useState<SketchStroke[]>([]);
  const [redoStack, setRedoStack] = useState<SketchStroke[]>([]);
  const [saving, setSaving] = useState(false);

  const activeStrokeRef = useRef<SketchStroke | null>(null);

  useEffect(() => {
    if (!open) return;
    setStrokes([]);
    setRedoStack([]);
    setTool('pen');
    setSaving(false);
  }, [open]);

  const redrawCanvas = (list: SketchStroke[], active?: SketchStroke | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FAF7F0';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle paper dot guides
    ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
    for (let x = 24; x < canvas.width; x += 28) {
      for (let y = 24; y < canvas.height; y += 28) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }

    const drawOne = (s: SketchStroke) => {
      if (s.points.length === 0) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (s.tool === 'eraser') {
        ctx.strokeStyle = '#FAF7F0';
        ctx.globalAlpha = 1;
        ctx.lineWidth = s.width * 3.5;
      } else if (s.tool === 'highlighter') {
        ctx.strokeStyle = s.color;
        ctx.globalAlpha = 0.3;
        ctx.lineWidth = s.width * 4;
      } else {
        ctx.strokeStyle = s.color;
        ctx.globalAlpha = 1;
        ctx.lineWidth = s.width;
      }

      ctx.beginPath();
      ctx.moveTo(s.points[0]!.x, s.points[0]!.y);
      for (let i = 1; i < s.points.length; i += 1) {
        const prev = s.points[i - 1]!;
        const cur = s.points[i]!;
        const midX = (prev.x + cur.x) / 2;
        const midY = (prev.y + cur.y) / 2;
        ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
      }
      const last = s.points[s.points.length - 1]!;
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
      ctx.restore();
    };

    for (const s of list) drawOne(s);
    if (active) drawOne(active);
  };

  useEffect(() => {
    if (open) redrawCanvas(strokes);
  }, [open, strokes]);

  const getCanvasPoint = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    const stroke: SketchStroke = {
      tool,
      color: inkColor,
      width: penSize,
      points: [pt],
    };
    activeStrokeRef.current = stroke;
    redrawCanvas(strokes, stroke);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const cur = activeStrokeRef.current;
    if (!cur) return;
    cur.points.push(getCanvasPoint(e));
    redrawCanvas(strokes, cur);
  };

  const handlePointerUp = () => {
    const cur = activeStrokeRef.current;
    if (!cur) return;
    activeStrokeRef.current = null;
    setStrokes((prev) => [...prev, cur]);
    setRedoStack([]);
  };

  const handleSave = async () => {
    const canvas = canvasRef.current;
    if (!canvas || saving) return;
    setSaving(true);
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/webp', 0.86),
      );
      if (blob) {
        await onSaveSketch(blob);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Handwriting & Sketch Pad"
      data-testid="note-sketch-modal"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/65 p-3 backdrop-blur-md sm:p-5"
    >
      <div className="locus-overlay-safe flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-y-auto rounded-locus-lg p-3.5 text-[var(--text-primary)] sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-locus-sm bg-[var(--accent-soft)] text-[var(--accent-primary)]">
              <PenTool className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-sm font-semibold">
                Handwriting &amp; Sketch Pad
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Saved offline as WebP
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={strokes.length === 0}
              onClick={() => {
                const last = strokes[strokes.length - 1];
                if (!last) return;
                setStrokes((prev) => prev.slice(0, -1));
                setRedoStack((prev) => [last, ...prev]);
              }}
              aria-label="Undo stroke"
              className="inline-flex h-9 w-9 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] disabled:opacity-40"
            >
              <Undo2 className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={redoStack.length === 0}
              onClick={() => {
                const [first, ...rest] = redoStack;
                if (!first) return;
                setRedoStack(rest);
                setStrokes((prev) => [...prev, first]);
              }}
              aria-label="Redo stroke"
              className="inline-flex h-9 w-9 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] disabled:opacity-40"
            >
              <Redo2 className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={strokes.length === 0}
              onClick={() => {
                setStrokes([]);
                setRedoStack([]);
              }}
              aria-label="Clear canvas"
              className="inline-flex h-9 w-9 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] disabled:opacity-40"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sketch pad"
              className="inline-flex h-9 w-9 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Drawing Surface */}
        <div className="overflow-hidden rounded-locus-md border border-black/15 bg-[#FAF7F0] shadow-inner">
          <canvas
            ref={canvasRef}
            width={1040}
            height={620}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="aspect-[16/10] w-full touch-none cursor-crosshair"
          />
        </div>

        {/* Bottom Tool & Ink Bar */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'pen' as const, label: 'Pen', icon: PenTool },
                { id: 'highlighter' as const, label: 'Highlight', icon: Highlighter },
                { id: 'eraser' as const, label: 'Eraser', icon: Eraser },
              ]
            ).map((item) => {
              const Icon = item.icon;
              const active = tool === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTool(item.id)}
                  className={cn(
                    'inline-flex h-9 items-center gap-1.5 rounded-locus-sm border px-3 text-xs font-medium transition',
                    active
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)]',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}

            <div className="mx-1 flex items-center gap-1.5">
              {INK_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => {
                    setInkColor(hex);
                    if (tool === 'eraser') setTool('pen');
                  }}
                  aria-label={`Ink color ${hex}`}
                  className={cn(
                    'h-7 w-7 rounded-full border-2 transition',
                    inkColor === hex && tool !== 'eraser'
                      ? 'scale-110 border-[var(--accent-primary)] ring-2 ring-[var(--accent-soft)]'
                      : 'border-white/70',
                  )}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>

            <div className="flex items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-0.5">
              {[2, 4, 7].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setPenSize(sz)}
                  className={cn(
                    'inline-flex h-7 w-7 items-center justify-center rounded-locus-sm text-[10px] font-mono',
                    penSize === sz
                      ? 'bg-[var(--bg-pill-active)] font-bold text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)]',
                  )}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <FlowButton variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </FlowButton>
            <FlowButton
              variant="accent"
              size="sm"
              disabled={saving}
              onClick={() => void handleSave()}
            >
              {saving ? 'Saving...' : 'Insert Sketch'}
            </FlowButton>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/* =============================================================================
   INLINE VOICE MEMO RECORDER MODAL (MediaRecorder -> Dexie Audio Blob)
   ============================================================================= */

export function NoteVoiceRecorderModal({
  open,
  onClose,
  onSaveAudio,
}: {
  open: boolean;
  onClose: () => void;
  onSaveAudio: (blob: Blob, durationSec: number) => Promise<void> | void;
}) {
  const [status, setStatus] = useState<'idle' | 'recording' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const elapsedRef = useRef(0);

  const cleanupStreams = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
  };

  useEffect(() => {
    if (!open) {
      cleanupStreams();
      setStatus('idle');
      setErrorMsg(null);
      setElapsedSec(0);
      elapsedRef.current = 0;
    }
    return () => {
      cleanupStreams();
    };
  }, [open]);

  const startRecording = async () => {
    setErrorMsg(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setStatus('error');
      setErrorMsg('Audio recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      elapsedRef.current = 0;
      setElapsedSec(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const finalDur = Math.max(1, elapsedRef.current);
        cleanupStreams();
        if (blob.size > 0) {
          void Promise.resolve(onSaveAudio(blob, finalDur)).then(() => {
            onClose();
          });
        } else {
          onClose();
        }
      };

      recorder.start(250);
      setStatus('recording');
      timerRef.current = window.setInterval(() => {
        elapsedRef.current += 1;
        setElapsedSec(elapsedRef.current);
      }, 1000);
    } catch {
      cleanupStreams();
      setStatus('error');
      setErrorMsg('Microphone access was declined or unavailable.');
    }
  };

  const stopAndSave = () => {
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    } else {
      onClose();
    }
  };

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Record Voice Memo"
      data-testid="note-voice-modal"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/65 p-4 backdrop-blur-md"
    >
      <div className="locus-overlay-safe max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-locus-lg p-5 text-center text-[var(--text-primary)]">
        <div className="mb-3 flex items-center justify-between">
          <span className="font-display text-sm font-semibold">Voice Memo</span>
          <button
            type="button"
            onClick={() => {
              cleanupStreams();
              onClose();
            }}
            aria-label="Close voice recorder"
            className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="my-4 flex flex-col items-center gap-3">
          <div
            className={cn(
              'flex h-16 w-16 items-center justify-center rounded-full border transition',
              status === 'recording'
                ? 'border-rose-500/50 bg-rose-500/15 text-rose-500'
                : 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]',
            )}
          >
            <Mic className="h-7 w-7" aria-hidden="true" />
          </div>

          <p className="font-mono text-2xl font-bold tabular-nums">
            {formatAudioDuration(elapsedSec)}
          </p>

          {errorMsg ? (
            <p className="text-xs text-rose-500">{errorMsg}</p>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">
              {status === 'recording'
                ? 'Recording locally to device storage...'
                : 'Tap Record to capture a quick voice revision note'}
            </p>
          )}
        </div>

        <div className="flex items-center justify-center gap-2.5">
          {status === 'recording' ? (
            <FlowButton
              variant="accent"
              size="md"
              onClick={stopAndSave}
              leadingIcon={<Square className="h-3.5 w-3.5 fill-current" />}
            >
              Stop &amp; Save
            </FlowButton>
          ) : (
            <FlowButton
              variant="accent"
              size="md"
              onClick={() => void startRecording()}
              leadingIcon={<Mic className="h-4 w-4" />}
            >
              Start Recording
            </FlowButton>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
