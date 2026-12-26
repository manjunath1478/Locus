import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Disc3,
  Download,
  FileJson,
  ListMusic,
  Music2,
  Pause,
  Pencil,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import {
  formatTotalDuration,
  formatTrackTime,
} from '@/lib/musicUtils';
import { cn } from '@/lib/utils';
import {
  useMusicStore,
  type GlobalMusicTrack,
  type MusicPlaylist,
} from '@/stores/useMusicStore';

/**
 * Atomic scrub bar leaf — isolates 1s progress ticks so parent playlist rows never re-render.
 */
function StudioScrubBar({ isSoundscape }: { isSoundscape: boolean }) {
  const currentTime = useMusicStore((s) => s.currentTime);
  const duration = useMusicStore((s) => s.duration);
  const seekTo = useMusicStore((s) => s.seekTo);

  if (isSoundscape) {
    return (
      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
        <span>Ambient soundscape</span>
        <span className="font-mono text-[var(--accent-primary)]">
          Offline · Infinite
        </span>
      </div>
    );
  }

  const pct =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <div className="space-y-1">
      <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-pill-track)]">
        <div
          className="h-full rounded-full transition-[width] duration-300"
          style={{ width: `${pct}%`, background: 'var(--accent-primary)' }}
        />
        <input
          type="range"
          min={0}
          max={duration > 0 ? duration : 100}
          step={0.5}
          value={currentTime}
          aria-label="Seek active track"
          onChange={(e) => seekTo(parseFloat(e.target.value))}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </div>
      <div className="flex items-center justify-between font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
        <span>{formatTrackTime(currentTime)}</span>
        <span>{duration > 0 ? formatTrackTime(duration) : 'LIVE'}</span>
      </div>
    </div>
  );
}

function PlaylistCoverArt({
  tracks,
  title,
}: {
  tracks: GlobalMusicTrack[];
  title: string;
}) {
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});
  const markFailed = (src: string) =>
    setFailedUrls((prev) => (prev[src] ? prev : { ...prev, [src]: true }));

  const covers = tracks
    .map((t) => t.cover_url)
    .filter((url): url is string => Boolean(url && !failedUrls[url]))
    .slice(0, 4);

  if (covers.length >= 4) {
    return (
      <div
        aria-label={`${title} artwork collage`}
        className="grid h-28 w-28 shrink-0 grid-cols-2 grid-rows-2 overflow-hidden rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-lg sm:h-32 sm:w-32"
      >
        {covers.map((src, i) => (
          <img
            key={`${src}-${i}`}
            src={src}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => markFailed(src)}
            onLoad={(e) => {
              if (e.currentTarget.naturalWidth <= 120) {
                markFailed(src);
              }
            }}
            className="h-full w-full object-cover"
          />
        ))}
      </div>
    );
  }

  if (covers.length >= 1) {
    return (
      <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-lg sm:h-32 sm:w-32">
        <img
          src={covers[0]}
          alt={`${title} cover`}
          referrerPolicy="no-referrer"
          onError={() => markFailed(covers[0])}
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth <= 120) {
              markFailed(covers[0]);
            }
          }}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className="relative flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] sm:h-32 sm:w-32"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-3 rounded-full border border-[var(--accent-border)] opacity-55"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-6 rounded-full border border-[var(--border-subtle)] opacity-70"
      />
      <Disc3
        className="relative z-10 h-11 w-11 text-[var(--accent-primary)] drop-shadow-sm"
        aria-hidden="true"
      />
    </div>
  );
}

export interface PlaylistHeroCardProps {
  viewedPlaylist: MusicPlaylist | null;
  viewedTracks: GlobalMusicTrack[];
  activeTrack: GlobalMusicTrack | null;
  isActiveYouTube: boolean;
  isViewingPlayingPlaylist: boolean;
  ambientOpen: boolean;
  activeAmbientCount: number;
  studioYtSlotRef: (node: HTMLDivElement | null) => void;
  onToggleAmbient: () => void;
  onPlayAll: () => void;
  onShufflePlay: () => void;
  onRenamePlaylist: (playlistId: string, nextName: string) => Promise<void>;
  onExportJson: (playlistId: string) => void;
  onExportM3u: (playlistId: string) => void;
}

