import {StudyTasks} from '@/components/command/StudyTasks'
import {HabitStamp} from '@/components/habits/HabitStamp'
import {TimeBlocks} from '@/components/schedule/TimeBlocks'
import {StudyCassette} from '@/components/music/StudyCassette'
import {StandbyExam} from '@/components/countdowns/ExamCountdownCard'
import {StudyQuote} from '@/components/quotes/StudyQuote'
import {WebShortcutsWidget} from '@/components/widgets/WebShortcutsWidget'
import {DailyConceptWidget} from '@/components/widgets/DailyConceptWidget'
import {SmartWidgetStack} from '@/components/widgets/SmartWidgetStack'
import {getWidgetSkinStyle} from '@/components/widgets/widgetSkins'
import { useEffect, useMemo, useState } from 'react';
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';
import {
  ArrowLeft,
  ArrowRight,
  Battery,
  CloudSun,
  Moon,
  RotateCcw,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  computeDayProgressPercent,
  computeMoonPhaseMeta,
  computeYearProgressPercent,
  DESK_MODULE_CATALOG,
  resolveCityWeatherFallback,
  type CityWeatherSnapshot,
} from '@/components/desk-display/deskDisplayUtils';
import { MechanicalFlipClock } from '@/components/desk-display/MechanicalFlipClock';
import { MultiPhotoFrameView } from '@/components/desk-display/MultiPhotoFrameView';
import { toLocalIsoDate } from '@/lib/habitUtils';
import { useCommandStore } from '@/stores/useCommandStore';
import { useDeskBotStore } from '@/stores/useDeskBotStore';
import {
  useDeskDisplayStore,
  type DeskModuleInstance,
  type DeskModuleSize,
} from '@/stores/useDeskDisplayStore';
import { useMusicStore } from '@/stores/useMusicStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
interface ModularWidgetGridProps {
  embedded?: boolean;
}


function safeEvalSimpleMath(expr: string): string {
  const cleaned = expr.replace(/[^0-9+\-*/.() ]/g, '').trim();
  if (!cleaned) return '0';
  try {
    // Parse basic arithmetic tokens safely without eval
    const match = cleaned.match(/^(-?\d+(?:\.\d+)?)\s*([+\-*/])\s*(-?\d+(?:\.\d+)?)$/);
    if (!match) {
      const n = Number(cleaned);
      return Number.isFinite(n) ? String(Math.round(n * 1000) / 1000) : '0';
    }
    const a = Number(match[1]);
    const op = match[2];
    const b = Number(match[3]);
    let res = 0;
    if (op === '+') res = a + b;
    else if (op === '-') res = a - b;
    else if (op === '*') res = a * b;
    else if (op === '/') res = b !== 0 ? a / b : 0;
    return Number.isFinite(res) ? String(Math.round(res * 1000) / 1000) : '0';
  } catch {
    return '0';
  }
}

