import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import { Container } from '@videojs/react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  GripHorizontal,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  StickyNote,
  Subtitles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Html5Engine } from '@/components/player/Html5Engine';
import { LocusVideoPlayer } from '@/components/player/locusVideoPlayer';
import { YouTubeEngine } from '@/components/player/YouTubeEngine';
import { pushSmartToast } from '@/components/ui/SmartToast';
import { cn } from '@/lib/utils';
import { cleanYouTubeTitle, formatTimestamp, getYouTubeThumbnail } from '@/lib/youtube';
import { useBatchStore } from '@/stores/useBatchStore';
import {
  buildActiveTrackMeta,
  PLAYBACK_SPEEDS,
  usePlayerStore,
} from '@/stores/usePlayerStore';
import { requestTopZIndex } from '@/stores/useWindowManagerStore';

type MiniSizePreset = 'sm' | 'md' | 'lg';

const SIZE_WIDTHS: Record<MiniSizePreset, number> = {
  sm: 320,
  md: 416,
  lg: 540,
};

function clampPosition(
  x: number,
  y: number,
  width: number,
  height: number,
): { x: number; y: number } {
  if (typeof window === 'undefined') return { x, y };
  const margin = 10;
  const maxX = Math.max(margin, window.innerWidth - width - margin);
  const maxY = Math.max(margin, window.innerHeight - height - margin);
  return {
    x: Math.max(margin, Math.min(x, maxX)),
    y: Math.max(margin, Math.min(y, maxY)),
  };
}