export function PlaylistHeroCard({
  viewedPlaylist,
  viewedTracks,
  activeTrack,
  isActiveYouTube,
  isViewingPlayingPlaylist,
  ambientOpen,
  activeAmbientCount,
  studioYtSlotRef,
  onToggleAmbient,
  onPlayAll,
  onShufflePlay,
  onRenamePlaylist,
  onExportJson,
  onExportM3u,
}: PlaylistHeroCardProps) {
  const isPlaying = useMusicStore((s) => s.isPlaying);
  const volume = useMusicStore((s) => s.volume);
  const isMuted = useMusicStore((s) => s.isMuted);
  const isShuffle = useMusicStore((s) => s.isShuffle);
  const repeatMode = useMusicStore((s) => s.repeatMode);

  const togglePlay = useMusicStore((s) => s.togglePlay);
  const nextTrack = useMusicStore((s) => s.nextTrack);
  const prevTrack = useMusicStore((s) => s.prevTrack);
  const setVolume = useMusicStore((s) => s.setVolume);
  const toggleMute = useMusicStore((s) => s.toggleMute);
  const toggleShuffle = useMusicStore((s) => s.toggleShuffle);
  const cycleRepeatMode = useMusicStore((s) => s.cycleRepeatMode);

  const [isRenaming, setIsRenaming] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setIsRenaming(false);
    setExportOpen(false);
  }, [viewedPlaylist?.id]);

  useEffect(() => {
    if (!exportOpen) return;
    const onPointerDown = (ev: PointerEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(ev.target as Node)
      ) {
        setExportOpen(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setExportOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [exportOpen]);

  const totalDurationSec = viewedTracks.reduce(
    (sum, t) => sum + (t.duration_sec && t.duration_sec > 0 ? t.duration_sec : 0),
    0,
  );

  const headingTitle = viewedPlaylist
    ? viewedPlaylist.name
    : 'All Unified Tracks';
  const headingDesc = viewedPlaylist
    ? viewedPlaylist.description || 'Custom LOCUS focus playlist'
    : 'Your complete cross-workspace queue of YouTube, YouTube Music, local audio, and offline soundscapes.';

  const handleCommitRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewedPlaylist) return;
    const trimmed = draftName.trim();
    if (trimmed) {
      await onRenamePlaylist(viewedPlaylist.id, trimmed);
    }
    setIsRenaming(false);
  };

  return (
    <GlassCard className="relative overflow-hidden border border-[var(--border-subtle)] p-5 sm:p-6">

      {/* Top Row: Playlist Cover + Title + Primary Playback Actions */}
      <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-end">
        <PlaylistCoverArt tracks={viewedTracks} title={headingTitle} />

        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-muted)]">
            <span>{viewedPlaylist ? 'Playlist' : 'Library'}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {viewedTracks.length} {viewedTracks.length === 1 ? 'track' : 'tracks'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {formatTotalDuration(totalDurationSec)}
            </span>
            {isViewingPlayingPlaylist && isPlaying ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-[var(--accent-primary)]">
                  Playing now
                </span>
              </>
            ) : null}
          </div>

          {isRenaming && viewedPlaylist ? (
            <form
              onSubmit={(e) => void handleCommitRename(e)}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                aria-label="Rename playlist"
                autoFocus
                className="h-10 min-w-0 flex-1 rounded-locus-sm border border-[var(--accent-border)] bg-[var(--bg-input)] px-3 font-display text-lg font-semibold text-[var(--text-primary)] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Save playlist name"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)] transition hover:brightness-110"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Cancel rename"
                onClick={() => setIsRenaming(false)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          ) : (
            <div className="flex items-center gap-2">
              <h2
                data-testid="active-library-heading"
                className="truncate font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl"
              >
                {headingTitle}
              </h2>
              {viewedPlaylist ? (
                <button
                  type="button"
                  data-testid="hero-rename-playlist-btn"
                  aria-label={`Rename ${viewedPlaylist.name}`}
                  title="Rename playlist"
                  onClick={() => {
                    setDraftName(viewedPlaylist.name);
                    setIsRenaming(true);
                  }}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          )}

          <p className="line-clamp-2 max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
            {headingDesc}
          </p>

          {/* Primary Actions Row */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              data-testid="playlist-play-all-btn"
              disabled={viewedTracks.length === 0}
              onClick={onPlayAll}
              className="locus-accent-btn inline-flex min-h-[40px] items-center gap-2 rounded-locus-sm px-4 py-2 text-xs font-semibold whitespace-nowrap shadow-md transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>Play All</span>
            </button>

            <button
              type="button"
              data-testid="playlist-shuffle-play-btn"
              disabled={viewedTracks.length === 0}
              onClick={onShufflePlay}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-pill-active)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Shuffle Play</span>
            </button>

            {viewedPlaylist ? (
              <div ref={exportMenuRef} className="relative">
                <button
                  type="button"
                  data-testid="playlist-export-menu-btn"
                  aria-expanded={exportOpen}
                  aria-haspopup="menu"
                  onClick={() => setExportOpen((prev) => !prev)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Export</span>
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                {exportOpen ? (
                  <div
                    role="menu"
                    className="absolute top-[calc(100%+6px)] left-0 z-40 w-44 rounded-locus-md border border-[var(--border-strong)] bg-[color-mix(in_srgb,var(--bg-canvas)_95%,transparent)] p-1.5 shadow-2xl backdrop-blur-2xl"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      data-testid={`export-json-${viewedPlaylist.id}`}
                      onClick={() => {
                        onExportJson(viewedPlaylist.id);
                        setExportOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-locus-sm px-3 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-pill-track)]"
                    >
                      <FileJson className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                      <span>Backup (.json)</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      data-testid={`export-m3u-${viewedPlaylist.id}`}
                      onClick={() => {
                        onExportM3u(viewedPlaylist.id);
                        setExportOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-locus-sm px-3 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-pill-track)]"
                    >
                      <ListMusic className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                      <span>Media Playlist (.m3u)</span>
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}

            <button
              type="button"
              data-testid="toggle-ambient-mixer-btn"
              aria-expanded={ambientOpen}
              onClick={onToggleAmbient}
              className={cn(
                'inline-flex min-h-[40px] items-center gap-1.5 rounded-locus-sm border px-3 py-2 text-xs font-medium whitespace-nowrap transition',
                ambientOpen || activeAmbientCount > 0
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
              )}
            >
              <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Soundscapes
                {activeAmbientCount > 0 ? ` (${activeAmbientCount})` : ''}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Synchronized Active Deck Strip (100% Synced with Top HUD Dynamic Island) */}
      <div className="relative z-10 mt-5 border-t border-[var(--border-subtle)] pt-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-center">
          {/* Compliant >=200x200px YouTube Preview Slot when active track is YouTube */}
          {isActiveYouTube ? (
            <div
              ref={studioYtSlotRef}
              data-testid="studio-yt-preview-slot"
              className="relative flex h-[200px] w-[200px] shrink-0 items-center justify-center overflow-hidden rounded-locus-md border border-[var(--border-subtle)] bg-black/80 shadow-md"
            >
              {activeTrack?.cover_url ? (
                <img
                  src={activeTrack.cover_url}
                  alt={activeTrack.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover opacity-85"
                />
              ) : (
                <Music2
                  className="h-9 w-9 text-[var(--accent-primary)]"
                  aria-hidden="true"
                />
              )}
            </div>
          ) : null}

          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="flex min-w-0 items-center gap-3">
                {!isActiveYouTube ? (
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)]"
                    style={{
                      backgroundColor: activeTrack?.accent_color
                        ? `${activeTrack.accent_color}22`
                        : 'var(--accent-soft)',
                      color: activeTrack?.accent_color ?? 'var(--accent-primary)',
                    }}
                  >
                    {activeTrack?.ambient_id ? (
                      <Sparkles className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <Disc3 className="h-5 w-5" aria-hidden="true" />
                    )}
                  </div>
                ) : null}

                <div className="min-w-0">
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Now Playing
                  </p>
                  <p
                    data-testid="studio-now-playing-title"
                    className="truncate text-sm font-semibold text-[var(--text-primary)]"
                  >
                    {activeTrack?.title ?? 'Select any track to begin'}
                  </p>
                  <p className="truncate text-xs text-[var(--text-muted)]">
                    {activeTrack?.artist ?? 'Ready to play'}
                  </p>
                </div>
              </div>

              {/* Transport Controls */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleShuffle}
                  aria-label="Toggle shuffle"
                  aria-pressed={isShuffle}
                  className={cn(
                    'flex h-9 w-9 items-center justify-center rounded-locus-sm border transition',
                    isShuffle
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={prevTrack}
                  aria-label="Previous track"
                  className="flex h-9 w-9 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                >
                  <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  data-testid="studio-play-toggle"
                  onClick={togglePlay}
                  aria-label={isPlaying ? 'Pause active track' : 'Play active track'}
                  className="locus-accent-btn flex h-10 w-10 items-center justify-center rounded-locus-sm shadow-md transition hover:scale-105 active:scale-95"
                >
                  {isPlaying ? (
                    <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                  ) : (
                    <Play
                      className="ml-0.5 h-4 w-4 fill-current"
                      aria-hidden="true"
                    />
                  )}
                </button>
                <button
                  type="button"
                  onClick={nextTrack}
                  aria-label="Next track"
                  className="flex h-9 w-9 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                >
                  <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  data-testid="studio-repeat-btn"
                  onClick={cycleRepeatMode}
                  aria-label={`Repeat mode: ${repeatMode}`}
                  title={`Repeat: ${repeatMode}`}
                  className={cn(
                    'flex h-9 items-center justify-center gap-1 rounded-locus-sm border px-2 text-[11px] font-medium transition',
                    repeatMode !== 'off'
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {repeatMode === 'one' ? (
                    <Repeat1 className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span className="capitalize">{repeatMode}</span>
                </button>
              </div>
            </div>

            {/* Scrub Bar + Volume Row */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <StudioScrubBar isSoundscape={Boolean(activeTrack?.ambient_id)} />
              </div>

              <div className="flex shrink-0 items-center gap-2 sm:w-44">
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm text-[var(--text-secondary)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="h-4 w-4 text-rose-600 [[data-mode=extra-dark]_&]:text-rose-400" aria-hidden="true" />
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
                  aria-label="Track master volume"
                  onChange={(e) => setVolume(parseFloat(e.target.value))}
                  className="h-1.5 min-w-0 flex-1 cursor-pointer appearance-none rounded-full bg-[var(--bg-pill-track)] accent-[var(--accent-primary)]"
                />
                <span className="w-9 shrink-0 text-right font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                  {Math.round((isMuted ? 0 : volume) * 100)}%
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </GlassCard>
  );
}
