import { Disc3, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useMusicStore } from '@/stores/useMusicStore';
import { useId } from 'react';
export function StudyCassette() {
  const id = useId();
  const {
    isPlaying,
    activeTrackId,
    tracksById,
    togglePlay,
    prevTrack,
    nextTrack,
    currentTime,
    duration,
    ambientVolumes,
    isAmbientPaused,
    applyAmbientPreset,
    silenceAmbient,
  } = useMusicStore();
  const track = activeTrackId ? tracksById[activeTrackId] : null;
  const length = duration || track?.duration_sec || 0;
  const silent = isAmbientPaused || Object.values(ambientVolumes).every((v) => !v);
  return (
    <section className="study-ui study-face cassette-face">
      <div className="study-head flex-wrap">
        <div className="tape-shell relative flex h-16 w-28 shrink-0 items-center justify-evenly overflow-hidden rounded-locus-sm border border-[var(--border-strong)] bg-gradient-to-br from-[var(--accent-soft)] via-[var(--bg-elevated)] to-[var(--accent-primary)]">
          {track?.cover_url && (
            <img
              key={track.cover_url}
              className="absolute inset-0 size-full object-cover"
              src={track.cover_url}
              alt=""
              onError={(e) => (e.currentTarget.hidden = true)}
            />
          )}
          <span className="tape-window" aria-hidden />
          {[0, 1].map((i) => (
            <Disc3
              key={i}
              aria-hidden
              className={
                'relative size-8 rounded-full bg-[var(--bg-canvas)] p-1 ' +
                (isPlaying ? 'motion-safe:animate-spin [animation-duration:3s]' : '')
              }
            />
          ))}
        </div>
        <div className="min-w-24 flex-1">
          <small className="tracking-widest uppercase">
            {isPlaying ? 'Playing' : 'Paused'}
          </small>
          <h3>{track?.title || 'Study cassette'}</h3>
          <small>{track?.artist || track?.playlist_tag || 'Choose a track or ambience'}</small>
        </div>
        <div className="flex gap-1">
          <button aria-label="Previous track" onClick={prevTrack}>
            <SkipBack size={16} />
          </button>
          <button aria-label={isPlaying ? 'Pause music' : 'Play music'} onClick={togglePlay}>
            {isPlaying ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <button aria-label="Next track" onClick={nextTrack}>
            <SkipForward size={16} />
          </button>
        </div>
      </div>
      {length > 0 && (
        <svg
          role="progressbar"
          aria-label="Track progress"
          aria-valuenow={Math.min(100, Math.round((currentTime / length) * 100))}
          viewBox="0 0 300 16"
          preserveAspectRatio="none"
          className="w-full h-4"
        >
          <defs>
            <path id={id} d={'M0 8 ' + 'q 5 -10 10 0 t 10 0 '.repeat(15)} pathLength="100" />
          </defs>
          <use href={'#' + id} stroke="var(--border-strong)" fill="none" />
          <use
            href={'#' + id}
            fill="none"
            strokeWidth={2}
            stroke="var(--accent-primary)"
            className="transition-[stroke-dasharray] duration-500"
            style={{ strokeDasharray: Math.min(100, (currentTime / length) * 100) + ' 100' }}
          />
        </svg>
      )}
      <div className="space-y-1">
        <small>Ambience</small>
        <div className="flex flex-wrap gap-1.5 text-xs">
          {(['rain', 'brown', 'cafe', 'silent'] as const).map((key, i) => {
            const active =
              key === 'silent'
                ? silent
                : !silent && (ambientVolumes[key] ?? 0) > 0;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  key === 'silent'
                    ? silenceAmbient()
                    : applyAmbientPreset({
                        rain: key === 'rain' ? 0.5 : 0,
                        brown: key === 'brown' ? 0.48 : 0,
                        cafe: key === 'cafe' ? 0.75 : 0,
                        pink: 0,
                        embers: 0,
                        breeze: 0,
                      })
                }
                className={cn(
                  'rounded-full border px-2.5 py-1 text-xs font-medium transition focus:outline-none',
                  active
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                {['Rain', 'Brown Noise', 'Café', 'Silent'][i]}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
