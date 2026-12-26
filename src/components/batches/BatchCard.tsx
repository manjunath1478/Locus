import {CoursePace} from '@/components/batches/CoursePace';
import {CourseArtwork} from '@/components/batches/CourseArtwork';

import {

  Pin,
  Play,
} from 'lucide-react';
import { motion } from 'motion/react';
import { getBatchMetrics } from '@/components/batches/batchHubMetrics';
import {
  computeRecentCompletionVelocity,
  computeTargetDatePacing,
  formatMinutes,
} from '@/lib/batchifyEngine';
import { cn } from '@/lib/utils';
import { SPRING_HERO } from '@/theme/motion';
import type { Batch, BatchVideo } from '@/types/database';

export interface BatchCardProps {
  batch: Batch;
  videos: BatchVideo[];
  isOtherWorkspace?: boolean;
  activeWorkspaceName?: string;
  onOpen: (batch: Batch) => void;
  onPlayDirect?: (batch: Batch) => void;
  onPinToCurrent?: (batchId: string) => void;
  enableSharedLayout?: boolean;
}

export function BatchCard({
  batch,
  videos,
  isOtherWorkspace = false,
  activeWorkspaceName,
  onOpen,
  onPlayDirect,
  onPinToCurrent,
  enableSharedLayout = false,
}: BatchCardProps) {
  const { total, completed, remainingSec, remainingLabel, totalDurationSec, progressPct } =
    getBatchMetrics(batch, videos);
  const moduleCount = batch.modules?.length ?? 0;
  const totalDurationLabel = totalDurationSec > 0 ? formatMinutes(totalDurationSec / 60) : remainingLabel;
  const pacing = batch.target_date
    ? computeTargetDatePacing(
        Math.max(0, total - completed),
        remainingSec,
        batch.target_date,
        new Date(),
        computeRecentCompletionVelocity(videos),
      )
    : null;
  const radius = 9;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progressPct / 100);

  return (
    <motion.div
      layoutId={enableSharedLayout ? `batch-hero-${batch.id}` : undefined}
      transition={SPRING_HERO}
      className="h-full"
    >
      <div
        data-testid={`batch-card-${batch.id}`}
        className="apple-grouped-surface group relative flex h-full cursor-pointer flex-col overflow-hidden rounded-locus-md border border-[var(--border-subtle)] text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--border-strong)]"
      >
        <button
          type="button"
          aria-label={`Open ${batch.title}`}
          onClick={() => onOpen(batch)}
          className="absolute inset-0 z-10 rounded-[inherit] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
        />
        {/* Crisp 16:9 Artwork Header with Soft Scrim, Bottom Progress Bar, Radial % & Hover Play */}
        <div className="relative aspect-video w-full overflow-hidden bg-black">
          <CourseArtwork title={batch.title} url={batch.thumbnail_url} />

          {/* Soft bottom gradient scrim */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />

          {/* Compact Radial Progress Ring Badge */}
          <div className="pointer-events-none absolute right-2.5 bottom-3 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-2 py-1 font-mono text-[11px] font-semibold tabular-nums text-white backdrop-blur-md">
            <svg
              width={22}
              height={22}
              viewBox="0 0 22 22"
              className="-rotate-90"
              aria-hidden="true"
            >
              <circle
                cx={11}
                cy={11}
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth={2.2}
              />
              <circle
                cx={11}
                cy={11}
                r={radius}
                fill="none"
                stroke="var(--accent-primary)"
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <span>{progressPct}%</span>
          </div>

          {/* Subtle Hover Play Button (resumes video directly) */}
          <button
            type="button"
            aria-label={`Play ${batch.title}`}
            onClick={(e) => {
              e.stopPropagation();
              if (onPlayDirect) {
                onPlayDirect(batch);
              } else {
                onOpen(batch);
              }
            }}
            className="locus-accent-btn absolute z-20 top-1/2 left-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full [@media(hover:hover)]:opacity-0 focus-visible:!opacity-100 shadow-xl transition-all duration-200 group-hover:!opacity-100 hover:scale-105"
          >
            <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden="true" />
          </button>

          {/* Netflix-style Slim Flush Progress Bar along Bottom Edge of 16:9 Artwork */}
          <div className="pointer-events-none absolute right-0 bottom-0 left-0 h-1 bg-white/25">
            <div
              style={{
                width: `${progressPct}%`,
                backgroundColor: 'var(--accent-primary)',
              }}
              className="h-full transition-all duration-300"
            />
          </div>
        </div>

        {/* Clean Editorial Body */}
        <div className="flex flex-1 flex-col justify-between p-4">
          <div>
            <h3 className="line-clamp-2 font-display text-[15px] leading-snug font-semibold tracking-tight text-[var(--text-primary)]">
              {batch.title}
            </h3>
            <CoursePace batch={batch} videos={videos}/>
            <p className="mt-1.5 line-clamp-1 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              {moduleCount > 0 ? `${moduleCount} Modules · ` : ''}
              {total} {total === 1 ? 'Lesson' : 'Lessons'}
              {totalDurationLabel ? ` · ${totalDurationLabel}` : ''}
            </p>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 text-[11px]">
            <span className="truncate font-mono tabular-nums text-[var(--text-secondary)]">
              {completed}/{total} completed
            </span>
            {pacing && pacing.status !== 'Completed' ? (
              <span
                className={cn(
                  'shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold',
                  pacing.status === 'Behind'
                    ? 'bg-rose-500/12 text-rose-600 [[data-mode=extra-dark]_&]:text-rose-300'
                    : pacing.status === 'Ahead' || pacing.status === 'On Track'
                      ? 'bg-emerald-500/12 text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-300'
                      : 'bg-[var(--bg-pill-track)] text-[var(--text-muted)]',
                )}
              >
                {pacing.status} · {pacing.lecturesPerDay}/day
              </span>
            ) : null}
          </div>
        </div>

        {/* Optional 1-Tap Pin to Current Workspace Action (Other Workspaces Drawer Only) */}
        {isOtherWorkspace && onPinToCurrent ? (
          <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3.5 py-2">
            <button
              type="button"
              data-testid={`pin-batch-${batch.id}`}
              onClick={(e) => {
                e.stopPropagation();
                onPinToCurrent(batch.id);
              }}
              className="relative z-20 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--text-primary)] transition hover:brightness-110"
            >
              <Pin
                className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                aria-hidden="true"
              />
              <span>
                Pin to{' '}
                {activeWorkspaceName ? `"${activeWorkspaceName}"` : 'Workspace'}
              </span>
            </button>
          </div>
        ) : null}
      </div>
    </motion.div>
  );
}
