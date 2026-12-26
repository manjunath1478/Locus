import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bookmark,
  Camera,
  ClipboardPaste,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import {
  compressImageBlobToWebp,
  renderTimestampBookmarkSlide,
} from '@/features/video-screenshots/captureEngine';
import { formatCaptureTimestamp } from '@/features/video-screenshots/screenshotUtils';

export interface ScreenshotFallbackModalProps {
  open: boolean;
  reasonMessage?: string | null;
  videoTitle: string;
  batchName: string;
  timestampSeconds: number;
  onClose: () => void;
  onSaveBlob: (blob: Blob, caption: string) => Promise<void>;
}

export function ScreenshotFallbackModal({
  open,
  reasonMessage,
  videoTitle,
  batchName,
  timestampSeconds,
  onClose,
  onSaveBlob,
}: ScreenshotFallbackModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const tsLabel = formatCaptureTimestamp(timestampSeconds);

  // Listen for Ctrl+V / Cmd+V clipboard image paste while modal is open
  useEffect(() => {
    if (!open) return;
    const handlePaste = async (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (!file) continue;
          event.preventDefault();
          setBusy(true);
          setErrorMsg(null);
          try {
            const webp = await compressImageBlobToWebp(file, 1600, 0.85);
            await onSaveBlob(webp, caption);
            setCaption('');
            onClose();
          } catch (err) {
            setErrorMsg(
              err instanceof Error ? err.message : 'Could not process pasted image.',
            );
          } finally {
            setBusy(false);
          }
          return;
        }
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    window.addEventListener('paste', handlePaste);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('paste', handlePaste);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, caption, onSaveBlob, onClose]);

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const webp = await compressImageBlobToWebp(file, 1600, 0.85);
      await onSaveBlob(webp, caption);
      setCaption('');
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not compress uploaded screenshot.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveBookmarkSlide = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const webp = await renderTimestampBookmarkSlide({
        videoTitle,
        batchName,
        timestampLabel: tsLabel,
        caption,
      });
      await onSaveBlob(webp, caption || `Key moment @ ${tsLabel}`);
      setCaption('');
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not generate timestamp bookmark.',
      );
    } finally {
      setBusy(false);
    }
  };

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Capture lecture frame fallback"
      data-testid="screenshot-fallback-modal"
      className="fixed inset-0 z-[90] flex items-center justify-center p-4"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-black/70 backdrop-blur-sm"
      />

      <div className="relative z-10 max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-locus-md border border-[var(--border-strong)] bg-[color-mix(in_srgb,var(--bg-canvas)_96%,transparent)] p-5 text-[var(--text-primary)] shadow-[var(--shadow-glass)] backdrop-blur-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]">
              <Camera className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Save Lecture Frame @ {tsLabel}
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Saved privately on this device
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close capture fallback modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {reasonMessage ? (
          <p className="mt-3 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 py-2 text-xs leading-relaxed text-[var(--text-secondary)]">
            {reasonMessage}
          </p>
        ) : null}

        <div className="mt-4">
          <label
            htmlFor="fallback-shot-caption"
            className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
          >
            Quick Caption (optional)
          </label>
          <input
            id="fallback-shot-caption"
            data-testid="fallback-caption-input"
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="e.g., Dijkstra relaxation invariant proof"
            className="h-10 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        {errorMsg ? (
          <p
            role="alert"
            className="mt-3 rounded-locus-sm border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-500"
          >
            {errorMsg}
          </p>
        ) : null}

        <div className="mt-4 space-y-2.5">
          {/* Option 1: Paste OS Screenshot or Upload */}
          <button
            type="button"
            disabled={busy}
            data-testid="fallback-upload-btn"
            onClick={() => fileInputRef.current?.click()}
            className="flex min-h-[46px] w-full items-center justify-between gap-3 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3.5 py-2.5 text-left transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] disabled:opacity-50"
          >
            <div className="flex items-center gap-2.5">
              <ClipboardPaste className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Paste OS Screenshot (Ctrl+V) or Upload
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Auto-compressed to lightweight WebP into this video&apos;s Library folder
                </div>
              </div>
            </div>
            <Upload className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          </button>

          {/* Option 2: 1-Tap Save Timestamp Bookmark Slide */}
          <button
            type="button"
            disabled={busy}
            data-testid="fallback-bookmark-btn"
            onClick={() => void handleSaveBookmarkSlide()}
            className="locus-accent-btn flex min-h-[46px] w-full items-center justify-center gap-2 rounded-locus-sm px-4 py-2.5 text-xs font-semibold transition active:scale-[0.98] disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Bookmark className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Save Timestamp Bookmark @ {tsLabel} → Library Folder</span>
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => {
            void handleFileUpload(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
    </div>,
    document.body,
  );
}
