import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import {
  BatteryCharging,
  Bell,
  Calendar,
  CalendarClock,
  CheckSquare,
  ChevronRight,
  Cloud,
  CloudOff,
  CloudRain,
  LogOut,
  Maximize2,
  Minimize2,
  Moon,
  Palette,
  Plus,
  RefreshCw,
  Settings,
  StickyNote,
  Sun,
  Timer,
  Volume2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AppleSwitch } from '@/components/ui/apple';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { FlowButton } from '@/components/ui/FlowButton';
import { LiquidGlassSurface } from '@/components/ui/LiquidGlassSurface';
import { LocusIcon } from '@/components/ui/LocusIcon';
import { isSupabaseConfigured } from '@/lib/supabase';
import { readAiUsageSnapshotSync, getAiUsageSummary, type AiUsageSummary } from '@/lib/dexie';
import { computeGlobalStreak } from '@/lib/commandUtils';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { useScheduleStore } from '@/stores/useScheduleStore';
import { doesScheduleBlockOccurOnDate } from '@/lib/scheduleUtils';
import { useUniverseStore } from '@/stores/useUniverseStore';
import { toLocalIsoDate } from '@/lib/habitUtils';
import { countActiveAmbientChannels, type PomodoroModeId } from '@/lib/musicUtils';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/useAuthStore';
import { useBatchStore } from '@/stores/useBatchStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { useCountdownStore } from '@/stores/useCountdownStore';
import { useHabitStore } from '@/stores/useHabitStore';
import { useMusicStore } from '@/stores/useMusicStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { SURFACE_FINISHES } from '@/theme/iconRegistry';

/** Bespoke precision rounded-squircle Quick Capture (+) icon */
function QuickCaptureSquircleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect
        x="3.25"
        y="3.25"
        width="17.5"
        height="17.5"
        rx="5.5"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12 8.25V15.75M8.25 12H15.75"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Bespoke sculpted minimal geometric Streak Flame with inner ember highlight */
function BespokeStreakFlameIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M12.2 2.75C12.2 2.75 16.9 6.2 17.6 11.1C18.2 15.2 15.65 19.6 12 20.5C8.35 19.6 5.8 15.3 6.45 11.2C6.8 9 7.95 7.45 8.85 6.45C8.95 7.95 9.65 8.85 10.35 9.2C10.1 6.75 11 4.45 12.2 2.75Z"
        fill="currentColor"
        fillOpacity="0.18"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12 12.4C13.35 13.55 14 14.95 13.75 16.5C13.55 17.7 12.75 18.45 12 18.75C11.25 18.45 10.45 17.7 10.25 16.5C10 14.95 10.65 13.55 12 12.4Z"
        fill="currentColor"
        fillOpacity="0.7"
      />
    </svg>
  );
}

/**
 * Isolated 1-minute ticking macOS Clock leaf.
 * Never re-renders TopHud on minute ticks.
 * Clicking opens a Mini Calendar + Today's Agenda / Habits popover.
 */
