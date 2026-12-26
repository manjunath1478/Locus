import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from '@tanstack/react-router';
import { CourseRoadmapBoard } from '@/components/batches/CourseRoadmapBoard';
import { SmartCurriculumModal } from '@/components/batches/SmartCurriculumModal';
import { FlowButton } from '@/components/ui/FlowButton';
import { GlassCard } from '@/components/ui/GlassCard';

import { getCanonicalOrderedVideos, resolveResumeVideo } from '@/lib/batchifyEngine';
import { useBatchStore } from '@/stores/useBatchStore';
export default function BatchRoadmapPage() {
  const params = useParams({ strict: false }) as { batchId?: string };
  const batchId = params.batchId ?? '';

  const batch = useBatchStore((s) => s.batches[batchId]);
  const rawVideos = useBatchStore((s) => s.videosByBatch[batchId]);
  const ensureSecondaryBatchData = useBatchStore((s) => s.ensureSecondaryBatchData);
  const touchBatchLastAccessed = useBatchStore((s) => s.touchBatchLastAccessed);
  const [curriculumModalOpen, setCurriculumModalOpen] = useState(false);
  useEffect(() => {
    void ensureSecondaryBatchData();
    if (batchId) {
      touchBatchLastAccessed(batchId);
    }
  }, [batchId, ensureSecondaryBatchData, touchBatchLastAccessed]);

  const videos = useMemo(
    () => getCanonicalOrderedVideos(batch?.modules, rawVideos ?? []),
    [batch?.modules, rawVideos],
  );

  const resumeVideo = useMemo(() => resolveResumeVideo(videos), [videos]);

  if (!batch) {
    return (
      <div className="mx-auto flex min-h-[60dvh] w-full max-w-4xl flex-col items-center justify-center px-4 text-center">
        <GlassCard className="max-w-md">
          <h1 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
            Course roadmap not found
          </h1>
          <p className="mt-2 text-xs text-[var(--text-muted)]">
            This course may have been removed or hasn&apos;t been imported yet.
          </p>
          <div className="mt-5">
            <Link to="/batches">
              <FlowButton variant="accent">Back to Course Hub</FlowButton>
            </Link>
          </div>
        </GlassCard>
      </div>
    );
  }

  return (
    <div data-testid="batch-roadmap-page">
      <CourseRoadmapBoard
        batch={batch}
        videos={videos}
        activeVideoId={resumeVideo?.id ?? null}
        onOpenAiSyllabus={() => setCurriculumModalOpen(true)}
      />

      <SmartCurriculumModal
        open={curriculumModalOpen}
        onClose={() => setCurriculumModalOpen(false)}
        batch={batch}
        videos={videos}
      />
    </div>
  );
}
