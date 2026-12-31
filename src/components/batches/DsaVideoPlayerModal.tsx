import { useEffect, useMemo } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { LocusPlayer } from '@/components/player/LocusPlayer';
import {
  buildLeetCodeUrl,
  buildYouTubeSearchUrl,
  type DsaProblem,
} from '@/data/dsaSheetsCatalog';
import { buildYouTubeWatchUrl } from '@/lib/youtube';
import type { BatchVideo } from '@/types/database';

interface DsaVideoPlayerModalProps {
  problem: DsaProblem | null;
  onClose: () => void;
}

export function DsaVideoPlayerModal({ problem, onClose }: DsaVideoPlayerModalProps) {
  useEffect(() => {
    if (!problem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [problem, onClose]);

  const syntheticVideo = useMemo<BatchVideo | null>(() => {
    if (!problem?.youtubeId) return null;
    const now = new Date().toISOString();
    return {
      id: `dsa-yt-${problem.id}`,
      batch_id: 'dsa-sheets',
      user_id: 'local',
      title: `${problem.title} — Tutorial`,
      source_type: 'youtube',
      youtube_id: problem.youtubeId,
      storage_path: null,
      thumbnail_url: `https://i.ytimg.com/vi/${problem.youtubeId}/hqdefault.jpg`,
      duration_sec: 0,
      position: 0,
      linked_material_id: null,
      last_watched_sec: 0,
      is_completed: false,
      completed_at: null,
      created_at: now,
      updated_at: now,
    };
  }, [problem]);

  if (!problem || !syntheticVideo || !problem.youtubeId) return null;

  const watchUrl = buildYouTubeWatchUrl(problem.youtubeId);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Watch tutorial for ${problem.title}`}
      data-testid="dsa-video-player-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex w-full max-w-4xl flex-col overflow-hidden rounded-locus-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-3">
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-semibold text-[var(--text-primary)] sm:text-base">
              {problem.title}
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">
              {problem.difficulty} · {problem.pattern} · LOCUS Player
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {problem.leetcodeSlug ? (
              <a
                href={buildLeetCodeUrl(problem.leetcodeSlug)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[11px] font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]"
              >
                <span>LeetCode</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            ) : null}
            <a
              href={watchUrl || buildYouTubeSearchUrl(problem.title)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
            >
              <span>YouTube</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close tutorial player"
              className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="bg-black">
          <LocusPlayer
            batchId="dsa-sheets"
            video={syntheticVideo}
            nextVideo={null}
            resolvedHtml5Url={null}
            notes={[]}
            revisionTimestamps={[]}
            onSaveProgress={() => undefined}
            onPinNote={() => undefined}
            onFlagRevision={() => undefined}
            onSelectNextVideo={() => undefined}
          />
        </div>
      </div>
    </div>
  );
}
