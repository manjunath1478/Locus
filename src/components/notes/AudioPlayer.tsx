import { useEffect, useRef, useState } from 'react';
import {
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatTrackTime } from '@/lib/musicUtils';
import { cn } from '@/lib/utils';

export interface AudioPlayerProps {
  url: string;
  title?: string;
  subtitle?: string;
  className?: string;
}

const SPEED_STEPS = [1, 1.25, 1.5, 2] as const;

/**
 * Optical-glass HTML5 Audio Note Player ported from essential.zip.
 * Mounted inside Library's MediaPreviewPanel for uploaded audio notes.
 */
export function AudioPlayer({
  url,
  title = 'Study Audio Note',
  subtitle = 'Local & Cloud Audio Playback',
  className,
}: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);
    const handleTimeUpdate = () => setCurrentTime(audio.currentTime);
    const handleLoadedMetadata = () => {
      if (Number.isFinite(audio.duration)) {
        setDuration(audio.duration);
      }
    };
    const handleEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };

    audio.addEventListener('play', handlePlay);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('ended', handleEnded);

    return () => {
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('ended', handleEnded);
    };
  }, [url]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
    } else {
      void audio.play().catch(() => undefined);
    }
  };

  const resetProgress = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    setCurrentTime(0);
  };

  const skipForward = () => {
    const audio = audioRef.current;
    if (!audio) return;
    const next = Math.min(duration || Infinity, audio.currentTime + 10);
    audio.currentTime = next;
    setCurrentTime(next);
  };

  const handleSeek = (value: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = value;
    setCurrentTime(value);
  };

  const handleVolumeChange = (nextVol: number) => {
    setVolume(nextVol);
    setIsMuted(nextVol === 0);
    if (audioRef.current) {
      audioRef.current.volume = nextVol;
      audioRef.current.muted = nextVol === 0;
    }
  };

  const toggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (audioRef.current) {
      audioRef.current.muted = nextMuted;
    }
  };

  const cycleSpeed = () => {
    const idx = SPEED_STEPS.indexOf(
      playbackRate as (typeof SPEED_STEPS)[number],
    );
    const nextSpeed = SPEED_STEPS[(idx + 1) % SPEED_STEPS.length];
    setPlaybackRate(nextSpeed);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextSpeed;
    }
  };

  return (
    <div
      data-testid="audio-note-player"
      className={cn(
        'glass-card relative mx-auto flex w-full max-w-lg flex-col gap-4 overflow-hidden rounded-locus-md p-5',
        className,
      )}
    >
      <audio ref={audioRef} src={url} preload="metadata" />

      {/* Header */}
      <div className="flex items-center gap-3">
        <div
          className={cn(
            'flex h-11 w-11 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] transition-colors',
            isPlaying
              ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
              : 'bg-[var(--bg-pill-track)] text-[var(--text-secondary)]',
          )}
        >
          <Volume2 className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="truncate text-sm font-semibold text-[var(--text-primary)]">
            {title}
          </h4>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={cycleSpeed}
          aria-label={`Change playback speed, currently ${playbackRate}x`}
          className="min-h-[34px] rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
        >
          {playbackRate}x
        </button>
      </div>

      {/* Waveform Bars */}
      <div
        aria-hidden="true"
        className="flex h-9 items-center justify-between gap-1 px-1"
      >
        {Array.from({ length: 28 }).map((_, idx) => {
          const pct = duration > 0 ? currentTime / duration : 0;
          const barPct = idx / 28;
          const passed = barPct <= pct;
          const height = isPlaying
            ? Math.round(Math.sin(idx * 0.55 + currentTime * 4.2) * 11 + 17)
            : Math.round(6 + ((idx * 7) % 10));
          return (
            <div
              key={idx}
              className="w-[3px] rounded-full transition-all duration-200"
              style={{
                height: `${height}px`,
                backgroundColor:
                  passed || isPlaying
                    ? 'var(--accent-primary)'
                    : 'var(--border-strong)',
                opacity: passed ? 0.95 : isPlaying ? 0.65 : 0.45,
              }}
            />
          );
        })}
      </div>

      {/* Scrub Timeline */}
      <div className="space-y-1.5">
        <input
          type="range"
          min={0}
          max={duration || 100}
          step={0.1}
          value={currentTime}
          aria-label="Seek audio position"
          onChange={(e) => handleSeek(parseFloat(e.target.value))}
          className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-pill-track)] accent-[var(--accent-primary)]"
        />
        <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
          <span>{formatTrackTime(currentTime)}</span>
          <span>{formatTrackTime(duration)}</span>
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center justify-between pt-1">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={resetProgress}
            aria-label="Restart audio"
            title="Restart"
            className="flex h-9 w-9 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={skipForward}
            aria-label="Skip forward 10 seconds"
            title="Forward 10s"
            className="flex h-9 w-9 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
          >
            <RotateCw className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? 'Pause audio note' : 'Play audio note'}
          className="locus-accent-btn flex h-12 w-12 items-center justify-center rounded-full shadow-lg transition hover:scale-105 active:scale-95"
        >
          {isPlaying ? (
            <Pause className="h-5 w-5 fill-current" aria-hidden="true" />
          ) : (
            <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden="true" />
          )}
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
            className="flex h-9 w-9 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
          >
            {isMuted ? (
              <VolumeX className="h-4 w-4 text-rose-400" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={isMuted ? 0 : volume}
            aria-label="Audio note volume"
            onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
            className="h-1.5 w-16 cursor-pointer appearance-none rounded-full bg-[var(--bg-pill-track)] accent-[var(--accent-primary)]"
          />
        </div>
      </div>
    </div>
  );
}
