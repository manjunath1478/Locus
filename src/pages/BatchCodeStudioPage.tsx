import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { ArrowLeft, Code2, Map } from 'lucide-react';
import { BatchCodeStudio } from '@/components/code-studio/BatchCodeStudio';
import { getCanonicalOrderedVideos } from '@/lib/batchifyEngine';
import { saveLastCodeStudioSession } from '@/lib/codeStudioPersistence';
import { useBatchStore } from '@/stores/useBatchStore';

export default function BatchCodeStudioPage() {
  const navigate = useNavigate();
  const { batchId } = useParams({ from: '/batches/$batchId/studio' });
  const search = useSearch({ from: '/batches/$batchId/studio' });

  const batchesMap = useBatchStore((s) => s.batches);
  const batch = useBatchStore((s) => s.batches[batchId] ?? null);
  const rawVideos = useBatchStore((s) => s.videosByBatch[batchId] ?? []);
  const isLoaded = useBatchStore((s) => s.isLoaded);

  const allBatches = useMemo(
    () =>
      Object.values(batchesMap).sort((a, b) =>
        (b.last_accessed_at ?? b.created_at).localeCompare(
          a.last_accessed_at ?? a.created_at,
        ),
      ),
    [batchesMap],
  );

  const orderedVideos = useMemo(
    () =>
      batch ? getCanonicalOrderedVideos(batch.modules, rawVideos) : rawVideos,
    [batch, rawVideos],
  );

  const [selectedVideoId, setSelectedVideoId] = useState<string>(
    search.v ?? '',
  );

  const activeVideo = useMemo(() => {
    if (selectedVideoId) {
      const found = orderedVideos.find((v) => v.id === selectedVideoId);
      if (found) return found;
    }
    if (search.v) {
      const fromSearch = orderedVideos.find((v) => v.id === search.v);
      if (fromSearch) return fromSearch;
    }
    return orderedVideos[0] ?? null;
  }, [orderedVideos, search.v, selectedVideoId]);

  useEffect(() => {
    if (batchId) {
      saveLastCodeStudioSession(batchId, activeVideo?.id ?? null);
    }
  }, [batchId, activeVideo?.id]);

  if (!batch && isLoaded) {
    return (
      <div className="mx-auto flex min-h-[60dvh] max-w-xl flex-col items-center justify-center px-6 text-center">
        <Code2
          className="mb-3 h-10 w-10 text-[var(--text-muted)] opacity-50"
          aria-hidden="true"
        />
        <h1 className="font-display text-xl font-semibold text-[var(--text-primary)]">
          Course not found
        </h1>
        <p className="mt-1.5 text-sm text-[var(--text-muted)]">
          This course may have been removed or belongs to another account.
        </p>
        <button
          type="button"
          onClick={() => void navigate({ to: '/batches' })}
          className="locus-accent-btn mt-5 inline-flex h-10 items-center gap-2 rounded-locus-sm px-4 text-xs font-semibold"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Course Hub</span>
        </button>
      </div>
    );
  }

  return (
    <div
      data-testid="standalone-code-studio-page"
      className="workspace-page"
    >
      {/* Compact Course & Lecture Learning Bridge Bar */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <h1 className="truncate font-display text-base font-semibold text-[var(--text-primary)] sm:text-lg">
            Code Studio
          </h1>
          {allBatches.length > 0 ? (
            <select
              aria-label="Switch course workspace"
              value={batchId}
              onChange={(e) => {
                const nextId = e.target.value;
                if (nextId === '__scratchpad__') {
                  saveLastCodeStudioSession('locus-global-scratchpad', null);
                  void navigate({ to: '/code-studio' });
                  return;
                }
                void navigate({
                  to: '/batches/$batchId/studio',
                  params: { batchId: nextId },
                });
              }}
              className="h-8 max-w-[260px] rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              {allBatches.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
              <option value="__scratchpad__">General Scratchpad Workspace</option>
            </select>
          ) : null}
          <button
            type="button"
            onClick={() =>
              void navigate({
                to: '/batches/$batchId/roadmap',
                params: { batchId },
              })
            }
            className="inline-flex h-8 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <Map className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Roadmap</span>
          </button>
        </div>

        {orderedVideos.length > 0 ? (
          <div className="flex items-center gap-2">
            <label
              htmlFor="studio-lecture-context"
              className="font-mono text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase"
            >
              Lecture Bridge
            </label>
            <select
              id="studio-lecture-context"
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
        launchChallenge={search.challenge&&activeVideo?.id===search.v}
        batchId={batchId}
        courseTitle={batch?.title ?? 'Batchify Course'}
        workspaceIds={batch?.workspace_ids ?? []}
        videoId={activeVideo?.id}
        videoTitle={activeVideo?.title}
        currentTimeSec={activeVideo?.last_watched_sec ?? 0}
        mode="standalone"
        onBackToCourse={() =>
          void navigate({
            to: '/batches/$batchId',
            params: { batchId },
            search: activeVideo ? { v: activeVideo.id } : {},
          })
        }
      />
    </div>
  );
}