export function ModularWidgetGrid({ embedded = false }: ModularWidgetGridProps) {
  const activeSpace = useDeskDisplayStore((s) => s.activeSpace);
  const { requestDelete, dialogProps } = useDeleteConfirmation();
  const spaces = useDeskDisplayStore((s) => s.spaces);
  const einkPaperMode = useDeskDisplayStore((s) => s.einkPaperMode);
  const editLayoutMode = useDeskDisplayStore((s) => s.editLayoutMode);
  const setEditLayoutMode = useDeskDisplayStore((s) => s.setEditLayoutMode);
  const addModuleToActiveSpace = useDeskDisplayStore((s) => s.addModuleToActiveSpace);
  const removeModuleFromActiveSpace = useDeskDisplayStore(
    (s) => s.removeModuleFromActiveSpace,
  );
  const moveModuleInActiveSpace = useDeskDisplayStore((s) => s.moveModuleInActiveSpace);
  const resizeModuleInActiveSpace = useDeskDisplayStore(
    (s) => s.resizeModuleInActiveSpace,
  );

  const resetActiveSpaceModules = useDeskDisplayStore((s) => s.resetActiveSpaceModules);
  const widgetRotatorEnabled = useDeskDisplayStore((s) => s.widgetRotatorEnabled);
  const widgetRotatorSec = useDeskDisplayStore((s) => s.widgetRotatorSec);

  const showWeather = spaces[activeSpace]?.modules.some(m=>m.type==='weather-moon');
  const weatherCity = useDeskDisplayStore((s) => s.weatherCity);
  const scratchpadText = useDeskDisplayStore((s) => s.scratchpadText);
  const setScratchpadText = useDeskDisplayStore((s) => s.setScratchpadText);
  const tallyCount = useDeskDisplayStore((s) => s.tallyCount);
  const setTallyCount = useDeskDisplayStore((s) => s.setTallyCount);

  const setOledNightMode = useDeskDisplayStore((s) => s.setOledNightMode);


  const focusSessions = useCommandStore((s) => s.focusSessions);
  const stickiesById = useCommandStore((s) => s.stickiesById);
  const stickyOrder = useCommandStore((s) => s.stickyOrder);


  const isPlaying = useMusicStore((s) => s.isPlaying);
  const togglePlay = useMusicStore((s) => s.togglePlay);

  const setAmbientChannel = useMusicStore((s) => s.setAmbientChannel);

  const setPomoMode = usePomodoroStore((s) => s.setMode);
  const startPomo = usePomodoroStore((s) => s.start);

  const batteryLevelPct = useDeskBotStore((s) => s.batteryLevelPct);
  const isBatteryCharging = useDeskBotStore((s) => s.isBatteryCharging);

  const [now, setNow] = useState(() => new Date());
  const [rotatorIndex, setRotatorIndex] = useState(0);
  const [calcInput, setCalcInput] = useState('25 * 4');
  const [liveWeather, setLiveWeather] = useState<CityWeatherSnapshot>(() =>
    resolveCityWeatherFallback(weatherCity),
  );

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 5000);
    return () => window.clearInterval(id);
  }, []);

  // Optional ₹0 Open-Meteo fetch for coarse city coordinates with instant offline fallback
  useEffect(() => {
    if(!showWeather) return;
    const fallback = resolveCityWeatherFallback(weatherCity);
    setLiveWeather(fallback);
    const controller = new AbortController();
    fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${fallback.lat}&longitude=${fallback.lon}&current=temperature_2m,relative_humidity_2m`,
      { signal: controller.signal },
    )
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            current?: { temperature_2m?: number; relative_humidity_2m?: number };
          } | null,
        ) => {
          if (data?.current && typeof data.current.temperature_2m === 'number') {
            setLiveWeather((prev) => ({
              ...prev,
              tempC: Math.round(data.current!.temperature_2m!),
              humidityPct:
                typeof data.current?.relative_humidity_2m === 'number'
                  ? Math.round(data.current.relative_humidity_2m)
                  : prev.humidityPct,
            }));
          }
        },
      )
      .catch(() => {
        // Offline-first fallback already active
      });
    return () => controller.abort();
  }, [weatherCity,showWeather]);

  const spaceProfile = spaces[activeSpace] ?? spaces.study;
  const isEInk = einkPaperMode || activeSpace === 'eink-paper';
  const modules = spaceProfile.modules;

  useEffect(() => {
    if (!widgetRotatorEnabled || modules.length <= 1) return;
    const id = window.setInterval(() => {
      setRotatorIndex((i) => (i + 1) % modules.length);
    }, widgetRotatorSec * 1000);
    return () => window.clearInterval(id);
  }, [widgetRotatorEnabled, widgetRotatorSec, modules.length]);


  const todayIso = toLocalIsoDate(now);


  // 7-week (49-day) Study Consistency Heatmap matrix
  const heatmapCells = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of focusSessions) {
      if (s.duration_mins <= 0) continue;
      const d = s.completed_at.slice(0, 10);
      map.set(d, (map.get(d) ?? 0) + s.duration_mins);
    }
    const cells: Array<{ iso: string; mins: number }> = [];
    for (let i = 48; i >= 0; i -= 1) {
      const dt = new Date(now.getTime() - i * 86_400_000);
      const iso = toLocalIsoDate(dt);
      cells.push({ iso, mins: map.get(iso) ?? 0 });
    }
    return cells;
  }, [focusSessions, now]);

  // Daily / Weekly / Monthly focus stats
  const focusStats = useMemo(() => {
    let dayMins = 0;
    let weekMins = 0;
    let monthMins = 0;
    const weekAgoMs = now.getTime() - 7 * 86_400_000;
    const monthAgoMs = now.getTime() - 30 * 86_400_000;
    for (const s of focusSessions) {
      if (s.duration_mins <= 0) continue;
      const ms = Date.parse(s.completed_at);
      if (s.completed_at.slice(0, 10) === todayIso) dayMins += s.duration_mins;
      if (ms >= weekAgoMs) weekMins += s.duration_mins;
      if (ms >= monthAgoMs) monthMins += s.duration_mins;
    }
    return {
      dayHours: Math.round((dayMins / 60) * 10) / 10,
      weekHours: Math.round((weekMins / 60) * 10) / 10,
      monthHours: Math.round((monthMins / 60) * 10) / 10,
    };
  }, [focusSessions, now, todayIso]);


  const moonMeta = useMemo(() => computeMoonPhaseMeta(now), [now]);
  const dayPct = useMemo(() => computeDayProgressPercent(now), [now]);
  const yearPct = useMemo(() => computeYearProgressPercent(now), [now]);

  const stickyNotesList = useMemo(
    () =>
      stickyOrder
        .map((id) => stickiesById[id])
        .filter((n): n is NonNullable<typeof n> => Boolean(n)),
    [stickiesById, stickyOrder],
  );
  const pinnedSticky =
    stickyNotesList.find((n) => n.col_status === 'pinned' || n.col_status === 'doing') ??
    stickyNotesList[0];

  const colSpanClass = (size: DeskModuleSize) => {
    if (size === 'full') return 'col-span-1 sm:col-span-2 lg:col-span-4';
    if (size === '2x2') return 'col-span-1 sm:col-span-2 lg:col-span-2 row-span-2';
    if (size === '2x1') return 'col-span-1 sm:col-span-2 lg:col-span-2';
    return 'col-span-1';
  };

  const skin = useDeskDisplayStore(s=>s.widgetSkin);
  const surface = useDeskDisplayStore(s=>s.widgetSurfaceOpacity);
  const glow = useDeskDisplayStore(s=>s.widgetBorderGlowOpacity);
  const corners = useDeskDisplayStore(s=>s.widgetRadiusPreset);
  const {style, className:cardSurfaceClass}=getWidgetSkinStyle(skin,surface,glow,corners);

  const renderModuleBody = (mod: DeskModuleInstance) => {
    switch (mod.type) {
      case 'flip-clock':
        return (
          <MechanicalFlipClock
            embedded
            compact
            einkMode={isEInk}
            styleOverride="flip"
          />
        );

      case 'minimal-clock':
        return <MechanicalFlipClock embedded compact einkMode={isEInk} />;

      case 'photo-frame':
        return <MultiPhotoFrameView compact einkMode={isEInk} />;

      case 'lumi-visor':
        return null;

      case 'study-heatmap':
        return (
          <div className="flex h-full flex-col justify-between">
            <div className="flex items-center justify-between text-[11px] font-bold tracking-[0.18em] uppercase text-[var(--text-secondary)]">
              <span>7-Week Study Consistency</span>
              <span>{focusStats.weekHours}h / 7d</span>
            </div>
            <div className="my-2 grid grid-cols-7 gap-1">
              {heatmapCells.map((c) => {
                const bg = isEInk
                  ? c.mins > 0
                    ? 'bg-[#161616]'
                    : 'border border-[#161616]/40 bg-transparent'
                  : c.mins >= 90
                    ? 'bg-[var(--accent-primary)]'
                    : c.mins >= 35
                      ? 'bg-[var(--accent-primary)]/65'
                      : c.mins > 0
                        ? 'bg-[var(--accent-primary)]/35'
                        : 'border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]';
                return (
                  <div
                    key={c.iso}
                    title={`${c.iso}: ${c.mins}m focused`}
                    className={`h-3.5 rounded-[3px] ${bg}`}
                  />
                );
              })}
            </div>
            <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
              <span>49-day focus matrix</span>
              <span>Today: {focusStats.dayHours}h</span>
            </div>
          </div>
        );

      case 'exam-countdown': return <StandbyExam now={now}/>;
      case 'today-tasks': return <StudyTasks wide={mod.size!=='1x1'}/>;
      case 'next-schedule': return <TimeBlocks now={now}/>;
      case 'habit-rings': return <HabitStamp now={now}/>;
      case 'cassette-lyrics': return <StudyCassette/>;
      case 'web-shortcuts': return <WebShortcutsWidget/>;
      case 'daily-concept': return <DailyConceptWidget now={now}/>;
      case 'smart-stack': return <SmartWidgetStack id={mod.id} now={now}/>;
      case 'weather-moon':
        return (
          <div className="flex h-full flex-col justify-between">
            <div className="flex items-center justify-between text-[10px] font-bold tracking-[0.2em] uppercase text-[var(--text-secondary)]">
              <span>{liveWeather.city}</span>
              <CloudSun className="h-3.5 w-3.5" />
            </div>
            <div className="my-1 flex items-baseline justify-between">
              <span className="font-mono text-2xl font-extrabold tabular-nums">
                {liveWeather.tempC}°C
              </span>
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                RH {liveWeather.humidityPct}% · AQI {liveWeather.aqi}
              </span>
            </div>
            <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
              <span>☀ {liveWeather.sunrise} / {liveWeather.sunset}</span>
              <span className="flex items-center gap-1">
                <Moon className="h-3 w-3" />
                {moonMeta.label} ({moonMeta.illuminationPct}%)
              </span>
            </div>
          </div>
        );

      case 'daily-quote': return <StudyQuote now={now}/>;
      case 'focus-stats':
        return (
          <div className="flex h-full flex-col justify-between">
            <div className="text-[10px] font-bold tracking-[0.2em] uppercase text-[var(--text-secondary)]">
              Focus Session Summary
            </div>
            <div className="my-1.5 grid grid-cols-3 gap-2">
              <div className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2">
                <div className="text-[10px] text-[var(--text-muted)]">TODAY</div>
                <div className="font-mono text-lg font-extrabold">{focusStats.dayHours}h</div>
              </div>
              <div className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2">
                <div className="text-[10px] text-[var(--text-muted)]">7 DAYS</div>
                <div className="font-mono text-lg font-extrabold">{focusStats.weekHours}h</div>
              </div>
              <div className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2">
                <div className="text-[10px] text-[var(--text-muted)]">30 DAYS</div>
                <div className="font-mono text-lg font-extrabold">{focusStats.monthHours}h</div>
              </div>
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">
              {focusSessions.length} total deep work sessions logged
            </div>
          </div>
        );

      case 'routine-macros':
        return (
          <div className="flex h-full flex-col justify-between">
            <div className="flex items-center justify-between text-[10px] font-bold tracking-[0.2em] uppercase text-[var(--text-secondary)]">
              <span>1-Tap Stream-Deck Study Macros</span>
              <Zap className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            </div>
            <div className="my-1.5 grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPomoMode('pomodoro');
                  startPomo();
                }}
                className={`group rounded-locus-sm border p-2 text-left text-[11px] font-bold transition-transform active:scale-95 ${
                  isEInk
                    ? 'border-[#161616] text-[#161616] hover:bg-[#161616] hover:text-[#F4F2EC]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent-border)]'
                }`}
              >
                Deep Focus
                <span
                  className={`block text-[9px] font-normal ${
                    isEInk
                      ? 'text-[#4A4A4A] group-hover:text-[#F4F2EC]/80'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  Start Sprint
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOledNightMode(true);
                  setAmbientChannel('rain', 0.35);
                }}
                className={`group rounded-locus-sm border p-2 text-left text-[11px] font-bold transition-transform active:scale-95 ${
                  isEInk
                    ? 'border-[#161616] text-[#161616] hover:bg-[#161616] hover:text-[#F4F2EC]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent-border)]'
                }`}
              >
                Night Revision
                <span
                  className={`block text-[9px] font-normal ${
                    isEInk
                      ? 'text-[#4A4A4A] group-hover:text-[#F4F2EC]/80'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  OLED + Rain
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAmbientChannel('rain', 0.45);
                  if (!isPlaying) togglePlay();
                }}
                className={`group rounded-locus-sm border p-2 text-left text-[11px] font-bold transition-transform active:scale-95 ${
                  isEInk
                    ? 'border-[#161616] text-[#161616] hover:bg-[#161616] hover:text-[#F4F2EC]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent-border)]'
                }`}
              >
                Rain + Lofi
                <span
                  className={`block text-[9px] font-normal ${
                    isEInk
                      ? 'text-[#4A4A4A] group-hover:text-[#F4F2EC]/80'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  Side A + Side B
                </span>
              </button>
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">
              Instant study ritual launchpad
            </div>
          </div>
        );

      case 'tally-calculator':
        return (
          <div className="flex h-full flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between text-[10px] font-bold tracking-[0.2em] uppercase text-[var(--text-secondary)]">
              <span>Tally &amp; Calc</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setTallyCount(Math.max(0, tallyCount - 1))}
                  className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 text-xs font-bold text-[var(--text-primary)]"
                >
                  -
                </button>
                <span className="font-mono text-xs font-extrabold">{tallyCount}</span>
                <button
                  type="button"
                  onClick={() => setTallyCount(tallyCount + 1)}
                  className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 text-xs font-bold text-[var(--text-primary)]"
                >
                  +
                </button>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={calcInput}
                onChange={(e) => setCalcInput(e.target.value)}
                aria-label="Quick Calculator Expression"
                className="w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 font-mono text-xs text-[var(--text-primary)] focus:outline-none"
              />
              <span className="font-mono text-xs font-bold">
                ={safeEvalSimpleMath(calcInput)}
              </span>
            </div>
          </div>
        );

      case 'scratchpad':
        return (
          <div className="flex h-full flex-col justify-between">
            <div className="flex items-center justify-between text-[10px] font-bold tracking-[0.2em] uppercase text-[var(--text-secondary)]">
              <span>Desk Scratchpad</span>
              {pinnedSticky ? (
                <span className="truncate text-[9px] text-[var(--text-muted)]">
                  Pinned: {pinnedSticky.title}
                </span>
              ) : null}
            </div>
            <textarea
              value={
                scratchpadText ||
                (pinnedSticky ? `${pinnedSticky.title}: ${pinnedSticky.body}` : '')
              }
              onChange={(e) => setScratchpadText(e.target.value)}
              placeholder="Jot down a quick formula or study reminder..."
              rows={2}
              className="my-1 w-full resize-none rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2 text-xs text-[var(--text-primary)] focus:outline-none"
            />
          </div>
        );

      case 'system-year':
      default:
        return (
          <div className="flex h-full flex-col justify-between">
            <div className="flex items-center justify-between text-[10px] font-bold tracking-[0.2em] uppercase text-[var(--text-secondary)]">
              <span>System &amp; Year %</span>
              <Battery className="h-3.5 w-3.5" />
            </div>
            <div className="my-1 space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>Year Progress</span>
                <span className="font-mono font-bold">{yearPct}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-pill-track)]">
                <div
                  className="h-full bg-[var(--accent-primary)]"
                  style={{ width: `${yearPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                <span>Day Elapsed: {dayPct}%</span>
                <span>
                  Bat: {batteryLevelPct}%{isBatteryCharging ? ' ⚡' : ''}
                </span>
              </div>
            </div>
          </div>
        );
    }
  };

  return (
    <div
      data-testid="modular-widget-grid"
      className={`flex h-full w-full flex-col justify-between gap-3 overflow-y-auto ${
        embedded ? 'p-2.5' : 'p-3 sm:p-5'
      } ${isEInk ? 'bg-[#F4F2EC] text-[#161616]' : ''}`}
    >
      {/* Widget library */}
      {editLayoutMode ? (
        <div
          data-testid="add-module-catalog-drawer"
          className={`rounded-locus-md border p-3 ${
            isEInk
              ? 'border-[1.5px] border-[#161616] bg-[#EAE6DC] text-[#161616]'
              : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-lg'
          }`}
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold tracking-[0.18em] uppercase text-[var(--text-secondary)]">
              Study modules ({modules.length} active in{' '}
              {spaceProfile.label})
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={resetActiveSpaceModules}
                className="flex items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <RotateCcw className="h-3 w-3" />
                Reset Space Default
              </button>
              <button
                type="button"
                data-testid="done-editing-modules-btn"
                onClick={() => setEditLayoutMode(false)}
                className="rounded-locus-sm bg-[var(--accent-primary)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-contrast)]"
              >
                Done Editing
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
            {DESK_MODULE_CATALOG.map((item) => (
              <button
                key={item.type}
                type="button"
                data-testid={`add-module-${item.type}`}
                onClick={() => addModuleToActiveSpace(item.type, item.defaultSize)}
                className={`flex flex-col items-start justify-between rounded-locus-sm border p-2 text-left transition-transform active:scale-95 ${
                  isEInk
                    ? 'border-[#161616] bg-[#F4F2EC] hover:bg-[#161616] hover:text-[#F4F2EC]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-border)]'
                }`}
              >
                <span className="text-[11px] font-bold leading-tight">{item.title}</span>
                <span className="mt-1 text-[9px] text-[var(--text-muted)]">
                  + Add ({item.defaultSize})
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Widget Rotator Spotlight (when enabled) */}
      {widgetRotatorEnabled && modules[rotatorIndex] ? (
        <div style={style} className={`p-3 ${cardSurfaceClass}`}>
          <div className="mb-1 flex items-center justify-between text-[10px] font-bold tracking-widest uppercase text-[var(--text-muted)]">
            <span>
              Auto-Rotating Widget Spotlight ({rotatorIndex + 1}/{modules.length})
            </span>
            <span>Every {widgetRotatorSec}s</span>
          </div>
          {renderModuleBody(modules[rotatorIndex]!)}
        </div>
      ) : null}

      {/* Main 4-Column Responsive Modular Grid */}
      <div className="grid grid-flow-row-dense grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {modules.map((mod) => (
          <div
            key={mod.id}
            style={style}
            data-testid={`desk-module-card-${mod.type}`}
            className={`relative flex flex-col justify-between rounded-locus-md p-3 transition-all ${colSpanClass(
              mod.size,
            )} ${cardSurfaceClass}`}
          >
            {/* Edit Layout Overlay Bar: Reorder, Resize (1x1 / 2x1 / 2x2 / Full), Remove */}
            {editLayoutMode ? (
              <div className="widget-layout-edit mb-2 flex flex-wrap items-center justify-between gap-1 border-b border-[var(--border-subtle)] pb-1.5 text-[10px]">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveModuleInActiveSpace(mod.id, -1)}
                    className="rounded border border-[var(--border-subtle)] p-1 hover:bg-[var(--bg-pill-track)]"
                    title="Move Earlier"
                  >
                    <ArrowLeft className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveModuleInActiveSpace(mod.id, 1)}
                    className="rounded border border-[var(--border-subtle)] p-1 hover:bg-[var(--bg-pill-track)]"
                    title="Move Later"
                  >
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>

                <div className="flex items-center gap-0.5">
                  {(mod.type==='smart-stack'?(['1x1','2x1'] as const):(['1x1', '2x1', '2x2', 'full'] as const)).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      aria-label={sz}
                      aria-pressed={mod.size===sz}
                      onClick={() => resizeModuleInActiveSpace(mod.id, sz)}
                      className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                        mod.size === sz
                          ? 'bg-[var(--accent-soft)] font-extrabold text-[var(--accent-primary)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    requestDelete({
                      title: 'Remove widget module?',
                      description: 'Remove this widget from the current Standby layout?',
                      confirmLabel: 'Remove Widget',
                      onConfirm: () => removeModuleFromActiveSpace(mod.id),
                    })
                  }
                  className="rounded p-1 text-rose-500 hover:bg-rose-500/15"
                  title="Remove Module"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ) : null}

            <div className="min-w-0 flex-1">{renderModuleBody(mod)}</div>
          </div>
        ))}
      </div>

      <ConfirmDeleteDialog {...dialogProps} />
      {/* Crisp E-Ink Architectural Footer when in E-Ink Paper Mode */}
      {isEInk ? (
        <div
          data-testid="eink-paper-footer"
          className="flex flex-wrap items-center justify-between border-t-[1.5px] border-[#161616] pt-2 font-mono text-[10px] font-bold tracking-[0.18em] uppercase text-[#161616]"
        >
          <span>TRMNL E-INK PAPER CANVAS · ZERO GLARE</span>
          <span>
            DAY {dayPct}% · YEAR {yearPct}% · {modules.length} MODULES
          </span>
        </div>
      ) : null}
    </div>
  );
}
