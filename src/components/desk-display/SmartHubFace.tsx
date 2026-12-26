import {StudyTasks} from '@/components/command/StudyTasks'
import {HabitStamp} from '@/components/habits/HabitStamp'
import {TimeBlocks} from '@/components/schedule/TimeBlocks'
import {StudyCassette} from '@/components/music/StudyCassette'
import {StandbyExam} from '@/components/countdowns/ExamCountdownCard'
import { useEffect, useMemo, useState } from 'react';
import {
  CloudRain,
  Coffee,
  Columns2,
  Columns3,
  Droplets,
  Eye,
  Moon,
  Pause,
  Pin,
  Play,
  RotateCcw,
  Sun,
  Timer,
  Wind,
} from 'lucide-react';
import {
  computeBreathing478Phase,
  resolveTimeOfDayAtmosphere,
} from '@/components/desk-display/deskDisplayUtils';
import { toLocalIsoDate } from '@/lib/habitUtils';
import {
  AMBIENT_CHANNELS,
  AMBIENT_PRESETS,
  formatClockTime,
  type AmbientChannelId,
} from '@/lib/musicUtils';
import { cn } from '@/lib/utils';
import { useCommandStore } from '@/stores/useCommandStore';
import { useDeskDisplayStore } from '@/stores/useDeskDisplayStore';
import { useMusicStore } from '@/stores/useMusicStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { useThemeStore } from '@/stores/useThemeStore';
export interface SmartHubFaceProps {
  now: Date;
  use24HourClock: boolean;
  nightDim: boolean;
  nightAccentHex?: string;
  embedded?: boolean;
}