export function TopHudLiveClock({
  compact = false,
  inCluster = false,
  popoverAlign = 'left',
}: {
  compact?: boolean;
  inCluster?: boolean;
  popoverAlign?: 'left' | 'right';
}) {
  const [now, setNow] = useState(() => new Date());
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const tasksById = useCommandStore((s) => s.tasksById);
  const taskOrder = useCommandStore((s) => s.taskOrder);
  const habits = useHabitStore((s) => s.habits);
  const blocks = useScheduleStore((s) => s.blocks);
  const countdowns = useCountdownStore((s) => s.items);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);

  useEffect(() => {
    let intervalId: number | null = null;
    const msUntilNextMinute = (60 - new Date().getSeconds()) * 1000;
    const timeoutId = window.setTimeout(
      () => {
        setNow(new Date());
        intervalId = window.setInterval(() => setNow(new Date()), 60_000);
      },
      Math.max(1000, msUntilNextMinute),
    );

    return () => {
      window.clearTimeout(timeoutId);
      if (intervalId) window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const dateLabel = useMemo(
    () =>
      now.toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }),
    [now],
  );

  const timeLabel = useMemo(
    () =>
      now.toLocaleTimeString(undefined, {
        hour: 'numeric',
        minute: '2-digit',
      }),
    [now],
  );

  const todayKey = toLocalIsoDate(now);
  const activeTasks = useMemo(
    () =>
      taskOrder
        .map((id) => tasksById[id])
        .filter((t): t is NonNullable<typeof t> => Boolean(t && !t.is_done))
        .filter((t) => activeWorkspaceId === 'all' || t.workspace_id === activeWorkspaceId),
    [taskOrder, tasksById, activeWorkspaceId],
  );

  const visibleHabits = useMemo(
    () =>
      habits
        .filter((h) => !h.archived)
        .filter(
          (h) =>
            activeWorkspaceId === 'all' ||
            !h.workspace_id ||
            h.workspace_id === activeWorkspaceId,
        ),
    [habits, activeWorkspaceId],
  );

  const [date, select] = useState(() => new Date());
  const setPlannerDateIso = useScheduleStore((s) => s.setSelectedDateIso);
  const selectAndSync = (next: Date) => {
    select(next);
    setPlannerDateIso(toLocalIsoDate(next));
  };
  const key = toLocalIsoDate(date);
  const year = date.getFullYear(),
    month = date.getMonth();
  const navigate = useNavigate();
  function go(page: '/planner' | '/tasks' | '/habits' | '/', add = false) {
    setOpen(false);
    const visit = () =>
      void navigate({
        to: page,
        search: page === '/planner' ? { date: key, add: add || undefined } : {},
        hash: page === '/' ? 'exams' : '',
      });
    const universe = useUniverseStore.getState();
    if ((page === '/' || page === '/tasks') && universe.activeUniverse === 'batchify')
      universe.switchUniverse({
        currentPathname: location.pathname,
        explicitTarget: 'studyvibe',
        navigateTo: visit,
      });
    else visit();
  }
  function agenda(day: string) {
    return [
      {
        name: 'Planner',
        color: '#0284c7',
        to: '/planner',
        items: blocks
          .filter(
            (b) =>
              (activeWorkspaceId === 'all' ||
                !b.workspaceId ||
                b.workspaceId === activeWorkspaceId) &&
              doesScheduleBlockOccurOnDate(b, day),
          )
          .sort((a, b) => a.startTime.localeCompare(b.startTime))
          .map((b) => b.startTime + ' · ' + b.title),
      },
      {
        name: 'Tasks',
        color: '#ea580c',
        to: '/tasks',
        items: activeTasks
          .filter((t) => t.due_at && toLocalIsoDate(new Date(t.due_at)) === day)
          .map((t) => t.title),
      },
      {
        name: 'Exams',
        color: '#db2777',
        to: '/',
        items: countdowns.filter((c) => c.target_date.slice(0, 10) === day).map((c) => c.title),
      },
      {
        name: 'Habits',
        color: '#059669',
        to: '/habits',
        items: visibleHabits
          .filter((h) => toLocalIsoDate(new Date(h.created_at)) <= day)
          .map((h) => h.title),
      },
    ] as const;
  }
  const days = Array.from(
    { length: new Date(year, month + 1, 0).getDate() },
    (_, i) => new Date(year, month, i + 1),
  );
  function move(next: Date) {
    selectAndSync(next);
    requestAnimationFrame(() =>
      containerRef.current
        ?.querySelector<HTMLButtonElement>('[data-day="' + toLocalIsoDate(next) + '"]')
        ?.focus(),
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        data-testid="tophud-live-clock"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Today: ${dateLabel}, ${timeLabel}. Open calendar and agenda`}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          inCluster
            ? 'inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-medium whitespace-nowrap text-[var(--text-secondary)] tabular-nums transition-colors hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]'
            : 'inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 text-[11.5px] font-medium whitespace-nowrap text-[var(--text-primary)] tabular-nums transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-pill-active)] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]',
          open &&
            (inCluster
              ? 'bg-[var(--bg-pill-active)] text-[var(--text-primary)]'
              : 'border-[var(--accent-border)] bg-[var(--accent-soft)]'),
        )}
      >
        {compact ? (
          <span>Calendar</span>
        ) : (
          <>
            <span className="text-[var(--text-secondary)]">{dateLabel}</span>
            <span aria-hidden="true" className="text-[var(--text-muted)]">
              ·
            </span>
            <span>{timeLabel}</span>
          </>
        )}
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            role="dialog"
            aria-label="Calendar and Today's Agenda"
            data-testid="tophud-calendar-popover"
            initial={{ opacity: 0, y: 6, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.96 }}
            transition={{
              type: 'spring',
              stiffness: 420,
              damping: 22,
            }}
            className={cn(
              'locus-dock-surface locus-overlay-safe fixed top-14 z-50 w-[min(94vw,380px)] max-h-[calc(100dvh-130px)] overflow-y-auto rounded-[var(--radius-card)] p-3.5 shadow-2xl sm:absolute sm:top-full sm:mt-2',
              popoverAlign === 'left'
                ? 'left-2.5 sm:right-auto sm:left-0'
                : 'right-2.5 sm:right-0 sm:left-auto',
            )}
          >
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Calendar
                  className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                  aria-hidden="true"
                />
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  {date.toLocaleDateString(undefined, {
                    month: 'long',
                    year: 'numeric',
                  })}
                </span>
              </div>
              <button
                aria-label="Previous month"
                className="p-2"
                onClick={() => move(new Date(year, month - 1, 1))}
              >
                ‹
              </button>
              <button className="text-xs" onClick={() => move(new Date())}>
                Today
              </button>
              <button
                aria-label="Next month"
                className="p-2"
                onClick={() => move(new Date(year, month + 1, 1))}
              >
                ›
              </button>
              <button
                type="button"
                aria-label="Close calendar"
                onClick={() => setOpen(false)}
                className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-7 text-center text-xs">
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                <span key={d}>{d}</span>
              ))}
              {days.map((d, i) => {
                const iso = toLocalIsoDate(d);
                const dots = agenda(iso).filter((g) => g.items.length);
                return (
                  <motion.button
                    key={iso}
                    data-day={iso}
                    aria-label={iso + ' ' + dots.map((g) => g.name).join(', ')}
                    aria-current={iso === todayKey ? 'date' : undefined}
                    aria-pressed={iso === key}
                    tabIndex={iso === key ? 0 : -1}
                    whileTap={{ scale: 0.92 }}
                    style={{ gridColumnStart: i === 0 ? d.getDay() + 1 : undefined }}
                    className="grid min-h-10 content-center justify-items-center gap-1 rounded-locus-sm transition-all duration-100 hover:bg-[var(--bg-pill-track)] aria-pressed:bg-[var(--accent-soft)] aria-pressed:font-bold aria-[current=date]:underline aria-[current=date]:shadow-[0_0_0_2px_var(--accent-primary)]"
                    onClick={() => selectAndSync(d)}
                    onKeyDown={(e) => {
                      const delta: Record<string, number> = {
                        ArrowUp: -7,
                        ArrowDown: 7,
                        ArrowLeft: -1,
                        ArrowRight: 1,
                      };
                      if (delta[e.key]) {
                        e.preventDefault();
                        move(new Date(year, month, d.getDate() + delta[e.key]));
                      }
                    }}
                  >
                    {d.getDate()}
                    <span className="flex h-1 gap-0.5">
                      {dots.map((g) => (
                        <span
                          key={g.name}
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ background: g.color }}
                        />
                      ))}
                    </span>
                  </motion.button>
                );
              })}
            </div>
            <section
              aria-label="Day agenda"
              className="mt-3 space-y-2 border-t border-[var(--border-subtle)] pt-3 text-xs"
            >
              <h3 className="font-semibold">
                {date.toLocaleDateString(undefined, {
                  weekday: 'long',
                  month: 'short',
                  day: 'numeric',
                })}
              </h3>
              <div className="flex items-center gap-3">
                <button
                  className="locus-accent-btn rounded-locus-sm px-3 py-1.5 text-xs font-medium"
                  onClick={() => go('/planner', true)}
                >
                  + Quick Add
                </button>
                <button
                  type="button"
                  onClick={() => go('/planner')}
                  className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[var(--accent-primary)] no-underline transition-opacity hover:opacity-75"
                >
                  <span>Open Planner</span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </button>
              </div>
              {agenda(key).map((g) => (
                <div key={g.name} className="flex flex-wrap gap-1">
                  <button
                    className="border-l-4 px-2 font-semibold"
                    style={{ borderColor: g.color }}
                    onClick={() => go(g.to)}
                  >
                    {g.name} · {g.items.length}
                  </button>
                  {g.items.map((item, i) => (
                    <button
                      key={i}
                      onClick={() => go(g.to)}
                      className="inline-flex max-w-full items-center gap-1 truncate rounded-locus-sm bg-[var(--bg-pill-track)] px-2 py-1 text-left transition-opacity hover:opacity-75"
                    >
                      <span className="truncate">{item}</span>
                      <ChevronRight className="h-3 w-3 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              ))}
            </section>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/**
 * Top Bar Quick Capture (+) Popover: Instant Task, Sticky Note, or Countdown
 */
export function TopHudQuickCapture() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'task' | 'note' | 'countdown'>('task');
  const [text, setText] = useState('');
  const [targetDate, setTargetDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 16);
  });
  const ref = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLFormElement | null>(null);
  const [pos, setPos] = useState({ top: 56, left: 12 });

  const createTask = useCommandStore((s) => s.createTask);
  const createSticky = useCommandStore((s) => s.createSticky);
  const createCountdown = useCountdownStore((s) => s.createCountdown);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const workspaceOrder = useWorkspaceStore((s) => s.workspaceOrder);

  useEffect(() => {
    if (!open) return;
    if (typeof window !== 'undefined' && ref.current) {
      const rect = ref.current.getBoundingClientRect();
      const cardW = Math.min(288, window.innerWidth - 24);
      const rawLeft = rect.right - cardW;
      setPos({
        top: Math.round(rect.bottom + 8),
        left: Math.max(12, Math.min(rawLeft, window.innerWidth - cardW - 12)),
      });
    }
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        ref.current &&
        !ref.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    const targetWsId =
      activeWorkspaceId !== 'all' ? activeWorkspaceId : (workspaceOrder[0] ?? 'ws-exam');

    if (tab === 'task') {
      await createTask({
        title: trimmed,
        priority: 'medium',
        workspaceId: targetWsId,
      });
    } else if (tab === 'note') {
      await createSticky({
        title: trimmed,
        body: '',
        workspaceId: targetWsId,
        colorToken: 'amber',
        colStatus: 'todo',
      });
    } else {
      const parsed = new Date(targetDate);
      if (!Number.isNaN(parsed.getTime())) {
        await createCountdown({
          title: trimmed,
          targetDateIso: parsed.toISOString(),
          workspaceId: activeWorkspaceId === 'all' ? null : activeWorkspaceId,
          isPinned: true,
        });
      }
    }

    setText('');
    setOpen(false);
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        data-testid="tophud-quick-capture-btn"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Quick capture task, note, or countdown"
        title="Quick Capture"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'inline-flex h-8 w-8 items-center justify-center rounded-full border transition-all duration-150 active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]',
          open
            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-glass)] hover:text-[var(--text-primary)]',
        )}
      >
        <QuickCaptureSquircleIcon className="h-[16px] w-[16px] shrink-0" />
      </button>

      {typeof document !== 'undefined'
        ? createPortal(
            <AnimatePresence>
              {open ? (
                <motion.form
                  ref={popoverRef}
                  onSubmit={(e) => void handleSubmit(e)}
                  role="dialog"
                  aria-label="Quick Capture"
                  data-testid="tophud-quick-capture-popover"
                  initial={{ opacity: 0, y: 6, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.96 }}
                  transition={{
                    type: 'spring',
                    stiffness: 420,
                    damping: 22,
                  }}
                  style={{ top: pos.top, left: pos.left }}
                  className="locus-dock-surface locus-overlay-safe fixed z-[70] w-72 max-w-[calc(100vw-24px)] rounded-[var(--radius-card)] p-3 shadow-2xl"
                >
            <div className="mb-2.5 flex items-center gap-1 rounded-full bg-[var(--bg-pill-track)] p-0.5 text-[11px] font-medium">
              {(
                [
                  { id: 'task', label: 'Task', icon: CheckSquare },
                  { id: 'note', label: 'Note', icon: StickyNote },
                  { id: 'countdown', label: 'Countdown', icon: CalendarClock },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <motion.button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.94 }}
                  animate={{ scale: tab === id ? 1.04 : 1 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 20 }}
                  className={cn(
                    'flex flex-1 items-center justify-center gap-1 rounded-full py-1 transition-colors',
                    tab === id
                      ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--accent-primary)_35%,transparent)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-pill-active)]',
                  )}
                >
                  <Icon className="h-3 w-3" aria-hidden="true" />
                  <span>{label}</span>
                </motion.button>
              ))}
            </div>

            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                tab === 'task'
                  ? 'Add a quick study task...'
                  : tab === 'note'
                    ? 'Capture a quick thought...'
                    : 'e.g. Final Exam'
              }
              autoFocus
              className="mb-2 w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />

            {tab === 'countdown' ? (
              <input
                type="datetime-local"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="mb-2 w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            ) : null}

            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-full px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!text.trim()}
                className="locus-accent-btn rounded-full px-4 py-1.5 text-[11px] font-bold tracking-tight disabled:opacity-45 shadow-[0_0_0_1px_color-mix(in_srgb,var(--accent-primary)_35%,transparent)] hover:shadow-[0_0_20px_color-mix(in_srgb,var(--accent-primary)_30%,transparent)]"
              >
                Save
              </button>
            </div>
                </motion.form>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </div>
  );
}

/**
 * Compact Streak + Today's Focus Goal Ring Indicator
 * Uses canonical computeGlobalStreak(), user's configured dailyGoalMins,
 * automatic midnight rollover check, and subtle at-risk amber state.
 */
export function TopHudStreakRing({ inCluster = false }: { inCluster?: boolean }) {
  const focusSessions = useCommandStore((s) => s.focusSessions);
  const dailyGoalMins = useThemeStore((s) => s.dailyGoalMins);
  const [todayKey, setTodayKey] = useState(() => toLocalIsoDate(new Date()));

  useEffect(() => {
    const id = window.setInterval(() => {
      const next = toLocalIsoDate(new Date());
      setTodayKey((prev) => (prev === next ? prev : next));
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const streakSnapshot = useMemo(
    () => computeGlobalStreak(focusSessions, new Date()),
    // Re-evaluate automatically when focusSessions mutate OR midnight crosses
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [focusSessions, todayKey],
  );

  const todayMins = streakSnapshot.todayMinutes;
  const streakDays = streakSnapshot.currentStreakDays;
  const isAtRisk = streakDays > 0 && todayMins === 0;
  const resolvedDailyGoal = Math.max(15, dailyGoalMins || 90);

  const titleText = isAtRisk
    ? `${streakDays}-day streak at risk — log a quick focus session today (${todayMins}/${resolvedDailyGoal}m)`
    : `${streakDays}-day streak · ${todayMins}/${resolvedDailyGoal}m focused today`;

  return (
    <Link
      to="/analytics"
      data-testid="tophud-streak-ring"
      data-streak-at-risk={isAtRisk ? 'true' : 'false'}
      title={titleText}
      aria-label={titleText}
      className={cn(
        inCluster
          ? 'inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium whitespace-nowrap text-[var(--text-secondary)] transition-all duration-150 hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)] active:scale-[0.94] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]'
          : 'inline-flex h-8 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 text-[11px] font-medium whitespace-nowrap text-[var(--text-primary)] transition-all duration-150 hover:border-[var(--border-strong)] hover:bg-[var(--bg-pill-active)] active:scale-[0.94]',
        isAtRisk && 'text-amber-600 [[data-mode=extra-dark]_&]:text-amber-300',
      )}
    >
      <motion.span
        animate={isAtRisk ? { scale: [1, 1.14, 1], opacity: [1, 0.88, 1] } : { scale: 1 }}
        transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
        className="inline-block h-[15px] w-[15px] shrink-0"
      >
        <BespokeStreakFlameIcon className="text-amber-500 [[data-mode=extra-dark]_&]:text-amber-400" />
      </motion.span>
      <span className="font-mono text-[11.5px] font-semibold tabular-nums">{streakDays}d</span>
    </Link>
  );
}

/** Authentic macOS Control Center two-toggle-switch capsule icon (18x18) */
function MacOsControlCenterIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 18 18"
      width="18"
      height="18"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="2"
        y="3"
        width="14"
        height="5"
        rx="2.5"
        stroke="currentColor"
        strokeWidth="1.35"
      />
      <circle cx="5" cy="5.5" r="1.4" fill="currentColor" />
      <rect
        x="2"
        y="10"
        width="14"
        height="5"
        rx="2.5"
        stroke="currentColor"
        strokeWidth="1.35"
      />
      <circle cx="13" cy="12.5" r="1.4" fill="currentColor" />
    </svg>
  );
}

const CONTROL_CENTER_FOCUS_PRESETS: ReadonlyArray<{
  id: PomodoroModeId;
  label: string;
}> = [
  { id: 'sprint', label: '15m' },
  { id: 'pomodoro', label: '25m' },
  { id: 'deep-work', label: '50m' },
];

const CONTROL_CENTER_BADGE_COLORS = [
  '#F59E0B',
  '#8B5CF6',
  '#00F0FF',
  '#10B981',
  '#EF4444',
  '#EC4899',
];

function ControlCenterNotificationsRow({ onOpen }: { onOpen: () => void }) {
  const unreadCount = useNotificationStore(
    (s) => s.items.filter((item) => !item.read).length,
  );
  return (
    <Link
      to="/notifications"
      onClick={onOpen}
      data-testid="control-center-notifications-link"
      className="mb-2.5 flex items-center justify-between gap-2 rounded-locus-md border border-[rgba(28,25,23,0.08)] bg-[rgba(28,25,23,0.045)] px-3 py-2.5 text-[12px] font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] dark:border-white/[0.08] dark:bg-white/[0.06]"
    >
      <span className="inline-flex items-center gap-2">
        <Bell className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
        <span>Notifications</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        {unreadCount > 0 ? (
          <span className="rounded-full bg-[var(--accent-primary)] px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : (
          <span className="text-[11px] font-normal text-[var(--text-muted)]">View all</span>
        )}
        <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
      </span>
    </Link>
  );
}

/**
 * macOS-style Control Center popover:
 * - Notifications center shortcut
 * - #1 Workspace Switcher (Focus Modes)
 * - Quick Focus starter (15m, 25m, 50m)
 * - Quick Music / Ambient toggle
 * - Fullscreen Mode
 * - Quick Theme Polarity switcher (Light / OLED Dark / surface modes)
 */
export function TopHudControlCenter() {
  const [open, setOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false,
  );
  const [newWsOpen, setNewWsOpen] = useState(false);
  const [newWsName, setNewWsName] = useState('');
  const [newWsColor, setNewWsColor] = useState(CONTROL_CENTER_BADGE_COLORS[0]);
  const [newWsError, setNewWsError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement | null>(null);

  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const workspaceOrder = useWorkspaceStore((s) => s.workspaceOrder);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const setActiveWorkspace = useWorkspaceStore((s) => s.setActiveWorkspace);
  const createWorkspace = useWorkspaceStore((s) => s.createWorkspace);

  const pomoMode = usePomodoroStore((s) => s.mode);
  const pomoIsRunning = usePomodoroStore((s) => s.isRunning);
  const setPomoMode = usePomodoroStore((s) => s.setMode);
  const startPomo = usePomodoroStore((s) => s.start);
  const pausePomo = usePomodoroStore((s) => s.pause);

  const isPlaying = useMusicStore((s) => s.isPlaying);
  const activeTrack = useMusicStore((s) =>
    s.activeTrackId ? (s.tracksById[s.activeTrackId] ?? null) : null,
  );
  const togglePlay = useMusicStore((s) => s.togglePlay);
  const ambientVolumes = useMusicStore((s) => s.ambientVolumes);
  const isAmbientPaused = useMusicStore((s) => s.isAmbientPaused);
  const toggleAmbientPause = useMusicStore((s) => s.toggleAmbientPause);
  const applyAmbientPreset = useMusicStore((s) => s.applyAmbientPreset);

  const colorMode = useThemeStore((s) => s.colorMode);
  const surfaceFinish = useThemeStore((s) => s.surfaceFinish);
  const batterySaverMode = useThemeStore((s) => s.batterySaverMode);
  const setColorMode = useThemeStore((s) => s.setColorMode);
  const setSurfaceFinish = useThemeStore((s) => s.setSurfaceFinish);
  const setBatterySaverMode = useThemeStore((s) => s.setBatterySaverMode);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen permission errors inside sandboxed iframes
    }
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const activeAmbientCount = countActiveAmbientChannels(ambientVolumes);
  const ambientLive = activeAmbientCount > 0 && !isAmbientPaused;

  const handleToggleAmbient = () => {
    if (activeAmbientCount === 0) {
      applyAmbientPreset({
        rain: 0.45,
        brown: 0.2,
        pink: 0,
        embers: 0,
        breeze: 0.15,
      });
      if (isAmbientPaused) {
        toggleAmbientPause();
      }
      return;
    }
    toggleAmbientPause();
  };

  const handleStartFocus = (modeId: PomodoroModeId) => {
    setPomoMode(modeId);
    startPomo();
  };

  const activeWorkspace =
    activeWorkspaceId !== 'all' ? (workspaces[activeWorkspaceId] ?? null) : null;

  const handleCreateWorkspaceSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!newWsName.trim()) {
      setNewWsError('Enter a workspace name.');
      return;
    }
    await createWorkspace({
      name: newWsName.trim(),
      badgeColor: newWsColor,
    });
    setNewWsName('');
    setNewWsError(null);
    setNewWsOpen(false);
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        data-testid="tophud-control-center-btn"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Open Control Center"
        title="Control Center"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'inline-flex h-8 w-8 items-center justify-center rounded-full border transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]',
          open
            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
        )}
      >
        <MacOsControlCenterIcon className="h-[18px] w-[18px]" />
      </button>

      <AnimatePresence>
        {open ? (
          <LiquidGlassSurface
            role="dialog"
            aria-label="Control Center"
            data-testid="tophud-control-center-popover"
            exit={{ opacity: 0, y: 4, scale: 0.96 }}
            className="locus-sidebar-scroll fixed top-14 right-3 z-50 w-[min(340px,calc(100vw-24px))] max-w-[calc(100vw-24px)] max-h-[calc(100dvh-84px)] overflow-y-auto rounded-locus-lg p-3.5 text-[var(--text-primary)]"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold tracking-tight text-[var(--text-primary)]">
                Control Center
              </span>
              <Link
                to="/settings"
                onClick={() => setOpen(false)}
                className="text-[11.5px] font-medium text-[var(--accent-primary)] hover:underline outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)] rounded-locus-xs px-1"
              >
                Appearance Studio
              </Link>
            </div>

            {/* Notifications Quick Link */}
            <ControlCenterNotificationsRow onOpen={() => setOpen(false)} />

            {/* #1 Top Tile: Workspace Switcher (Focus Modes) */}
            <div
              data-testid="control-center-workspace-card"
              className="mb-2.5 rounded-locus-md border border-[rgba(28,25,23,0.08)] bg-[rgba(28,25,23,0.045)] p-3 dark:border-white/[0.08] dark:bg-white/[0.06]"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--text-primary)]">
                  <LocusIcon name="workspace" size={15} />
                  <span>Workspace</span>
                  {activeWorkspace ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--accent-primary)]">
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: activeWorkspace.badge_color }}
                      />
                      <span className="max-w-[96px] truncate">{activeWorkspace.name}</span>
                    </span>
                  ) : null}
                </span>
                <button
                  type="button"
                  data-testid="control-center-new-workspace-btn"
                  onClick={() => {
                    setOpen(false);
                    setNewWsOpen(true);
                  }}
                  className="inline-flex items-center gap-0.5 rounded-locus-sm px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[rgba(28,25,23,0.06)] hover:text-[var(--text-primary)] dark:hover:bg-white/[0.08] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  <span>New</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {workspaceOrder.map((id) => {
                  const ws = workspaces[id];
                  if (!ws) return null;
                  const isActive = activeWorkspaceId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      data-testid={`control-center-ws-${id}`}
                      aria-pressed={isActive}
                      onClick={() => setActiveWorkspace(id)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
                        isActive
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] font-semibold text-[var(--accent-primary)]'
                          : 'border-[rgba(28,25,23,0.08)] bg-[rgba(253,252,248,0.75)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] dark:border-white/[0.08] dark:bg-white/[0.05]',
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: ws.badge_color }}
                      />
                      <span className="max-w-[115px] truncate">{ws.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Quick Focus Starter */}
            <div className="rounded-locus-md border border-[rgba(28,25,23,0.08)] bg-[rgba(28,25,23,0.045)] p-3 dark:border-white/[0.08] dark:bg-white/[0.06]">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--text-primary)]">
                  <Timer
                    className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                    aria-hidden="true"
                  />
                  <span>Quick Focus</span>
                </span>
                {pomoIsRunning ? (
                  <button
                    type="button"
                    onClick={pausePomo}
                    className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)]"
                  >
                    Pause
                  </button>
                ) : null}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {CONTROL_CENTER_FOCUS_PRESETS.map((preset) => {
                  const isCurrent = pomoMode === preset.id && pomoIsRunning;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleStartFocus(preset.id)}
                      className={cn(
                        'rounded-locus-sm border py-1.5 font-mono text-xs font-semibold tabular-nums transition-all duration-150 active:scale-[0.95] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
                        isCurrent
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--accent-primary)_35%,transparent)]'
                          : 'border-[rgba(28,25,23,0.08)] bg-[rgba(253,252,248,0.8)] text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--text-primary)] dark:border-white/[0.08] dark:bg-white/[0.05]',
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Audio & System Switches (AppleSwitch Tonal Tiles) */}
            <div className="mt-2.5 space-y-2 rounded-locus-md border border-[rgba(28,25,23,0.08)] bg-[rgba(28,25,23,0.045)] p-3 dark:border-white/[0.08] dark:bg-white/[0.06]">
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={togglePlay}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)] rounded-locus-xs"
                >
                  <span
                    className={cn(
                      'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-locus-xs',
                      isPlaying
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'bg-[rgba(28,25,23,0.06)] text-[var(--text-secondary)] dark:bg-white/[0.08]',
                    )}
                  >
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium text-[var(--text-primary)]">
                      {activeTrack?.title ?? 'Focus Music'}
                    </span>
                    <span className="block text-[11px] text-[var(--text-muted)]">
                      {isPlaying ? 'Playing now' : 'Paused'}
                    </span>
                  </span>
                </button>
                <AppleSwitch
                  size="sm"
                  checked={isPlaying}
                  onChange={() => togglePlay()}
                  ariaLabel="Toggle Focus Music"
                />
              </div>

              <div className="h-px bg-[rgba(28,25,23,0.07)] dark:bg-white/[0.07]" />

              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span
                    className={cn(
                      'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-locus-xs',
                      ambientLive
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'bg-[rgba(28,25,23,0.06)] text-[var(--text-secondary)] dark:bg-white/[0.08]',
                    )}
                  >
                    <CloudRain className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-[var(--text-primary)]">
                      Ambient Soundscape
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {ambientLive
                        ? `${activeAmbientCount} layer${activeAmbientCount === 1 ? '' : 's'} active`
                        : 'Off · Tap for Rain'}
                    </div>
                  </div>
                </div>
                <AppleSwitch
                  size="sm"
                  checked={ambientLive}
                  onChange={() => handleToggleAmbient()}
                  ariaLabel="Toggle Ambient Soundscape"
                />
              </div>

              <div className="h-px bg-[rgba(28,25,23,0.07)] dark:bg-white/[0.07]" />

              <div
                data-testid="tophud-control-center-fullscreen-btn"
                className="flex items-center justify-between gap-3"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span
                    className={cn(
                      'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-locus-xs',
                      isFullscreen
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'bg-[rgba(28,25,23,0.06)] text-[var(--text-secondary)] dark:bg-white/[0.08]',
                    )}
                  >
                    {isFullscreen ? (
                      <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-[var(--text-primary)]">
                      Fullscreen Mode
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {isFullscreen ? 'Active · Press Esc to exit' : 'Distraction-free view'}
                    </div>
                  </div>
                </div>
                <AppleSwitch
                  size="sm"
                  checked={isFullscreen}
                  onChange={() => void handleToggleFullscreen()}
                  ariaLabel="Toggle Fullscreen Mode"
                />
              </div>

              <div className="h-px bg-[rgba(28,25,23,0.07)] dark:bg-white/[0.07]" />

              <div
                data-testid="tophud-control-center-battery-saver-row"
                className="flex items-center justify-between gap-3"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span
                    className={cn(
                      'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-locus-xs',
                      batterySaverMode
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : 'bg-[rgba(28,25,23,0.06)] text-[var(--text-secondary)] dark:bg-white/[0.08]',
                    )}
                  >
                    <BatteryCharging className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-[var(--text-primary)]">
                      Battery Saver
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {batterySaverMode
                        ? 'Cool mode · Blur & heavy FX off'
                        : 'Standard · Full Liquid Glass'}
                    </div>
                  </div>
                </div>
                <AppleSwitch
                  size="sm"
                  checked={batterySaverMode}
                  onChange={setBatterySaverMode}
                  ariaLabel="Toggle Battery Saver Cool Mode"
                />
              </div>
            </div>

            {/* 4. Theme Polarity & Surface Finish */}
            <div className="mt-2.5 rounded-locus-md border border-[rgba(28,25,23,0.08)] bg-[rgba(28,25,23,0.045)] p-3 dark:border-white/[0.08] dark:bg-white/[0.06]">
              <div className="mb-2 text-[11.5px] font-semibold text-[var(--text-primary)]">
                Theme Polarity
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setColorMode('light')}
                  className={cn(
                    'inline-flex items-center justify-center gap-1.5 rounded-locus-sm border py-1.5 text-xs font-semibold transition-colors outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
                    colorMode === 'light'
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                      : 'border-[rgba(28,25,23,0.08)] bg-[rgba(253,252,248,0.8)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] dark:border-white/[0.08] dark:bg-white/[0.05]',
                  )}
                >
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Light</span>
                </button>
                <button
                  type="button"
                  onClick={() => setColorMode('extra-dark')}
                  className={cn(
                    'inline-flex items-center justify-center gap-1.5 rounded-locus-sm border py-1.5 text-xs font-semibold transition-colors outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
                    colorMode === 'extra-dark'
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                      : 'border-[rgba(28,25,23,0.08)] bg-[rgba(253,252,248,0.8)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] dark:border-white/[0.08] dark:bg-white/[0.05]',
                  )}
                >
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>OLED Dark</span>
                </button>
              </div>

              <div className="mt-2 grid grid-cols-3 gap-1">
                {SURFACE_FINISHES.map((finish) => {
                  const active = surfaceFinish === finish.id;
                  return (
                    <button
                      key={finish.id}
                      type="button"
                      onClick={() => setSurfaceFinish(finish.id)}
                      className={cn(
                        'truncate rounded-locus-xs border px-1.5 py-1 text-[11px] font-medium transition-colors outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
                        active
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                          : 'border-transparent bg-[rgba(253,252,248,0.65)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] dark:bg-white/[0.05]',
                      )}
                    >
                      {finish.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          </LiquidGlassSurface>
        ) : null}
      </AnimatePresence>

      <BottomSheet
        open={newWsOpen}
        onClose={() => {
          setNewWsOpen(false);
          setNewWsError(null);
        }}
        title="New Workspace"
        description="Create a focused space for a semester, exam, or skill track."
      >
        <form onSubmit={(e) => void handleCreateWorkspaceSubmit(e)} className="space-y-4">
          <div>
            <label
              htmlFor="control-center-new-workspace-name"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Workspace name
            </label>
            <input
              id="control-center-new-workspace-name"
              type="text"
              value={newWsName}
              onChange={(e) => {
                setNewWsName(e.target.value);
                setNewWsError(null);
              }}
              placeholder="e.g. GATE 2027, Semester 6"
              autoFocus
              className="h-11 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)]"
            />
            {newWsError ? (
              <p role="alert" className="mt-1.5 text-xs text-rose-400">
                {newWsError}
              </p>
            ) : null}
          </div>

          <div>
            <span className="mb-2 block text-xs font-medium text-[var(--text-secondary)]">
              Accent marker
            </span>
            <div className="flex flex-wrap gap-2.5">
              {CONTROL_CENTER_BADGE_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Select color ${hex}`}
                  onClick={() => setNewWsColor(hex)}
                  className={cn(
                    'h-8 w-8 rounded-full border-2 transition-transform hover:scale-105',
                    newWsColor === hex
                      ? 'scale-110 border-[var(--text-primary)]'
                      : 'border-transparent',
                  )}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <FlowButton variant="ghost" onClick={() => setNewWsOpen(false)}>
              Cancel
            </FlowButton>
            <FlowButton type="submit" variant="accent">
              Create Workspace
            </FlowButton>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}

function getUserInitials(name: string | null | undefined): string {
  const cleaned = (name ?? '').trim();
  if (!cleaned) return 'M';
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Profile Avatar button opening user menu:
 * - Settings
 * - Appearance Studio
 * - Sync Status
 * - Sign Out
 */
export function TopHudUserMenu() {
  const navigate = useNavigate();
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });

  const [open, setOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const user = useAuthStore((s) => s.user);
  const profile = useAuthStore((s) => s.profile);
  const isAnonymous = useAuthStore((s) => s.isAnonymous);
  const isDemoMode = useAuthStore((s) => s.isDemoMode);
  const signOut = useAuthStore((s) => s.signOut);

  const syncState = useBatchStore((s) => s.syncState);
  const pendingSyncCount = useBatchStore((s) => s.pendingSyncCount);

  const customAvatarUrl = useThemeStore((s) => s.avatarUrl);
  const displayNameOverride = useThemeStore((s) => s.displayNameOverride);
  const dailyGoalMins = useThemeStore((s) => s.dailyGoalMins);
  const focusSessions = useCommandStore((s) => s.focusSessions);

  const resolvedAvatar = customAvatarUrl ?? profile?.avatar_url ?? null;
  const resolvedName =
    displayNameOverride ||
    profile?.display_name ||
    user?.displayName ||
    (isAnonymous ? 'Guest' : 'Scholar');

  useEffect(() => {
    setAvatarFailed(false);
  }, [resolvedAvatar]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        ref.current &&
        !ref.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const todayFocusMins = useMemo(() => {
    const todayKey = toLocalIsoDate(new Date());
    let total = 0;
    for (const s of focusSessions) {
      if (s.duration_mins <= 0) continue;
      if (toLocalIsoDate(new Date(s.completed_at)) === todayKey) {
        total += s.duration_mins;
      }
    }
    return total;
  }, [focusSessions]);

  const goalTargetMins = Math.max(15, dailyGoalMins || 90);

  const isOffline =
    (typeof navigator !== 'undefined' && navigator.onLine === false) || syncState === 'offline';

  const syncStatusLabel = isOffline
    ? 'Offline (Saved Locally)'
    : syncState === 'saving'
      ? 'Syncing...'
      : isDemoMode || isAnonymous
        ? 'Local Storage Active'
        : pendingSyncCount > 0
          ? `${pendingSyncCount} Pending Sync`
          : 'Cloud Synced';

  const handleSignOut = async () => {
    setOpen(false);
    await signOut();
    void navigate({ to: '/auth', replace: true });
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        data-testid="tophud-profile-avatar"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Account menu (${resolvedName}, ${todayFocusMins} of ${goalTargetMins} min goal)`}
        title={`${resolvedName} · ${todayFocusMins}/${goalTargetMins}m today`}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'relative inline-flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] transition-transform duration-150 hover:scale-[1.05] active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]',
          (open || pathname === '/settings') && 'ring-2 ring-[var(--accent-border)]',
        )}
      >
        <span className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-full text-[11px] font-bold tracking-tight text-[var(--accent-primary)]">
          {resolvedAvatar && !avatarFailed ? (
            <img
              src={resolvedAvatar}
              alt={resolvedName}
              onError={() => setAvatarFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="leading-none">{getUserInitials(resolvedName)}</span>
          )}
        </span>
      </button>

      {typeof document !== 'undefined'
        ? createPortal(
            <AnimatePresence>
              {open ? (
                <motion.div
                  ref={menuRef}
                  role="menu"
                  aria-label="User menu"
                  data-testid="tophud-user-menu-popover"
                  initial={{ opacity: 0, y: 6, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.96 }}
                  transition={{
                    type: 'spring',
                    stiffness: 420,
                    damping: 22,
                  }}
                  className="locus-overlay-safe !fixed right-3 top-14 z-[70] w-[232px] max-w-[calc(100vw-24px)] max-h-[calc(100dvh-76px)] overflow-y-auto rounded-[var(--radius-card)] p-2"
                >
            {/* User Identity Header */}
            <div className="mb-1.5 border-b border-[var(--border-subtle)] px-2.5 py-2">
              <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                {resolvedName}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-[var(--text-secondary)]">
                {user?.email ?? (isAnonymous ? 'Guest Session' : 'Local Workspace')}
              </p>
              <p className="mt-1 font-mono text-[10.5px] tabular-nums text-[var(--accent-primary)]">
                {todayFocusMins} / {goalTargetMins} min focus goal today
              </p>
            </div>

            <div className="space-y-0.5">
              <Link
                to="/settings"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex w-full items-center gap-2.5 rounded-locus-sm px-2.5 py-2 text-xs font-medium text-[var(--text-primary)] transition-all duration-150 hover:bg-[var(--bg-pill-active)] active:scale-[0.96]"
              >
                <Settings
                  className="h-3.5 w-3.5 text-[var(--text-secondary)]"
                  aria-hidden="true"
                />
                <span>Settings</span>
              </Link>

              <Link
                to="/themes/create"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex w-full items-center gap-2.5 rounded-locus-sm px-2.5 py-2 text-xs font-medium text-[var(--text-primary)] transition-all duration-150 hover:bg-[var(--bg-pill-active)] active:scale-[0.96]"
              >
                <Palette
                  className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                  aria-hidden="true"
                />
                <span>Appearance Studio</span>
              </Link>

              {/* Sync Status Row */}
              <div
                data-testid="tophud-user-sync-status"
                className="flex items-center justify-between gap-2 rounded-locus-sm px-2.5 py-2 text-xs text-[var(--text-secondary)]"
              >
                <span className="inline-flex items-center gap-2.5">
                  {isOffline ? (
                    <CloudOff className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                  ) : syncState === 'saving' ? (
                    <RefreshCw
                      className="h-3.5 w-3.5 animate-spin text-[var(--accent-primary)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Cloud className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                  )}
                  <span>Sync Status</span>
                </span>
                <span className="text-[10.5px] font-medium text-[var(--text-primary)]">
                  {syncStatusLabel}
                </span>
              </div>
            </div>

            <div className="mt-1.5 border-t border-[var(--border-subtle)] pt-1.5">
              <button
                type="button"
                role="menuitem"
                data-testid="tophud-signout-btn"
                onClick={() => void handleSignOut()}
                className="flex w-full items-center gap-2.5 rounded-locus-sm px-2.5 py-2 text-left text-xs font-semibold text-rose-400 transition-all duration-150 border border-transparent hover:bg-rose-500/15 hover:border-rose-500/30 active:scale-[0.96] dark:text-rose-300"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
                </motion.div>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </div>
  );
}

/**
 * Compact TopHud Sync Status pill + portal popover displaying storage mode
 * (Local-First Dexie vs Synced to Supabase), pending queue count, and 1-tap Sync Now.
 */
export function TopHudSyncPill() {
  const [open, setOpen] = useState(false);
  const [syncingNow, setSyncingNow] = useState(false);
  const [aiUsage, setAiUsage] = useState<AiUsageSummary>(() =>
    readAiUsageSnapshotSync(),
  );
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);

  const syncState = useBatchStore((s) => s.syncState);
  const pendingSyncCount = useBatchStore((s) => s.pendingSyncCount);
  const retryPendingSync = useBatchStore((s) => s.retryPendingSync);
  const isDemoMode = useAuthStore((s) => s.isDemoMode);
  const isAnonymous = useAuthStore((s) => s.isAnonymous);

  const isOffline =
    (typeof navigator !== 'undefined' && navigator.onLine === false) ||
    syncState === 'offline';

  const modeLabel =
    isOffline || isDemoMode || isAnonymous || !isSupabaseConfigured
      ? 'Local-First Dexie'
      : 'Synced to Supabase';

  useEffect(() => {
    if (!open) return;
    void getAiUsageSummary().then(setAiUsage);
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || popRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleSyncNow = async () => {
    setSyncingNow(true);
    try {
      await retryPendingSync();
    } finally {
      setSyncingNow(false);
    }
  };

  return (
    <div className="relative hidden sm:inline-flex">
      <button
        ref={triggerRef}
        type="button"
        data-testid="tophud-sync-pill"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-2.5 text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
      >
        {isOffline ? (
          <CloudOff className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
        ) : syncState === 'saving' || syncingNow ? (
          <RefreshCw
            className="h-3.5 w-3.5 animate-spin text-[var(--accent-primary)]"
            aria-hidden="true"
          />
        ) : (
          <Cloud
            className={cn(
              'h-3.5 w-3.5',
              isDemoMode || isAnonymous || !isSupabaseConfigured
                ? 'text-sky-500'
                : 'text-emerald-500',
            )}
            aria-hidden="true"
          />
        )}
        <span className="hidden xl:inline">{modeLabel}</span>
        {pendingSyncCount > 0 ? (
          <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-amber-600 dark:text-amber-300">
            {pendingSyncCount}
          </span>
        ) : null}
      </button>

      {typeof document !== 'undefined'
        ? createPortal(
            <AnimatePresence>
              {open ? (
                <motion.div
                  ref={popRef}
                  role="dialog"
                  aria-label="Sync and local cache status"
                  data-testid="tophud-sync-popover"
                  initial={{ opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.96 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                  className="locus-overlay-safe !fixed right-4 top-14 z-[70] w-[264px] max-w-[calc(100vw-24px)] rounded-[var(--radius-card)] p-3 text-xs shadow-2xl"
                >
                  <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                    <span className="font-semibold text-[var(--text-primary)]">
                      Sync &amp; Storage
                    </span>
                    <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                      {modeLabel}
                    </span>
                  </div>

                  <div className="mt-2.5 space-y-1.5 text-[11.5px]">
                    <div className="flex items-center justify-between text-[var(--text-secondary)]">
                      <span>Pending queue</span>
                      <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                        {pendingSyncCount}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[var(--text-secondary)]">
                      <span>AI cache hit rate</span>
                      <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                        {aiUsage.hitRatePct}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[var(--text-secondary)]">
                      <span>Today&apos;s AI calls</span>
                      <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                        {aiUsage.todayRequests}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center gap-2 border-t border-[var(--border-subtle)] pt-2.5">
                    <button
                      type="button"
                      data-testid="tophud-sync-now-btn"
                      disabled={syncingNow || isOffline}
                      onClick={() => void handleSyncNow()}
                      className="locus-accent-btn inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-locus-sm px-3 text-[11.5px] font-semibold disabled:opacity-50"
                    >
                      <RefreshCw
                        className={cn('h-3.5 w-3.5', syncingNow && 'animate-spin')}
                        aria-hidden="true"
                      />
                      <span>{syncingNow ? 'Syncing…' : 'Sync Now'}</span>
                    </button>
                    <Link
                      to="/settings"
                      onClick={() => setOpen(false)}
                      className="inline-flex min-h-[34px] items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      Transparency
                    </Link>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </div>
  );
}
