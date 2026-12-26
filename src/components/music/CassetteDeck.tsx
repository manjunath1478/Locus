import { useMemo, useState } from 'react';
import {
  CloudRain,
  Disc3,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCw,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AMBIENT_CHANNELS,
  AMBIENT_PRESETS,
  computePlaybackProgressPercent,
  computeTapeLengthBadge,
  computeTapeSpoolRadii,
  countActiveAmbientChannels,
  formatCassetteCounter,
  resolveCassetteShellStyle,
  type CassetteShellFinish,
} from '@/lib/musicUtils';
import { cn } from '@/lib/utils';
import {
  useMusicStore,
  type GlobalMusicTrack,
  type MusicPlaylist,
} from '@/stores/useMusicStore';
import { useThemeStore } from '@/stores/useThemeStore';

export interface CassetteDeckProps {
  viewedPlaylist: MusicPlaylist | null;
  viewedTracks: GlobalMusicTrack[];
  activeTrack: GlobalMusicTrack | null;
  onEjectToRack: () => void;
  onChangeShellFinish?: (finish: CassetteShellFinish) => void;
  ytSlotRef?: (node: HTMLDivElement | null) => void;
  isActiveYouTube?: boolean;
  compact?: boolean;
}

function CornerScrew({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute flex h-2.5 w-2.5 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/80 shadow-inner',
        className,
      )}
    >
      <span className="h-[1px] w-1.5 rotate-45 bg-[var(--text-muted)]/45" />
    </span>
  );
}

function MechanicalReelDisc({
  tapeRadius,
  isPlaying,
  reduceMotion,
  side,
}: {
  tapeRadius: number;
  isPlaying: boolean;
  reduceMotion: boolean;
  side: 'left' | 'right';
}) {
  // Normalize spool tape ring radius from [11.5..25] -> [17..29] in a 64x64 viewBox
  const outerTapeR = 17 + ((tapeRadius - 11.5) / 13.5) * 12;

  return (
    <div
      aria-label={`${side === 'left' ? 'Supply' : 'Take-up'} cassette reel`}
      className="relative flex h-14 w-14 shrink-0 items-center justify-center sm:h-16 sm:w-16"
    >
      <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
        {/* Recessed reel housing */}
        <circle
          cx="32"
          cy="32"
          r="30"
          fill="rgba(0,0,0,0.45)"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="1"
        />
        {/* Area-conserving magnetic tape pack */}
        <circle
          cx="32"
          cy="32"
          r={outerTapeR}
          fill="#171618"
          stroke="rgba(255,255,255,0.07)"
          strokeWidth="0.9"
        />
        <circle
          cx="32"
          cy="32"
          r={Math.max(14.5, outerTapeR - 3)}
          fill="none"
          stroke="rgba(255,255,255,0.05)"
          strokeWidth="0.6"
        />
        {/* Rotating spoked mechanical hub */}
        <g
          style={{ transformOrigin: '32px 32px' }}
          className={cn(
            !reduceMotion && 'locus-reel-spin',
            (!isPlaying || reduceMotion) && 'is-paused',
          )}
        >
          <circle cx="32" cy="32" r="13.5" fill="#E7E4DD" stroke="#27272A" strokeWidth="1.2" />
          <circle cx="32" cy="32" r="5.2" fill="#111114" />
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <rect
              key={deg}
              x="30.6"
              y="20.4"
              width="2.8"
              height="5.6"
              rx="0.8"
              fill={deg === 0 ? 'var(--accent-primary)' : '#27272A'}
              transform={`rotate(${deg} 32 32)`}
            />
          ))}
        </g>
      </svg>
    </div>
  );
}

/**
 * Isolated 1-second leaf for cassette reels, tabular counter, and LED scrubber
 * so 1s audio ticks only re-render the transport indicators—never the whole Music page.
 */
