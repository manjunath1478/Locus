import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import {
  computeDaysUntilIso,
  DESK_STUDY_QUOTES,
  formatSplitFlapBoard,
  pickNextScheduleBlock,
  readTodayIntention,
} from '@/components/desk-display/deskDisplayUtils';
import { cn } from '@/lib/utils';
import { useCountdownStore } from '@/stores/useCountdownStore';
import { useScheduleStore } from '@/stores/useScheduleStore';

export interface SplitFlapBoardFaceProps {
  now: Date;
  use24HourClock: boolean;
  autoRotate: boolean;
  onToggleAutoRotate: () => void;
  nightDim: boolean;
  embedded?: boolean;
}

/**
 * Face 4 — 6 x 22 Mechanical Split-Flap Board cycling between Time/Date, Daily Intention,
 * Exam Countdown, Next Study Session, and Study Quotes.
 */
export function SplitFlapBoardFace({
  now,
  use24HourClock,
  autoRotate,
  onToggleAutoRotate,
  nightDim,
  embedded = false,
}: SplitFlapBoardFaceProps) {
  const [slideIndex, setSlideIndex] = useState(0);

  const countdowns = useCountdownStore((s) => s.items);
  const scheduleBlocks = useScheduleStore((s) => s.blocks);

  const topCountdown = useMemo(() => {
    const sorted = [...countdowns].sort(
      (a, b) => Date.parse(a.target_date) - Date.parse(b.target_date),
    );
    return sorted.find((c) => c.is_pinned) ?? sorted[0] ?? null;
  }, [countdowns]);

  const nextBlock = useMemo(
    () => pickNextScheduleBlock(scheduleBlocks, now),
    [scheduleBlocks, now],
  );

  const intention = useMemo(() => readTodayIntention(), []);

  const slides = useMemo(() => {
    const h24 = now.getHours();
    const hh = use24HourClock
      ? String(h24).padStart(2, '0')
      : String(h24 % 12 || 12).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ampm = use24HourClock ? '' : h24 >= 12 ? ' PM' : ' AM';
    const dayStr = now
      .toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      })
      .toUpperCase();

    const quote =
      DESK_STUDY_QUOTES[now.getDate() % DESK_STUDY_QUOTES.length] ??
      DESK_STUDY_QUOTES[0];

    const list: Array<{ label: string; lines: string[] }> = [
      {
        label: 'Time & Date',
        lines: [
          'LOCUS DESK BOARD',
          '',
          `${hh}:${mm}${ampm}`,
          dayStr,
          '',
          'CALM DEEP FOCUS',
        ],
      },
      {
        label: 'Daily Intention',
        lines: [
          'TODAY S INTENTION',
          '',
          (intention || 'FINISH ONE HARD THING').slice(0, 22),
          (intention || '').slice(22, 44) || 'STAY WITH THE WORK',
          '',
          `${hh}:${mm}${ampm}`,
        ],
      },
      {
        label: 'Exam Countdown',
        lines: topCountdown
          ? [
              'UPCOMING MILESTONE',
              '',
              `${computeDaysUntilIso(topCountdown.target_date, now)} DAYS LEFT`,
              topCountdown.title.slice(0, 22),
              '',
              'STEADY DAILY REPS',
            ]
          : [
              'UPCOMING MILESTONE',
              '',
              'NO EXAM PINNED YET',
              'ADD ONE ON DASHBOARD',
              '',
              'LOCUS STUDIO',
            ],
      },
      {
        label: 'Next Session',
        lines: nextBlock
          ? [
              'NEXT STUDY BLOCK',
              '',
              nextBlock.title.slice(0, 22),
              `${nextBlock.startTime} TO ${nextBlock.endTime}`,
              nextBlock.subjectTag.slice(0, 22),
              'PREPARE YOUR DESK',
            ]
          : [
              'NEXT STUDY BLOCK',
              '',
              'OPEN FOCUS WINDOW',
              'START A 50M SPRINT',
              '',
              `${hh}:${mm}${ampm}`,
            ],
      },
      {
        label: 'Study Quote',
        lines: [
          'DAILY REMINDER',
          '',
          quote.text.slice(0, 22),
          quote.text.slice(22, 44),
          '',
          quote.author,
        ],
      },
    ];

    return list;
  }, [now, use24HourClock, intention, topCountdown, nextBlock]);

  useEffect(() => {
    if (!autoRotate) return;
    const id = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % slides.length);
    }, 30_000);
    return () => window.clearInterval(id);
  }, [autoRotate, slides.length]);

  const activeSlide = slides[slideIndex % slides.length] ?? slides[0];
  const grid = useMemo(
    () => formatSplitFlapBoard(activeSlide.lines, true),
    [activeSlide.lines],
  );

  return (
    <div
      data-testid="desk-face-splitflap"
      className={cn(
        'mx-auto flex w-full flex-col items-center justify-center gap-5',
        embedded ? 'p-4' : 'min-h-[78dvh] max-w-6xl px-3 py-8 sm:px-8',
      )}
    >
      {/* Brushed Aluminum / Matte Frame Housing the 6 x 22 Mechanical Tiles */}
      <div
        className={cn(
          'w-full overflow-x-auto rounded-locus-lg border p-3.5 shadow-2xl sm:p-6',
          nightDim
            ? 'border-[#D9822B]/35 bg-[#050301]'
            : 'border-white/15 bg-[#121317]',
        )}
      >
        <div
          data-testid="splitflap-grid"
          className="mx-auto grid w-full max-w-[540px] gap-1.5 sm:gap-2"
        >
          {grid.map((row, rIdx) => (
            <div
              key={rIdx}
              className="grid gap-1 sm:gap-1.5"
              style={{ gridTemplateColumns: 'repeat(22, minmax(0, 1fr))' }}
            >
              {row.map((char, cIdx) => (
                <div
                  key={`${rIdx}-${cIdx}`}
                  className={cn(
                    'relative flex aspect-[3/4] items-center justify-center overflow-hidden rounded-[4px] border font-mono text-[clamp(0.72rem,1.75vw,1.35rem)] font-bold select-none',
                    nightDim
                      ? 'border-[#D9822B]/25 bg-[#0D0804] text-[#D9822B]'
                      : 'border-white/10 bg-[#1B1D22] text-[#F2F1EC]',
                  )}
                >
                  {/* Split-flap horizontal seam */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/75"
                  />
                  <span className="relative z-10 leading-none">{char}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Board Controls: Prev / Slide Indicator / Auto-Rotate / Next */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          data-testid="splitflap-prev-btn"
          aria-label="Previous board message"
          onClick={() =>
            setSlideIndex((prev) => (prev - 1 + slides.length) % slides.length)
          }
          className="flex h-8 w-8 items-center justify-center rounded-full border border-current/20 opacity-80 transition hover:opacity-100"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>

        <span className="min-w-[140px] text-center font-mono text-xs tracking-wider uppercase opacity-75">
          {activeSlide.label} ({(slideIndex % slides.length) + 1}/{slides.length})
        </span>

        <button
          type="button"
          data-testid="splitflap-next-btn"
          aria-label="Next board message"
          onClick={() => setSlideIndex((prev) => (prev + 1) % slides.length)}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-current/20 opacity-80 transition hover:opacity-100"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleAutoRotate}
          className="ml-2 inline-flex h-8 items-center gap-1.5 rounded-full border border-current/20 px-3 text-xs font-medium opacity-80 transition hover:opacity-100"
        >
          {autoRotate ? (
            <>
              <Pause className="h-3 w-3" aria-hidden="true" />
              <span>Auto 30s</span>
            </>
          ) : (
            <>
              <Play className="h-3 w-3" aria-hidden="true" />
              <span>Paused</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
