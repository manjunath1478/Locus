import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from '@tanstack/react-router';
import { Code2, Maximize2, Play } from 'lucide-react';
import { BatchCodeStudio } from '@/components/code-studio/BatchCodeStudio';
import { formatTimestamp } from '@/lib/youtube';
import { usePlayerStore } from '@/stores/usePlayerStore';

export interface BatchCodeLabProps {
  batchId: string;
  courseTitle?: string;
  workspaceIds?: string[];
  videoId: string;
  videoTitle: string;
}

export function BatchCodeLab({
  batchId,
  courseTitle = 'Batchify Course',
  workspaceIds = [],
  videoId,
  videoTitle,
}: BatchCodeLabProps) {
  const navigate = useNavigate();
  const currentTimeSec = usePlayerStore((s) => s.currentTime);
  const [focusOpen, setFocusOpen] = useState(false);

  // Close Focus Split overlay on Escape only when no inner studio dialog (Command Palette / Shortcuts) is open
  useEffect(() => {
    if (!focusOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const innerDialog = document.querySelector(
          '[data-testid="studio-command-palette-overlay"], [data-testid="studio-quick-open-overlay"], [data-testid="studio-shortcuts-modal"]',
        );
        if (innerDialog) return;
        setFocusOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusOpen]);

  const handleOpenStandalone = () => {
    setFocusOpen(false);
    void navigate({
      to: '/batches/$batchId/studio',
      params: { batchId },
      search: { v: videoId },
    });
  };

  return (
    <div data-testid="batch-code-lab" className="w-full">
      {/* Mode 1: Compact Integrated Studio (unmounted while Focus is open so only one Monaco instance runs,
          while useCodeStudioStore preserves exact editor groups, active files, layout & terminals seamlessly) */}
      {!focusOpen ? (
        <BatchCodeStudio
          batchId={batchId}
          courseTitle={courseTitle}
          workspaceIds={workspaceIds}
          videoId={videoId}
          videoTitle={videoTitle}
          currentTimeSec={currentTimeSec}
          mode="integrated"
          onEnterFocus={() => setFocusOpen(true)}
          onOpenStandalone={handleOpenStandalone}
        />
      ) : (
        <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-6 text-center">
          <p className="text-xs text-[var(--text-secondary)]">
            Code Studio is open in Focus mode with your live editor groups and terminal state preserved.
          </p>
          <button
            type="button"
            onClick={() => setFocusOpen(false)}
            className="inline-flex h-8 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-border)]"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Return to Integrated View</span>
          </button>
        </div>
      )}

      {/* Mode 2: Focus Split Overlay (.locus-overlay-safe, keeps lecture context visible) */}
      {focusOpen && typeof document !== 'undefined'
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Code Studio Focus — ${courseTitle}`}
              data-testid="code-studio-focus-overlay"
              className="locus-overlay-safe fixed inset-0 z-50 flex flex-col gap-3 bg-black/70 p-3 backdrop-blur-sm sm:p-5"
            >
              {/* Compact Lecture Context Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs shadow-[var(--shadow-card)]">
                <div className="flex min-w-0 items-center gap-2">
                  <Code2
                    className="h-4 w-4 shrink-0 text-[var(--accent-primary)]"
                    aria-hidden="true"
                  />
                  <span className="truncate font-semibold text-[var(--text-primary)]">
                    {courseTitle}
                  </span>
                  <span className="text-[var(--text-muted)]">·</span>
                  <span className="truncate text-[var(--text-secondary)]">
                    {videoTitle}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2 py-0.5 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                    <Play className="h-2.5 w-2.5" aria-hidden="true" />
                    {formatTimestamp(Math.max(0, Math.floor(currentTimeSec)))}
                  </span>
                </div>
                <span className="font-mono text-[10px] text-[var(--text-muted)]">
                  Esc to return to player
                </span>
              </div>

              <div className="min-h-0 flex-1">
                <BatchCodeStudio
                  batchId={batchId}
                  courseTitle={courseTitle}
                  workspaceIds={workspaceIds}
                  videoId={videoId}
                  videoTitle={videoTitle}
                  currentTimeSec={currentTimeSec}
                  mode="focus"
                  onExitFocus={() => setFocusOpen(false)}
                  onOpenStandalone={handleOpenStandalone}
                />
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