function CassetteElapsedControls({
  activeTrack,
  isPlaying,
  motionMode,
  deckSide,
  isActiveYouTube,
  ytSlotRef,
  compact,
}: {
  activeTrack: GlobalMusicTrack | null;
  isPlaying: boolean;
  motionMode: string;
  deckSide: 'A' | 'B';
  isActiveYouTube: boolean;
  ytSlotRef?: (node: HTMLDivElement | null) => void;
  compact: boolean;
}) {
  const currentTime = useMusicStore((s) => s.currentTime);
  const storeDuration = useMusicStore((s) => s.duration);
  const seekTo = useMusicStore((s) => s.seekTo);
  const [failedThumb, setFailedThumb] = useState<string | null>(null);

  const trackDuration =
    storeDuration > 0
      ? storeDuration
      : activeTrack?.duration_sec && activeTrack.duration_sec > 0
        ? activeTrack.duration_sec
        : 0;

  const isAmbientOrLive = Boolean(activeTrack?.ambient_id);

  const progressPct = computePlaybackProgressPercent(
    currentTime,
    trackDuration,
    isAmbientOrLive,
    isPlaying,
  );

  const { leftRadius, rightRadius } = computeTapeSpoolRadii(progressPct, 11.5, 25);
  const counter = formatCassetteCounter(currentTime, trackDuration, isAmbientOrLive);
  const reduceMotion = motionMode === 'minimal';

  const sliderMax = isAmbientOrLive ? 100 : Math.max(1, Math.floor(trackDuration));
  const sliderVal = isAmbientOrLive
    ? Math.round(progressPct)
    : Math.min(sliderMax, Math.max(0, Math.floor(currentTime)));

  const coverUrl =
    activeTrack?.cover_url ||
    (activeTrack?.youtube_id
      ? `https://i.ytimg.com/vi/${activeTrack.youtube_id}/mqdefault.jpg`
      : null);
  const showCover = Boolean(coverUrl && failedThumb !== coverUrl);

  return (
    <div className="space-y-3.5">
      {/* Middle Mechanical Stage: [ (O)  [ ACTUAL VIDEO / MUSIC PLAY ]  (O) ] */}
      <div
        data-testid="cassette-tape-window"
        className={cn(
          'relative rounded-locus-md border border-[var(--border-subtle)] bg-[#101114] px-3 py-3.5 shadow-[inset_0_2px_14px_rgba(0,0,0,0.65)]',
          deckSide === 'B' && 'hidden',
        )}
      >
        {/* Subtle top calibration ticks */}
        <div
          aria-hidden="true"
          className="pointer-events-none mb-2 flex items-center justify-between px-2 font-mono text-[9px] tracking-widest text-white/35 uppercase"
        >
          <span>100 · SUPPLY</span>
          <span className="text-white/55">{isPlaying ? 'TAPE RUNNING' : 'DECK STANDBY'}</span>
          <span>TAKE-UP · 0</span>
        </div>

        <div className="flex items-center justify-between gap-3 sm:gap-5">
          {/* Left Spinning Reel (O) */}
          <div className={cn(isActiveYouTube ? 'hidden md:flex' : 'hidden xs:flex sm:flex')}>
            <MechanicalReelDisc
              tapeRadius={leftRadius}
              isPlaying={isPlaying}
              reduceMotion={reduceMotion}
              side="left"
            />
          </div>

          {/* Recessed Center Window: Live YouTube Video OR Album Art + Theme Waveform */}
          <div className="relative mx-auto flex min-h-[200px] min-w-[220px] flex-1 flex-col items-center justify-center overflow-hidden rounded-locus-sm border border-white/12 bg-[#07080A] shadow-[inset_0_2px_12px_rgba(0,0,0,0.85)]">
            {/* Compliant >=200x200px YouTube IFrame slot mounted INSIDE the cassette window */}
            <div
              id="music-studio-yt-slot"
              ref={ytSlotRef}
              data-testid="music-studio-yt-slot"
              className={cn(
                'relative aspect-video min-h-[200px] min-w-[220px] w-full max-w-[440px] overflow-hidden rounded-locus-sm',
                isActiveYouTube ? 'block' : 'hidden',
              )}
            />

            {/* Artwork + Track Metadata + Subtle Theme Waveform for Local / Offline Soundscapes */}
            {!isActiveYouTube ? (
              <div className="relative flex min-h-[200px] w-full flex-col items-center justify-center gap-3 px-4 py-4 text-center">
                {showCover && coverUrl ? (
                  <img
                    src={coverUrl}
                    alt={activeTrack?.title ?? 'Track artwork'}
                    onError={() => setFailedThumb(coverUrl)}
                    className="h-24 w-24 rounded-locus-sm border border-white/15 object-cover shadow-lg"
                  />
                ) : (
                  <div className="flex h-20 w-20 items-center justify-center rounded-locus-md border border-white/12 bg-white/[0.04] text-[var(--accent-primary)] shadow-inner">
                    {activeTrack?.ambient_id ? (
                      <Sparkles className="h-8 w-8" aria-hidden="true" />
                    ) : (
                      <Disc3
                        className={cn(
                          'h-8 w-8',
                          isPlaying && !reduceMotion && 'animate-spin [animation-duration:8s]',
                        )}
                        aria-hidden="true"
                      />
                    )}
                  </div>
                )}

                <div className="min-w-0 max-w-full">
                  <p className="truncate font-display text-sm font-semibold text-white">
                    {activeTrack?.title ?? 'Select a Track'}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-white/55">
                    {activeTrack?.artist ?? 'Offline Focus Studio'}
                  </p>
                </div>

                {/* Calm Theme-Matched Waveform Visualizer */}
                <div aria-hidden="true" className="flex h-5 items-end justify-center gap-1">
                  {[0.45, 0.85, 0.6, 1, 0.72, 0.9, 0.5, 0.78, 0.42].map((scale, idx) => (
                    <span
                      key={idx}
                      className={cn(
                        'w-[3px] rounded-full bg-[var(--accent-primary)] transition-all duration-300',
                        isPlaying && !reduceMotion && 'locus-eq-bar',
                      )}
                      style={{
                        height: isPlaying ? `${Math.round(scale * 18)}px` : '4px',
                        opacity: isPlaying ? 0.85 : 0.3,
                        animationDelay: `${idx * 95}ms`,
                      }}
                    />
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          {/* Right Spinning Reel (O) */}
          <div className={cn(isActiveYouTube ? 'hidden md:flex' : 'hidden xs:flex sm:flex')}>
            <MechanicalReelDisc
              tapeRadius={rightRadius}
              isPlaying={isPlaying}
              reduceMotion={reduceMotion}
              side="right"
            />
          </div>
        </div>

        {/* Compact mobile twin reel indicator row when viewport is very narrow */}
        {compact ? null : (
          <div className="mt-2.5 flex items-center justify-between px-2 font-mono text-[11px] tabular-nums text-white/75">
            <span
              data-testid="cassette-counter-elapsed"
              className="rounded bg-black/70 px-2 py-0.5 text-[var(--accent-primary)] shadow-inner"
            >
              {counter.elapsed}
            </span>
            <span className="truncate px-2 text-[10px] text-white/45">
              {activeTrack?.source_type === 'youtube'
                ? activeTrack.is_youtube_music
                  ? 'YOUTUBE MUSIC'
                  : 'YOUTUBE LIVE'
                : activeTrack?.ambient_id
                  ? 'OFFLINE SOUNDSCAPE'
                  : 'LOCAL TAPE'}
            </span>
            <span
              data-testid="cassette-counter-total"
              className="rounded bg-black/70 px-2 py-0.5 text-white/70 shadow-inner"
            >
              {counter.total}
            </span>
          </div>
        )}
      </div>

      {/* Slim Interactive Scrubber */}
      <div className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/75 px-3.5 py-2">
        <div className="mb-1.5 flex items-center justify-between gap-2 font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
          <span>{counter.elapsed}</span>
          <span className="truncate text-[10px] uppercase tracking-wider">
            {isAmbientOrLive ? 'Continuous Stream' : `${Math.round(progressPct)}%`}
          </span>
          <span>{counter.total}</span>
        </div>
        <input
          type="range"
          min={0}
          max={sliderMax}
          step={1}
          disabled={isAmbientOrLive}
          value={sliderVal}
          aria-label="Tape position scrubber"
          data-testid="cassette-scrubber"
          onChange={(e) => seekTo(Number(e.target.value))}
          style={{
            background: `linear-gradient(to right, var(--accent-primary) ${progressPct}%, var(--bg-pill-track) ${progressPct}%)`,
          }}
          className="h-1.5 w-full cursor-pointer appearance-none rounded-full accent-[var(--accent-primary)] disabled:cursor-default disabled:opacity-65"
        />
      </div>
    </div>
  );
}

export function CassetteDeck({
  viewedPlaylist,
  viewedTracks,
  activeTrack,
  onEjectToRack,
  ytSlotRef,
  isActiveYouTube = false,
  compact = false,
}: CassetteDeckProps) {
  const [deckSide, setDeckSide] = useState<'A' | 'B'>('A');

  const isPlaying = useMusicStore((s) => s.isPlaying);
  const bag = useMusicStore((s) => s.bag),
    history = useMusicStore((s) => s.history),
    catalog = useMusicStore((s) => s.tracksById);
  const isShuffle = useMusicStore((s) => s.isShuffle);
  const repeatMode = useMusicStore((s) => s.repeatMode);
  const volume = useMusicStore((s) => s.volume);
  const isMuted = useMusicStore((s) => s.isMuted);
  const ambientVolumes = useMusicStore((s) => s.ambientVolumes);
  const ambientMasterVolume = useMusicStore((s) => s.ambientMasterVolume);
  const isAmbientPaused = useMusicStore((s) => s.isAmbientPaused);

  const togglePlay = useMusicStore((s) => s.togglePlay);
  const nextTrack = useMusicStore((s) => s.nextTrack);
  const prevTrack = useMusicStore((s) => s.prevTrack);
  const toggleShuffle = useMusicStore((s) => s.toggleShuffle);
  const cycleRepeatMode = useMusicStore((s) => s.cycleRepeatMode);
  const setVolume = useMusicStore((s) => s.setVolume);
  const toggleMute = useMusicStore((s) => s.toggleMute);
  const setAmbientChannel = useMusicStore((s) => s.setAmbientChannel);
  const setAmbientMaster = useMusicStore((s) => s.setAmbientMaster);
  const applyAmbientPreset = useMusicStore((s) => s.applyAmbientPreset);
  const toggleAmbientPause = useMusicStore((s) => s.toggleAmbientPause);
  const silenceAmbient = useMusicStore((s) => s.silenceAmbient);

  const motionMode = useThemeStore((s) => s.motionMode);

  const shellFinish: CassetteShellFinish = viewedPlaylist?.shellFinish ?? 'smoked';
  const shellStyle = resolveCassetteShellStyle(shellFinish);

  const totalSec = useMemo(
    () => viewedTracks.reduce((sum, t) => sum + (t.duration_sec ?? 0), 0),
    [viewedTracks],
  );
  const tapeBadge = computeTapeLengthBadge(viewedTracks.length, totalSec);
  const activeAmbientCount = countActiveAmbientChannels(ambientVolumes);

  return (
    <div
      data-testid="cassette-deck"
      data-deck-side={deckSide}
      data-shell-finish={shellFinish}
      className={cn(
        'glass-card relative overflow-hidden rounded-locus-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-glass)] transition-colors duration-200',
        compact ? 'p-4' : 'p-5 sm:p-6',
      )}
    >
      {/* Subtle Theme Accent Hairline Along Top Rim */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[var(--accent-primary)]/70"
      />

      {/* 4 Corner Phillips Screws */}
      <CornerScrew className="top-3 left-3" />
      <CornerScrew className="top-3 right-3" />
      <CornerScrew className="bottom-3 left-3" />
      <CornerScrew className="right-3 bottom-3" />

      {/* 1. Top Label Strip: Mixtape Title, Side A/B Flip, C-60/C-90 Badge */}
      <div className="mb-4 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/85 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-5 items-center rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 font-mono text-[10px] font-bold tracking-wider text-[var(--accent-primary)] uppercase">
                SIDE {deckSide}
              </span>
              <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-secondary)]">
                {tapeBadge}
              </span>
              <span className="truncate font-mono text-[10px] tracking-widest text-[var(--text-muted)] uppercase">
                {viewedPlaylist ? viewedPlaylist.name : 'ALL UNIFIED TRACKS'} ·{' '}
                {shellStyle.label}
              </span>
            </div>

            <h2
              data-testid="cassette-active-title"
              className="mt-1.5 truncate font-display text-base font-semibold tracking-tight text-[var(--text-primary)] sm:text-lg"
              title={activeTrack?.title ?? 'Select a Track'}
            >
              {activeTrack?.title ?? 'Select a Track'}
            </h2>
            <p className="truncate text-xs text-[var(--text-muted)]">
              {activeTrack?.artist ?? 'Offline Focus Studio'}
            </p>
          </div>

          {/* Side A / Side B Flip Button */}
          <button
            type="button"
            data-testid="cassette-flip-side-btn"
            onClick={() => setDeckSide((s) => (s === 'A' ? 'B' : 'A'))}
            aria-pressed={deckSide === 'B'}
            className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--bg-surface)] px-3 py-1 text-[11px] font-semibold text-[var(--text-primary)] shadow-sm transition hover:border-[var(--accent-primary)] active:scale-[0.98]"
          >
            <RotateCw
              className={cn(
                'h-3 w-3 text-[var(--accent-primary)] transition-transform duration-300',
                deckSide === 'B' && 'rotate-180',
              )}
              aria-hidden="true"
            />
            <span>
              {deckSide === 'A'
                ? `Side B · Ambient${activeAmbientCount > 0 ? ` (${activeAmbientCount})` : ''}`
                : 'Side A · Music'}
            </span>
          </button>
        </div>
      </div>

      {/* 2. Middle Mechanical Stage (Always kept mounted for YouTube IFrame continuity; hidden when Side B mixer is visible) */}
      <CassetteElapsedControls
        activeTrack={activeTrack}
        isPlaying={isPlaying}
        motionMode={motionMode}
        deckSide={deckSide}
        isActiveYouTube={isActiveYouTube}
        ytSlotRef={ytSlotRef}
        compact={compact}
      />

      {/* Side B Ambient Soundscape Mixer Panel */}
      <AnimatePresence initial={false}>
        {deckSide === 'B' ? (
          <motion.div
            key="cassette-side-b"
            data-testid="cassette-side-b-mixer"
            initial={motionMode === 'minimal' ? { opacity: 1 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={motionMode === 'minimal' ? { opacity: 1 } : { opacity: 0, y: -6 }}
            transition={{ duration: motionMode === 'minimal' ? 0 : 0.18 }}
            className="mt-3.5 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/90 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-5 items-center rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 font-mono text-[10px] font-bold tracking-wider text-[var(--accent-primary)] uppercase">
                  SIDE B
                </span>
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  Ambient Soundscape Mixer
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleAmbientPause}
                  className="inline-flex h-7 items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-border)]"
                >
                  <CloudRain
                    className="h-3 w-3 text-[var(--accent-primary)]"
                    aria-hidden="true"
                  />
                  <span>
                    {activeAmbientCount === 0
                      ? 'Quick Rain'
                      : isAmbientPaused
                        ? 'Resume'
                        : 'Pause'}
                  </span>
                </button>
                {activeAmbientCount > 0 ? (
                  <button
                    type="button"
                    onClick={silenceAmbient}
                    className="inline-flex h-7 items-center rounded-locus-sm border border-[var(--border-subtle)] px-2 text-[11px] text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
                  >
                    Silence
                  </button>
                ) : null}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {AMBIENT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyAmbientPreset(preset.mix)}
                  className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
                >
                  {preset.name}
                </button>
              ))}
            </div>

            <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {AMBIENT_CHANNELS.map((ch) => {
                const val = ambientVolumes[ch.id] ?? 0;
                const pct = Math.round(val * 100);
                return (
                  <div
                    key={ch.id}
                    className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-3 py-2"
                  >
                    <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-medium text-[var(--text-primary)]">{ch.label}</span>
                      <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                        {pct}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={val}
                      aria-label={`${ch.label} volume`}
                      onChange={(e) => setAmbientChannel(ch.id, parseFloat(e.target.value))}
                      className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-pill-track)] accent-[var(--accent-primary)]"
                    />
                  </div>
                );
              })}

              <div className="rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)]/50 px-3 py-2">
                <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-[var(--text-primary)]">
                    Master Ambient
                  </span>
                  <span className="font-mono text-[10px] tabular-nums text-[var(--text-secondary)]">
                    {Math.round(ambientMasterVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={ambientMasterVolume}
                  aria-label="Ambient master volume"
                  onChange={(e) => setAmbientMaster(parseFloat(e.target.value))}
                  className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-pill-track)] accent-[var(--accent-primary)]"
                />
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* 3. Integrated Bottom Cassette Trapezoidal Lip ("Controls") */}
      <div className="mt-4 rounded-t-locus-md rounded-b-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 shadow-inner">
        <details className="mb-2 text-xs capitalize">
          <summary className="cursor-pointer">
            Shuffle {isShuffle ? 'On' : 'Off'} · Repeat {repeatMode} · Queue / History
          </summary>
          <p>
            Queue ·{' '}
            {(isShuffle && bag.length ? bag : useMusicStore.getState().getActiveQueueIds())
              .map((id) => catalog[id]?.title)
              .join(' → ') || 'Empty'}
          </p>
          <p>History · {history.map((id) => catalog[id]?.title).join(' · ') || 'Empty'}</p>
        </details>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Shuffle + Repeat */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-testid="cassette-shuffle-btn"
              onClick={toggleShuffle}
              aria-label="Toggle shuffle"
              aria-pressed={isShuffle}
              className={cn(
                'flex h-8 w-8 items-center justify-center rounded-locus-sm border transition active:scale-95',
                isShuffle
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
              )}
            >
              <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-testid="cassette-repeat-btn"
              onClick={cycleRepeatMode}
              aria-label={`Repeat mode: ${repeatMode}`}
              title={`Repeat: ${repeatMode}`}
              className={cn(
                'flex h-8 w-8 items-center justify-center rounded-locus-sm border transition active:scale-95',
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

          {/* Center: Tactile Prev / Play-Pause / Next / Eject */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="cassette-prev-btn"
              onClick={prevTrack}
              aria-label="Previous track"
              className="flex h-9 w-9 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-primary)] shadow-sm transition hover:border-[var(--border-strong)] active:translate-y-px"
            >
              <SkipBack className="h-4 w-4 fill-current" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-testid="cassette-play-btn"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause tape' : 'Play tape'}
              className="locus-accent-btn flex h-10 min-w-[88px] items-center justify-center gap-1.5 rounded-locus-sm px-4 text-xs font-semibold shadow-sm transition active:translate-y-px"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden="true" />
                  <span>Play</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="cassette-next-btn"
              onClick={nextTrack}
              aria-label="Next track"
              className="flex h-9 w-9 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-primary)] shadow-sm transition hover:border-[var(--border-strong)] active:translate-y-px"
            >
              <SkipForward className="h-4 w-4 fill-current" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-testid="cassette-eject-btn"
              onClick={onEjectToRack}
              aria-label="Eject tape and view tape rack"
              title="Eject to Tape Rack"
              className="flex h-9 w-9 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] shadow-sm transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] active:translate-y-px"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-3.5 w-3.5"
                aria-hidden="true"
              >
                <path d="M5 15h14L12 6 5 15Z" fill="currentColor" fillOpacity="0.2" />
                <path d="M5 19h14" />
              </svg>
            </button>
          </div>

          {/* Right: Volume Slider */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-8 w-8 items-center justify-center rounded-locus-sm text-[var(--text-secondary)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="h-4 w-4 text-rose-500" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={isMuted ? 0 : volume}
              aria-label="Master deck volume"
              onChange={(e) => setVolume(parseFloat(e.target.value))}
              className="h-1.5 w-20 cursor-pointer appearance-none rounded-full bg-[var(--bg-pill-track)] accent-[var(--accent-primary)] sm:w-24"
            />
          </div>
        </div>
      </div>

      {/* Subtle Active Source Strip */}
      {activeTrack ? (
        <div className="mt-2.5 flex items-center justify-between px-1 text-[11px] text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            {activeTrack.ambient_id ? (
              <Sparkles className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
            ) : (
              <Disc3 className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
            )}
            <span>
              {activeTrack.ambient_id
                ? 'Offline Web Audio Soundscape'
                : activeTrack.source_type === 'youtube'
                  ? activeTrack.is_youtube_music
                    ? 'YouTube Music Stream'
                    : 'YouTube Stream'
                  : 'Local Offline Audio'}
            </span>
          </span>
          {activeAmbientCount > 0 ? (
            <span className="font-mono text-[10px]">
              Side B: {activeAmbientCount} ambient{' '}
              {activeAmbientCount === 1 ? 'layer' : 'layers'}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
