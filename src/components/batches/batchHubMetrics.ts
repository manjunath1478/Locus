import {
  computeCourseCompletionStats,
  formatRemainingCourseDuration,
  getCanonicalOrderedVideos,
  resolveResumeVideo,
} from '@/lib/batchifyEngine';
import type { Batch, BatchVideo } from '@/types/database';

export function getBatchMetrics(
  batch: Pick<Batch, 'modules'>,
  videos: BatchVideo[],
) {
  const ordered = getCanonicalOrderedVideos(batch.modules, videos);
  const stats = computeCourseCompletionStats(ordered);
  const resumeVideo = resolveResumeVideo(ordered);

  return {
    stats,
    total: stats.activeCount,
    completed: stats.completedCount,
    skipped: stats.skippedCount,
    totalDurationSec: stats.totalDurationSec,
    remainingSec: stats.remainingDurationSec,
    remainingLabel: formatRemainingCourseDuration(stats),
    progressPct: stats.completionPct,
    resumeVideo,
  };
}