export function MiniPlayer() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const activeTrack = usePlayerStore((s) => s.activeTrack);
  const isMiniPlayer = usePlayerStore((s) => s.isMiniPlayer);
  const setMiniPlayer = usePlayerStore((s) => s.setMiniPlayer);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const hasStarted = usePlayerStore((s) => s.hasStarted);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const playbackRate = usePlayerStore((s) => s.playbackRate);
  const volume = usePlayerStore((s) => s.volume);
  const isMuted = usePlayerStore((s) => s.isMuted);
  const captionsEnabled = usePlayerStore((s) => s.captionsEnabled);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const play = usePlayerStore((s) => s.play);
  const pause = usePlayerStore((s) => s.pause);
  const seekTo = usePlayerStore((s) => s.seekTo);
  const seekRelative = usePlayerStore((s) => s.seekRelative);
  const setPlaybackRate = usePlayerStore((s) => s.setPlaybackRate);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const toggleMute = usePlayerStore((s) => s.toggleMute);
  const toggleCaptions = usePlayerStore((s) => s.toggleCaptions);
  const loadTrack = usePlayerStore((s) => s.loadTrack);

  const videosByBatch = useBatchStore((s) => s.videosByBatch);
  const batches = useBatchStore((s) => s.batches);
  const updateVideoProgress = useBatchStore((s) => s.updateVideoProgress);
  const updateVideoDuration = useBatchStore((s) => s.updateVideoDuration);
  const addVideoNote = useBatchStore((s) => s.addVideoNote);

  const [sizePreset, setSizePreset] = useState<MiniSizePreset>('md');
  const [collapsed, setCollapsed] = useState(false);
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [noteSaving, setNoteSaving] = useState(false);
  const [zIndex, setZIndex] = useState(72);
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [scrubPreviewSec, setScrubPreviewSec] = useState<number | null>(null);

  const windowRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const wasOnActiveBatchPageRef = useRef(false);
  const autoOpenedRef = useRef(false);

  const isOnActiveBatchPage = Boolean(
    activeTrack && pathname === `/batches/${activeTrack.batchId}`,
  );

  // Seamless cross-page continuity:
  // 1) Leaving /batches/:batchId while actively watching auto-opens the Mini Window.
  // 2) Returning to /batches/:batchId auto-docks back to the full player if it was auto-opened.
  useEffect(() => {
    if (!activeTrack) {
      wasOnActiveBatchPageRef.current = false;
      autoOpenedRef.current = false;
      return;
    }

    if (wasOnActiveBatchPageRef.current && !isOnActiveBatchPage) {
      const state = usePlayerStore.getState();
      if (!state.isMiniPlayer && state.hasStarted && state.isPlaying) {
        autoOpenedRef.current = true;
        setMiniPlayer(true);
      }
    } else if (!wasOnActiveBatchPageRef.current && isOnActiveBatchPage) {
      if (usePlayerStore.getState().isMiniPlayer && autoOpenedRef.current) {
        autoOpenedRef.current = false;
        setMiniPlayer(false);
      }
    }

    wasOnActiveBatchPageRef.current = isOnActiveBatchPage;
  }, [activeTrack, isOnActiveBatchPage, setMiniPlayer]);

  const effectiveWidth = useMemo(() => {
    if (typeof window === 'undefined') return SIZE_WIDTHS[sizePreset];
    const maxW = Math.max(280, window.innerWidth - 20);
    return Math.min(SIZE_WIDTHS[sizePreset], maxW);
  }, [sizePreset]);

  // Keep dragged position inside viewport when size preset or browser resizes
  useEffect(() => {
    if (!isMiniPlayer || !position) return;
    const handleResize = () => {
      const h = windowRef.current?.offsetHeight ?? (collapsed ? 116 : 340);
      setPosition((prev) =>
        prev ? clampPosition(prev.x, prev.y, effectiveWidth, h) : prev,
      );
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [isMiniPlayer, effectiveWidth, collapsed, position !== null]);

  // Playlist neighbors for Prev / Next lecture inside the mini window
  const { prevVideo, nextVideo, activeBatch } = useMemo(() => {
    if (!activeTrack) return { prevVideo: null, nextVideo: null, activeBatch: null };
    const list = videosByBatch[activeTrack.batchId] ?? [];
    const idx = list.findIndex((v) => v.id === activeTrack.videoId);
    return {
      prevVideo: idx > 0 ? list[idx - 1] : null,
      nextVideo: idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null,
      activeBatch: batches[activeTrack.batchId] ?? null,
    };
  }, [activeTrack, videosByBatch, batches]);

  const handleSaveProgress = useCallback(
    (
      sec: number,
      completed?: boolean,
      options?: { silent?: boolean; watchedSeconds?: number; durationSec?: number },
    ) => {
      const track = usePlayerStore.getState().activeTrack;
      if (!track) return;
      void updateVideoProgress(track.batchId, track.videoId, sec, completed, options);
    },
    [updateVideoProgress],
  );

  const handleDurationDiscovered = useCallback(
    (durationSec: number) => {
      const track = usePlayerStore.getState().activeTrack;
      if (!track) return;
      void updateVideoDuration(track.batchId, track.videoId, durationSec);
    },
    [updateVideoDuration],
  );

  const handleSwitchEpisode = useCallback(
    (target: NonNullable<typeof nextVideo>) => {
      if (!activeTrack) return;
      const meta = buildActiveTrackMeta(
        activeTrack.batchId,
        activeTrack.batchTitle,
        target,
        target.source_type === 'youtube' ? null : target.storage_path,
      );
      loadTrack(meta, {
        startSec: target.last_watched_sec ?? 0,
        autoPlay: true,
        keepMiniPlayer: true,
      });
    },
    [activeTrack, loadTrack],
  );

  const handleReturnToFullPlayer = useCallback(() => {
    if (!activeTrack) return;
    const sec = Math.floor(usePlayerStore.getState().currentTime);
    autoOpenedRef.current = false;
    setMiniPlayer(false);
    void navigate({
      to: '/batches/$batchId',
      params: { batchId: activeTrack.batchId },
      search: {
        v: activeTrack.videoId,
        t: sec > 0 ? sec : undefined,
        autoplay: isPlaying ? true : undefined,
      },
    });
  }, [activeTrack, isPlaying, navigate, setMiniPlayer]);

  const handleCloseMini = useCallback(() => {
    autoOpenedRef.current = false;
    pause();
    setMiniPlayer(false);
    setNoteOpen(false);
    setSpeedMenuOpen(false);
  }, [pause, setMiniPlayer]);

  const handleSaveQuickNote = useCallback(async () => {
    const trimmed = noteText.trim();
    if (!trimmed || !activeTrack || noteSaving) return;
    setNoteSaving(true);
    try {
      const ts = Math.floor(usePlayerStore.getState().currentTime);
      await addVideoNote({
        batchId: activeTrack.batchId,
        videoId: activeTrack.videoId,
        workspaceIds: activeBatch?.workspace_ids ?? ['study'],
        timestampSec: ts,
        contentMd: trimmed,
      });
      setNoteText('');
      setNoteOpen(false);
      pushSmartToast(`Pinned note at ${formatTimestamp(ts)}`, 'success');
    } catch {
      pushSmartToast('Could not save note right now', 'error');
    } finally {
      setNoteSaving(false);
    }
  }, [activeBatch, activeTrack, addVideoNote, noteSaving, noteText]);

  const handleDragStart = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, input, a')) return;
    const rect = windowRef.current?.getBoundingClientRect();
    if (!rect) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setZIndex(requestTopZIndex());
    setIsDragging(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: rect.left,
      origY: rect.top,
    };
  };

  const handleDragMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const h = windowRef.current?.offsetHeight ?? (collapsed ? 116 : 340);
    const next = clampPosition(
      dragRef.current.origX + (e.clientX - dragRef.current.startX),
      dragRef.current.origY + (e.clientY - dragRef.current.startY),
      effectiveWidth,
      h,
    );
    setPosition(next);
  };

  const handleDragEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
  };

  const handleScrubPointer = (e: ReactPointerEvent<HTMLDivElement>, commit: boolean) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || duration <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetSec = ratio * duration;
    if (commit) {
      setScrubPreviewSec(null);
      seekTo(targetSec);
    } else {
      setScrubPreviewSec(targetSec);
    }
  };

  if (!isMiniPlayer || !activeTrack) {
    return null;
  }

  const displayTitle = cleanYouTubeTitle(activeTrack.title) || activeTrack.title;
  const effectiveDuration = Math.max(duration, activeTrack.durationSec, 1);
  const shownTime = scrubPreviewSec ?? currentTime;
  const progressPct = Math.max(0, Math.min(100, (shownTime / effectiveDuration) * 100));
  const posterUrl =
    activeTrack.sourceType === 'youtube' && activeTrack.youtubeId
      ? getYouTubeThumbnail(activeTrack.youtubeId)
      : null;

  const cycleSize = () => {
    setSizePreset((prev) => (prev === 'sm' ? 'md' : prev === 'md' ? 'lg' : 'sm'));
  };

  return (
    <div
      ref={windowRef}
      data-testid="locus-mini-player"
      onPointerDown={() => setZIndex(requestTopZIndex())}
      style={{
        zIndex,
        width: effectiveWidth,
        ...(position
          ? { left: position.x, top: position.y }
          : { right: 16, bottom: 84 }),
      }}
      className={cn(
        'fixed flex flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0b0d14]/95 text-white shadow-[0_24px_64px_rgba(0,0,0,0.62)] backdrop-blur-2xl select-none',
        !position && 'md:bottom-5 md:right-5',
        isDragging ? 'cursor-grabbing ring-2 ring-[var(--accent-primary)]/60' : '',
      )}
    >
      {/* Draggable Header Bar */}
      <div
        data-testid="mini-player-drag-handle"
        onPointerDown={handleDragStart}
        onPointerMove={handleDragMove}
        onPointerUp={handleDragEnd}
        onPointerCancel={handleDragEnd}
        className="flex cursor-grab items-center justify-between gap-2 border-b border-white/10 bg-white/[0.04] px-2.5 py-1.5 active:cursor-grabbing"
      >
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <GripHorizontal className="h-3.5 w-3.5 shrink-0 text-white/40" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-semibold leading-tight text-white">
              {displayTitle}
            </p>
            <p className="truncate text-[10px] leading-tight text-white/50">
              {cleanYouTubeTitle(activeTrack.batchTitle) || activeTrack.batchTitle}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          {/* Size Preset Cycle (S / M / L) */}
          {!collapsed ? (
            <button
              type="button"
              data-testid="mini-player-size-btn"
              onClick={cycleSize}
              title={`Window size: ${sizePreset.toUpperCase()} (click to resize)`}
              aria-label="Resize mini window"
              className="inline-flex h-7 min-w-[28px] items-center justify-center rounded-lg px-1.5 font-mono text-[10px] font-semibold uppercase text-white/75 transition hover:bg-white/12 hover:text-white active:scale-95"
            >
              {sizePreset}
            </button>
          ) : null}

          {/* Collapse / Expand Video Stage */}
          <button
            type="button"
            data-testid="mini-player-collapse-btn"
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? 'Expand video' : 'Collapse to audio bar'}
            aria-label={collapsed ? 'Expand mini video' : 'Collapse mini video'}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-white/75 transition hover:bg-white/12 hover:text-white active:scale-95"
          >
            {collapsed ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          {/* Back to Full Course Player */}
          <button
            type="button"
            data-testid="mini-player-expand-btn"
            onClick={handleReturnToFullPlayer}
            title="Return to Full Player"
            aria-label="Return to Full Player"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-white/75 transition hover:bg-white/12 hover:text-white active:scale-95"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {/* Close Mini Window */}
          <button
            type="button"
            data-testid="mini-player-close-btn"
            onClick={handleCloseMini}
            title="Close Mini Player"
            aria-label="Close Mini Player"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-white/75 transition hover:bg-rose-500/25 hover:text-rose-200 active:scale-95"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Live Video Stage (Stays mounted even when collapsed so audio keeps playing seamlessly) */}
      <div
        className={cn(
          'relative w-full overflow-hidden bg-black transition-[height,opacity] duration-200',
          collapsed ? 'h-0 opacity-0 pointer-events-none' : 'aspect-video opacity-100',
        )}
      >
        <LocusVideoPlayer>
          <Container className="relative h-full w-full bg-black">
            {activeTrack.sourceType === 'youtube' && activeTrack.youtubeId ? (
              hasStarted ? (
                <YouTubeEngine
                  youtubeId={activeTrack.youtubeId}
                  initialWatchedSec={activeTrack.lastWatchedSec ?? 0}
                  onDurationDiscovered={handleDurationDiscovered}
                  onSaveProgress={handleSaveProgress}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => play()}
                  aria-label="Start playing lecture"
                  className="group relative flex h-full w-full items-center justify-center bg-black"
                >
                  {posterUrl ? (
                    <img
                      src={posterUrl}
                      alt={displayTitle}
                      className="h-full w-full object-cover opacity-80"
                    />
                  ) : null}
                  <span className="absolute flex h-12 w-12 items-center justify-center rounded-full bg-black/75 text-white ring-1 ring-white/25 backdrop-blur-md transition group-hover:scale-105">
                    <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden="true" />
                  </span>
                </button>
              )
            ) : activeTrack.localUrl ? (
              <Html5Engine
                src={activeTrack.localUrl}
                initialWatchedSec={activeTrack.lastWatchedSec ?? 0}
                onDurationDiscovered={handleDurationDiscovered}
                onSaveProgress={handleSaveProgress}
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-xs text-white/50">
                Stream unavailable in mini window
              </div>
            )}

            {/* Tap-to-Play/Pause Surface */}
            {hasStarted ? (
              <div
                onClick={() => togglePlay()}
                className="absolute inset-0 z-10 cursor-pointer"
                aria-label={isPlaying ? 'Pause lecture' : 'Play lecture'}
              />
            ) : null}
          </Container>
        </LocusVideoPlayer>
      </div>

      {/* Interactive Scrubbing Timeline */}
      <div className="px-3 pt-2 pb-1">
        <div
          data-testid="mini-player-seekbar"
          role="slider"
          aria-label="Lecture progress"
          aria-valuemin={0}
          aria-valuemax={Math.floor(effectiveDuration)}
          aria-valuenow={Math.floor(shownTime)}
          tabIndex={0}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            handleScrubPointer(e, false);
          }}
          onPointerMove={(e) => {
            if (e.buttons === 1) handleScrubPointer(e, false);
          }}
          onPointerUp={(e) => {
            handleScrubPointer(e, true);
            try {
              e.currentTarget.releasePointerCapture(e.pointerId);
            } catch {
              // ignore
            }
          }}
          className="group relative flex h-4 cursor-pointer items-center"
        >
          <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/15 transition-all group-hover:h-2">
            <div
              className="h-full rounded-full bg-[var(--accent-primary)] transition-[width] duration-100"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div
            className="pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-md ring-2 ring-[var(--accent-primary)] transition-transform group-hover:scale-110"
            style={{ left: `${progressPct}%` }}
          />
        </div>
        <div className="mt-0.5 flex items-center justify-between font-mono text-[10px] text-white/55">
          <span>{formatTimestamp(shownTime)}</span>
          <span>{formatTimestamp(effectiveDuration)}</span>
        </div>
      </div>

      {/* Full Working Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-1 px-2.5 pb-2.5 pt-0.5">
        {/* Left: Transport Controls */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            data-testid="mini-player-prev-btn"
            disabled={!prevVideo}
            onClick={() => prevVideo && handleSwitchEpisode(prevVideo)}
            title={prevVideo ? `Previous: ${cleanYouTubeTitle(prevVideo.title)}` : 'No previous lecture'}
            aria-label="Previous lecture"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/80 transition hover:bg-white/12 hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-30"
          >
            <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            data-testid="mini-player-rewind-btn"
            onClick={() => seekRelative(-10)}
            title="Rewind 10s"
            aria-label="Rewind 10 seconds"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/80 transition hover:bg-white/12 hover:text-white active:scale-95"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            data-testid="mini-player-play-btn"
            onClick={() => togglePlay()}
            title={isPlaying ? 'Pause' : 'Play'}
            aria-label={isPlaying ? 'Pause lecture' : 'Play lecture'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white text-black shadow-sm transition hover:scale-105 active:scale-95"
          >
            {isPlaying ? (
              <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            ) : (
              <Play className="ml-0.5 h-3.5 w-3.5 fill-current" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            data-testid="mini-player-forward-btn"
            onClick={() => seekRelative(10)}
            title="Forward 10s"
            aria-label="Forward 10 seconds"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/80 transition hover:bg-white/12 hover:text-white active:scale-95"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            data-testid="mini-player-next-btn"
            disabled={!nextVideo}
            onClick={() => nextVideo && handleSwitchEpisode(nextVideo)}
            title={nextVideo ? `Next: ${cleanYouTubeTitle(nextVideo.title)}` : 'No next lecture'}
            aria-label="Next lecture"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/80 transition hover:bg-white/12 hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-30"
          >
            <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Right: Volume, Speed, CC, Quick Note */}
        <div className="flex items-center gap-0.5">
          {/* Mute + Compact Volume Slider */}
          <div className="group/vol flex items-center gap-1">
            <button
              type="button"
              data-testid="mini-player-mute-btn"
              onClick={() => toggleMute()}
              title={isMuted || volume === 0 ? 'Unmute' : 'Mute'}
              aria-label={isMuted || volume === 0 ? 'Unmute' : 'Mute'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/80 transition hover:bg-white/12 hover:text-white active:scale-95"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="h-3.5 w-3.5 text-rose-300" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
            <input
              type="range"
              data-testid="mini-player-volume-slider"
              aria-label="Volume"
              min={0}
              max={1}
              step={0.05}
              value={isMuted ? 0 : volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="hidden h-1 w-14 cursor-pointer accent-[var(--accent-primary)] sm:block"
            />
          </div>

          {/* Playback Speed Popover */}
          <div className="relative">
            <button
              type="button"
              data-testid="mini-player-speed-btn"
              onClick={() => setSpeedMenuOpen((o) => !o)}
              title="Playback speed"
              aria-label="Playback speed"
              className={cn(
                'inline-flex h-8 min-w-[38px] items-center justify-center rounded-lg px-1.5 font-mono text-[11px] font-semibold transition active:scale-95',
                speedMenuOpen || playbackRate !== 1
                  ? 'bg-white/15 text-[var(--accent-primary)]'
                  : 'text-white/80 hover:bg-white/12 hover:text-white',
              )}
            >
              {playbackRate}×
            </button>
            {speedMenuOpen ? (
              <div
                data-testid="mini-player-speed-menu"
                className="absolute right-0 bottom-10 z-50 flex flex-col gap-0.5 rounded-xl border border-white/15 bg-[#10131c]/98 p-1 shadow-2xl backdrop-blur-xl"
              >
                {PLAYBACK_SPEEDS.map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => {
                      setPlaybackRate(rate);
                      setSpeedMenuOpen(false);
                    }}
                    className={cn(
                      'rounded-lg px-3 py-1 text-left font-mono text-[11px] transition',
                      playbackRate === rate
                        ? 'bg-[var(--accent-primary)]/20 font-semibold text-[var(--accent-primary)]'
                        : 'text-white/85 hover:bg-white/12',
                    )}
                  >
                    {rate}×
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {/* Captions (CC) */}
          <button
            type="button"
            data-testid="mini-player-cc-btn"
            aria-pressed={captionsEnabled}
            onClick={() => toggleCaptions()}
            title={captionsEnabled ? 'Turn Captions Off' : 'Turn Captions On'}
            aria-label={captionsEnabled ? 'Disable captions' : 'Enable captions'}
            className={cn(
              'inline-flex h-8 w-8 items-center justify-center rounded-lg transition active:scale-95',
              captionsEnabled
                ? 'bg-white/18 text-[var(--accent-primary)]'
                : 'text-white/80 hover:bg-white/12 hover:text-white',
            )}
          >
            <Subtitles className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {/* Quick Timestamp Note */}
          <button
            type="button"
            data-testid="mini-player-note-btn"
            aria-pressed={noteOpen}
            onClick={() => setNoteOpen((o) => !o)}
            title="Pin quick timestamp note"
            aria-label="Pin quick timestamp note"
            className={cn(
              'inline-flex h-8 w-8 items-center justify-center rounded-lg transition active:scale-95',
              noteOpen
                ? 'bg-white/18 text-[var(--accent-primary)]'
                : 'text-white/80 hover:bg-white/12 hover:text-white',
            )}
          >
            <StickyNote className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Inline Quick Timestamp Note Bar */}
      {noteOpen ? (
        <div
          data-testid="mini-player-note-composer"
          className="flex items-center gap-1.5 border-t border-white/10 bg-white/[0.04] px-2.5 py-2"
        >
          <span className="shrink-0 rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-[var(--accent-primary)]">
            {formatTimestamp(currentTime)}
          </span>
          <input
            type="text"
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleSaveQuickNote();
              } else if (e.key === 'Escape') {
                setNoteOpen(false);
              }
            }}
            placeholder="Quick note at this timestamp..."
            autoFocus
            className="min-w-0 flex-1 rounded-lg border border-white/12 bg-black/50 px-2 py-1 text-xs text-white placeholder:text-white/40 focus:border-[var(--accent-primary)] focus:outline-none"
          />
          <button
            type="button"
            disabled={!noteText.trim() || noteSaving}
            onClick={() => void handleSaveQuickNote()}
            aria-label="Save timestamp note"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-primary)] text-white transition hover:opacity-90 disabled:opacity-40"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
