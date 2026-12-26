import { Disc3 } from 'lucide-react';
import { computeDayProgressPercent } from '@/components/desk-display/deskDisplayUtils';
import { formatClockTime, getEffectiveModeMeta } from '@/lib/musicUtils';
import { cn } from '@/lib/utils';
import type { FlipClockStyle } from '@/stores/useDeskDisplayStore';
import { useMusicStore } from '@/stores/useMusicStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';

export interface FlipClockFaceProps {
  now: Date;
  style: FlipClockStyle;
  onChangeStyle: (style: FlipClockStyle) => void;
  use24HourClock: boolean;
  showMusicTicker: boolean;
  nightDim: boolean;
  embedded?: boolean;
}

function FlipCard({
  value,
  badge,
  nightDim,
}: {
  value: string;
  badge?: string;
  nightDim: boolean;
}) {
  return (
    <div
      className={cn(
        'relative flex h-[clamp(9rem,24vw,17rem)] w-[clamp(8.2rem,22vw,15.5rem)] items-center justify-center overflow-hidden rounded-locus-lg border shadow-xl select-none',
        nightDim
          ? 'border-[#D9822B]/30 bg-[#080502] text-[#D9822B]'
          : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]',
      )}
    >
      {/* Top glossy subtle shade */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-white/[0.025]"
      />
      {/* Horizontal split-flap hinge line */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 z-10 h-[2px] -translate-y-1/2 bg-black/55"
      />
      {/* Left & Right hinge pins */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1.5 z-20 h-3 w-1.5 -translate-y-1/2 rounded-sm bg-black/45"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-1.5 z-20 h-3 w-1.5 -translate-y-1/2 rounded-sm bg-black/45"
      />

      <span className="font-mono text-[clamp(4.8rem,15vw,10.5rem)] leading-none font-bold tracking-tight tabular-nums">
        {value}
      </span>

      {badge ? (
        <span className="absolute top-3.5 left-4 font-mono text-xs font-bold tracking-widest opacity-55">
          {badge}
        </span>
      ) : null}
    </div>
  );
}

const FLIP_STYLES: ReadonlyArray<{ id: FlipClockStyle; label: string }> = [
  { id: 'flip', label: 'Split Flip' },
  { id: 'digital', label: 'Minimal Digital' },
  { id: 'analog', label: 'Analog Studio' },
  { id: 'pomodoro', label: 'Pomodoro Ring' },
];

export function FlipClockFace({
  now,
  style,
  onChangeStyle,
  use24HourClock,
  showMusicTicker,
  nightDim,
  embedded = false,
}: FlipClockFaceProps) {
  const pomoTimeLeft = usePomodoroStore((s) => s.timeLeftSec);
  const pomoMode = usePomodoroStore((s) => s.mode);
  const customDurationMins = usePomodoroStore((s) => s.customDurationMins);
  const pomoRunning = usePomodoroStore((s) => s.isRunning);
  const togglePomoRun = usePomodoroStore((s) => s.toggleRun);

  const activeTrack = useMusicStore((s) =>
    s.activeTrackId ? s.tracksById[s.activeTrackId] ?? null : null,
  );
  const isPlaying = useMusicStore((s) => s.isPlaying);

  const hours24 = now.getHours();
  const displayHour = use24HourClock
    ? String(hours24).padStart(2, '0')
    : String(hours24 % 12 || 12).padStart(2, '0');
  const displayMin = String(now.getMinutes()).padStart(2, '0');
  const displaySec = String(now.getSeconds()).padStart(2, '0');
  const ampm = hours24 >= 12 ? 'PM' : 'AM';
  const dayPct = computeDayProgressPercent(now);
  const dateLabel = now.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  // Analog angles
  const secDeg = now.getSeconds() * 6;
  const minDeg = now.getMinutes() * 6 + now.getSeconds() * 0.1;
  const hourDeg = (hours24 % 12) * 30 + now.getMinutes() * 0.5;

  // Pomodoro ring math
  const pomoMeta = getEffectiveModeMeta(pomoMode, customDurationMins);
  const pomoProgress = Math.max(
    0,
    Math.min(1, 1 - pomoTimeLeft / Math.max(1, pomoMeta.durationSec)),
  );
  const ringR = 112;
  const ringC = 2 * Math.PI * ringR;

  const mutedCls = nightDim ? 'text-[#D9822B]/65' : 'text-[var(--text-muted)]';

  return (
    <div
      data-testid="desk-face-flip"
      className={cn(
        'mx-auto flex w-full flex-col items-center justify-between gap-6',
        embedded ? 'p-5' : 'min-h-[78dvh] max-w-5xl px-4 py-10 sm:px-8',
      )}
    >
      {/* Top Sub-Style Switcher */}
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {FLIP_STYLES.map((opt) => {
          const active = style === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              data-testid={`flip-style-${opt.id}`}
              onClick={() => onChangeStyle(opt.id)}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium transition',
                active
                  ? nightDim
                    ? 'border-[#D9822B] bg-[#D9822B]/15 text-[#D9822B]'
                    : 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'border-current/15 opacity-60 hover:opacity-100',
              )}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Center Clock Face */}
      <div className="flex flex-1 flex-col items-center justify-center">
        {style === 'flip' ? (
          <div className="flex items-center gap-3 sm:gap-5">
            <FlipCard
              value={displayHour}
              badge={!use24HourClock ? ampm : undefined}
              nightDim={nightDim}
            />
            <span className="font-mono text-4xl font-bold opacity-35 sm:text-6xl">
              :
            </span>
            <FlipCard value={displayMin} badge={displaySec} nightDim={nightDim} />
          </div>
        ) : style === 'digital' ? (
          <div className="text-center">
            <div className="font-mono text-[clamp(4.5rem,17vw,12rem)] leading-none font-bold tracking-tighter tabular-nums">
              {displayHour}:{displayMin}
            </div>
            <div className={cn('mt-3 font-mono text-lg tracking-widest uppercase', mutedCls)}>
              {displaySec}s {!use24HourClock ? `· ${ampm}` : ''}
            </div>
          </div>
        ) : style === 'analog' ? (
          <div className="relative flex h-64 w-64 items-center justify-center sm:h-80 sm:w-80">
            <svg viewBox="0 0 240 240" className="h-full w-full" aria-label="Analog studio clock">
              <circle
                cx="120"
                cy="120"
                r="112"
                fill="none"
                stroke="currentColor"
                strokeOpacity="0.18"
                strokeWidth="2.5"
              />
              {Array.from({ length: 12 }).map((_, i) => (
                <line
                  key={i}
                  x1="120"
                  y1="16"
                  x2="120"
                  y2={i % 3 === 0 ? '30' : '23'}
                  stroke="currentColor"
                  strokeOpacity={i % 3 === 0 ? '0.85' : '0.35'}
                  strokeWidth={i % 3 === 0 ? '3' : '1.5'}
                  strokeLinecap="round"
                  transform={`rotate(${i * 30} 120 120)`}
                />
              ))}
              {/* Hour hand */}
              <line
                x1="120"
                y1="120"
                x2="120"
                y2="64"
                stroke="currentColor"
                strokeWidth="5"
                strokeLinecap="round"
                transform={`rotate(${hourDeg} 120 120)`}
              />
              {/* Minute hand */}
              <line
                x1="120"
                y1="120"
                x2="120"
                y2="38"
                stroke="currentColor"
                strokeWidth="3.2"
                strokeLinecap="round"
                transform={`rotate(${minDeg} 120 120)`}
              />
              {/* Second hand */}
              <line
                x1="120"
                y1="134"
                x2="120"
                y2="30"
                stroke={nightDim ? '#D9822B' : 'var(--accent-primary)'}
                strokeWidth="1.6"
                strokeLinecap="round"
                transform={`rotate(${secDeg} 120 120)`}
              />
              <circle
                cx="120"
                cy="120"
                r="5"
                fill={nightDim ? '#D9822B' : 'var(--accent-primary)'}
              />
            </svg>
          </div>
        ) : (
          <button
            type="button"
            onClick={togglePomoRun}
            aria-label={pomoRunning ? 'Pause Pomodoro timer' : 'Start Pomodoro timer'}
            className="relative flex h-64 w-64 items-center justify-center focus:outline-none sm:h-76 sm:w-76"
          >
            <svg viewBox="0 0 260 260" className="h-full w-full -rotate-90">
              <circle
                cx="130"
                cy="130"
                r={ringR}
                fill="none"
                stroke="currentColor"
                strokeOpacity="0.14"
                strokeWidth="8"
              />
              <circle
                cx="130"
                cy="130"
                r={ringR}
                fill="none"
                stroke={nightDim ? '#D9822B' : 'var(--accent-primary)'}
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={ringC}
                strokeDashoffset={ringC * (1 - pomoProgress)}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-5xl font-bold tabular-nums sm:text-6xl">
                {formatClockTime(pomoTimeLeft)}
              </span>
              <span className={cn('mt-2 text-xs font-semibold uppercase tracking-widest', mutedCls)}>
                {pomoMeta.label} · {pomoRunning ? 'Tap to Pause' : 'Tap to Start'}
              </span>
            </div>
          </button>
        )}
      </div>

      {/* Footer: Date + Day Progress Bar + Optional Music Ticker */}
      <div className="w-full max-w-md space-y-3 text-center">
        <p className="text-sm font-medium tracking-wide opacity-80">{dateLabel}</p>
        <div className="space-y-1">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-current/12">
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{
                width: `${dayPct}%`,
                backgroundColor: nightDim ? '#D9822B' : 'var(--accent-primary)',
              }}
            />
          </div>
          <p className={cn('font-mono text-[11px] tabular-nums', mutedCls)}>
            {Math.round(dayPct)}% of today elapsed
          </p>
        </div>

        {showMusicTicker && activeTrack ? (
          <div className={cn('inline-flex items-center gap-2 text-xs', mutedCls)}>
            <Disc3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="max-w-[260px] truncate">
              {isPlaying ? 'Playing: ' : 'Paused: '}
              {activeTrack.title}
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
