import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from '@tanstack/react-router';
import {
  CloudRain,
  Disc3,
  ExternalLink,
  ListMusic,
  Minus,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  RotateCcw,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Square,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { TopbarSyncWave } from '@/components/music/TopbarSyncWave';
import {
  AMBIENT_PRESETS,
  clampCustomTimerMins,
  computePlaybackProgressPercent,
  countActiveAmbientChannels,
  formatClockTime,
  formatTrackTime,
  getEffectiveModeMeta,
  MAX_CUSTOM_TIMER_MINS,
  MAX_FINITE_TRACK_SEC,
  MIN_CUSTOM_TIMER_MINS,
  type PomodoroModeId,
} from '@/lib/musicUtils';
import { cn } from '@/lib/utils';
import { useMusicStore } from '@/stores/useMusicStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useUniverseStore } from '@/stores/useUniverseStore';

type IslandId = 'pomodoro' | 'music' | null;

const ISLAND_PANEL_TRANSITION = {
  duration: 0.16,
  ease: [0.16, 1, 0.3, 1] as const,
};

const QUICK_PRESETS: ReadonlyArray<{ id: PomodoroModeId; label: string }> = [
  { id: 'sprint', label: '15m' },
  { id: 'pomodoro', label: '25m' },
  { id: 'deep-work', label: '50m' },
  { id: 'deep-session', label: '1h' },
  { id: 'marathon', label: '1h 30m' },
];

/**
 * Isolated 1-second leaf for the Pomodoro Top-Bar pill countdown so ticks
 * never re-render the rest of TopHud.
 */
function PomodoroPillLabel() {
  const timeLeftSec = usePomodoroStore((s) => s.timeLeftSec);
  const isRunning = usePomodoroStore((s) => s.isRunning);
  const mode = usePomodoroStore((s) => s.mode);
  const customDurationMins = usePomodoroStore((s) => s.customDurationMins);
  const meta = getEffectiveModeMeta(mode, customDurationMins);

  return (
    <>
      <span className="relative inline-flex shrink-0 items-center justify-center">
        <Timer
          className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]"
          aria-hidden="true"
        />
        {isRunning ? (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--accent-primary)] sm:hidden"
          />
        ) : null}
      </span>
      <span
        className="hidden items-center gap-1 font-mono text-[11px] font-medium tabular-nums sm:inline-flex sm:gap-1.5 sm:text-xs"
      >
        {isRunning ? (
          <span className="hidden lg:inline font-sans text-[10px] font-semibold text-[var(--text-secondary)]">
            {meta.isBreak ? 'Break' : 'Focus'} ·
          </span>
        ) : null}
        <span>{formatClockTime(timeLeftSec)}</span>
        {isRunning ? (
          <span
            data-testid="pomo-running-dot"
            aria-hidden="true"
            className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-[var(--accent-primary)]"
          />
        ) : null}
      </span>
    </>
  );
}

/**
 * Isolated 1-second circular progress ring inside the expanded Pomodoro Dynamic Island.
 */
function PomodoroCircularRing() {
  const timeLeftSec = usePomodoroStore((s) => s.timeLeftSec);
  const mode = usePomodoroStore((s) => s.mode);
  const customDurationMins = usePomodoroStore((s) => s.customDurationMins);
  const isRunning = usePomodoroStore((s) => s.isRunning);

  const meta = getEffectiveModeMeta(mode, customDurationMins);
  const progress = Math.max(
    0,
    Math.min(1, 1 - timeLeftSec / Math.max(1, meta.durationSec)),
  );
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference * (1 - progress);

  return (
    <div className="relative mx-auto flex h-32 w-32 items-center justify-center">
      <svg
        viewBox="0 0 120 120"
        className="h-full w-full -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="var(--border-subtle)"
          strokeWidth="6"
        />
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="var(--accent-primary)"
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeOffset}
          className="transition-[stroke-dashoffset] duration-500 ease-out"
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span
          data-testid="island-pomo-clock"
          className="font-mono text-2xl font-bold tracking-tight tabular-nums text-[var(--text-primary)]"
        >
          {formatClockTime(timeLeftSec)}
        </span>
        <span className="mt-0.5 text-[10px] font-medium text-[var(--text-muted)]">
          {isRunning
            ? `${meta.label}${mode === 'custom' ? ` ${meta.durationMins}m` : ''} · Live`
            : `${meta.label}${mode === 'custom' ? ` · ${meta.durationMins}m` : ''}`}
        </span>
      </div>
    </div>
  );
}

