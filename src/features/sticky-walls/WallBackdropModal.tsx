import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Image as ImageIcon, Link2, Upload, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { FlowButton } from '@/components/ui/FlowButton';
import {
  getWallBackdropStyle,
  isSafeBackdropUrl,
  WALL_BACKDROP_PRESETS,
  type WallBackdropConfig,
} from '@/features/sticky-walls/stickyWallUtils';
import { cn } from '@/lib/utils';

export interface WallBackdropModalProps {
  open: boolean;
  selectedBg: WallBackdropConfig;
  onSelectBg: (bg: WallBackdropConfig) => void;
  onClose: () => void;
}

export function WallBackdropModal({
  open,
  selectedBg,
  onSelectBg,
  onClose,
}: WallBackdropModalProps) {
  const [tab, setTab] = useState<'presets' | 'custom'>('presets');
  const [customUrl, setCustomUrl] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setUrlError(null);
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUrlError('Please upload a PNG, JPG, or WebP image file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result;
      if (typeof dataUrl === 'string' && isSafeBackdropUrl(dataUrl)) {
        onSelectBg({
          id: `custom-file-${Date.now()}`,
          name: file.name.replace(/\.[^.]+$/, '') || 'Uploaded Backdrop',
          type: 'custom',
          imageUrl: dataUrl,
        });
        onClose();
      } else {
        setUrlError('Unsupported image encoding.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customUrl.trim();
    if (!isSafeBackdropUrl(trimmed)) {
      setUrlError('Enter a valid https:// or http:// image URL.');
      return;
    }
    setUrlError(null);
    onSelectBg({
      id: `custom-url-${Date.now()}`,
      name: 'Custom Wallpaper',
      type: 'custom',
      imageUrl: trimmed,
    });
    setCustomUrl('');
    onClose();
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="wall-bg-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-[90] flex items-end justify-center bg-black/55 p-0 backdrop-blur-md sm:items-center sm:p-4"
        >
          <motion.div
            key="wall-bg-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="wall-bg-modal-title"
            data-testid="wall-backdrop-modal"
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 340, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-card locus-overlay-safe w-full max-w-lg rounded-t-locus-lg border border-[var(--border-strong)] bg-[color-mix(in_srgb,var(--bg-canvas)_95%,transparent)] p-6 shadow-2xl sm:rounded-locus-lg"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-locus-md border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                  <ImageIcon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2
                    id="wall-bg-modal-title"
                    className="font-display text-lg font-semibold text-[var(--text-primary)]"
                  >
                    Wall Background
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Choose a curated studio desk surface or upload your own wallpaper.
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close wall background settings"
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-locus-sm text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Segmented Tab Control */}
            <div
              role="tablist"
              aria-label="Backdrop source tabs"
              className="mt-5 grid grid-cols-2 gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'presets'}
                onClick={() => setTab('presets')}
                className={cn(
                  'min-h-[36px] rounded-locus-sm text-xs font-semibold transition',
                  tab === 'presets'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                )}
              >
                Built-in Presets (5)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'custom'}
                onClick={() => setTab('custom')}
                className={cn(
                  'min-h-[36px] rounded-locus-sm text-xs font-semibold transition',
                  tab === 'custom'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                )}
              >
                Custom Backdrop
              </button>
            </div>

            {/* Tab 1: 5 Built-in Presets */}
            {tab === 'presets' ? (
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {WALL_BACKDROP_PRESETS.map((preset) => {
                  const active = selectedBg.id === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`wall-preset-${preset.id}`}
                      onClick={() => {
                        onSelectBg({
                          id: preset.id,
                          name: preset.name,
                          type: 'preset',
                        });
                        onClose();
                      }}
                      style={getWallBackdropStyle(preset.id)}
                      className={cn(
                        'group relative flex h-24 flex-col items-start justify-end overflow-hidden rounded-locus-md border p-3 text-left transition hover:scale-[1.02]',
                        active
                          ? 'border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)]'
                          : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
                      )}
                    >
                      {active ? (
                        <span className="locus-accent-btn absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full shadow">
                          <Check className="h-3 w-3" aria-hidden="true" />
                        </span>
                      ) : null}

                      <span
                        className={cn(
                          'relative z-10 text-xs font-semibold leading-tight',
                          preset.isThemeAdaptive
                            ? 'text-[var(--text-primary)]'
                            : 'text-slate-100',
                        )}
                      >
                        {preset.name}
                      </span>
                      <span
                        className={cn(
                          'relative z-10 mt-0.5 text-[10px] leading-tight',
                          preset.isThemeAdaptive
                            ? 'text-[var(--text-muted)]'
                            : 'text-slate-300/80',
                        )}
                      >
                        {preset.subtitle}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              /* Tab 2: Custom File Upload + Direct URL */
              <div className="mt-4 space-y-4">
                <div className="flex flex-col items-center justify-center rounded-locus-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-pill-track)] p-5 text-center">
                  <Upload
                    className="h-7 w-7 text-[var(--accent-primary)]"
                    aria-hidden="true"
                  />
                  <p className="mt-2 text-xs font-semibold text-[var(--text-primary)]">
                    Upload Custom Image
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    PNG, JPG, or WebP stored locally on your device
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <FlowButton
                    variant="secondary"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-3"
                  >
                    Browse Device
                  </FlowButton>
                </div>

                <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
                  <span className="h-px flex-1 bg-[var(--border-subtle)]" />
                  <span>or paste direct URL</span>
                  <span className="h-px flex-1 bg-[var(--border-subtle)]" />
                </div>

                <form onSubmit={handleUrlSubmit} noValidate className="space-y-2.5">
                  <label
                    htmlFor="wall-custom-bg-url"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Direct Image URL
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Link2
                        className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                        aria-hidden="true"
                      />
                      <input
                        id="wall-custom-bg-url"
                        type="url"
                        value={customUrl}
                        onChange={(e) => {
                          setCustomUrl(e.target.value);
                          if (urlError) setUrlError(null);
                        }}
                        placeholder="https://example.com/study-desk.jpg"
                        className="min-h-[40px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] pr-3 pl-9 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                      />
                    </div>
                    <FlowButton type="submit" variant="accent" size="sm">
                      Apply
                    </FlowButton>
                  </div>
                  {urlError ? (
                    <p role="alert" className="text-xs font-medium text-rose-500">
                      {urlError}
                    </p>
                  ) : null}
                </form>
              </div>
            )}

            <div className="mt-5 flex justify-end border-t border-[var(--border-subtle)] pt-3.5">
              <FlowButton variant="ghost" size="sm" onClick={onClose}>
                Done
              </FlowButton>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
