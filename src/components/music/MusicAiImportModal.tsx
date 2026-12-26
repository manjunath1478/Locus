import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Disc3,
  ExternalLink,
  Music2,
  Sparkles,
  X,
} from 'lucide-react';
import { pushSmartToast } from '@/components/ui/SmartToast';
import {
  buildMusicAiPrompt,
  parseAiMixtapeImport,
} from '@/lib/musicUtils';
import { cn } from '@/lib/utils';
import { useMusicStore } from '@/stores/useMusicStore';

export interface MusicAiImportModalProps {
  open: boolean;
  onClose: () => void;
  existingPlaylistNames: readonly string[];
  onImported?: (playlistId: string, summary: string) => void;
}

const AI_LINKS = [
  { id: 'chatgpt', label: 'ChatGPT', href: 'https://chatgpt.com/' },
  { id: 'claude', label: 'Claude', href: 'https://claude.ai/new' },
] as const;

async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
  return false;
}

export function MusicAiImportModal({
  open,
  onClose,
  existingPlaylistNames,
  onImported,
}: MusicAiImportModalProps) {
  const importMixtapeFromParsedJson = useMusicStore(
    (s) => s.importMixtapeFromParsedJson,
  );

  const [step, setStep] = useState<1 | 2>(1);
  const [mood, setMood] = useState('Late-night deep focus instrumental');
  const [durationMins, setDurationMins] = useState(90);
  const [rawJson, setRawJson] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setRawJson('');
    setCopiedPrompt(false);
    setImporting(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const promptText = useMemo(
    () =>
      buildMusicAiPrompt({
        mood,
        durationMins,
        existingPlaylistNames,
      }),
    [mood, durationMins, existingPlaylistNames],
  );

  const parsed = useMemo(() => {
    if (!rawJson.trim()) return null;
    return parseAiMixtapeImport(rawJson);
  }, [rawJson]);

  if (!open || typeof document === 'undefined') return null;

  const handleCopyPrompt = async () => {
    const ok = await copyText(promptText);
    if (ok) {
      setCopiedPrompt(true);
      pushSmartToast('Mixtape prompt copied. Paste into ChatGPT or Claude.', 'success');
      window.setTimeout(() => setCopiedPrompt(false), 2200);
    }
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setRawJson(text);
    } catch {
      pushSmartToast('Press Ctrl+V / Cmd+V in the box below to paste.', 'info');
    }
  };

  const handleConfirmImport = async () => {
    if (!parsed || !parsed.ok || importing) return;
    setImporting(true);
    try {
      const res = await importMixtapeFromParsedJson(parsed);
      if (!res.ok || !res.playlist) {
        pushSmartToast(res.error ?? 'Could not import mixtape.', 'info');
        return;
      }
      const msg = `Recorded "${res.playlist.name}" (${res.addedTracks ?? parsed.tracks.length} tracks).`;
      pushSmartToast(msg, 'success');
      onImported?.(res.playlist.id, msg);
      onClose();
    } finally {
      setImporting(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AI Import Study Mixtape"
      data-testid="music-ai-import-modal"
      className="fixed inset-0 z-[95] flex items-center justify-center p-4"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-black/65 backdrop-blur-sm"
      />

      <div className="locus-overlay-safe relative z-10 flex max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-locus-lg border border-[var(--border-strong)] shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                AI Mixtape Builder
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Zero-cost prompt &amp; JSON import · No API keys needed
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Stepper */}
        <div className="grid grid-cols-2 gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/60 px-5 py-2.5 text-xs">
          <button
            type="button"
            onClick={() => setStep(1)}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-locus-sm py-1.5 font-semibold transition',
              step === 1
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            )}
          >
            <span>1. Copy Prompt</span>
          </button>
          <button
            type="button"
            onClick={() => setStep(2)}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-locus-sm py-1.5 font-semibold transition',
              step === 2
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            )}
          >
            <span>2. Paste Mixtape JSON</span>
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {step === 1 ? (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="ai-mixtape-mood"
                    className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
                  >
                    Study Vibe / Genre
                  </label>
                  <input
                    id="ai-mixtape-mood"
                    type="text"
                    value={mood}
                    onChange={(e) => setMood(e.target.value)}
                    placeholder="Lo-fi, ambient synth, classical piano..."
                    className="h-9 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ai-mixtape-duration"
                    className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]"
                  >
                    Target Length (min)
                  </label>
                  <input
                    id="ai-mixtape-duration"
                    type="number"
                    min={15}
                    max={360}
                    step={15}
                    value={durationMins}
                    onChange={(e) =>
                      setDurationMins(Math.max(15, Number(e.target.value) || 60))
                    }
                    className="h-9 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3">
                <pre className="max-h-48 overflow-y-auto font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-[var(--text-secondary)]">
                  {promptText}
                </pre>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  data-testid="music-ai-copy-prompt-btn"
                  onClick={() => void handleCopyPrompt()}
                  className="locus-accent-btn inline-flex h-9 items-center gap-1.5 rounded-locus-sm px-4 text-xs font-semibold"
                >
                  {copiedPrompt ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{copiedPrompt ? 'Copied Prompt' : 'Copy Prompt'}</span>
                </button>

                <div className="flex flex-wrap items-center gap-1.5">
                  {AI_LINKS.map((link) => (
                    <a
                      key={link.id}
                      href={link.href}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-8 items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                    >
                      <span>{link.label}</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  Paste JSON returned by your AI assistant
                </span>
                <button
                  type="button"
                  onClick={() => void handlePasteClipboard()}
                  className="inline-flex h-7 items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <ClipboardPaste className="h-3 w-3" aria-hidden="true" />
                  <span>Paste</span>
                </button>
              </div>

              <textarea
                data-testid="music-ai-json-input"
                rows={7}
                value={rawJson}
                onChange={(e) => setRawJson(e.target.value)}
                placeholder='{"schema":"locus-playlist-v1","name":"Midnight Focus","tracks":[...]}'
                className="w-full resize-none rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />

              {parsed && !parsed.ok ? (
                <div className="flex items-start gap-2 rounded-locus-sm border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-700 [[data-mode=extra-dark]_&]:text-rose-300">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{parsed.error}</span>
                </div>
              ) : null}

              {parsed && parsed.ok ? (
                <div
                  data-testid="music-ai-preview-card"
                  className="space-y-2 rounded-locus-md border border-emerald-500/35 bg-emerald-500/10 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span>{parsed.name}</span>
                    </span>
                    <span className="font-mono text-[11px] text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-300">
                      {parsed.tracks.length} tracks ready
                    </span>
                  </div>
                  <div className="max-h-28 space-y-1 overflow-y-auto text-xs text-[var(--text-primary)]">
                    {parsed.tracks.map((tr, i) => (
                      <div key={`${tr.title}-${i}`} className="flex items-center gap-2 truncate">
                        <Music2 className="h-3 w-3 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
                        <span className="truncate font-medium">{tr.title}</span>
                        <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                          {tr.artist}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-5 py-3.5">
          {step === 1 ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="h-9 rounded-locus-sm px-3 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="locus-accent-btn inline-flex h-9 items-center gap-1.5 rounded-locus-sm px-4 text-xs font-semibold"
              >
                <span>Next: Paste JSON</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex h-9 items-center gap-1.5 rounded-locus-sm px-3 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back</span>
              </button>
              <button
                type="button"
                data-testid="music-ai-confirm-import-btn"
                disabled={!parsed || !parsed.ok || importing}
                onClick={() => void handleConfirmImport()}
                className="locus-accent-btn inline-flex h-9 items-center gap-1.5 rounded-locus-sm px-4 text-xs font-semibold disabled:opacity-45"
              >
                <Disc3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{importing ? 'Importing…' : 'Record Mixtape'}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
