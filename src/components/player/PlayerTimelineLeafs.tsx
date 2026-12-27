import {
  memo,
  useCallback,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { selectBuffer } from '@videojs/core/dom';
import { ChevronRight, ListTree } from 'lucide-react';
import {
  FullscreenSideDrawer,
  type FullscreenSideDrawerProps,
} from '@/components/player/FullscreenSideDrawer';
import { useLocusVideoPlayer } from '@/components/player/locusVideoPlayer';
import { PlayerChaptersPopover } from '@/components/player/PlayerChaptersPopover';
import { computeNormalizedPointOnStage } from '@/lib/playerViewport';
import { cn } from '@/lib/utils';
import {
  computeChapterSegments,
  getActiveChapter,
  type VideoChapter,
} from '@/lib/videoChapters';
import { formatTimestamp } from '@/lib/youtube';
import { usePlayerStore } from '@/stores/usePlayerStore';
import type { VideoNote } from '@/types/database';

export interface PlayerTimelineBarProps {
  fallbackDuration: number;
  chapters: VideoChapter[];
  notes: VideoNote[];
  revisionTimestamps: number[];
  landscapeFallbackActive: boolean;
  onSeekTo: (sec: number) => void;
  onScrubbingChange: (scrubbing: boolean) => void;
  onInteraction: () => void;
}

export const PlayerTimelineBar = memo(function PlayerTimelineBar({
  fallbackDuration,
  chapters,
  notes,
  revisionTimestamps,
  landscapeFallbackActive,
  onSeekTo,
  onScrubbingChange,
  onInteraction,
}: PlayerTimelineBarProps) {
  const scrubRef = useRef<HTMLDivElement | null>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [openClusterKey, setOpenClusterKey] = useState<string | null>(null);
  const [hoverTime, setHoverTime] = useState<{ sec: number; pct: number } | null>(
    null,
  );

  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const abLoop = usePlayerStore((s) => s.abLoop);
  const vjsBuffer = useLocusVideoPlayer(selectBuffer);

  const effectiveDuration = duration > 0 ? duration : fallbackDuration;

  type TimelineMarkerItem =
    | { id: string; kind: 'note'; ts: number; note: VideoNote }
    | { id: string; kind: 'revision'; ts: number };

  const markerClusters = useMemo(() => {
    if (effectiveDuration <= 0) return [];
    const items: TimelineMarkerItem[] = [
      ...notes.map((note) => ({
        id: `note-${note.id}`,
        kind: 'note' as const,
        ts: Math.max(0, note.timestamp_sec),
        note,
      })),
      ...revisionTimestamps.map((ts, idx) => ({
        id: `rev-${ts}-${idx}`,
        kind: 'revision' as const,
        ts: Math.max(0, ts),
      })),
    ].sort((a, b) => a.ts - b.ts);

    const clusters: Array<{
      key: string;
      anchorTs: number;
      pct: number;
      items: TimelineMarkerItem[];
      hasRevision: boolean;
      hasFlaggedNote: boolean;
    }> = [];

    for (const item of items) {
      const prev = clusters[clusters.length - 1];
      if (prev && item.ts - prev.anchorTs <= 3) {
        prev.items.push(item);
        if (item.kind === 'revision') prev.hasRevision = true;
        if (item.kind === 'note' && item.note.is_revision_flagged) {
          prev.hasFlaggedNote = true;
        }
      } else {
        const pct = Math.min(98, Math.max(2, (item.ts / effectiveDuration) * 100));
        clusters.push({
          key: item.id,
          anchorTs: item.ts,
          pct,
          items: [item],
          hasRevision: item.kind === 'revision',
          hasFlaggedNote: item.kind === 'note' && Boolean(item.note.is_revision_flagged),
        });
      }
    }
    return clusters;
  }, [effectiveDuration, notes, revisionTimestamps]);
  const progressPct =
    effectiveDuration > 0
      ? Math.min(100, Math.max(0, (currentTime / effectiveDuration) * 100))
      : 0;

  const chapterSegments = useMemo(
    () => computeChapterSegments(chapters, effectiveDuration),
    [chapters, effectiveDuration],
  );

  const hoveredChapter = useMemo(
    () => (hoverTime ? getActiveChapter(chapters, hoverTime.sec) : null),
    [chapters, hoverTime],
  );

  const bufferedPct = useMemo(() => {
    if (effectiveDuration <= 0 || !vjsBuffer?.buffered?.length) return 0;
    let maxEnd = 0;
    for (const [, end] of vjsBuffer.buffered) {
      if (end > maxEnd) maxEnd = end;
    }
    return Math.min(100, Math.max(0, (maxEnd / effectiveDuration) * 100));
  }, [vjsBuffer, effectiveDuration]);

  const abStyle = useMemo(() => {
    if (abLoop.a === null || effectiveDuration <= 0) return null;
    const startSec =
      abLoop.b !== null ? Math.min(abLoop.a, abLoop.b) : abLoop.a;
    const endSec = abLoop.b !== null ? Math.max(abLoop.a, abLoop.b) : abLoop.a;
    const leftPct = Math.min(
      100,
      Math.max(0, (startSec / effectiveDuration) * 100),
    );
    const widthPct = Math.max(
      0.8,
      Math.min(100 - leftPct, ((endSec - startSec) / effectiveDuration) * 100),
    );
    return { left: `${leftPct}%`, width: `${widthPct}%` };
  }, [abLoop.a, abLoop.b, effectiveDuration]);

  const computeScrubSec = useCallback(
    (clientX: number, clientY: number) => {
      const bar = scrubRef.current;
      if (!bar || effectiveDuration <= 0) return { sec: 0, pct: 0 };
      const rect = bar.getBoundingClientRect();
      const { pctX } = computeNormalizedPointOnStage({
        clientX,
        clientY,
        rect,
        isRotatedLandscape: landscapeFallbackActive,
      });
      return { sec: pctX * effectiveDuration, pct: pctX * 100 };
    },
    [effectiveDuration, landscapeFallbackActive],
  );

  const handleScrubPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const { sec, pct } = computeScrubSec(e.clientX, e.clientY);
    setIsScrubbing(true);
    onScrubbingChange(true);
    setHoverTime({ sec, pct });
    onSeekTo(sec);
    onInteraction();

    const onMove = (ev: PointerEvent) => {
      const pt = computeScrubSec(ev.clientX, ev.clientY);
      setHoverTime(pt);
      onSeekTo(pt.sec);
      onInteraction();
    };
    const onUp = () => {
      setIsScrubbing(false);
      onScrubbingChange(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  return (
    <div
      ref={scrubRef}
      role="slider"
      aria-label="Lecture progress"
      aria-valuemin={0}
      aria-valuemax={Math.floor(effectiveDuration)}
      aria-valuenow={Math.floor(currentTime)}
      tabIndex={0}
      onPointerDown={handleScrubPointerDown}
      onPointerMove={(e) => setHoverTime(computeScrubSec(e.clientX, e.clientY))}
      onPointerLeave={() => {
        if (!isScrubbing) setHoverTime(null);
      }}
      className="group/scrub relative mb-2 flex h-4 cursor-pointer touch-none items-center sm:mb-2.5"
    >
      {hoverTime ? (
        <div
          style={{ left: `${Math.min(92, Math.max(8, hoverTime.pct))}%` }}
          className="pointer-events-none absolute -top-8 z-20 flex max-w-[260px] -translate-x-1/2 items-center gap-1.5 rounded-locus-xs border border-white/15 bg-black/95 px-2.5 py-1 text-[10px] font-medium whitespace-nowrap text-white shadow-lg"
        >
          <span className="font-mono tabular-nums">
            {formatTimestamp(hoverTime.sec)}
          </span>
          {hoveredChapter ? (
            <>
              <span aria-hidden="true" className="text-white/40">
                ·
              </span>
              <span className="truncate text-white/90">
                {hoveredChapter.title}
              </span>
            </>
          ) : null}
        </div>
      ) : null}

      <div className="relative h-1 w-full overflow-visible rounded-full bg-white/25 transition-all group-hover/scrub:h-1.5">
        {chapterSegments.length > 1 ? (
          <div
            data-testid="chapter-scrub-segments"
            className="pointer-events-none absolute inset-0"
          >
            {chapterSegments.map((seg) => {
              const segEnd = seg.leftPct + seg.widthPct;
              const fillRatio =
                progressPct <= seg.leftPct
                  ? 0
                  : progressPct >= segEnd
                    ? 100
                    : ((progressPct - seg.leftPct) /
                        Math.max(0.1, seg.widthPct)) *
                      100;
              const bufRatio =
                bufferedPct <= seg.leftPct
                  ? 0
                  : bufferedPct >= segEnd
                    ? 100
                    : ((bufferedPct - seg.leftPct) /
                        Math.max(0.1, seg.widthPct)) *
                      100;
              const isHoveredSeg = hoveredChapter?.id === seg.chapter.id;

              return (
                <div
                  key={seg.chapter.id}
                  style={{
                    left: `${seg.leftPct}%`,
                    width: `${seg.widthPct}%`,
                  }}
                  className={cn(
                    'absolute top-1/2 -translate-y-1/2 overflow-hidden rounded-full bg-white/25 transition-all duration-150',
                    isHoveredSeg ? 'h-2' : 'h-full',
                  )}
                >
                  {bufRatio > 0 ? (
                    <div
                      style={{ width: `${bufRatio}%` }}
                      className="absolute inset-y-0 left-0 bg-white/30"
                    />
                  ) : null}
                  {fillRatio > 0 ? (
                    <div
                      style={{
                        width: `${fillRatio}%`,
                        backgroundColor: 'var(--accent-primary)',
                      }}
                      className="absolute inset-y-0 left-0"
                    />
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : (
          <>
            {bufferedPct > 0 ? (
              <div
                style={{ width: `${bufferedPct}%` }}
                className="pointer-events-none absolute inset-y-0 left-0 rounded-full bg-white/30"
              />
            ) : null}

            <div
              style={{
                width: `${progressPct}%`,
                backgroundColor: 'var(--accent-primary)',
              }}
              className="pointer-events-none absolute inset-y-0 left-0 rounded-full"
            />
          </>
        )}

        {abStyle ? (
          <div
            style={abStyle}
            className="pointer-events-none absolute inset-y-0 rounded-full bg-amber-400/75"
          />
        ) : null}

        <span
          style={{
            left: `${progressPct}%`,
            backgroundColor: 'var(--accent-primary)',
          }}
          className={cn(
            'pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white shadow-md transition-transform',
            isScrubbing
              ? 'scale-110 opacity-100'
              : 'scale-0 opacity-0 group-hover/scrub:scale-100 group-hover/scrub:opacity-100',
          )}
        />

        {markerClusters.map((cluster) => {
          const isMulti = cluster.items.length > 1;
          const isChooserOpen = openClusterKey === cluster.key;
          const pillTone = cluster.hasRevision
            ? 'bg-rose-400 text-black'
            : cluster.hasFlaggedNote
              ? 'bg-amber-400 text-black'
              : 'bg-cyan-300 text-black';
          return (
            <div
              key={cluster.key}
              style={{ left: `${cluster.pct}%` }}
              className="pointer-events-none absolute top-1/2 z-20 -translate-x-1/2 -translate-y-1/2"
            >
              <button
                type="button"
                data-testid={isMulti ? 'timeline-marker-cluster' : 'timeline-marker-single'}
                title={
                  isMulti
                    ? `${cluster.items.length} markers near ${formatTimestamp(cluster.anchorTs)}`
                    : cluster.items[0].kind === 'revision'
                      ? `Exam Flag at ${formatTimestamp(cluster.anchorTs)}`
                      : `Note at ${formatTimestamp(cluster.anchorTs)}`
                }
                aria-label={
                  isMulti
                    ? `Open ${cluster.items.length} markers near ${formatTimestamp(cluster.anchorTs)}`
                    : `Jump to marker at ${formatTimestamp(cluster.anchorTs)}`
                }
                aria-expanded={isMulti ? isChooserOpen : undefined}
                onPointerDown={(ev) => ev.stopPropagation()}
                onClick={(ev) => {
                  ev.stopPropagation();
                  if (!isMulti) {
                    setOpenClusterKey(null);
                    onSeekTo(cluster.anchorTs);
                    return;
                  }
                  setOpenClusterKey((prev) =>
                    prev === cluster.key ? null : cluster.key,
                  );
                }}
                className="pointer-events-auto flex h-7 w-7 min-h-[28px] min-w-[28px] items-center justify-center rounded-full transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                {isMulti ? (
                  <span
                    className={cn(
                      'inline-flex h-5 min-w-[22px] items-center justify-center rounded-full border border-black px-1 font-mono text-[10px] font-bold leading-none shadow-md',
                      pillTone,
                    )}
                  >
                    {cluster.items.length}
                  </span>
                ) : (
                  <span
                    className={cn(
                      'h-3 w-3 rounded-full border border-black shadow-sm',
                      pillTone,
                    )}
                  />
                )}
              </button>

              {isMulti && isChooserOpen ? (
                <div
                  data-testid="timeline-cluster-chooser"
                  onPointerDown={(ev) => ev.stopPropagation()}
                  onClick={(ev) => ev.stopPropagation()}
                  className="pointer-events-auto absolute bottom-8 left-1/2 z-50 w-56 -translate-x-1/2 rounded-locus-md border border-white/15 bg-[#0c0e14]/96 p-1.5 text-left text-xs text-white shadow-2xl backdrop-blur-md"
                >
                  <div className="mb-1 flex items-center justify-between px-1.5 text-[10px] font-semibold tracking-wider text-white/60 uppercase">
                    <span>{cluster.items.length} markers (±3s)</span>
                    <button
                      type="button"
                      onClick={() => setOpenClusterKey(null)}
                      className="rounded px-1 text-white/70 hover:bg-white/15 hover:text-white"
                      aria-label="Close marker chooser"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="max-h-40 space-y-0.5 overflow-y-auto">
                    {cluster.items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setOpenClusterKey(null);
                          onSeekTo(item.ts);
                        }}
                        className="flex w-full items-center gap-2 rounded-locus-sm px-2 py-1.5 text-left text-white/90 transition hover:bg-white/15"
                      >
                        <span
                          className={cn(
                            'h-2 w-2 shrink-0 rounded-full',
                            item.kind === 'revision'
                              ? 'bg-rose-400'
                              : item.note.is_revision_flagged
                                ? 'bg-amber-400'
                                : 'bg-cyan-300',
                          )}
                        />
                        <span className="shrink-0 font-mono text-[10px] text-white/70 tabular-nums">
                          {formatTimestamp(item.ts)}
                        </span>
                        <span className="truncate text-[11px]">
                          {item.kind === 'revision'
                            ? 'Exam Flag'
                            : item.note.content_md.trim() || 'Timestamp Note'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
});

export const PlayerTimecode = memo(function PlayerTimecode({
  fallbackDuration,
}: {
  fallbackDuration: number;
}) {
  const currentSec = usePlayerStore((s) => Math.floor(s.currentTime));
  const duration = usePlayerStore((s) => s.duration);
  const effectiveDuration = duration > 0 ? duration : fallbackDuration;

  return (
    <span
      data-testid="player-time-readout"
      className="shrink-0 font-mono text-[11px] whitespace-nowrap tabular-nums text-white/95 sm:text-xs"
    >
      {formatTimestamp(currentSec)}
      <span className="text-white/50">
        {' '}
        / {formatTimestamp(effectiveDuration)}
      </span>
    </span>
  );
});

export const PlayerActiveChapterButton = memo(function PlayerActiveChapterButton({
  chapters,
  chaptersMenuOpen,
  onToggle,
  className,
}: {
  chapters: VideoChapter[];
  chaptersMenuOpen: boolean;
  onToggle: () => void;
  className?: string;
}) {
  const currentSec = usePlayerStore((s) => Math.floor(s.currentTime));
  const activeChapter = useMemo(
    () => getActiveChapter(chapters, currentSec),
    [chapters, currentSec],
  );

  return (
    <button
      type="button"
      data-testid="player-chapters-btn"
      aria-expanded={chaptersMenuOpen}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      title={
        activeChapter
          ? `Chapter: ${activeChapter.title} (click to browse chapters)`
          : 'Chapters (add or paste YouTube timestamps)'
      }
      className={cn(
        'inline-flex h-8 min-w-0 max-w-[132px] items-center gap-1 rounded-locus-sm px-2 text-[11px] font-medium whitespace-nowrap transition active:scale-95 xl:max-w-[175px]',
        chaptersMenuOpen
          ? 'bg-white/20 text-[var(--accent-primary)]'
          : 'text-white/85 hover:bg-white/15 hover:text-white',
        className,
      )}
    >
      <ListTree className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="truncate">
        {activeChapter ? activeChapter.title : 'Chapters'}
      </span>
      <ChevronRight
        className="hidden h-3 w-3 shrink-0 opacity-60 sm:inline"
        aria-hidden="true"
      />
    </button>
  );
});

export const PlayerResumePill = memo(function PlayerResumePill({
  dismissed = false,
  onResume,
  onRestart,
}: {
  dismissed?: boolean;
  onResume: (sec: number) => void;
  onRestart: () => void;
}) {
  const hasStarted = usePlayerStore((s) => s.hasStarted);
  const currentSec = usePlayerStore((s) => Math.floor(s.currentTime));

  if (dismissed || hasStarted || currentSec < 5) {
    return null;
  }

  return (
    <div
      data-testid="resume-pill"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-white/25 bg-black/92 px-3 py-1.5 text-[11px] text-white shadow-2xl backdrop-blur-xl sm:gap-2 sm:px-3.5 sm:text-xs"
    >
      <span className="font-mono font-medium text-white">
        Resume from {formatTimestamp(currentSec)}
      </span>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onResume(currentSec);
        }}
        className="inline-flex min-h-[30px] items-center rounded-full bg-white/20 px-3 py-1 font-semibold text-white transition hover:bg-white/30 active:scale-95"
      >
        Resume
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onRestart();
        }}
        className="inline-flex min-h-[30px] items-center rounded-full px-3 py-1 text-white/85 transition hover:bg-white/15 hover:text-white active:scale-95"
      >
        From Start
      </button>
    </div>
  );
});

export const PlayerChaptersPopoverBridge = memo(
  function PlayerChaptersPopoverBridge({
    chapters,
    duration,
    hasCustomChapters,
    onJumpToChapter,
    onStepChapter,
    onSaveChapters,
    onResetChapters,
    onClose,
  }: {
    chapters: VideoChapter[];
    duration: number;
    hasCustomChapters: boolean;
    onJumpToChapter: (chapter: VideoChapter) => void;
    onStepChapter: (direction: -1 | 1) => void;
    onSaveChapters: (nextChapters: VideoChapter[]) => void;
    onResetChapters: () => void;
    onClose: () => void;
  }) {
    const currentSec = usePlayerStore((s) => Math.floor(s.currentTime));
    const activeChapter = useMemo(
      () => getActiveChapter(chapters, currentSec),
      [chapters, currentSec],
    );

    return (
      <PlayerChaptersPopover
        chapters={chapters}
        activeChapterId={activeChapter?.id ?? null}
        currentTime={currentSec}
        duration={duration}
        hasCustomChapters={hasCustomChapters}
        onJumpToChapter={onJumpToChapter}
        onStepChapter={onStepChapter}
        onSaveChapters={onSaveChapters}
        onResetChapters={onResetChapters}
        onClose={onClose}
      />
    );
  },
);

export const FullscreenSideDrawerBridge = memo(
  function FullscreenSideDrawerBridge(
    props: Omit<FullscreenSideDrawerProps, 'currentTime'>,
  ) {
    const currentSec = usePlayerStore((s) => Math.floor(s.currentTime));
    return <FullscreenSideDrawer {...props} currentTime={currentSec} />;
  },
);
