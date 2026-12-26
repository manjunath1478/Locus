import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { BookOpen, Map } from 'lucide-react';
import { AIToolsTriggerButton } from '@/components/ai-drawer';
import { BatchCodeStudio } from '@/components/code-studio/BatchCodeStudio';
import { getCanonicalOrderedVideos } from '@/lib/batchifyEngine';
import {
  GLOBAL_SCRATCHPAD_BATCH_ID,
  loadLastCodeStudioSession,
  resolveGlobalCodeStudioTarget,
  saveLastCodeStudioSession,
} from '@/lib/codeStudioPersistence';
import { useBatchStore } from '@/stores/useBatchStore';

export default function GlobalCodeStudioPage() {
  const navigate = useNavigate();
  const search = useSearch({ from: '/code-studio' });

  const batchesMap = useBatchStore((s) => s.batches);
  const videosByBatch = useBatchStore((s) => s.videosByBatch);

  const sortedBatches = useMemo(
    () =>
      Object.values(batchesMap).sort((a, b) =>
        (b.last_accessed_at ?? b.created_at).localeCompare(
          a.last_accessed_at ?? a.created_at,
        ),
      ),
    [batchesMap],
  );

  const batchIds = useMemo(
    () => sortedBatches.map((item) => item.id),
    [sortedBatches],
  );

  const initialTarget = useMemo(
    () =>
      resolveGlobalCodeStudioTarget(
        batchIds,
        loadLastCodeStudioSession(),
        search.batchId,
      ),
    [batchIds, search.batchId],
  );

  const [activeBatchId, setActiveBatchId] = useState<string>(
    initialTarget.batchId,
  );
  const [selectedVideoId, setSelectedVideoId] = useState<string>(
    search.v ?? initialTarget.videoId ?? '',
  );

  // Sync automatically when batches finish hydrating if currently on scratchpad without explicit user choice
  useEffect(() => {
    if (search.batchId && batchesMap[search.batchId]) {
      setActiveBatchId(search.batchId);
      return;
    }
    const last = loadLastCodeStudioSession();
    const resolved = resolveGlobalCodeStudioTarget(
      batchIds,
      last,
      search.batchId,
    );
    setActiveBatchId((prev) => {
      if (prev === GLOBAL_SCRATCHPAD_BATCH_ID && !last && !resolved.isScratchpad) {
        return resolved.batchId;
      }
      if (prev !== GLOBAL_SCRATCHPAD_BATCH_ID && !batchesMap[prev]) {
        return resolved.batchId;
      }
      return prev;
    });
  }, [batchIds, batchesMap, search.batchId]);

  const isScratchpad = activeBatchId === GLOBAL_SCRATCHPAD_BATCH_ID;
  const activeBatch = !isScratchpad ? (batchesMap[activeBatchId] ?? null) : null;

  const orderedVideos = useMemo(() => {
    if (!activeBatch) return [];
    const raw = videosByBatch[activeBatch.id] ?? [];
    return getCanonicalOrderedVideos(activeBatch.modules, raw);
  }, [activeBatch, videosByBatch]);

  const activeVideo = useMemo(() => {
    if (orderedVideos.length === 0) return null;
    if (selectedVideoId) {
      const match = orderedVideos.find((v) => v.id === selectedVideoId);
      if (match) return match;
    }
    return orderedVideos[0] ?? null;
  }, [orderedVideos, selectedVideoId]);

  useEffect(() => {
    saveLastCodeStudioSession(activeBatchId, activeVideo?.id ?? null);
  }, [activeBatchId, activeVideo?.id]);

  return (
    <div
      data-testid="global-code-studio-page"
      className="workspace-page"
    >
      {/* Inline Workspace Switcher & Course Bridge (Zero blocking picker modal) */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <h1 className="font-display text-base font-semibold text-[var(--text-primary)] sm:text-lg">
            Code Studio
          </h1>

          <label htmlFor="global-studio-workspace-select" className="sr-only">
            Active coding workspace
          </label>
          <select
            id="global-studio-workspace-select"
            data-testid="global-studio-workspace-select"
            value={activeBatchId}
            onChange={(e) => {
              const nextId = e.target.value;
              setActiveBatchId(nextId);
              setSelectedVideoId('');
              saveLastCodeStudioSession(nextId, null);
            }}
            className="h-8 max-w-[280px] rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          >
            {sortedBatches.map((batch) => (
              <option key={batch.id} value={batch.id}>
                {batch.title}
              </option>
            ))}
            <option value={GLOBAL_SCRATCHPAD_BATCH_ID}>
              General Scratchpad Workspace
            </option>
          </select>

          {activeBatch ? (
            <>
              <button
                type="button"
                onClick={() =>
                  void navigate({
                    to: '/batches/$batchId',
                    params: { batchId: activeBatch.id },
                    search: activeVideo ? { v: activeVideo.id } : {},
                  })
                }
                className="inline-flex h-8 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Course Player</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void navigate({
                    to: '/batches/$batchId/roadmap',
                    params: { batchId: activeBatch.id },
                  })
                }
                className="inline-flex h-8 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                <Map className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Roadmap</span>
              </button>
            </>
          ) : null}
          <AIToolsTriggerButton
            toolId="code-explainer-debugger"
            testId="code-studio-ai-tools-btn"
          />
        </div>

        {orderedVideos.length > 0 ? (
          <div className="flex items-center gap-2">
            <label
              htmlFor="global-studio-lecture-select"
              className="font-mono text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase"
            >
              Lecture Bridge
            </label>
            <select
              id="global-studio-lecture-select"
              value={activeVideo?.id ?? ''}
              onChange={(e) => setSelectedVideoId(e.target.value)}
              className="h-8 max-w-[260px] rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              {orderedVideos.map((v, idx) => (
                <option key={v.id} value={v.id}>
                  {idx + 1}. {v.title}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>

      <BatchCodeStudio
        key={activeBatchId}
        batchId={activeBatchId}
        courseTitle={activeBatch?.title ?? 'General Scratchpad'}
        workspaceIds={activeBatch?.workspace_ids ?? []}
        videoId={activeVideo?.id}
        videoTitle={activeVideo?.title}
        currentTimeSec={activeVideo?.last_watched_sec ?? 0}
        mode="standalone"
        onBackToCourse={() => {
          if (activeBatch) {
            void navigate({
              to: '/batches/$batchId',
              params: { batchId: activeBatch.id },
              search: activeVideo ? { v: activeVideo.id } : {},
            });
          } else {
            void navigate({ to: '/batches' });
          }
        }}
      />
    </div>
  );
}
