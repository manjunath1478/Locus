import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Disc3, Flame, Sparkles, Timer } from 'lucide-react';
import {
  computeDaysUntilIso,
  DESK_STUDY_QUOTES,
} from '@/components/desk-display/deskDisplayUtils';
import { toLocalIsoDate } from '@/lib/habitUtils';
import { cn } from '@/lib/utils';
import { useCommandStore } from '@/stores/useCommandStore';
import { useCountdownStore } from '@/stores/useCountdownStore';
import { useHabitStore } from '@/stores/useHabitStore';
import { useMusicStore } from '@/stores/useMusicStore';
import { useThemeStore } from '@/stores/useThemeStore';

export interface PixelTickerFaceProps {
  now: Date;
  use24HourClock: boolean;
  nightDim: boolean;
  nightAccentHex: string;
  embedded?: boolean;
}

/**
 * Face 5 — LaMetric / Tidbyt Pixel-Ticker Strip + Calm Pixel-Art Clock Face.
 * Dot-matrix LED bezel aesthetic cycling live LOCUS stats, exam days, now playing & study quotes.
 */
export function PixelTickerFace({
  now,
  use24HourClock,
  nightDim,
  nightAccentHex,
  embedded = false,
}: PixelTickerFaceProps) {
  const focusSessions = useCommandStore((s) => s.focusSessions);
  const dailyGoalMins = useThemeStore((s) => s.dailyGoalMins);
  const countdowns = useCountdownStore((s) => s.items);
  const habits = useHabitStore((s) => s.habits);
  const logsByHabitId = useHabitStore((s) => s.logsByHabitId);
  const activeTrack = useMusicStore((s) =>
    s.activeTrackId ? s.tracksById[s.activeTrackId] ?? null : null,
  );
  const isPlaying = useMusicStore((s) => s.isPlaying);

  const [tickerIdx, setTickerIdx] = useState(0);

  const todayMins = useMemo(() => {
    const today = toLocalIsoDate(now);
    return focusSessions.reduce(
      (sum, s) =>
        s.duration_mins > 0 && toLocalIsoDate(new Date(s.completed_at)) === today
          ? sum + s.duration_mins
          : sum,
      0,
    );
  }, [focusSessions, now]);

  const topCountdown = useMemo(() => {
    const sorted = [...countdowns].sort(
      (a, b) => Date.parse(a.target_date) - Date.parse(b.target_date),
    );
    return sorted.find((c) => c.is_pinned) ?? sorted[0] ?? null;
  }, [countdowns]);

  const activeHabitsDone = useMemo(() => {
    const today = toLocalIsoDate(now);
    const active = habits.filter((h) => !h.archived);
    let done = 0;
    for (const h of active) {
      const dates = logsByHabitId[h.id] ?? [];
      if (dates.includes(today)) done += 1;
    }
    return { done, total: active.length };
  }, [habits, logsByHabitId, now]);

  const tickerCards = useMemo(() => {
    const quote = DESK_STUDY_QUOTES[now.getMinutes() % DESK_STUDY_QUOTES.length];
    return [
      {
        id: 'focus',
        badge: 'FOCUS GOAL',
        headline: `${todayMins}m / ${dailyGoalMins || 90}m TODAY`,
        sub: `${Math.min(100, Math.round((todayMins / Math.max(15, dailyGoalMins || 90)) * 100))}% DAILY PROGRESS`,
        icon: Timer,
      },
      {
        id: 'exam',
        badge: 'EXAM COUNTDOWN',
        headline: topCountdown
          ? `${computeDaysUntilIso(topCountdown.target_date, now)} DAYS · ${topCountdown.title.toUpperCase()}`
          : 'NO PINNED EXAM YET',
        sub: 'STAY STEADY · ONE BLOCK AT A TIME',
        icon: Flame,
      },
      {
        id: 'habits',
        badge: 'DAILY RITUALS',
        headline: `${activeHabitsDone.done} / ${activeHabitsDone.total} HABITS LOGGED`,
        sub: 'CONSISTENCY COMPOUNDS QUIETLY',
        icon: Sparkles,
      },
      {
        id: 'music',
        badge: isPlaying ? 'NOW SPINNING' : 'CASSETTE READY',
        headline: (activeTrack?.title ?? 'DEEP WORK DRONE').toUpperCase(),
        sub: quote.text,
        icon: Disc3,
      },
    ];
  }, [todayMins, dailyGoalMins, topCountdown, now, activeHabitsDone, isPlaying, activeTrack]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setTickerIdx((i) => (i + 1) % tickerCards.length);
    }, 8000);
    return () => window.clearInterval(id);
  }, [tickerCards.length]);

  const activeCard = tickerCards[tickerIdx % tickerCards.length] ?? tickerCards[0];
  const CardIcon = activeCard.icon;

  const h24 = now.getHours();
  const hh = use24HourClock
    ? String(h24).padStart(2, '0')
    : String(h24 % 12 || 12).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const ledColor = nightDim ? nightAccentHex : '#8FB7FF';

  return (
    <div
      data-testid="desk-face-ticker"
      className={cn(
        'mx-auto flex w-full flex-col items-center justify-center gap-6',
        embedded ? 'p-4' : 'min-h-[76dvh] max-w-4xl px-4 py-8 sm:px-8',
      )}
    >
      {/* Calm Pixel-Art Clock Housing (LaMetric / Tidbyt Hardware Bezel) */}
      <div
        className="relative w-full overflow-hidden rounded-locus-lg border-2 border-white/12 bg-[#08090C] p-6 shadow-2xl sm:p-8"
        style={{
          backgroundImage:
            'radial-gradient(rgba(255,255,255,0.05) 1px, transparent 1px)',
          backgroundSize: '8px 8px',
        }}
      >
        {/* Pixel-Art Time & Mini Weather/Lamp Glyph */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div className="flex items-center gap-4">
            {/* Minimal 8x8 Pixel Art Lamp / Moon Matrix Icon */}
            <svg
              viewBox="0 0 8 8"
              className="h-14 w-14 shrink-0 rounded-locus-sm border border-white/10 bg-black p-1.5"
              shapeRendering="crispEdges"
              aria-hidden="true"
            >
              {[
                [2, 1], [3, 1], [4, 1], [5, 1],
                [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2],
                [2, 3], [5, 3],
                [3, 4], [4, 4],
                [3, 5], [4, 5],
                [2, 6], [3, 6], [4, 6], [5, 6],
              ].map(([x, y]) => (
                <rect
                  key={`${x}-${y}`}
                  x={x}
                  y={y}
                  width="0.88"
                  height="0.88"
                  rx="0.15"
                  fill={ledColor}
                />
              ))}
            </svg>
            <div>
              <p className="font-mono text-[10px] font-bold tracking-[0.24em] text-white/45 uppercase">
                CALM PIXEL MATRIX · LIVE
              </p>
              <div
                className="mt-1 font-mono text-5xl leading-none font-bold tracking-[0.08em] tabular-nums sm:text-7xl"
                style={{ color: ledColor }}
              >
                {hh}:{mm}
                <span className="ml-2 text-xl opacity-55 sm:text-2xl">{ss}</span>
              </div>
            </div>
          </div>

          <div className="text-right font-mono text-xs text-white/55">
            <p className="uppercase">
              {now.toLocaleDateString(undefined, {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
              })}
            </p>
            {!use24HourClock ? (
              <p className="mt-1 text-[11px] opacity-70">{h24 >= 12 ? 'PM' : 'AM'}</p>
            ) : null}
          </div>
        </div>

        {/* LaMetric-Style Rotating Pixel Ticker Strip */}
        <div className="mt-6 flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-locus-sm border border-white/12 bg-black"
              style={{ color: ledColor }}
            >
              <CardIcon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-bold tracking-[0.22em] text-white/45 uppercase">
                {activeCard.badge}
              </p>
              <p
                className="mt-0.5 truncate font-mono text-base font-bold tracking-wider sm:text-xl"
                style={{ color: ledColor }}
              >
                {activeCard.headline}
              </p>
              <p className="mt-0.5 truncate font-mono text-[11px] tracking-wide text-white/55">
                {activeCard.sub}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              aria-label="Previous ticker card"
              onClick={() =>
                setTickerIdx((i) => (i - 1 + tickerCards.length) % tickerCards.length)
              }
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 text-white/70 transition hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Next ticker card"
              onClick={() => setTickerIdx((i) => (i + 1) % tickerCards.length)}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 text-white/70 transition hover:text-white"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
