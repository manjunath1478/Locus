import { useEffect, useState } from 'react';
import { CheckCircle2, Download, Mic, X } from 'lucide-react';
import {
  ensureTinyAsrPackReady,
} from '@/lib/lumi/tinyAsrEngine';
import {
  getTinyAsrPackMeta,
  isTinyAsrPackCached,
  isTinyAsrSupportedInBrowser,
  mapLangToTinyAsrPack,
  type TinyAsrDownloadProgress,
} from '@/lib/lumi/tinyAsrPacks';
import { useLumiPreferencesStore } from '@/stores/lumiPreferencesStore';

interface TinyAsrFirstRunBannerProps {
  compact?: boolean;
}

export function TinyAsrFirstRunBanner({ compact = false }: TinyAsrFirstRunBannerProps) {
  const voiceLanguage = useLumiPreferencesStore((s) => s.voiceLanguage);
  const voiceSttEngine = useLumiPreferencesStore((s) => s.voiceSttEngine);
  const dismissed = useLumiPreferencesStore((s) => s.tinyAsrPromptDismissed);
  const setDismissed = useLumiPreferencesStore((s) => s.setTinyAsrPromptDismissed);
  const setVoiceSttEngine = useLumiPreferencesStore((s) => s.setVoiceSttEngine);

  const packId = mapLangToTinyAsrPack(voiceLanguage);
  const packMeta = getTinyAsrPackMeta(packId);

  const [supported] = useState(() => isTinyAsrSupportedInBrowser());
  const [checked, setChecked] = useState(false);
  const [cached, setCached] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<TinyAsrDownloadProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [justInstalled, setJustInstalled] = useState(false);

  useEffect(() => {
    if (!supported) {
      setChecked(true);
      return;
    }
    let alive = true;
    void isTinyAsrPackCached(packId).then((isCached) => {
      if (!alive) return;
      setCached(isCached);
      setChecked(true);
    });
    return () => {
      alive = false;
    };
  }, [packId, supported]);

  if (!supported || !checked) return null;
  if (justInstalled) {
    return (
      <div
        data-testid="tinyasr-ready-banner"
        className="flex items-center justify-between gap-2 rounded-locus-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-700 dark:text-emerald-300"
      >
        <span className="inline-flex items-center gap-1.5 font-medium">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          TinyASR ({packMeta.shortLabel}) installed — Lumi voice now runs 100% offline.
        </span>
        <button
          type="button"
          onClick={() => setJustInstalled(false)}
          aria-label="Close notice"
          className="rounded p-0.5 opacity-70 hover:opacity-100"
        >
          <X className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>
    );
  }
  if (cached || dismissed || voiceSttEngine !== 'tinyasr') return null;

  const handleInstall = async () => {
    if (downloading) return;
    setDownloading(true);
    setError(null);
    setProgress({ percent: 2, stage: 'runtime', label: 'Starting TinyASR setup…' });
    try {
      await ensureTinyAsrPackReady(packId, (p) => setProgress(p));
      setVoiceSttEngine('tinyasr');
      setCached(true);
      setJustInstalled(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed. Check your connection.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      data-testid="tinyasr-install-banner"
      className="rounded-locus-md border border-[var(--accent-border)] bg-[var(--accent-soft)]/45 px-3 py-2 text-[11px] text-[var(--text-primary)]"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent-primary)] text-[var(--accent-contrast)]">
            <Mic className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="font-semibold leading-snug">
              Install Lumi Offline Voice · {packMeta.shortLabel} ({packMeta.sizeHint})
            </p>
            {!compact && (
              <p className="mt-0.5 text-[10px] leading-relaxed text-[var(--text-secondary)]">
                One-time {packMeta.sizeHint} TinyASR download gives instant, private offline speech-to-text in Lumi, Notes &amp; Lecture Transcriber.
              </p>
            )}
          </div>
        </div>
        {!downloading && (
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Dismiss offline voice setup"
            className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {downloading && progress ? (
        <div className="mt-2 space-y-1">
          <div className="flex items-center justify-between text-[10px] text-[var(--text-secondary)]">
            <span className="truncate">{progress.label}</span>
            <span className="font-semibold tabular-nums">{progress.percent}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-pill-track)]">
            <div
              className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-150"
              style={{ width: `${Math.max(4, progress.percent)}%` }}
            />
          </div>
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="tinyasr-install-primary-btn"
            onClick={() => void handleInstall()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-primary)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-contrast)] transition hover:opacity-90"
          >
            <Download className="h-3 w-3" aria-hidden="true" />
            <span>Install Now ({packMeta.sizeHint})</span>
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="rounded-full px-2 py-1 text-[10px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            Later
          </button>
        </div>
      )}

      {error && (
        <p className="mt-1.5 text-[10px] font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
    </div>
  );
}
