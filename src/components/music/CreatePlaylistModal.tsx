import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Disc3, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { FlowButton } from '@/components/ui/FlowButton';
import {
  CASSETTE_SHELL_FINISHES,
  resolveCassetteShellStyle,
  type CassetteShellFinish,
} from '@/lib/musicUtils';
import { cn } from '@/lib/utils';
import { useMusicStore } from '@/stores/useMusicStore';
import { useThemeStore } from '@/stores/useThemeStore';

export interface CreatePlaylistModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (
    name: string,
    description: string,
    shellFinish?: CassetteShellFinish,
    initialTrackIds?: string[],
  ) => Promise<void> | void;
}

export function CreatePlaylistModal({
  open,
  onClose,
  onCreate,
}: CreatePlaylistModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [shellFinish, setShellFinish] = useState<CassetteShellFinish>('smoked');
  const [selectedTrackIds, setSelectedTrackIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const tracksById = useMusicStore((s) => s.tracksById);
  const trackOrder = useMusicStore((s) => s.trackOrder);
  const colorMode = useThemeStore((s) => s.colorMode);
  const isLightMode = colorMode === 'light';

  useEffect(() => {
    if (!open) return;
    setName('');
    setDescription('');
    setShellFinish('smoked');
    setSelectedTrackIds([]);
    setError(null);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const toggleTrackPick = (trackId: string) => {
    setSelectedTrackIds((prev) =>
      prev.includes(trackId)
        ? prev.filter((id) => id !== trackId)
        : [...prev, trackId],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Give your mixtape a clear title.');
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      await onCreate(trimmed, description.trim(), shellFinish, selectedTrackIds);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  if (typeof document === 'undefined') return null;

  const previewShell = resolveCassetteShellStyle(shellFinish);
  const availableTracks = trackOrder
    .slice(0, 8)
    .map((id) => tracksById[id])
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="create-playlist-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-[90] flex items-end justify-center bg-black/55 p-0 backdrop-blur-md sm:items-center sm:p-4"
        >
          <motion.div
            key="create-playlist-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-playlist-modal-title"
            data-testid="create-playlist-modal"
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="locus-overlay-safe max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-locus-lg p-6 shadow-2xl sm:rounded-locus-lg"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-locus-md border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                  <Disc3 className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2
                    id="create-playlist-modal-title"
                    className="font-display text-lg font-semibold text-[var(--text-primary)]"
                  >
                    Record a New Mixtape
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Choose a cassette shell finish and curate study tracks.
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close new mixtape dialog"
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-locus-sm text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Live Mini Cassette Shell Preview */}
            <div
              className="mt-4 rounded-locus-md border p-3.5 transition-all"
              style={{
                background: isLightMode
                  ? previewShell.shellBgLight
                  : previewShell.shellBgDark,
                borderColor: isLightMode
                  ? previewShell.shellBorderLight
                  : previewShell.shellBorderDark,
              }}
            >
              <div
                className="overflow-hidden rounded-locus-sm border border-black/10 px-3 py-2.5"
                style={{
                  backgroundColor: isLightMode
                    ? previewShell.labelPaperLight
                    : previewShell.labelPaperDark,
                  color: isLightMode
                    ? previewShell.labelInkLight
                    : previewShell.labelInkDark,
                }}
              >
                <div
                  aria-hidden="true"
                  className="-mx-3 -mt-2.5 mb-2 h-1.5"
                  style={{ backgroundColor: previewShell.accentStripe }}
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold">
                    {name.trim() || 'Late-Night Calculus Mix'}
                  </span>
                  <span className="font-mono text-[9.5px] font-bold opacity-70">
                    C-60
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between rounded-locus-sm bg-black/80 px-4 py-1.5">
                  <span className="h-3.5 w-3.5 rounded-full border-2 border-white/75" />
                  <span className="mx-3 h-1 flex-1 rounded-full bg-white/15" />
                  <span className="h-3.5 w-3.5 rounded-full border-2 border-white/75" />
                </div>
              </div>
            </div>

            <form
              onSubmit={(e) => void handleSubmit(e)}
              noValidate
              className="mt-4 space-y-4"
            >
              {/* Shell Finish Picker */}
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  Cassette Shell Finish
                </p>
                <div className="grid grid-cols-5 gap-1.5">
                  {CASSETTE_SHELL_FINISHES.map((sf) => {
                    const active = shellFinish === sf.id;
                    return (
                      <button
                        key={sf.id}
                        type="button"
                        onClick={() => setShellFinish(sf.id)}
                        aria-pressed={active}
                        className={cn(
                          'flex flex-col items-center gap-1 rounded-locus-sm border px-1.5 py-2 text-[10px] font-medium transition',
                          active
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                        )}
                      >
                        <span
                          className="h-4 w-4 rounded-full border border-black/20"
                          style={{ backgroundColor: sf.swatch }}
                        />
                        <span className="truncate">{sf.label.split(' ')[0]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="modal-playlist-name"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Mixtape Label
                </label>
                <input
                  id="modal-playlist-name"
                  data-testid="create-playlist-name-input"
                  type="text"
                  autoFocus
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="e.g. Late-Night Calculus Focus"
                  className="min-h-[42px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
                {error ? (
                  <p role="alert" className="text-xs font-medium text-rose-500">
                    {error}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="modal-playlist-desc"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Liner Notes{' '}
                  <span className="text-[var(--text-muted)]">(optional)</span>
                </label>
                <input
                  id="modal-playlist-desc"
                  data-testid="create-playlist-desc-input"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Instrumental beats, ambient rain, exam review..."
                  className="min-h-[42px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              {/* Optional Initial Track Picks */}
              {availableTracks.length > 0 ? (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-[var(--text-secondary)]">
                    Initial Tracks{' '}
                    <span className="text-[var(--text-muted)]">
                      ({selectedTrackIds.length} selected)
                    </span>
                  </p>
                  <div className="max-h-32 space-y-1 overflow-y-auto rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/45 p-2">
                    {availableTracks.map((tr) => {
                      const picked = selectedTrackIds.includes(tr.id);
                      return (
                        <button
                          key={tr.id}
                          type="button"
                          onClick={() => toggleTrackPick(tr.id)}
                          className={cn(
                            'flex w-full items-center justify-between gap-2 rounded-locus-sm px-2.5 py-1.5 text-left text-xs transition',
                            picked
                              ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
                          )}
                        >
                          <span className="truncate">{tr.title}</span>
                          {picked ? (
                            <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <FlowButton variant="ghost" size="sm" onClick={onClose}>
                  Cancel
                </FlowButton>
                <FlowButton
                  type="submit"
                  variant="accent"
                  size="sm"
                  data-testid="create-playlist-submit-btn"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'Recording...' : 'Record Mixtape'}
                </FlowButton>
              </div>
            </form>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