export function SmartHubFace({
  now,
  use24HourClock,
  nightDim,
  nightAccentHex = '#D9822B',
  embedded = false,
}: SmartHubFaceProps) {
  const [leftMode, setLeftMode] = useState<'clock' | 'pomodoro'>('clock');
  const [macroNotice, setMacroNotice] = useState<string | null>(null);
  const [mixerOpen, setMixerOpen] = useState(false);
  const [breathingOpen, setBreathingOpen] = useState(false);
  const [breathElapsed, setBreathElapsed] = useState(0);
  const [eyeRestDismissedAt, setEyeRestDismissedAt] = useState<number>(() => Date.now());
  const [stickyIdx, setStickyIdx] = useState(0);

  const hubLayout = useDeskDisplayStore((s) => s.hubLayout);
  const setHubLayout = useDeskDisplayStore((s) => s.setHubLayout);
  const scratchpadText = useDeskDisplayStore((s) => s.scratchpadText);
  const setScratchpadText = useDeskDisplayStore((s) => s.setScratchpadText);
  const eyeRestReminderEnabled = useDeskDisplayStore((s) => s.eyeRestReminderEnabled);

  const dailyGoalMins = useThemeStore((s) => s.dailyGoalMins);

  const pomoTimeLeft = usePomodoroStore((s) => s.timeLeftSec);
  const pomoRunning = usePomodoroStore((s) => s.isRunning);
  const pomoMode = usePomodoroStore((s) => s.mode);
  const togglePomoRun = usePomodoroStore((s) => s.toggleRun);
  const setPomoMode = usePomodoroStore((s) => s.setMode);
  const startPomo = usePomodoroStore((s) => s.start);
  const resetPomo = usePomodoroStore((s) => s.reset);




  const focusSessions = useCommandStore((s) => s.focusSessions);
  const stickiesById = useCommandStore((s) => s.stickiesById);
  const stickyOrder = useCommandStore((s) => s.stickyOrder);


  const isPlaying = useMusicStore((s) => s.isPlaying);
  const togglePlay = useMusicStore((s) => s.togglePlay);

  const applyAmbientPreset = useMusicStore((s) => s.applyAmbientPreset);
  const ambientVolumes = useMusicStore((s) => s.ambientVolumes);
  const setAmbientChannel = useMusicStore((s) => s.setAmbientChannel);
  const isAmbientPaused = useMusicStore((s) => s.isAmbientPaused);

  useEffect(() => {
    if (!macroNotice) return;
    const t = window.setTimeout(() => setMacroNotice(null), 2600);
    return () => window.clearTimeout(t);
  }, [macroNotice]);

  useEffect(() => {
    if (!breathingOpen) {
      setBreathElapsed(0);
      return;
    }
    const id = window.setInterval(() => {
      setBreathElapsed((e) => e + 0.25);
    }, 250);
    return () => window.clearInterval(id);
  }, [breathingOpen]);



  const pinnedStickies = useMemo(() => {
    return stickyOrder
      .map((id) => stickiesById[id])
      .filter((n): n is NonNullable<typeof n> => Boolean(n))
      .slice(0, 6);
  }, [stickyOrder, stickiesById]);

  const activeSticky =
    pinnedStickies.length > 0
      ? pinnedStickies[stickyIdx % pinnedStickies.length]
      : null;

  // Today's focus minutes & 7-week (49-day) heatmap
  const { todayMins, heatmap49 } = useMemo(() => {
    const todayKey = toLocalIsoDate(now);
    const byDate = new Map<string, number>();
    let todayTotal = 0;
    for (const s of focusSessions) {
      if (s.duration_mins <= 0) continue;
      const key = toLocalIsoDate(new Date(s.completed_at));
      byDate.set(key, (byDate.get(key) ?? 0) + s.duration_mins);
      if (key === todayKey) todayTotal += s.duration_mins;
    }
    const cells: Array<{ key: string; level: 0 | 1 | 2 | 3 }> = [];
    for (let offset = 48; offset >= 0; offset -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
      const key = toLocalIsoDate(d);
      const mins = byDate.get(key) ?? 0;
      const level: 0 | 1 | 2 | 3 =
        mins >= 90 ? 3 : mins >= 45 ? 2 : mins > 0 ? 1 : 0;
      cells.push({ key, level });
    }
    return { todayMins: todayTotal, heatmap49: cells };
  }, [focusSessions, now]);

  const goalTargetMins = Math.max(15, dailyGoalMins || 90);
  const goalPct = Math.min(100, Math.round((todayMins / goalTargetMins) * 100));



  const rainActive = !isAmbientPaused && (ambientVolumes.rain ?? 0) > 0.05;
  const skyAtmosphere = useMemo(
    () => resolveTimeOfDayAtmosphere(now, rainActive),
    [now, rainActive],
  );
  const breath = computeBreathing478Phase(breathElapsed);

  const minsSinceEyeRest = Math.floor((now.getTime() - eyeRestDismissedAt) / 60_000);
  const showEyeRestAlert = eyeRestReminderEnabled && minsSinceEyeRest >= 20;



  const hours24 = now.getHours();
  const displayHour = use24HourClock
    ? String(hours24).padStart(2, '0')
    : String(hours24 % 12 || 12).padStart(2, '0');
  const displayMin = String(now.getMinutes()).padStart(2, '0');
  const ampm = hours24 >= 12 ? 'PM' : 'AM';
  const dateLabel = now.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  const runMacro = (macro: 'deep-50' | 'night-rev' | 'rain-lofi' | 'break-5') => {
    if (macro === 'deep-50') {
      setPomoMode('deep-work');
      startPomo();
      setLeftMode('pomodoro');
      setMacroNotice('Deep Focus 50m started');
      return;
    }
    if (macro === 'night-rev') {
      setPomoMode('pomodoro');
      startPomo();
      const embers = AMBIENT_PRESETS[1];
      if (embers) applyAmbientPreset(embers.mix);
      setLeftMode('pomodoro');
      setMacroNotice('Night Revision 25m + Embers');
      return;
    }
    if (macro === 'break-5') {
      setPomoMode('short-break');
      startPomo();
      setLeftMode('pomodoro');
      setEyeRestDismissedAt(Date.now());
      setMacroNotice('5m Break Time · Rest your eyes');
      return;
    }
    const rain = AMBIENT_PRESETS[0];
    if (rain) applyAmbientPreset(rain.mix);
    if (!isPlaying) togglePlay();
    setMacroNotice('Rain + Lofi cassette running');
  };

  const surfaceStyle = nightDim
    ? {
        borderColor: `${nightAccentHex}40`,
        backgroundColor: 'rgba(0,0,0,0.95)',
        color: nightAccentHex,
      }
    : undefined;
  const surfaceCls = nightDim
    ? ''
    : 'border-[var(--border-subtle)] bg-[var(--bg-card)]/90 text-[var(--text-primary)]';
  const mutedCls = nightDim ? 'opacity-65' : 'text-[var(--text-muted)]';

  const isTrio = hubLayout === 'trio' && !embedded;

  return (
    <div
      data-testid="desk-face-hub"
      data-hub-layout={hubLayout}
      className={cn(
        'mx-auto flex w-full flex-col gap-4',
        embedded ? 'max-w-full p-3.5' : 'max-w-7xl px-4 pt-16 pb-8 sm:px-8',
      )}
    >
      {/* Subtle 20-20-20 Eye-Rest & Hydration Reminder Banner */}
      {showEyeRestAlert ? (
        <div
          role="status"
          data-testid="desk-eye-rest-banner"
          style={surfaceStyle}
          className={cn(
            'flex flex-wrap items-center justify-between gap-3 rounded-locus-md border px-4 py-2.5 text-xs',
            surfaceCls,
          )}
        >
          <div className="flex items-center gap-2.5">
            <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              <strong>20-20-20 Eye Rest &amp; Hydration:</strong> Look 20 feet away for 20 seconds and take a sip of water.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setEyeRestDismissedAt(Date.now())}
            className="inline-flex items-center gap-1 rounded-full border border-current/25 px-3 py-1 text-[11px] font-semibold transition hover:bg-current/10"
          >
            <Droplets className="h-3 w-3" aria-hidden="true" />
            <span>Done · Reset 20m</span>
          </button>
        </div>
      ) : null}

      {/* Main Responsive Grid (Duo 2-col or Trio 3-col on Desktop) */}
      <div
        className={cn(
          'grid grid-cols-1 gap-4',
          embedded
            ? 'grid-cols-1'
            : isTrio
              ? 'lg:grid-cols-12 lg:gap-5'
              : 'lg:grid-cols-12 lg:gap-6',
        )}
      >
        {/* COLUMN 1: Giant Live Clock / Focus Timer + 4 1-Tap Study Macros + Breathing Pacer */}
        <section
          style={surfaceStyle}
          className={cn(
            'flex flex-col justify-between rounded-locus-lg border p-5 sm:p-7',
            isTrio ? 'lg:col-span-4' : 'lg:col-span-6',
            surfaceCls,
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-full border border-current/15 p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setLeftMode('clock')}
                className={cn(
                  'rounded-full px-3 py-1 transition',
                  leftMode === 'clock'
                    ? nightDim
                      ? 'bg-current/20'
                      : 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'opacity-65 hover:opacity-100',
                )}
              >
                Clock
              </button>
              <button
                type="button"
                onClick={() => setLeftMode('pomodoro')}
                className={cn(
                  'rounded-full px-3 py-1 transition',
                  leftMode === 'pomodoro'
                    ? nightDim
                      ? 'bg-current/20'
                      : 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'opacity-65 hover:opacity-100',
                )}
              >
                Focus Timer
              </button>
            </div>

            <div className="flex items-center gap-2">
              {!embedded ? (
                <div className="hidden items-center rounded-full border border-current/15 p-0.5 lg:inline-flex">
                  <button
                    type="button"
                    data-testid="desk-hub-duo-btn"
                    aria-label="2-column Duo grid"
                    title="Duo Grid"
                    onClick={() => setHubLayout('duo')}
                    className={cn(
                      'inline-flex h-6 w-6 items-center justify-center rounded-full transition',
                      hubLayout === 'duo'
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'opacity-60 hover:opacity-100',
                    )}
                  >
                    <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    data-testid="desk-hub-trio-btn"
                    aria-label="3-column Trio grid"
                    title="Trio Grid"
                    onClick={() => setHubLayout('trio')}
                    className={cn(
                      'inline-flex h-6 w-6 items-center justify-center rounded-full transition',
                      hubLayout === 'trio'
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'opacity-60 hover:opacity-100',
                    )}
                  >
                    <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : null}
              <span className={cn('text-xs font-medium', mutedCls)}>{dateLabel}</span>
            </div>
          </div>

          {/* Main Giant Readout OR Guided 4-7-8 Breathing Pacer */}
          {breathingOpen ? (
            <div
              data-testid="desk-breathing-pacer"
              className="my-6 flex flex-col items-center justify-center py-4 text-center"
            >
              <div className="relative flex h-40 w-40 items-center justify-center">
                <div
                  className="absolute inset-0 rounded-full border border-current/25 transition-transform duration-300"
                  style={{
                    transform: `scale(${breath.scale})`,
                    background: nightDim
                      ? `${nightAccentHex}18`
                      : 'var(--accent-soft)',
                  }}
                />
                <div className="relative z-10 text-center">
                  <p className="font-mono text-3xl font-bold tabular-nums">
                    {breath.phaseSecLeft}s
                  </p>
                  <p className="mt-1 text-xs font-semibold tracking-wider uppercase opacity-80">
                    {breath.label}
                  </p>
                </div>
              </div>
              <p className={cn('mt-3 text-[11px]', mutedCls)}>
                4s Inhale · 7s Hold · 8s Exhale
              </p>
              <button
                type="button"
                onClick={() => setBreathingOpen(false)}
                className="mt-3 rounded-full border border-current/20 px-3.5 py-1 text-xs font-medium transition hover:bg-current/10"
              >
                Return to Clock
              </button>
            </div>
          ) : (
            <div className="my-6 flex flex-col items-center justify-center text-center">
              {leftMode === 'clock' ? (
                <>
                  <div
                    className={cn(
                      'flex items-baseline gap-2 font-mono leading-none font-bold tracking-tight tabular-nums',
                      isTrio
                        ? 'text-[clamp(3.2rem,5.5vw,4.8rem)]'
                        : 'text-[clamp(3.8rem,9vw,6.4rem)]',
                    )}
                  >
                    <span>{displayHour}</span>
                    <span className="opacity-45">:</span>
                    <span>{displayMin}</span>
                    {!use24HourClock ? (
                      <span className="ml-1 text-lg font-semibold opacity-55 sm:text-xl">
                        {ampm}
                      </span>
                    ) : null}
                  </div>
                  <p className={cn('mt-3 text-xs tracking-widest uppercase', mutedCls)}>
                    {pomoRunning
                      ? `Focus sprint running · ${formatClockTime(pomoTimeLeft)}`
                      : 'Desk StandBy Ready'}
                  </p>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={togglePomoRun}
                    aria-label={pomoRunning ? 'Pause timer' : 'Start timer'}
                    className="group focus:outline-none"
                  >
                    <div
                      className={cn(
                        'font-mono leading-none font-bold tracking-tight tabular-nums transition group-hover:opacity-85',
                        isTrio
                          ? 'text-[clamp(3.2rem,5.5vw,4.6rem)]'
                          : 'text-[clamp(3.6rem,8.5vw,6rem)]',
                      )}
                    >
                      {formatClockTime(pomoTimeLeft)}
                    </div>
                  </button>
                  <div className="mt-5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={togglePomoRun}
                      className={cn(
                        'inline-flex h-10 items-center gap-2 rounded-full border px-5 text-xs font-semibold transition active:scale-95',
                        nightDim
                          ? 'border-current/45 bg-current/15'
                          : 'locus-accent-btn border-transparent',
                      )}
                    >
                      {pomoRunning ? (
                        <>
                          <Pause className="h-3.5 w-3.5 fill-current" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5 fill-current" />
                          <span>Start {pomoMode === 'deep-work' ? '50m' : 'Focus'}</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={resetPomo}
                      aria-label="Reset focus timer"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-current/20 opacity-75 transition hover:opacity-100"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* 4 1-Tap Study Routine Macros + Guided Breathing Toggle */}
          <div className="space-y-2.5 border-t border-current/10 pt-4">
            <div className="flex items-center justify-between text-[11px]">
              <span className={cn('font-semibold tracking-wider uppercase', mutedCls)}>
                1-Tap Study Routines
              </span>
              {macroNotice ? (
                <span className="font-medium text-emerald-400">{macroNotice}</span>
              ) : (
                <button
                  type="button"
                  data-testid="desk-breathing-toggle"
                  onClick={() => setBreathingOpen((o) => !o)}
                  className="inline-flex items-center gap-1 rounded-full border border-current/15 px-2.5 py-0.5 text-[10px] font-semibold transition hover:bg-current/10"
                >
                  <Wind className="h-3 w-3" aria-hidden="true" />
                  <span>{breathingOpen ? 'Close 4-7-8' : '4-7-8 Breathe'}</span>
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <button
                type="button"
                data-testid="desk-macro-deep-50"
                onClick={() => runMacro('deep-50')}
                className="flex flex-col items-start gap-1 rounded-locus-md border border-current/15 bg-current/[0.03] px-3 py-2 text-left transition hover:border-current/35"
              >
                <Timer className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="text-[11px] font-semibold">Deep 50m</span>
              </button>
              <button
                type="button"
                data-testid="desk-macro-night-rev"
                onClick={() => runMacro('night-rev')}
                className="flex flex-col items-start gap-1 rounded-locus-md border border-current/15 bg-current/[0.03] px-3 py-2 text-left transition hover:border-current/35"
              >
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="text-[11px] font-semibold">Night Rev</span>
              </button>
              <button
                type="button"
                data-testid="desk-macro-rain-lofi"
                onClick={() => runMacro('rain-lofi')}
                className="flex flex-col items-start gap-1 rounded-locus-md border border-current/15 bg-current/[0.03] px-3 py-2 text-left transition hover:border-current/35"
              >
                <CloudRain className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="text-[11px] font-semibold">Rain + Lofi</span>
              </button>
              <button
                type="button"
                data-testid="desk-macro-break-5"
                onClick={() => runMacro('break-5')}
                className="flex flex-col items-start gap-1 rounded-locus-md border border-current/15 bg-current/[0.03] px-3 py-2 text-left transition hover:border-current/35"
              >
                <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="text-[11px] font-semibold">Break 5m</span>
              </button>
            </div>
          </div>
        </section>

        {/* COLUMN 2: Schedule, Countdown, Mini Cassette + Ambient Quick-Mixer, Top 3 Tasks */}
        <div
          className={cn(
            'grid grid-cols-1 gap-4 sm:grid-cols-2',
            isTrio ? 'lg:col-span-4' : 'lg:col-span-6',
          )}
        >
          {/* Next Scheduled Study Block */}
          <div style={surfaceStyle} className={cn('rounded-locus-lg border p-4 sm:p-5', surfaceCls)}>
            <TimeBlocks now={now}/>
          </div>

          {/* Exam countdown */}
          <div style={surfaceStyle} className={cn('rounded-locus-lg border p-4 sm:p-5', surfaceCls)}>
            <StandbyExam now={now}/>
          </div>

          {/* Live Mini Cassette Controls + Expandable Ambient Soundscape Quick-Mixer */}
          <div
            style={surfaceStyle}
            className={cn('rounded-locus-lg border p-4 sm:col-span-2 sm:p-5', surfaceCls)}
          >
            <StudyCassette/>
            <button className="mt-2 min-h-9" data-testid="desk-ambient-mixer-toggle" onClick={()=>setMixerOpen(!mixerOpen)}>Ambient mixer</button>

            {mixerOpen ? (
              <div
                data-testid="desk-ambient-mixer-drawer"
                className="mt-4 grid grid-cols-1 gap-2 border-t border-current/10 pt-3 sm:grid-cols-2"
              >
                {AMBIENT_CHANNELS.map((ch) => {
                  const val = Math.round((ambientVolumes[ch.id] ?? 0) * 100);
                  return (
                    <label
                      key={ch.id}
                      className="flex items-center justify-between gap-2 text-[11px]"
                    >
                      <span className="w-20 truncate font-medium opacity-80">
                        {ch.label}
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={val}
                        onChange={(e) =>
                          setAmbientChannel(
                            ch.id as AmbientChannelId,
                            Number(e.target.value) / 100,
                          )
                        }
                        className="h-1.5 flex-1 accent-[var(--accent-primary)]"
                      />
                      <span className="w-7 text-right font-mono text-[10px] tabular-nums opacity-65">
                        {val}%
                      </span>
                    </label>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* Tasks */}
          <div
            style={surfaceStyle}
            className={cn('rounded-locus-lg border p-4 sm:col-span-2 sm:p-5', surfaceCls)}
          >
            <StudyTasks wide/>
          </div>
        </div>

        {/* COLUMN 3 (or Full-Width Bottom Row in Duo Mode): Productivity Insights + Atmosphere + Notes */}
        {!embedded ? (
          <div
            className={cn(
              'grid grid-cols-1 gap-4',
              isTrio ? 'lg:col-span-4' : 'sm:grid-cols-2 lg:col-span-12 lg:grid-cols-4',
            )}
          >
            {/* Today's Focus Hours vs Daily Goal Meter + 7-Week Heatmap */}
            <div style={surfaceStyle} className={cn('rounded-locus-lg border p-4 sm:p-5', surfaceCls)}>
              <div className="flex items-center justify-between text-[11px] font-semibold tracking-wider uppercase opacity-70">
                <span>Focus Goal</span>
                <span className="font-mono tabular-nums">
                  {todayMins}m / {goalTargetMins}m
                </span>
              </div>
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-current/12">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${goalPct}%`,
                    backgroundColor: nightDim ? nightAccentHex : 'var(--accent-primary)',
                  }}
                />
              </div>
              <p className="mt-3 text-[10px] font-semibold tracking-wider uppercase opacity-60">
                7-Week Consistency
              </p>
              <div className="mt-1.5 grid grid-cols-7 gap-1">
                {heatmap49.map((cell) => (
                  <span
                    key={cell.key}
                    title={cell.key}
                    className="aspect-square rounded-[3px]"
                    style={{
                      backgroundColor: nightDim ? nightAccentHex : 'var(--accent-primary)',
                      opacity:
                        cell.level === 0
                          ? 0.09
                          : cell.level === 1
                            ? 0.35
                            : cell.level === 2
                              ? 0.65
                              : 0.95,
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Live Habit Streak Rings */}
            <div style={surfaceStyle} className={cn('rounded-locus-lg border p-4 sm:p-5', surfaceCls)}>
              <HabitStamp now={now}/>
            </div>

            {/* Live Time-of-Day Sky Card + Pinned Sticky Note Viewer */}
            <div className="flex flex-col gap-4">
              <div
                className="relative overflow-hidden rounded-locus-lg border border-white/15 p-4 text-white"
                style={{
                  background: nightDim ? '#070402' : skyAtmosphere.skyGradient,
                  borderColor: nightDim ? `${nightAccentHex}40` : undefined,
                  color: nightDim ? nightAccentHex : '#FFFFFF',
                }}
              >
                <div className="flex items-center justify-between text-[10px] font-semibold tracking-wider uppercase opacity-80">
                  <span className="inline-flex items-center gap-1">
                    {rainActive ? (
                      <CloudRain className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    Atmosphere
                  </span>
                  <span>{Math.round(skyAtmosphere.solarAngleDeg)}°</span>
                </div>
                <p className="mt-2 font-display text-sm font-semibold">
                  {skyAtmosphere.label}
                </p>
                <p className="mt-0.5 text-[11px] opacity-80">
                  {skyAtmosphere.subtitle}
                </p>
              </div>

              {/* Pinned Sticky Note Viewer */}
              <div
                style={surfaceStyle}
                className={cn('flex-1 rounded-locus-lg border p-4', surfaceCls)}
              >
                <div className="flex items-center justify-between text-[10px] font-semibold tracking-wider uppercase opacity-70">
                  <span className="inline-flex items-center gap-1">
                    <Pin className="h-3 w-3" aria-hidden="true" />
                    Pinned Note
                  </span>
                  {pinnedStickies.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => setStickyIdx((i) => i + 1)}
                      className="rounded px-1.5 py-0.5 text-[10px] hover:bg-current/10"
                    >
                      Next →
                    </button>
                  ) : null}
                </div>
                {activeSticky ? (
                  <div className="mt-2">
                    <p className="truncate text-xs font-semibold">
                      {activeSticky.title}
                    </p>
                    {activeSticky.body ? (
                      <p className={cn('mt-0.5 line-clamp-2 text-[11px] leading-relaxed', mutedCls)}>
                        {activeSticky.body}
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <p className={cn('mt-2 text-xs', mutedCls)}>
                    Pin notes on your Sticky Wall to glance at them here.
                  </p>
                )}
              </div>
            </div>

            {/* Quick Scratchpad Note */}
            <div style={surfaceStyle} className={cn('flex flex-col rounded-locus-lg border p-4 sm:p-5', surfaceCls)}>
              <div className="flex items-center justify-between text-[11px] font-semibold tracking-wider uppercase opacity-70">
                <span>Desk Scratchpad</span>
                {scratchpadText.trim() ? (
                  <button
                    type="button"
                    onClick={() => setScratchpadText('')}
                    className="text-[10px] opacity-65 hover:opacity-100"
                  >
                    Clear
                  </button>
                ) : null}
              </div>
              <textarea
                data-testid="desk-scratchpad-input"
                value={scratchpadText}
                onChange={(e) => setScratchpadText(e.target.value)}
                placeholder="Jot a formula, page number, or quick reminder..."
                rows={5}
                className="mt-2.5 flex-1 resize-none rounded-locus-sm border border-current/12 bg-current/[0.02] p-2.5 text-xs leading-relaxed focus:border-current/35 focus:outline-none"
              />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
