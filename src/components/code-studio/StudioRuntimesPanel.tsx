import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  HardDrive,
  Loader2,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  formatBytesReadable,
  sharedClangToolchainController,
  type ClangToolchainSnapshot,
} from '@/lib/codeLabClangWasm';
import { cn } from '@/lib/utils';
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';

export interface StudioRuntimesPanelProps {
  onDownloadClang: () => void;
  onCancelClangDownload: () => void;
  onClearClangCache: () => void;
}

export function StudioRuntimesPanel({
  onDownloadClang,
  onCancelClangDownload,
  onClearClangCache,
}: StudioRuntimesPanelProps) {
  const { requestDelete, dialogProps } = useDeleteConfirmation();
  const [clang, setClang] = useState<ClangToolchainSnapshot>(() =>
    sharedClangToolchainController.getSnapshot(),
  );

  useEffect(() => {
    const unsubscribe = sharedClangToolchainController.subscribe(setClang);
    // Inspect local CacheStorage status only — zero network traffic
    void sharedClangToolchainController.refreshCacheStatus();
    return unsubscribe;
  }, []);

  const isDownloading =
    clang.status === 'downloading' || clang.status === 'verifying';

  return (
    <div
      data-testid="studio-runtimes-panel"
      className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-2.5 text-xs"
    >
      <div className="flex items-center justify-between">
        <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
          Execution Runtimes
        </span>
        <Cpu className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
      </div>

      {/* Built-in Browser Sandboxes */}
      <div className="space-y-1.5">
        {(
          [
            {
              name: 'JavaScript & TypeScript',
              detail: 'Official TS compiler + isolated Web Worker',
              state: 'Ready',
              tone: 'ready' as const,
            },
            {
              name: 'HTML / CSS Preview',
              detail: 'Locked sandbox iframe renderer',
              state: 'Ready',
              tone: 'ready' as const,
            },
            {
              name: 'Python 3 (Pyodide WASM)',
              detail: 'Isolated worker · downloads only on Run',
              state: 'On-Demand',
              tone: 'lazy' as const,
            },
          ] as const
        ).map((rt) => (
          <div
            key={rt.name}
            className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-[var(--text-primary)]">
                {rt.name}
              </span>
              <span
                className={cn(
                  'font-mono text-[10px] font-semibold',
                  rt.tone === 'ready'
                    ? 'text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-400'
                    : 'text-[var(--accent-primary)]',
                )}
              >
                {rt.state}
              </span>
            </div>
            <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
              {rt.detail}
            </p>
          </div>
        ))}
      </div>

      {/* Explicit Lazy C / C++ Clang WASM Toolchain Card */}
      <div
        data-testid="studio-clang-runtime-card"
        className="space-y-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-semibold text-[var(--text-primary)]">
              C &amp; C++ (Clang / LLVM WASM)
            </p>
            <p className="font-mono text-[10px] text-[var(--text-muted)]">
              {clang.manifest.version} · Est.{' '}
              {formatBytesReadable(clang.manifest.estimatedSizeBytes)}
            </p>
          </div>
          <span
            data-testid="studio-clang-experimental-status"
            className={cn(
              'shrink-0 font-mono text-[10px] font-semibold',
              clang.experimental
                ? 'text-amber-700 [[data-mode=extra-dark]_&]:text-amber-300'
                : 'text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-400',
            )}
          >
            {clang.experimental ? 'Experimental' : 'Verified'}
          </span>
        </div>

        <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
          Downloads strictly on explicit click—never silently. Cached in browser
          CacheStorage where supported.
        </p>

        {/* Streaming Progress & Cancellation */}
        {isDownloading ? (
          <div
            data-testid="studio-clang-progress"
            className="space-y-1.5 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2"
          >
            <div className="flex items-center justify-between font-mono text-[10px] tabular-nums">
              <span className="inline-flex items-center gap-1 text-[var(--accent-primary)]">
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                {clang.status === 'verifying'
                  ? 'Verifying SHA-256...'
                  : 'Downloading...'}
              </span>
              <span>
                {formatBytesReadable(clang.bytesLoaded)}
                {clang.bytesTotal
                  ? ` / ${formatBytesReadable(clang.bytesTotal)}`
                  : ''}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
              <div
                className="h-full bg-[var(--accent-primary)] transition-all"
                style={{ width: `${clang.progressPercent ?? 15}%` }}
              />
            </div>
            <button
              type="button"
              data-testid="studio-clang-cancel-btn"
              onClick={onCancelClangDownload}
              className="inline-flex h-6 w-full items-center justify-center gap-1 rounded border border-rose-500/40 bg-rose-500/10 font-mono text-[10px] font-semibold text-rose-600 [[data-mode=extra-dark]_&]:text-rose-300"
            >
              <XCircle className="h-3 w-3" aria-hidden="true" />
              <span>Cancel Download</span>
            </button>
          </div>
        ) : null}

        {/* Cache & SHA-256 Integrity Readout */}
        <div className="space-y-1 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2 font-mono text-[10px]">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
              <HardDrive className="h-3 w-3" aria-hidden="true" />
              Cache
            </span>
            <span
              data-testid="studio-clang-cache-status"
              className="tabular-nums text-[var(--text-primary)]"
            >
              {clang.cached
                ? `Cached (${formatBytesReadable(clang.cachedBytes)})`
                : 'Not cached'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              Integrity
            </span>
            <span
              data-testid="studio-clang-integrity-status"
              className={cn(
                clang.integrityStatus === 'verified'
                  ? 'text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-400'
                  : clang.integrityStatus === 'mismatch'
                    ? 'text-rose-600 [[data-mode=extra-dark]_&]:text-rose-400'
                    : 'text-[var(--text-secondary)]',
              )}
            >
              {clang.integrityStatus === 'verified'
                ? 'SHA-256 Verified'
                : clang.integrityStatus === 'mismatch'
                  ? 'Hash Mismatch'
                  : clang.integrityStatus === 'unverified-upstream'
                    ? 'SHA-256 Computed'
                    : clang.integrityStatus === 'verifying'
                      ? 'Verifying...'
                      : 'Unchecked'}
            </span>
          </div>
          {clang.computedSha256 ? (
            <p className="truncate text-[9px] text-[var(--text-muted)]">
              sha256: {clang.computedSha256.slice(0, 24)}…
            </p>
          ) : null}
        </div>

        {/* 5-Point Honest Verification Checklist */}
        <div className="space-y-1">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Live Verification Gate
          </p>
          <div className="grid grid-cols-2 gap-1 font-mono text-[10px]">
            {(
              [
                ['compile', 'Compile'],
                ['run', 'Run'],
                ['stdin', 'Stdin'],
                ['timeout', 'Timeout'],
                ['terminate', 'Terminate'],
              ] as const
            ).map(([key, label]) => {
              const passed = clang.verificationChecks[key];
              return (
                <div
                  key={key}
                  className="flex items-center gap-1 text-[var(--text-secondary)]"
                >
                  <CheckCircle2
                    className={cn(
                      'h-3 w-3 shrink-0',
                      passed
                        ? 'text-emerald-500'
                        : 'text-[var(--border-strong)]',
                    )}
                    aria-hidden="true"
                  />
                  <span>{label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {clang.lastError ? (
          <div className="flex items-start gap-1.5 rounded-locus-xs border border-amber-500/35 bg-amber-500/10 p-2 text-[10px] text-amber-800 [[data-mode=extra-dark]_&]:text-amber-200">
            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
            <span>{clang.lastError}</span>
          </div>
        ) : null}

        {/* Explicit User Actions */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="studio-clang-download-btn"
            disabled={isDownloading}
            onClick={onDownloadClang}
            className="locus-accent-btn inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-locus-xs px-2 text-[11px] font-semibold whitespace-nowrap disabled:opacity-50"
          >
            <Download className="h-3 w-3" aria-hidden="true" />
            <span>
              {clang.cached ? 'Verify Toolchain' : 'Download Toolchain'}
            </span>
          </button>
          {clang.cached ? (
            <button
              type="button"
              data-testid="studio-clang-clear-cache-btn"
              onClick={() =>
                requestDelete({
                  title: 'Clear C / C++ runtime cache?',
                  description: 'Remove the locally cached C / C++ toolchain? It can be re-downloaded later.',
                  confirmLabel: 'Clear Cache',
                  onConfirm: onClearClangCache,
                })
              }
              title="Clear cached Clang WASM runtime"
              aria-label="Clear cached Clang WASM runtime"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-rose-500"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Java Local-Only Honest Note */}
      <div className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-[var(--text-primary)]">Java</span>
          <span className="font-mono text-[10px] font-semibold text-amber-700 [[data-mode=extra-dark]_&]:text-amber-300">
            Experimental
          </span>
        </div>
        <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
          Local-only scratchpad. Export workspace ZIP to run with your local JDK.
        </p>
      </div>
      <ConfirmDeleteDialog {...dialogProps} />
    </div>
  );
}
