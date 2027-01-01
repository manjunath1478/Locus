import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileAudio,
  FileText,
  Loader2,
  Mic,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { completeAi } from '@/lib/ai/client';
import {
  transcribeAudioFileWithTinyAsr,
  type TinyAsrFileResult,
} from '@/lib/lumi/tinyAsrEngine';
import {
  TINYASR_LANG_OPTIONS,
  formatTimestampMmSs,
  formatTranscriptToMarkdown,
  getAllCachedTinyAsrPacks,
  getTinyAsrPackMeta,
  isTinyAsrSupportedInBrowser,
  mapLangToTinyAsrPack,
  type TinyAsrDownloadProgress,
  type TinyAsrLangCode,
  type TinyAsrPackId,
} from '@/lib/lumi/tinyAsrPacks';
import { cn } from '@/lib/utils';

interface AudioLectureTranscriberModalProps {
  open: boolean;
  onClose: () => void;
  defaultContextTitle?: string;
  onSaveToNotes?: (payload: { title: string; content: string }) => Promise<void> | void;
}

export function AudioLectureTranscriberModal({
  open,
  onClose,
  defaultContextTitle,
  onSaveToNotes,
}: AudioLectureTranscriberModalProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState(defaultContextTitle ?? '');
  const [lang, setLang] = useState<TinyAsrLangCode>('en');
  const [showMoreLangs, setShowMoreLangs] = useState(false);
  const [cachedPacks, setCachedPacks] = useState<Record<TinyAsrPackId, boolean>>({
    'en-ru-uk': false,
    'hi-mr-ur': false,
    'ta-te-kn-ml': false,
    'gu-bn-pa-si-or-as': false,
  });
  const [busy, setBusy] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<TinyAsrDownloadProgress | null>(null);
  const [transcribePct, setTranscribePct] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TinyAsrFileResult | null>(null);
  const [cleanedText, setCleanedText] = useState<string | null>(null);
  const [cleaningAi, setCleaningAi] = useState(false);
  const [copied, setCopied] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    void getAllCachedTinyAsrPacks().then(setCachedPacks);
  }, [open]);

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      abortRef.current = null;
    }
  }, [open]);

  if (!open) return null;

  const supported = isTinyAsrSupportedInBrowser();
  const activePackId = mapLangToTinyAsrPack(lang);
  const activePackMeta = getTinyAsrPackMeta(activePackId);
  const isPackCached = cachedPacks[activePackId];

  const handlePickFile = (file: File | null) => {
    if (!file) return;
    setSelectedFile(file);
    setResult(null);
    setCleanedText(null);
    setError(null);
    setSavedNotice(false);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ''));
    }
  };

  const handleTranscribe = async () => {
    if (!selectedFile || busy) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    setBusy(true);
    setError(null);
    setResult(null);
    setCleanedText(null);
    setTranscribePct(0);
    setDownloadProgress(null);

    try {
      const res = await transcribeAudioFileWithTinyAsr(selectedFile, {
        lang,
        contextTitle: title.trim() || selectedFile.name,
        signal: ctrl.signal,
        onDownloadProgress: (p) => setDownloadProgress(p),
        onTranscribeProgress: (pct) => {
          setDownloadProgress(null);
          setTranscribePct(pct);
        },
      });
      setResult(res);
      const refreshed = await getAllCachedTinyAsrPacks();
      setCachedPacks(refreshed);
    } catch (err) {
      if (!ctrl.signal.aborted) {
        setError(err instanceof Error ? err.message : 'Audio transcription failed.');
      }
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  };

  const handleCopy = async () => {
    const payload = cleanedText ?? result?.text ?? '';
    if (!payload) return;
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleDownloadSrt = () => {
    if (!result?.srt) return;
    const blob = new Blob([result.srt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(title.trim() || 'lecture-transcript').replace(/[^a-z0-9-_]+/gi, '_')}.srt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleAiPolish = async () => {
    if (!result?.text || cleaningAi) return;
    setCleaningAi(true);
    setError(null);
    try {
      const polished = await completeAi([
        {
          role: 'system',
          content:
            'You clean lecture audio transcripts into crisp study notes. Fix technical/CS spellings (like Dijkstra, AVL tree, C++, SQL, React), keep all concepts accurate, and return concise Markdown sections with key takeaways.',
        },
        {
          role: 'user',
          content: `Lecture Title: ${title.trim() || 'Recorded Lecture'}\n\nTranscript:\n${result.text.slice(0, 14000)}`,
        },
      ]);
      if (polished?.trim()) {
        setCleanedText(polished.trim());
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI polish requires an internet connection.');
    } finally {
      setCleaningAi(false);
    }
  };

  const handleSave = async () => {
    if (!result || !onSaveToNotes || savingNote) return;
    setSavingNote(true);
    try {
      const finalTitle = title.trim() || selectedFile?.name.replace(/\.[^.]+$/, '') || 'Lecture Transcript';
      const content = cleanedText
        ? cleanedText
        : formatTranscriptToMarkdown(finalTitle, result.segments, result.text);
      await onSaveToNotes({ title: finalTitle, content });
      setSavedNotice(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save note.');
    } finally {
      setSavingNote(false);
    }
  };

  const pinnedLangs = TINYASR_LANG_OPTIONS.filter((l) => l.pinned);
  const extraLangs = TINYASR_LANG_OPTIONS.filter((l) => !l.pinned);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Transcribe Audio Lecture with TinyASR"
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-locus-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm bg-[var(--accent-soft)] text-[var(--accent-primary)]">
              <FileAudio className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                Transcribe Audio Lecture · TinyASR Offline
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                100% local in your browser · ₹0 server cost · Word timestamps &amp; .srt export
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              abortRef.current?.abort();
              onClose();
            }}
            aria-label="Close transcriber"
            className="rounded-full p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
          {!supported && (
            <div className="rounded-locus-md border border-amber-500/30 bg-amber-500/10 p-3 text-amber-700 dark:text-amber-300">
              Your browser does not support WebAssembly SIMD required for TinyASR offline transcription. Try Chrome, Edge, Brave, or Safari 16.4+.
            </div>
          )}

          {/* Title + File Dropzone */}
          <div className="space-y-2.5">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                Lecture Title (improves technical term accuracy)
              </span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. DSA Lecture 12 — Dijkstra & Shortest Paths"
                className="w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
              />
            </label>

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0] ?? null;
                handlePickFile(file);
              }}
              className="flex flex-col items-center justify-center gap-2 rounded-locus-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-5 text-center"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm,.aac"
                className="hidden"
                onChange={(e) => handlePickFile(e.target.files?.[0] ?? null)}
              />
              <Upload className="h-5 w-5 text-[var(--accent-primary)]" aria-hidden="true" />
              {selectedFile ? (
                <div className="space-y-0.5">
                  <p className="font-semibold text-[var(--text-primary)]">{selectedFile.name}</p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB · Ready to transcribe offline
                  </p>
                </div>
              ) : (
                <div className="space-y-0.5">
                  <p className="font-medium text-[var(--text-primary)]">
                    Drop a recorded lecture (.mp3, .wav, .m4a, .ogg, .webm)
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Audio stays strictly on your device — never uploaded anywhere
                  </p>
                </div>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
              >
                {selectedFile ? 'Choose another audio file' : 'Select Audio File'}
              </button>
            </div>
          </div>

          {/* Language Selector (Pinned English / Hindi / Kannada + Expandable Indian Languages) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                Spoken Language
              </span>
              <span className="text-[10px] text-[var(--text-muted)]">
                {isPackCached
                  ? `${activePackMeta.shortLabel} pack cached offline`
                  : `Auto-downloads ${activePackMeta.sizeHint} pack once`}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {pinnedLangs.map((item) => (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => setLang(item.code)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-[11px] font-medium transition',
                    lang === item.code
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowMoreLangs((prev) => !prev)}
                className="rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                {showMoreLangs ? 'Hide Indian languages' : '+ More Indian languages'}
              </button>
            </div>

            {showMoreLangs && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {extraLangs.map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => setLang(item.code)}
                    className={cn(
                      'rounded-full border px-2.5 py-1 text-[11px] font-medium transition',
                      lang === item.code
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Progress */}
          {busy && (
            <div className="space-y-1.5 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <div className="flex items-center justify-between text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-primary)]" aria-hidden="true" />
                  {downloadProgress
                    ? downloadProgress.label
                    : `Transcribing locally (${transcribePct}%)…`}
                </span>
                <span className="font-semibold tabular-nums text-[var(--text-secondary)]">
                  {downloadProgress ? `${downloadProgress.percent}%` : `${transcribePct}%`}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-pill-track)]">
                <div
                  className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-150"
                  style={{
                    width: `${Math.max(4, downloadProgress ? downloadProgress.percent : transcribePct)}%`,
                  }}
                />
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-locus-md border border-rose-500/30 bg-rose-500/10 p-3 text-[11px] font-medium text-rose-600 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Transcript Output */}
          {result && (
            <div className="space-y-2.5 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[var(--text-primary)]">
                  {cleanedText ? 'AI-Polished Study Notes' : 'Timestamped Transcript'} ·{' '}
                  {formatTimestampMmSs(result.durationSec)} audio
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[10px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
                  >
                    {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadSrt}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[10px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
                  >
                    <Download className="h-3 w-3" />
                    <span>.SRT</span>
                  </button>
                  <button
                    type="button"
                    disabled={cleaningAi}
                    onClick={() => void handleAiPolish()}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)]/50 px-2.5 py-1 text-[10px] font-semibold text-[var(--accent-primary)] hover:opacity-90 disabled:opacity-50"
                  >
                    {cleaningAi ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                    <span>{cleaningAi ? 'Polishing…' : 'AI Study Polish'}</span>
                  </button>
                </div>
              </div>

              {cleanedText ? (
                <pre className="max-h-60 overflow-y-auto whitespace-pre-wrap rounded-locus-sm bg-[var(--bg-elevated)] p-3 font-sans text-xs leading-relaxed text-[var(--text-primary)]">
                  {cleanedText}
                </pre>
              ) : result.segments.length > 0 ? (
                <div className="max-h-60 space-y-1.5 overflow-y-auto rounded-locus-sm bg-[var(--bg-elevated)] p-3">
                  {result.segments.map((seg, i) => (
                    <div key={i} className="flex gap-2.5 leading-relaxed">
                      <span className="shrink-0 font-mono text-[10px] font-semibold text-[var(--accent-primary)]">
                        [{formatTimestampMmSs(seg.start)}]
                      </span>
                      <span className="text-[var(--text-primary)]">{seg.text}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded-locus-sm bg-[var(--bg-elevated)] p-3 text-[var(--text-secondary)]">
                  {result.text || 'No speech detected in this audio file.'}
                </p>
              )}

              {savedNotice && (
                <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  Saved to your Library Notes!
                </p>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-5 py-3">
          <button
            type="button"
            onClick={() => {
              abortRef.current?.abort();
              onClose();
            }}
            className="rounded-full border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Close
          </button>

          <div className="flex items-center gap-2">
            {result && onSaveToNotes && (
              <button
                type="button"
                disabled={savingNote}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-primary)] hover:opacity-90 disabled:opacity-50"
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{savingNote ? 'Saving…' : 'Save to Library Notes'}</span>
              </button>
            )}
            <button
              type="button"
              disabled={!selectedFile || !supported || busy}
              onClick={() => void handleTranscribe()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-primary)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-contrast)] transition hover:opacity-90 disabled:opacity-45"
            >
              <Mic className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{busy ? 'Transcribing…' : result ? 'Re-Transcribe' : 'Transcribe Offline'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
