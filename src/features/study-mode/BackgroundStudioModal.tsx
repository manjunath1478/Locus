import { useEffect, useRef, useState } from 'react';
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';
import {
  Check,
  Clock,
  Film,
  Image as ImageIcon,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  X,
  Youtube,
} from 'lucide-react';
import {
  BUILTIN_STUDY_WORLDS,
  CLOCK_STYLES,
  parseYouTubeAmbientLoop,
  type StudyModeConfig,
  type StudyWorldId,
} from '@/features/study-mode/studyModeUtils';
import {
  deleteStudyBackdrop,
  listStudyBackdrops,
  saveStudyBackdrop,
  type StudyBackdropRecord,
} from '@/lib/dexie';
import {
  clampCustomTimerMins,
  MAX_CUSTOM_TIMER_MINS,
  MIN_CUSTOM_TIMER_MINS,
  type PomodoroModeId,
} from '@/lib/musicUtils';
import { cn } from '@/lib/utils';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { COLOR_MODES, THEME_PACKS } from '@/theme/iconRegistry';
import type { ThemeId } from '@/types/database';
import { FlowButton } from '@/components/ui/FlowButton';
import { motion } from 'motion/react';

const STUDIO_TIMER_MODES: ReadonlyArray<{
  id: PomodoroModeId;
  label: string;
}> = [
  { id: 'pomodoro', label: '25m' },
  { id: 'deep-work', label: '50m' },
  { id: 'deep-session', label: '1h' },
  { id: 'marathon', label: '1h 30m' },
  { id: 'short-break', label: 'Break 5m' },
];

const MAX_LOCAL_MEDIA_BYTES = 35 * 1024 * 1024; // 35 MB

async function compressStaticImageToBlob(file: File): Promise<Blob> {
  if (typeof window === 'undefined' || typeof createImageBitmap !== 'function') {
    return file;
  }
  try {
    const bitmap = await createImageBitmap(file);
    const maxWidth = 1920;
    const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const compressed = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(
        (blob) => resolve(blob),
        'image/webp',
        0.86,
      ),
    );
    return compressed ?? file;
  } catch {
    return file;
  }
}

export interface BackgroundStudioModalProps {
  open: boolean;
  config: StudyModeConfig;
  isPipOpen?: boolean;
  onTogglePip?: () => void;
  onUpdateConfig: (patch: Partial<StudyModeConfig>) => void;
  onClose: () => void;
}