function PomodoroDynamicIslandCard({ onClose }: { onClose: () => void }) {
  const mode = usePomodoroStore((s) => s.mode);
  const customDurationMins = usePomodoroStore((s) => s.customDurationMins);
  const timeLeftSec = usePomodoroStore((s) => s.timeLeftSec);
  const isRunning = usePomodoroStore((s) => s.isRunning);
  const completedSessions = usePomodoroStore((s) => s.completedSessions);
  const setMode = usePomodoroStore((s) => s.setMode);
  const setCustomTimer = usePomodoroStore((s) => s.setCustomTimer);
  const toggleRun = usePomodoroStore((s) => s.toggleRun);
  const reset = usePomodoroStore((s) => s.reset);
  const completeCurrentSession = usePomodoroStore(
    (s) => s.completeCurrentSession,
  );

  const activeUniverse = useUniverseStore((s) => s.activeUniverse);
  const meta = getEffectiveModeMeta(mode, customDurationMins);
  const activeStepMins = mode === 'custom' ? customDurationMins : meta.durationMins;
  const isPausedMidSession =
    !isRunning &&
    (meta.isStopwatch
      ? timeLeftSec > 0
      : timeLeftSec > 0 && timeLeftSec < meta.durationSec);

  const handleStepCustom = (delta: number) => {
    const base = activeStepMins > 0 ? activeStepMins : 25;
    const next = clampCustomTimerMins(base + delta);
    setCustomTimer(next);
  };

  const handleStopSession = async () => {
    const result = await completeCurrentSession({ manual: true });
    if (result.logged) {
      onClose();
    }
  };

  const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 768;
  const cardNode = (
    <motion.div
      data-testid="pomodoro-dynamic-island-card"
      role="dialog"
      aria-label="Pomodoro Focus Timer"
      initial={{ opacity: 0, scale: 0.95, y: -6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, y: -4, pointerEvents: 'none' }}
      transition={ISLAND_PANEL_TRANSITION}
      style={{ transformOrigin: 'top center' }}
      className={cn(
        'locus-overlay-safe rounded-locus-lg p-4',
        isMobileViewport
          ? 'fixed top-[56px] left-1/2 z-[9999] w-[min(340px,calc(100vw-24px))] -translate-x-1/2 shadow-2xl'
          : 'absolute top-[calc(100%+10px)] left-0 z-50 w-[320px]',
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
        <div className="flex items-center gap-2">
          <Timer
            className="h-4 w-4 text-[var(--accent-primary)]"
            aria-hidden="true"
          />
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            Focus Timer
          </span>
        </div>
        <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
          {completedSessions} sprint{completedSessions === 1 ? '' : 's'}
        </span>
      </div>

      {/* Circular Progress Ring */}
      <div className="py-3">
        <PomodoroCircularRing />
      </div>

      {/* Quick Preset Pills: 15m / 25m / 50m / 1h / 1h 30m */}
      <div className="flex flex-wrap gap-1.5">
        {QUICK_PRESETS.map((preset) => {
          const active = mode === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              data-testid={`island-pomo-preset-${preset.label}`}
              aria-pressed={active}
              onClick={() => setMode(preset.id)}
              className={cn(
                'min-w-[50px] flex-1 rounded-full border px-2 py-1.5 font-mono text-[11px] font-medium whitespace-nowrap transition',
                active
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
              )}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Inline Duration Stepper (1–240 min) */}
      <div className="mt-2.5 flex items-center justify-between gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 py-1.5">
        <span
          className={cn(
            'text-[11px] font-medium',
            mode === 'custom'
              ? 'text-[var(--accent-primary)]'
              : 'text-[var(--text-muted)]',
          )}
        >
          Custom
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="island-pomo-step-minus"
            onClick={() => handleStepCustom(activeStepMins <= 5 ? -1 : -5)}
            disabled={activeStepMins <= MIN_CUSTOM_TIMER_MINS}
            aria-label="Decrease timer minutes"
            className="flex h-7 w-7 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] transition hover:border-[var(--accent-border)] disabled:opacity-40"
          >
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <span
            data-testid="island-pomo-custom-value"
            className="min-w-[60px] text-center font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]"
          >
            {activeStepMins} min
          </span>
          <button
            type="button"
            data-testid="island-pomo-step-plus"
            onClick={() => handleStepCustom(activeStepMins < 5 ? 1 : 5)}
            disabled={activeStepMins >= MAX_CUSTOM_TIMER_MINS}
            aria-label="Increase timer minutes"
            className="flex h-7 w-7 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] transition hover:border-[var(--accent-border)] disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Start / Pause / Resume + Stop Session + Reset */}
      <div className="mt-3 flex items-center gap-1.5">
        <button
          type="button"
          data-testid="island-pomo-toggle-btn"
          onClick={toggleRun}
          className="locus-accent-btn flex h-10 flex-1 items-center justify-center gap-1.5 rounded-locus-sm px-3 text-xs font-semibold shadow-md transition hover:brightness-110 active:scale-[0.98]"
        >
          {isRunning ? (
            <>
              <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>Pause</span>
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>{isPausedMidSession ? 'Resume' : 'Start'}</span>
            </>
          )}
        </button>

        <button
          type="button"
          data-testid="island-pomo-stop-btn"
          onClick={() => void handleStopSession()}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-locus-sm border border-rose-500/35 bg-rose-500/12 px-3 text-xs font-semibold text-rose-500 transition hover:bg-rose-500/20 active:scale-[0.98] [[data-mode=extra-dark]_&]:text-rose-300"
        >
          <Square className="h-3 w-3 fill-current" aria-hidden="true" />
          <span>Stop Session</span>
        </button>

        <button
          type="button"
          data-testid="island-pomo-reset-btn"
          onClick={reset}
          aria-label="Reset Pomodoro timer"
          title="Reset timer"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {activeUniverse === 'studyvibe' ? (
        <div className="mt-3 flex items-center justify-end border-t border-[var(--border-subtle)] pt-2.5">
          <Link
            to="/study"
            onClick={onClose}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-primary)] hover:underline"
          >
            <span>Open Study Mode</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      ) : null}
    </motion.div>
  );

  return isMobileViewport && typeof document !== 'undefined'
    ? createPortal(cardNode, document.body)
    : cardNode;
}

/**
 * Isolated 1-second audio progress scrubber inside the expanded iOS Music Player
 * so progress ticks never re-render the playlist chips or header.
 */
function MusicIosScrubber() {
  const currentTime = useMusicStore((s) => s.currentTime);
  const storeDuration = useMusicStore((s) => s.duration);
  const activeTrack = useMusicStore((s) =>
    s.activeTrackId ? s.tracksById[s.activeTrackId] ?? null : null,
  );
  const seekTo = useMusicStore((s) => s.seekTo);

  const trackDuration =
    storeDuration > 0
      ? storeDuration
      : activeTrack?.duration_sec && activeTrack.duration_sec > 0
        ? activeTrack.duration_sec
        : 0;

  const isAmbientSoundscape = Boolean(activeTrack?.ambient_id);
  const isLiveStream = !isAmbientSoundscape && trackDuration > MAX_FINITE_TRACK_SEC;
  const isAmbientOrLive =
    isAmbientSoundscape ||
    trackDuration <= 0 ||
    isLiveStream;

  const lastScrubberRef = useRef<{ trackId: string | null; pct: number; time: number }>({
    trackId: activeTrack?.id ?? null,
    pct: 0,
    time: 0,
  });
  if (lastScrubberRef.current.trackId !== (activeTrack?.id ?? null)) {
    lastScrubberRef.current = { trackId: activeTrack?.id ?? null, pct: 0, time: 0 };
  }

  const clampedCurrent = isAmbientOrLive
    ? Math.max(0, currentTime)
    : Math.min(trackDuration, Math.max(0, currentTime));
  const remainingSec = isAmbientOrLive
    ? 0
    : Math.max(0, trackDuration - clampedCurrent);
  const sliderMax = isAmbientOrLive ? 100 : Math.max(1, Math.floor(trackDuration));
  const sliderValue = isAmbientOrLive ? (isAmbientSoundscape ? 100 : 0) : Math.floor(clampedCurrent);
  const rawPct = isAmbientSoundscape
    ? 100
    : isLiveStream || trackDuration <= 0
      ? 0
      : Math.min(100, Math.max(0, (clampedCurrent / sliderMax) * 100));
  if (!isAmbientSoundscape && !isLiveStream && trackDuration > 0) {
    lastScrubberRef.current.pct = rawPct;
    lastScrubberRef.current.time = clampedCurrent;
  }
  const pct = rawPct;

  return (
    <div className="mt-3.5" data-testid="island-music-scrubber-wrap">
      <div className="relative flex items-center">
        <input
          type="range"
          min={0}
          max={sliderMax}
          step={1}
          disabled={isAmbientOrLive}
          value={sliderValue}
          aria-label="Track playback position"
          data-testid="island-music-scrubber"
          onChange={(e) => seekTo(Number(e.target.value))}
          style={{
            background: `linear-gradient(to right, var(--accent-primary) ${pct}%, var(--bg-pill-track) ${pct}%)`,
          }}
          className="h-1.5 w-full cursor-pointer appearance-none rounded-full accent-[var(--accent-primary)] disabled:cursor-default disabled:opacity-75"
        />
      </div>
      <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
        <span data-testid="island-music-elapsed">
          {formatTrackTime(clampedCurrent)}
        </span>
        <span data-testid="island-music-remaining">
          {isAmbientSoundscape
            ? '∞ Ambient'
            : isLiveStream
              ? 'LIVE'
              : trackDuration <= 0
                ? '--:--'
                : `-${formatTrackTime(remainingSec)}`}
        </span>
      </div>
    </div>
  );
}

function MiniCassetteWindow({
  isPlaying,
  motionMode,
  strokeColor,
}: {
  isPlaying: boolean;
  motionMode: string;
  strokeColor: string;
}) {
  const currentTime = useMusicStore((s) => s.currentTime);
  const storeDuration = useMusicStore((s) => s.duration);
  const activeTrack = useMusicStore((s) =>
    s.activeTrackId ? s.tracksById[s.activeTrackId] ?? null : null,
  );

  const trackDuration =
    storeDuration > 0
      ? storeDuration
      : activeTrack?.duration_sec && activeTrack.duration_sec > 0
        ? activeTrack.duration_sec
        : 0;
  const isAmbientSoundscape = Boolean(activeTrack?.ambient_id);
  const isLiveStream = !isAmbientSoundscape && trackDuration > MAX_FINITE_TRACK_SEC;

  const lastSpoolPctRef = useRef<{ trackId: string | null; pct: number }>({
    trackId: activeTrack?.id ?? null,
    pct: 0,
  });
  if (lastSpoolPctRef.current.trackId !== (activeTrack?.id ?? null)) {
    lastSpoolPctRef.current = { trackId: activeTrack?.id ?? null, pct: 0 };
  }

  const computedPct = isLiveStream
    ? 0
    : computePlaybackProgressPercent(
        currentTime,
        trackDuration,
        isAmbientSoundscape,
        isPlaying,
      );
  const progressPct =
    !isAmbientSoundscape && trackDuration <= 0
      ? 0
      : computedPct;
  const leftR = 12 - (progressPct / 100) * 4.5;
  const rightR = 7.5 + (progressPct / 100) * 4.5;
  const reduceMotion = motionMode === 'minimal';

  return (
    <div
      data-testid="mini-cassette-window"
      className="mt-2.5 flex items-center justify-center rounded-locus-sm border border-black/25 bg-[#111216] px-3 py-1.5 shadow-inner"
    >
      <svg viewBox="0 0 180 34" className="h-8 w-full max-w-[220px]" aria-hidden="true">
        <line
          x1={46}
          y1={17 + leftR * 0.65}
          x2={134}
          y2={17 + rightR * 0.65}
          stroke="#2E2722"
          strokeWidth={1.6}
        />
        {[
          { cx: 46, r: leftR },
          { cx: 134, r: rightR },
        ].map((reel) => (
          <g key={reel.cx}>
            <circle cx={reel.cx} cy={17} r={reel.r} fill="#1B1816" />
            <g
              style={{ transformOrigin: `${reel.cx}px 17px` }}
              className={cn(
                !reduceMotion && 'locus-reel-spin',
                (!isPlaying || reduceMotion) && 'is-paused',
              )}
            >
              <circle cx={reel.cx} cy={17} r={6.2} fill="#E6E2DA" />
              <circle cx={reel.cx} cy={17} r={2.5} fill="#16161B" />
              <rect
                x={reel.cx - 0.8}
                y={11.5}
                width={1.6}
                height={3}
                fill={strokeColor}
              />
              <rect
                x={reel.cx - 0.8}
                y={19.5}
                width={1.6}
                height={3}
                fill="#2B2B31"
              />
            </g>
          </g>
        ))}
        <rect
          x={72}
          y={8}
          width={36}
          height={18}
          rx={3.5}
          fill="rgba(255,255,255,0.04)"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth={0.7}
        />
      </svg>
    </div>
  );
}

function MusicDynamicIslandCard({ onClose }: { onClose: () => void }) {
  const activeUniverse = useUniverseStore((s) => s.activeUniverse);
  const tracksById = useMusicStore((s) => s.tracksById);
  const activeTrackId = useMusicStore((s) => s.activeTrackId);
  const playlistsById = useMusicStore((s) => s.playlistsById);
  const playlistOrder = useMusicStore((s) => s.playlistOrder);
  const activePlaylistId = useMusicStore((s) => s.activePlaylistId);
  const isPlaying = useMusicStore((s) => s.isPlaying);
  const volume = useMusicStore((s) => s.volume);
  const isMuted = useMusicStore((s) => s.isMuted);
  const isShuffle = useMusicStore((s) => s.isShuffle);
  const repeatMode = useMusicStore((s) => s.repeatMode);
  const ambientVolumes = useMusicStore((s) => s.ambientVolumes);
  const isAmbientPaused = useMusicStore((s) => s.isAmbientPaused);

  const togglePlay = useMusicStore((s) => s.togglePlay);
  const nextTrack = useMusicStore((s) => s.nextTrack);
  const prevTrack = useMusicStore((s) => s.prevTrack);
  const setVolume = useMusicStore((s) => s.setVolume);
  const toggleMute = useMusicStore((s) => s.toggleMute);
  const toggleShuffle = useMusicStore((s) => s.toggleShuffle);
  const cycleRepeatMode = useMusicStore((s) => s.cycleRepeatMode);
  const setActivePlaylist = useMusicStore((s) => s.setActivePlaylist);
  const selectTrack = useMusicStore((s) => s.selectTrack);
  const setAmbientChannel = useMusicStore((s) => s.setAmbientChannel);
  const toggleAmbientPause = useMusicStore((s) => s.toggleAmbientPause);
  const applyAmbientPreset = useMusicStore((s) => s.applyAmbientPreset);

  const motionMode = useThemeStore((s) => s.motionMode);
  const [miniSide, setMiniSide] = useState<'A' | 'B'>('A');
  const [artFailedUrl, setArtFailedUrl] = useState<string | null>(null);

  const activeTrack = activeTrackId ? tracksById[activeTrackId] ?? null : null;
  const activePlaylistName = activePlaylistId
    ? playlistsById[activePlaylistId]?.name ?? 'Mixtape'
    : 'All Library';
  const artUrl =
    activeTrack?.cover_url ||
    (activeTrack?.youtube_id
      ? `https://i.ytimg.com/vi/${activeTrack.youtube_id}/mqdefault.jpg`
      : null);
  const showArt = Boolean(artUrl && artFailedUrl !== artUrl);
  const artGlowColor = activeTrack?.accent_color ?? 'var(--accent-primary)';

  const activeAmbientCount = countActiveAmbientChannels(ambientVolumes);
  const ambientActiveNow = activeAmbientCount > 0 && !isAmbientPaused;

  const playlists = useMemo(
    () =>
      playlistOrder
        .map((id) => playlistsById[id])
        .filter((p): p is NonNullable<typeof p> => Boolean(p)),
    [playlistOrder, playlistsById],
  );

  const handleSelectPlaylist = (playlistId: string | null) => {
    setActivePlaylist(playlistId);
    if (playlistId) {
      const pl = playlistsById[playlistId];
      if (pl && pl.trackIds.length > 0) {
        const firstValid = pl.trackIds.find((id) => Boolean(tracksById[id]));
        if (firstValid && !pl.trackIds.includes(activeTrackId ?? '')) {
          selectTrack(firstValid, isPlaying, playlistId);
        }
      }
    }
  };

  const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 768;
  const cardNode = (
    <motion.div
      data-testid="music-dynamic-island-card"
      role="dialog"
      aria-label="Mini Cassette Deck"
      initial={{ opacity: 0, scale: 0.95, y: -6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, y: -4, pointerEvents: 'none' }}
      transition={ISLAND_PANEL_TRANSITION}
      style={{ transformOrigin: 'top center' }}
      className={cn(
        'locus-overlay-safe rounded-locus-lg p-4',
        isMobileViewport
          ? 'fixed top-[56px] left-1/2 z-[9999] w-[min(348px,calc(100vw-24px))] -translate-x-1/2 shadow-2xl'
          : 'absolute top-[calc(100%+10px)] right-0 z-50 w-[344px]',
      )}
    >
      {/* Top Bar: Side A (Music) / Side B (Ambient Mixer) Flip Switch */}
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-bold tracking-widest text-[var(--text-muted)] uppercase">
          MINI CASSETTE · {miniSide === 'A' ? 'SIDE A' : 'SIDE B'}
        </span>
        <div className="inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-0.5 text-[10.5px] font-semibold">
          <button
            type="button"
            onClick={() => setMiniSide('A')}
            className={cn(
              'rounded-full px-2.5 py-0.5 transition',
              miniSide === 'A'
                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            )}
          >
            Side A
          </button>
          <button
            type="button"
            data-testid="island-music-ambient-toggle"
            onClick={() => setMiniSide('B')}
            className={cn(
              'rounded-full px-2.5 py-0.5 transition',
              miniSide === 'B'
                ? 'bg-[var(--bg-elevated)] text-[var(--accent-primary)] shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            )}
          >
            Ambient{activeAmbientCount > 0 ? ` (${activeAmbientCount})` : ''}
          </button>
        </div>
      </div>

      {miniSide === 'A' ? (
        <>
          {/* Mini Cassette Paper Label + Twin Spools */}
          <div className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3">
            <div className="flex items-center gap-3">
              <div
                data-testid="island-ios-album-art"
                className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-locus-sm border border-white/15 bg-[var(--bg-pill-track)]"
                style={{
                  backgroundColor: !showArt
                    ? `color-mix(in srgb, ${artGlowColor} 20%, transparent)`
                    : undefined,
                  color: !showArt ? artGlowColor : undefined,
                }}
              >
                {showArt && artUrl ? (
                  <img
                    src={artUrl}
                    alt={activeTrack?.title ?? 'Album art'}
                    crossOrigin="anonymous"
                    onError={() => setArtFailedUrl(artUrl)}
                    className="h-full w-full object-cover"
                  />
                ) : activeTrack?.ambient_id ? (
                  <Sparkles className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Disc3 className="h-5 w-5" aria-hidden="true" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p
                  data-testid="island-ios-track-title"
                  className="truncate text-xs font-bold tracking-tight text-[var(--text-primary)]"
                  title={activeTrack?.title ?? 'Select a Track'}
                >
                  {activeTrack?.title ?? 'Select a Track'}
                </p>
                <p
                  data-testid="island-ios-track-subtitle"
                  className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]"
                >
                  {activeTrack?.artist ?? 'Offline Focus Audio'} · {activePlaylistName}
                </p>
              </div>

              <TopbarSyncWave
                testId="island-ios-equalizer"
                active={isPlaying}
                volume={volume}
                isMuted={isMuted}
                trackId={activeTrackId}
                barCount={4}
                className="h-3.5 shrink-0"
              />
            </div>

            <MiniCassetteWindow
              isPlaying={isPlaying}
              motionMode={motionMode}
              strokeColor={artGlowColor}
            />
          </div>

          {/* Interactive Progress Scrubber + Tabular Elapsed / Remaining */}
          <MusicIosScrubber />

          {/* Mechanical Transport Row */}
          <div className="mt-3 flex items-center justify-center gap-2">
            <button
              type="button"
              data-testid="island-music-shuffle"
              onClick={toggleShuffle}
              aria-label="Toggle shuffle"
              aria-pressed={isShuffle}
              className={cn(
                'flex h-8 w-8 items-center justify-center rounded-full border transition',
                isShuffle
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
              )}
            >
              <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-testid="island-music-prev"
              onClick={prevTrack}
              aria-label="Previous track"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-primary)] transition hover:border-[var(--border-strong)] active:scale-95"
            >
              <SkipBack className="h-4 w-4 fill-current" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-testid="island-music-play-toggle"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause music' : 'Play music'}
              className="locus-accent-btn flex h-11 w-11 items-center justify-center rounded-full shadow-md transition hover:scale-105 active:scale-95"
            >
              {isPlaying ? (
                <Pause className="h-5 w-5 fill-current" aria-hidden="true" />
              ) : (
                <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              data-testid="island-music-next"
              onClick={nextTrack}
              aria-label="Next track"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-primary)] transition hover:border-[var(--border-strong)] active:scale-95"
            >
              <SkipForward className="h-4 w-4 fill-current" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-testid="island-music-repeat"
              onClick={cycleRepeatMode}
              aria-label={`Repeat mode: ${repeatMode}`}
              title={`Repeat: ${repeatMode.toUpperCase()}`}
              className={cn(
                'flex h-8 w-8 items-center justify-center rounded-full border transition',
                repeatMode !== 'off'
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
              )}
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Volume Slider */}
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={isMuted ? 0 : volume}
              aria-label="Global music volume"
              onChange={(e) => setVolume(parseFloat(e.target.value))}
              className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-[var(--bg-pill-track)] accent-[var(--accent-primary)]"
            />
          </div>
        </>
      ) : (
        /* Side B: Compact Ambient Mixer inside Top Bar Popover */
        <div className="space-y-2.5 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <CloudRain className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              <span>Ambient Layers</span>
            </span>
            <button
              type="button"
              onClick={toggleAmbientPause}
              className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {ambientActiveNow ? 'Pause' : 'Enable Rain'}
            </button>
          </div>

          <div className="flex flex-wrap gap-1">
            {AMBIENT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyAmbientPreset(preset.mix)}
                className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2 py-1 text-[10.5px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--text-primary)]"
              >
                {preset.name}
              </button>
            ))}
          </div>

          <div className="space-y-2 pt-1">
            {(
              [
                { id: 'rain', label: 'Rain' },
                { id: 'brown', label: 'Brown Noise' },
                { id: 'embers', label: 'Embers' },
                { id: 'breeze', label: 'Breeze' },
              ] as const
            ).map((ch) => (
              <div key={ch.id} className="flex items-center gap-2.5">
                <span className="w-20 shrink-0 text-[11px] text-[var(--text-secondary)]">
                  {ch.label}
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={ambientVolumes[ch.id] ?? 0}
                  aria-label={`${ch.label} ambient volume`}
                  onChange={(e) =>
                    setAmbientChannel(ch.id, parseFloat(e.target.value))
                  }
                  className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-[var(--bg-pill-track)] accent-[var(--accent-primary)]"
                />
                <span className="w-7 text-right font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                  {Math.round((ambientVolumes[ch.id] ?? 0) * 100)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quick Mixtape Switcher + Cassette Studio Link */}
      <div className="mt-3 border-t border-[var(--border-subtle)] pt-2.5">
        <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] font-medium text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <ListMusic className="h-3 w-3" aria-hidden="true" />
            <span>Mixtape</span>
          </span>
          {activeUniverse === 'studyvibe' ? (
            <Link
              to="/music"
              onClick={onClose}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-primary)] hover:underline"
            >
              <span>Cassette Studio</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => handleSelectPlaylist(null)}
            className={cn(
              'rounded-full border px-2.5 py-1 text-[11px] font-medium transition',
              activePlaylistId === null
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            All Library
          </button>
          {playlists.slice(0, 4).map((pl) => (
            <button
              key={pl.id}
              type="button"
              data-testid={`island-playlist-chip-${pl.id}`}
              onClick={() => handleSelectPlaylist(pl.id)}
              className={cn(
                'max-w-[130px] truncate rounded-full border px-2.5 py-1 text-[11px] font-medium transition',
                activePlaylistId === pl.id
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              {pl.name}
            </button>
          ))}
        </div>
      </div>
    </motion.div>
  );

  return isMobileViewport && typeof document !== 'undefined'
    ? createPortal(cardNode, document.body)
    : cardNode;
}

/**
 * Isolated 1-second SVG perimeter progress ring for the Option 1 Music Capsule.
 * Uses ResizeObserver dimensions and pathLength="100" so stroke-dashoffset tracks
 * real playback progress cleanly without re-rendering TopHud.
 */
/**
 * Isolated 1 Hz subscriber for the Top Bar Music Capsule bottom progress indicator.
 * Renders an unclipped 2px bottom inner progress bar and preserves the last valid
 * percentage across brief YouTube buffering frames so it never jumps or snaps back.
 */
function MusicCapsuleProgressRing({
  width,
  height,
  strokeColor,
  trackColor,
}: {
  width: number;
  height: number;
  strokeColor: string;
  trackColor: string;
}) {
  const currentTime = useMusicStore((s) => s.currentTime);
  const storeDuration = useMusicStore((s) => s.duration);
  const isPlaying = useMusicStore((s) => s.isPlaying);
  const activeTrack = useMusicStore((s) =>
    s.activeTrackId ? s.tracksById[s.activeTrackId] ?? null : null,
  );

  const lastPctRef = useRef<{ trackId: string | null; pct: number }>({
    trackId: activeTrack?.id ?? null,
    pct: 0,
  });
  if (lastPctRef.current.trackId !== (activeTrack?.id ?? null)) {
    lastPctRef.current = { trackId: activeTrack?.id ?? null, pct: 0 };
  }

  if (width <= 4 || height <= 4) {
    return null;
  }

  const trackDuration =
    storeDuration > 0
      ? storeDuration
      : activeTrack?.duration_sec && activeTrack.duration_sec > 0
        ? activeTrack.duration_sec
        : 0;

  const isAmbientSoundscape = Boolean(activeTrack?.ambient_id);
  const isLiveStream = !isAmbientSoundscape && trackDuration > MAX_FINITE_TRACK_SEC;

  const computedPct = isLiveStream
    ? 0
    : computePlaybackProgressPercent(
        currentTime,
        trackDuration,
        isAmbientSoundscape,
        isPlaying,
      );

  const progressPct =
    !isAmbientSoundscape && trackDuration <= 0
      ? 0
      : computedPct;

  return (
    <div
      data-testid="tophud-music-progress-ring"
      data-progress={String(progressPct)}
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-3 bottom-0 h-[2px] overflow-hidden rounded-full"
      style={{
        backgroundColor: trackColor,
        opacity: 0.9,
      }}
    >
      <div
        className="h-full rounded-full transition-[width] duration-300 ease-linear"
        style={{
          width: `${Math.max(0, Math.min(100, progressPct))}%`,
          backgroundColor: strokeColor,
        }}
      />
    </div>
  );
}

/**
 * Click-to-Expand Top-Bar Pomodoro Timer & Option 1 Single-Row Music Capsule (36px height).
 * - Both panels expand ONLY on explicit click (never on hover).
 * - Option 1 Music Capsule: Left 26px spinning circular thumbnail | Center single-line title |
 *   Right 26px circular Play/Pause | Perimeter SVG playback progress ring with calm dual cover hues.
 */
export function TopHudDynamicIslands() {
  const [openIsland, setOpenIsland] = useState<IslandId>(null);
  const [failedThumbUrl, setFailedThumbUrl] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const musicCapsuleRef = useRef<HTMLDivElement | null>(null);
  const [capsuleSize, setCapsuleSize] = useState<{ w: number; h: number }>({
    w: 0,
    h: 36,
  });

  const motionMode = useThemeStore((s) => s.motionMode);
  const themeMode = useThemeStore((s) => s.colorMode);
  const isPomoRunning = usePomodoroStore((s) => s.isRunning);
  const isPlaying = useMusicStore((s) => s.isPlaying);
  const ambientVolumes = useMusicStore((s) => s.ambientVolumes);
  const isAmbientPaused = useMusicStore((s) => s.isAmbientPaused);
  const activeTrack = useMusicStore((s) =>
    s.activeTrackId ? s.tracksById[s.activeTrackId] ?? null : null,
  );
  const activeTrackTitle = activeTrack?.title ?? 'Focus Audio';
  const togglePlay = useMusicStore((s) => s.togglePlay);

  const thumbnailUrl =
    activeTrack?.cover_url ||
    (activeTrack?.youtube_id
      ? `https://i.ytimg.com/vi/${activeTrack.youtube_id}/mqdefault.jpg`
      : null);
  const showThumbImage = Boolean(
    thumbnailUrl && failedThumbUrl !== thumbnailUrl,
  );

  const isMusicActive =
    isPlaying ||
    (!isAmbientPaused && countActiveAmbientChannels(ambientVolumes) > 0);

  // Measure the Option 1 Music Capsule exact dimensions for the perimeter SVG progress ring
  useEffect(() => {
    const el = musicCapsuleRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      setCapsuleSize((prev) =>
        Math.abs(prev.w - rect.width) > 0.5 || Math.abs(prev.h - rect.height) > 0.5
          ? { w: rect.width, h: rect.height }
          : prev,
      );
    };

    updateSize();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [activeTrackTitle]);

  const closeAll = useCallback(() => {
    setOpenIsland(null);
  }, []);

  const handleToggleIsland = (id: Exclude<IslandId, null>) => {
    setOpenIsland((current) => (current === id ? null : id));
  };

  // Close on click-outside & Esc
  useEffect(() => {
    if (!openIsland) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      // Ignore clicks inside the docked YouTube IFrame host or portaled Dynamic Island cards
      if (
        target.closest('[data-testid="global-yt-iframe-host"]') ||
        target.closest('[data-testid="pomodoro-dynamic-island-card"]') ||
        target.closest('[data-testid="music-dynamic-island-card"]')
      ) {
        return;
      }
      if (containerRef.current && !containerRef.current.contains(target)) {
        closeAll();
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeAll();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openIsland, closeAll]);

  const isLightMode = themeMode === 'light';

  return (
    <div
      ref={containerRef}
      className={cn(
        'relative inline-flex h-8 items-center gap-0.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 p-0.5 backdrop-blur-2xl transition-colors sm:h-9',
        isLightMode
          ? 'shadow-[inset_0_0.5px_0_rgba(255,255,255,0.95),0_2px_10px_rgba(0,0,0,0.06)]'
          : 'shadow-[inset_0_0.5px_0_rgba(255,255,255,0.14),0_4px_16px_rgba(0,0,0,0.45)]',
      )}
    >
      {/* 1. Compact Pomodoro Live Pill + Click-to-Expand Island Card */}
      <div className="relative">
        <button
          type="button"
          data-testid="tophud-pomodoro-pill"
          aria-expanded={openIsland === 'pomodoro'}
          aria-haspopup="dialog"
          aria-label="Toggle Pomodoro timer panel"
          onClick={() => handleToggleIsland('pomodoro')}
          className={cn(
            'relative inline-flex h-7 items-center gap-1 overflow-hidden rounded-full px-1.5 whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] sm:h-8 sm:gap-1.5 sm:px-3',
            openIsland === 'pomodoro' || isPomoRunning
              ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
          )}
        >
          {motionMode !== 'minimal' && isPomoRunning ? (
            <span
              aria-hidden="true"
              className="locus-timer-rim-sheen pointer-events-none absolute inset-y-0 left-0 w-9 bg-gradient-to-r from-transparent via-white/15 to-transparent"
            />
          ) : null}
          <span className="relative z-10 inline-flex items-center gap-1.5">
            <PomodoroPillLabel />
          </span>
        </button>

        <AnimatePresence>
          {openIsland === 'pomodoro' ? (
            <PomodoroDynamicIslandCard onClose={closeAll} />
          ) : null}
        </AnimatePresence>
      </div>

      <span
        aria-hidden="true"
        className="h-4 w-px shrink-0 bg-[var(--border-subtle)]"
      />

      {/* 2. Top Bar Mini Cassette Capsule inside the unified Apple Dynamic Island */}
      <div className="relative">
        <div
          ref={musicCapsuleRef}
          role="group"
          data-testid="tophud-music-capsule"
          aria-label="Top bar music player"
          className={cn(
            'relative inline-flex h-7 items-center gap-1 overflow-hidden rounded-full px-1 whitespace-nowrap transition-colors duration-200 sm:h-8 sm:gap-1.5',
            openIsland === 'music'
              ? 'bg-[var(--bg-pill-active)] text-[var(--text-primary)]'
              : 'text-[var(--text-primary)] hover:bg-[var(--bg-pill-track)]',
          )}
        >
          {/* Theme-matched Perimeter Playback Progress Ring */}
          <MusicCapsuleProgressRing
            width={capsuleSize.w}
            height={capsuleSize.h}
            strokeColor="var(--accent-primary)"
            trackColor="var(--border-subtle)"
          />

          {/* Click-to-Expand Trigger: 20x20 Rounded Square Album Art + Track Title */}
          <button
            type="button"
            data-testid="tophud-music-pill"
            aria-expanded={openIsland === 'music'}
            aria-haspopup="dialog"
            aria-label={`Toggle music player panel (${activeTrackTitle})`}
            onClick={() => handleToggleIsland('music')}
            className="relative z-10 inline-flex h-[26px] items-center gap-1.5 rounded-full pr-0.5 text-[12px] font-medium text-[var(--text-primary)] transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] sm:gap-2 sm:pr-1"
          >
            {/* Clean 20x20 Rounded-Square Album Art */}
            <span
              data-testid="tophud-music-thumbnail"
              className="relative flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-locus-xs bg-[var(--bg-elevated)]"
            >
              {showThumbImage && thumbnailUrl ? (
                <img
                  src={thumbnailUrl}
                  alt={activeTrackTitle}
                  crossOrigin="anonymous"
                  onError={() => setFailedThumbUrl(thumbnailUrl)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Disc3
                  className="h-3 w-3 text-[var(--accent-primary)] opacity-85"
                  aria-hidden="true"
                />
              )}
            </span>

            {/* Single-line Truncated Track Name */}
            <span
              data-testid="tophud-music-title"
              className="hidden max-w-[120px] truncate text-[12px] font-medium tracking-[-0.01em] text-[var(--text-primary)] sm:inline lg:max-w-[160px]"
              title={activeTrackTitle}
            >
              {activeTrackTitle}
            </span>
          </button>

          {/* Right: Crisp 24x24px Circular Play/Pause Button */}
          <button
            type="button"
            data-testid="tophud-music-play"
            aria-label={isPlaying ? 'Pause music' : 'Play music'}
            title={isPlaying ? 'Pause' : 'Play'}
            onClick={(e) => {
              e.stopPropagation();
              togglePlay();
            }}
            className={cn(
              'relative z-10 inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]',
              isMusicActive
                ? 'locus-accent-btn'
                : 'bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)]',
            )}
          >
            {isPlaying ? (
              <Pause className="h-3 w-3 fill-current" aria-hidden="true" />
            ) : (
              <Play
                className="ml-0.5 h-3 w-3 fill-current"
                aria-hidden="true"
              />
            )}
          </button>
        </div>

        <AnimatePresence>
          {openIsland === 'music' ? (
            <MusicDynamicIslandCard onClose={closeAll} />
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}