export function BackgroundStudioModal({
  open,
  config,
  isPipOpen,
  onTogglePip,
  onUpdateConfig,
  onClose,
}: BackgroundStudioModalProps) {
  const colorMode = useThemeStore((s) => s.colorMode);
  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const setColorMode = useThemeStore((s) => s.setColorMode);
  const switchThemeWithIris = useThemeStore((s) => s.switchThemeWithIris);
  const isLight = colorMode === 'light';

  const mode = usePomodoroStore((s) => s.mode);
  const customDurationMins = usePomodoroStore((s) => s.customDurationMins);
  const setMode = usePomodoroStore((s) => s.setMode);
  const setCustomTimer = usePomodoroStore((s) => s.setCustomTimer);
  const [customDraft, setCustomDraft] = useState<string>(
    String(customDurationMins),
  );
  const { requestDelete, dialogProps } = useDeleteConfirmation();

  useEffect(() => {
    setCustomDraft(String(customDurationMins));
  }, [customDurationMins]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [savedUploads, setSavedUploads] = useState<StudyBackdropRecord[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [youtubeInput, setYoutubeInput] = useState(
    config.youtubeLoopId
      ? `https://www.youtube.com/watch?v=${config.youtubeLoopId}`
      : '',
  );
  const [youtubeError, setYoutubeError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    void listStudyBackdrops()
      .then(setSavedUploads)
      .catch(() => setSavedUploads([]));
  }, [open]);

  if (!open) return null;

  const handleFilePick = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);

    const lowerName = file.name.toLowerCase();
    const isVideo =
      file.type === 'video/mp4' ||
      file.type === 'video/webm' ||
      lowerName.endsWith('.mp4') ||
      lowerName.endsWith('.webm');
    const isGif = file.type === 'image/gif' || lowerName.endsWith('.gif');
    const isStaticImage =
      file.type === 'image/jpeg' ||
      file.type === 'image/png' ||
      file.type === 'image/webp' ||
      lowerName.endsWith('.jpg') ||
      lowerName.endsWith('.jpeg') ||
      lowerName.endsWith('.png') ||
      lowerName.endsWith('.webp');

    if (!isVideo && !isGif && !isStaticImage) {
      setUploadError(
        'Choose a JPG, PNG, WebP, GIF, MP4, or WebM file for your backdrop.',
      );
      return;
    }

    if (file.size > MAX_LOCAL_MEDIA_BYTES) {
      setUploadError('Please pick a file up to 35 MB for smooth playback.');
      return;
    }

    setUploading(true);
    try {
      const storedBlob = isStaticImage
        ? await compressStaticImageToBlob(file)
        : file;
      const mediaType: StudyBackdropRecord['mediaType'] = isVideo
        ? 'video'
        : isGif
          ? 'gif'
          : 'image';
      const id =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `bg-${crypto.randomUUID()}`
          : `bg-${Date.now()}`;
      const record: StudyBackdropRecord = {
        id,
        name: file.name.replace(/\.[^.]+$/, '') || 'Custom Backdrop',
        mediaType,
        mimeType: storedBlob.type || file.type || 'application/octet-stream',
        sizeBytes: storedBlob.size,
        blob: storedBlob,
        createdAt: Date.now(),
      };
      await saveStudyBackdrop(record);
      const refreshed = await listStudyBackdrops();
      setSavedUploads(refreshed);
      onUpdateConfig({
        backdropMode: 'custom-upload',
        customBackdropId: record.id,
      });
    } catch {
      setUploadError('Could not save that file locally. Please try another.');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteUpload = (id: string) => {
    const target = savedUploads.find((item) => item.id === id);
    requestDelete({
      title: 'Delete study backdrop?',
      description: target
        ? `Remove uploaded backdrop "${target.name}" from this device?`
        : 'Remove this uploaded backdrop?',
      confirmLabel: 'Delete Backdrop',
      onConfirm: async () => {
        await deleteStudyBackdrop(id).catch(() => undefined);
        const refreshed = await listStudyBackdrops().catch(() => []);
        setSavedUploads(refreshed);
        if (config.customBackdropId === id) {
          onUpdateConfig({
            backdropMode: 'canvas',
            customBackdropId: null,
          });
        }
      },
    });
  };

  const handleApplyYoutube = (e: React.FormEvent) => {
    e.preventDefault();
    const res = parseYouTubeAmbientLoop(youtubeInput);
    if (!res.ok) {
      setYoutubeError(res.error);
      return;
    }
    setYoutubeError(null);
    onUpdateConfig({
      backdropMode: 'youtube-loop',
      youtubeLoopId: res.videoId,
    });
  };

  const handleApplyCustomTimer = (e: React.FormEvent) => {
    e.preventDefault();
    const clamped = clampCustomTimerMins(Number(customDraft));
    setCustomTimer(clamped);
    setCustomDraft(String(clamped));
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="bg-studio-title"
      data-testid="background-studio-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[color-mix(in_srgb,#000000_70%)] p-3 backdrop-blur-xl sm:p-6"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
        className="locus-overlay-safe glass-card relative flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-locus-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-5 py-4 sm:px-7">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[var(--accent-primary)] uppercase">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Atmosphere &amp; Timer Studio</span>
            </div>
            <h2
              id="bg-studio-title"
              className="font-display mt-1 text-xl font-semibold tracking-tight text-[var(--text-primary)]"
            >
              Timer, Clock Face &amp; Backdrop
            </h2>
          </div>
          <FlowButton
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label="Close Background Studio"
            className="h-9 w-9 min-w-[44px]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </FlowButton>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-7">
          {/* Timer Duration Presets + Custom Minutes + Clock Face Style */}
          <div className="space-y-3 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <Clock className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
              <span>Timer Duration &amp; Clock Face</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Study timer duration modes"
                className="inline-flex flex-wrap items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1"
              >
                {STUDIO_TIMER_MODES.map((m) => {
                  const active = mode === m.id;
                  return (
                    <motion.button
                      key={m.id}
                      type="button"
                      data-testid={`study-mode-pill-${m.id}`}
                      aria-pressed={active}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setMode(m.id)}
                      className={cn(
                        'rounded-locus-sm px-3 py-1 text-xs font-medium whitespace-nowrap transition',
                        active
                          ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] ring-1 ring-[var(--accent-border)] shadow-[0_0_16px_color-mix(in_srgb,var(--accent-primary)_25%)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      {m.label}
                    </motion.button>
                  );
                })}
              </div>

              <form
                onSubmit={handleApplyCustomTimer}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-locus-sm border px-2.5 py-1',
                  mode === 'custom'
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]',
                )}
              >
                <label
                  htmlFor="study-custom-timer-input"
                  className={cn(
                    'text-[11px] font-medium',
                    mode === 'custom'
                      ? 'text-[var(--accent-primary)]'
                      : 'text-[var(--text-muted)]',
                  )}
                >
                  Custom
                </label>
                <input
                  id="study-custom-timer-input"
                  data-testid="study-custom-timer-input"
                  type="number"
                  min={MIN_CUSTOM_TIMER_MINS}
                  max={MAX_CUSTOM_TIMER_MINS}
                  value={customDraft}
                  onChange={(e) => setCustomDraft(e.target.value)}
                  aria-label="Custom timer minutes (1 to 240)"
                  className="h-6 w-12 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-1 text-center font-mono text-xs text-[var(--text-primary)] tabular-nums focus:border-[var(--accent-primary)] focus:outline-none"
                />
                <span className="text-[11px] text-[var(--text-muted)]">min</span>
                <FlowButton
                  variant="accent"
                  size="sm"
                  type="submit"
                  data-testid="study-custom-timer-set-btn"
                >
                  Set
                </FlowButton>
              </form>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Clock Typography Face
              </span>
              <div
                role="tablist"
                aria-label="Clock face style"
                className="inline-flex items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1"
              >
                {CLOCK_STYLES.map((styleMeta) => {
                  const active = config.clockStyle === styleMeta.id;
                  return (
                    <motion.button
                      key={styleMeta.id}
                      type="button"
                      role="tab"
                      data-testid={`clock-style-${styleMeta.id}`}
                      aria-selected={active}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => onUpdateConfig({ clockStyle: styleMeta.id })}
                      className={cn(
                        'rounded-locus-sm px-2.5 py-1 text-xs font-medium whitespace-nowrap transition',
                        active
                          ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-primary)] ring-1 ring-[var(--accent-border)] shadow-[0_0_16px_color-mix(in_srgb,var(--accent-primary)_25%)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      {styleMeta.shortLabel}
                    </motion.button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 0. Quick LOCUS Theme & Luminance Mode */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                LOCUS Theme &amp; Mode
              </span>
              <div className="inline-flex items-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-0.5">
                {COLOR_MODES.map((m) => {
                  const active = colorMode === m.id;
                  return (
                    <motion.button
                      key={m.id}
                      type="button"
                      onClick={(e) => setColorMode(m.id, e)}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      className={cn(
                        'rounded-locus-sm px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition',
                        active
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      {m.shortLabel}
                    </motion.button>
                  );
                })}
              </div>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {THEME_PACKS.filter((pack) => pack.id !== 'custom').map((pack) => {
                const active = effectiveTheme === pack.id;
                return (
                  <motion.button
                    key={pack.id}
                    type="button"
                    data-testid={`studio-theme-${pack.id}`}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={(e) =>
                      switchThemeWithIris(pack.id as ThemeId, e)
                    }
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-locus-sm border px-2.5 py-1.5 text-xs font-medium transition',
                      active
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[0_0_16px_color-mix(in_srgb,var(--accent-primary)_25%)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: pack.swatchPrimary }}
                    />
                    <span>{pack.label}</span>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* 1. Curated Worlds + Pure Theme Canvas */}
          <div>
            <span className="block text-xs font-semibold text-[var(--text-secondary)]">
              Curated Study Worlds
            </span>
            <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {BUILTIN_STUDY_WORLDS.map((world) => {
                const active = config.backdropMode === world.id;
                return (
                  <motion.button
                    key={world.id}
                    type="button"
                    data-testid={`world-option-${world.id}`}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() =>
                      onUpdateConfig({ backdropMode: world.id as StudyWorldId })
                    }
                    className={cn(
                      'flex items-center justify-between gap-3 rounded-locus-md border p-3 text-left transition',
                      active
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] shadow-[0_0_20px_color-mix(in_srgb,var(--accent-primary)_15%)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] hover:border-[var(--border-strong)]',
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="h-10 w-10 shrink-0 rounded-locus-sm border border-[var(--border-strong)]"
                        style={{
                          background:
                            world.id === 'canvas'
                              ? isLight
                                ? '#F8FAFC'
                                : '#000000'
                              : isLight
                                ? world.lightBackground
                                : world.darkBackground,
                        }}
                      />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {world.label}
                        </div>
                        <div className="line-clamp-1 text-[11px] text-[var(--text-muted)]">
                          {world.subtitle}
                        </div>
                      </div>
                    </div>
                    {active ? (
                      <Check
                        className="h-4 w-4 shrink-0 text-[var(--accent-primary)] drop-shadow"
                        aria-hidden="true"
                      />
                    ) : null}
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* 2. Upload Local Image, GIF, or Video */}
          <div className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  Custom Device Backdrop
                </h3>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  JPG, PNG, WebP, GIF, or looping MP4 / WebM saved privately on this device.
                </p>
              </div>
              <FlowButton
                variant="accent"
                size="sm"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                leadingIcon={<Upload className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                {uploading ? 'Saving…' : 'Upload Media'}
              </FlowButton>
              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.gif,.mp4,.webm,image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"
                onChange={(e) => {
                  void handleFilePick(e.target.files?.[0]);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </div>

            {uploadError ? (
              <p role="alert" className="mt-2 text-xs text-rose-400">
                {uploadError}
              </p>
            ) : null}

            {savedUploads.length > 0 ? (
              <div className="mt-3 space-y-1.5">
                {savedUploads.map((item) => {
                  const active =
                    config.backdropMode === 'custom-upload' &&
                    config.customBackdropId === item.id;
                  return (
                    <motion.div
                      key={item.id}
                      whileHover={{ scale: 1.01 }}
                      className={cn(
                        'flex items-center justify-between gap-2 rounded-locus-sm border px-3 py-2 text-xs transition',
                        active
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateConfig({
                            backdropMode: 'custom-upload',
                            customBackdropId: item.id,
                          })
                        }
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        {item.mediaType === 'video' ? (
                          <Film className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
                        ) : (
                          <ImageIcon className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
                        )}
                        <span className="truncate font-medium text-[var(--text-primary)]">
                          {item.name}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)] uppercase">
                          {item.mediaType}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteUpload(item.id)}
                        aria-label={`Remove backdrop ${item.name}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-locus-sm text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </motion.div>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* 3. Optional Muted YouTube Ambient Loop */}
          <form
            onSubmit={handleApplyYoutube}
            className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-4"
          >
            <label
              htmlFor="yt-ambient-loop-input"
              className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]"
            >
              <Youtube className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
              <span>Muted YouTube Ambient Loop</span>
            </label>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              Paste any rain window, fireplace, or anime scenery video link (muted automatically).
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <input
                id="yt-ambient-loop-input"
                data-testid="yt-ambient-loop-input"
                type="text"
                value={youtubeInput}
                onChange={(e) => {
                  setYoutubeInput(e.target.value);
                  if (youtubeError) setYoutubeError(null);
                }}
                placeholder="https://www.youtube.com/watch?v=..."
                className="min-h-[38px] min-w-0 flex-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
              <FlowButton
                variant="accent"
                size="sm"
                type="submit"
                data-testid="yt-ambient-loop-apply"
              >
                Apply Loop
              </FlowButton>
            </div>
            {youtubeError ? (
              <p role="alert" className="mt-1.5 text-xs text-rose-400">
                {youtubeError}
              </p>
            ) : null}
          </form>

          {/* 4. Live Atmosphere Sliders */}
          <div className="space-y-4 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
              <Sliders className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
              <span>Live Tone Controls</span>
            </div>

            <div className="space-y-3">
              <label className="block">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--text-secondary)]">Backdrop Dim</span>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {config.backdropDim}%
                  </span>
                </div>
                <input
                  type="range"
                  data-testid="slider-backdrop-dim"
                  min={0}
                  max={92}
                  value={config.backdropDim}
                  onChange={(e) =>
                    onUpdateConfig({ backdropDim: Number(e.target.value) })
                  }
                  className="mt-1.5 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-elevated)] accent-[var(--accent-primary)]"
                />
              </label>

              <label className="block">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--text-secondary)]">Backdrop Blur</span>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {config.backdropBlur}px
                  </span>
                </div>
                <input
                  type="range"
                  data-testid="slider-backdrop-blur"
                  min={0}
                  max={20}
                  value={config.backdropBlur}
                  onChange={(e) =>
                    onUpdateConfig({ backdropBlur: Number(e.target.value) })
                  }
                  className="mt-1.5 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-elevated)] accent-[var(--accent-primary)]"
                />
              </label>

              <label className="block">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--text-secondary)]">Film Grain</span>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {config.backdropGrain}%
                  </span>
                </div>
                <input
                  type="range"
                  data-testid="slider-backdrop-grain"
                  min={0}
                  max={80}
                  value={config.backdropGrain}
                  onChange={(e) =>
                    onUpdateConfig({ backdropGrain: Number(e.target.value) })
                  }
                  className="mt-1.5 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-elevated)] accent-[var(--accent-primary)]"
                />
              </label>
            </div>
          </div>

          {onTogglePip ? (
            <div className="flex items-center justify-between gap-3 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-4 py-3">
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Floating Picture-in-Picture Timer
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Keep your countdown visible above other browser windows.
                </div>
              </div>
              <FlowButton
                variant="secondary"
                size="sm"
                onClick={onTogglePip}
                data-testid="study-pip-btn"
              >
                {isPipOpen ? 'Close PiP' : 'Open PiP'}
              </FlowButton>
            </div>
          ) : null}
        </div>
        <ConfirmDeleteDialog {...dialogProps} />
      </motion.div>
    </motion.div>
  );
}
