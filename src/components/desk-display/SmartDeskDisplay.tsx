import { ModularWidgetGrid } from './ModularWidgetGrid';
import chime from '@/assets/study/chime.wav';
import '../widgets/study.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  Battery,
  BatteryCharging,
  Calendar,
  ListTodo,
  Music2,
  Pause,
  Play,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { DeskCustomizeDrawer } from '@/components/desk-display/DeskCustomizeDrawer';
import {
  computeBurnInShift,
  pickNextScheduleBlock,
} from '@/components/desk-display/deskDisplayUtils';
import { MechanicalFlipClock } from '@/components/desk-display/MechanicalFlipClock';
import { useDeviceBattery } from '@/hooks/useDeviceBattery';
import { useCommandStore } from '@/stores/useCommandStore';
import { useDeskDisplayStore } from '@/stores/useDeskDisplayStore';
import { useMusicStore } from '@/stores/useMusicStore';
import { useScheduleStore } from '@/stores/useScheduleStore';
import { useThemeStore } from '@/stores/useThemeStore';

export interface SmartDeskDisplayProps {
  embedded?: boolean;
  onExit?: () => void;
}

export function SmartDeskDisplay({ embedded = false, onExit }: SmartDeskDisplayProps) {
  const [widgets, setWidgets] = useState(false);
  const editing = useDeskDisplayStore((s) => s.editLayoutMode);
  const edit = useDeskDisplayStore((s) => s.setEditLayoutMode);
  const hourly = useDeskDisplayStore((s) => s.hourlyChimeEnabled);
  useEffect(() => {
    if (!hourly) return;
    const bell = new Audio(chime);
    bell.volume = 0.32;
    let timer: number;
    function schedule() {
      const next = new Date();
      next.setHours(next.getHours() + 1, 0, 0, 0);
      timer = window.setTimeout(() => {
        if (document.visibilityState === 'visible' && Date.now() - next.getTime() < 10000)
          void bell.play().catch(() => {});
        schedule();
      }, next.getTime() - Date.now());
    }
    schedule();
    return () => {
      clearTimeout(timer);
      bell.pause();
    };
  }, [hourly]);
  const navigate = useNavigate();

  const customizeDrawerOpen = useDeskDisplayStore((s) => s.customizeDrawerOpen);
  const setCustomizeDrawerOpen = useDeskDisplayStore((s) => s.setCustomizeDrawerOpen);

  const standbyColorMode = useDeskDisplayStore((s) => s.standbyColorMode);
  const oledNightMode = useDeskDisplayStore((s) => s.oledNightMode);
  const nightBrightnessPct = useDeskDisplayStore((s) => s.nightBrightnessPct);
  const wakeLockEnabled = useDeskDisplayStore((s) => s.wakeLockEnabled);

  const showTopLeftNextBlock = useDeskDisplayStore((s) => s.showTopLeftNextBlock);
  const showTopRightDate = useDeskDisplayStore((s) => s.showTopRightDate);
  const showBottomLeftBattery = useDeskDisplayStore((s) => s.showBottomLeftBattery);
  const showMusicTicker = useDeskDisplayStore((s) => s.showMusicTicker);

  const battery = useDeviceBattery();
  const colorMode = useThemeStore((s) => s.colorMode);

  const scheduleBlocks = useScheduleStore((s) => s.blocks);
  const tasksById = useCommandStore((s) => s.tasksById);
  const taskOrder = useCommandStore((s) => s.taskOrder);

  const tracksById = useMusicStore((s) => s.tracksById);
  const trackOrder = useMusicStore((s) => s.trackOrder);
  const activeTrackId = useMusicStore((s) => s.activeTrackId);
  const isMusicPlaying = useMusicStore((s) => s.isPlaying);
  const toggleMusicPlay = useMusicStore((s) => s.togglePlay);

  const [chromeVisible, setChromeVisible] = useState(true);
  const [burnInTick, setBurnInTick] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const hideTimerRef = useRef<number | null>(null);

  const nightRed = oledNightMode && !widgets;
  const monochrome = standbyColorMode === 'monochrome';
  const isLightStage = colorMode === 'light' && (widgets || (!nightRed && !monochrome));

  // Auto-hide Customize & Exit pills after 3s of inactivity; reappear on pointer/tap/key
  useEffect(() => {
    const revealChrome = () => {
      setChromeVisible(true);
      if (hideTimerRef.current) {
        window.clearTimeout(hideTimerRef.current);
      }
      hideTimerRef.current = window.setTimeout(() => {
        if (!customizeDrawerOpen) {
          setChromeVisible(false);
        }
      }, 3000);
    };

    revealChrome();
    window.addEventListener('pointermove', revealChrome, { passive: true });
    window.addEventListener('mousemove', revealChrome, { passive: true });
    window.addEventListener('pointerdown', revealChrome, { passive: true });
    window.addEventListener('touchstart', revealChrome, { passive: true });
    window.addEventListener('keydown', revealChrome);
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      window.removeEventListener('pointermove', revealChrome);
      window.removeEventListener('mousemove', revealChrome);
      window.removeEventListener('pointerdown', revealChrome);
      window.removeEventListener('touchstart', revealChrome);
      window.removeEventListener('keydown', revealChrome);
    };
  }, [customizeDrawerOpen]);

  // Burn-in ±2px pixel shift orbit every 60s + live date clock update
  useEffect(() => {
    const id = window.setInterval(() => {
      setBurnInTick((t) => t + 1);
      setNow(new Date());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Screen Wake Lock API when not embedded
  useEffect(() => {
    if (embedded || !wakeLockEnabled) return;
    let sentinel: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    if (nav.wakeLock?.request) {
      nav.wakeLock
        .request('screen')
        .then((s) => {
          sentinel = s;
        })
        .catch(() => {});
    }
    return () => {
      if (sentinel) {
        void sentinel.release().catch(() => {});
      }
    };
  }, [embedded, wakeLockEnabled]);

  const handleExit = () => {
    if (onExit) {
      onExit();
      return;
    }
    void navigate({ to: '/' });
  };

  const shift = nightRed ? computeBurnInShift(burnInTick) : { x: 0, y: 0 };
  const brightness = nightRed ? nightBrightnessPct : 100;

  // Complication 2: Next Task / Up Next
  const upNextLabel = useMemo(() => {
    const nextBlock = pickNextScheduleBlock(scheduleBlocks, now);
    if (nextBlock) {
      return `${nextBlock.startTime} · ${nextBlock.title}`;
    }
    for (const id of taskOrder) {
      const task = tasksById[id];
      if (task && !task.is_done) {
        return task.title;
      }
    }
    return 'All caught up';
  }, [scheduleBlocks, now, taskOrder, tasksById]);

  // Complication 3: Now Playing Music
  const activeTrack = useMemo(() => {
    if (activeTrackId && tracksById[activeTrackId]) {
      return tracksById[activeTrackId];
    }
    const firstId = trackOrder[0];
    return firstId ? (tracksById[firstId] ?? null) : null;
  }, [activeTrackId, trackOrder, tracksById]);

  const pillSurfaceClass = nightRed
    ? 'border-rose-500/25 bg-black/80 text-rose-300'
    : isLightStage
      ? 'border-black/10 bg-black/[0.04] text-[var(--text-primary)]'
      : 'border-white/12 bg-white/[0.06] text-white/90';

  const dateText = now.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  const hasAnyComplication = showBottomLeftBattery || showTopLeftNextBlock || showMusicTicker;

  return (
    <div
      data-testid="smart-desk-display"
      data-standby-mode="true"
      data-oled-dim={nightRed ? 'true' : 'false'}
      data-color-mode={standbyColorMode}
      className={`relative flex h-dvh w-full flex-col justify-between overflow-hidden select-none transition-colors duration-300 ${
        nightRed
          ? 'bg-[#000000] text-rose-400'
          : isLightStage
            ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)]'
            : 'bg-[#000000] text-white'
      }`}
      style={{
        filter: brightness < 100 ? `brightness(${brightness}%)` : undefined,
      }}
    >
      {/* Floating Subtle Customize + Exit Pills (auto-fade after 3s of inactivity) */}
      <div
        data-testid="desk-display-top-chrome"
        className={`fixed top-4 right-4 z-40 flex items-center gap-2 transition-opacity duration-300 ${
          widgets || chromeVisible || customizeDrawerOpen
            ? 'opacity-100'
            : 'pointer-events-none opacity-0 focus-within:pointer-events-auto focus-within:opacity-100'
        }`}
      >
        <button
          type="button"
          className={`min-h-9 rounded-full border px-3 text-xs ${pillSurfaceClass}`}
          onClick={() => {
            edit(false);
            setWidgets(!widgets);
          }}
        >
          {widgets ? 'Clock' : 'Widgets'}
        </button>
        {widgets && (
          <button
            type="button"
            className={`min-h-9 rounded-full border px-3 text-xs ${pillSurfaceClass}`}
            onClick={() => edit(!editing)}
          >
            {editing ? 'Done' : 'Edit'}
          </button>
        )}
        <button
          type="button"
          data-testid="top-customize-drawer-btn"
          onClick={() => setCustomizeDrawerOpen(true)}
          className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium backdrop-blur-xl transition active:scale-95 ${
            nightRed
              ? 'border-rose-500/30 bg-black/85 text-rose-300 hover:bg-rose-500/15'
              : isLightStage
                ? 'border-black/12 bg-white/85 text-[var(--text-primary)] hover:bg-black/[0.06]'
                : 'border-white/15 bg-white/[0.08] text-white/90 hover:bg-white/[0.15]'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Customize</span>
        </button>

        {!embedded ? (
          <button
            type="button"
            data-testid="exit-desk-display-btn"
            onClick={handleExit}
            aria-label="Exit StandBy Mode"
            title="Exit StandBy Mode (Esc)"
            className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium backdrop-blur-xl transition active:scale-95 ${
              nightRed
                ? 'border-rose-500/30 bg-black/85 text-rose-300 hover:bg-rose-500/15'
                : isLightStage
                  ? 'border-black/12 bg-white/85 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  : 'border-white/15 bg-white/[0.08] text-white/80 hover:bg-white/[0.15] hover:text-white'
            }`}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Exit</span>
          </button>
        ) : null}
      </div>

      {/* Stage Content (div avoids nesting <main> inside AppShell <main>) */}
      {widgets ? (
        <div className="min-h-0 flex-1 pt-16">
          <ModularWidgetGrid embedded={embedded} />
        </div>
      ) : (
        <div
          className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center gap-4 px-4 py-6 sm:gap-6 sm:px-8"
          style={{
            transform: `translate(${shift.x}px, ${shift.y}px)`,
          }}
        >
          {/* Subtle Date/Day Header */}
          {showTopRightDate ? (
            <div
              data-testid="standby-date-readout"
              className={`inline-flex items-center gap-1.5 text-xs font-semibold tracking-[0.2em] uppercase opacity-70 ${
                nightRed
                  ? 'text-rose-400'
                  : isLightStage
                    ? 'text-[var(--text-secondary)]'
                    : 'text-white/75'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{dateText}</span>
            </div>
          ) : null}

          {/* 1 of 4 Flagship Clock Faces */}
          <MechanicalFlipClock embedded={embedded} />

          {/* 3 Clean Complications Row */}
          {hasAnyComplication ? (
            <div
              data-testid="standby-complications-bar"
              className="flex w-full max-w-2xl flex-wrap items-center justify-center gap-2 sm:gap-2.5"
            >
              {/* 1. Battery Complication */}
              {showBottomLeftBattery && battery.supported && battery.levelPct !== null ? (
                <div
                  data-testid="standby-battery-readout"
                  className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 font-mono text-[11px] tabular-nums backdrop-blur-md ${pillSurfaceClass}`}
                >
                  {battery.charging ? (
                    <BatteryCharging
                      className="h-3.5 w-3.5 text-emerald-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <Battery className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
                  )}
                  <span>
                    {battery.levelPct}%{battery.charging ? ' · Charging' : ''}
                  </span>
                </div>
              ) : null}

              {/* 2. Next Task / Up Next Complication */}
              {showTopLeftNextBlock ? (
                <div
                  data-testid="standby-upnext-readout"
                  className={`inline-flex h-8 max-w-[min(86vw,300px)] items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium backdrop-blur-md ${pillSurfaceClass}`}
                >
                  <ListTodo
                    className="h-3.5 w-3.5 shrink-0 opacity-80"
                    style={
                      !monochrome && !nightRed ? { color: 'var(--accent-primary)' } : undefined
                    }
                    aria-hidden="true"
                  />
                  <span className="truncate">Up Next: {upNextLabel}</span>
                </div>
              ) : null}

              {/* 3. Now Playing Music Complication */}
              {showMusicTicker ? (
                <div
                  data-testid="standby-music-readout"
                  className={`inline-flex h-8 max-w-[min(86vw,320px)] items-center gap-2 rounded-full border pr-1.5 pl-3 text-[11px] font-medium backdrop-blur-md ${pillSurfaceClass}`}
                >
                  <Music2
                    className="h-3.5 w-3.5 shrink-0 opacity-80"
                    style={
                      !monochrome && !nightRed ? { color: 'var(--accent-primary)' } : undefined
                    }
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    {activeTrack ? activeTrack.title : 'No music playing'}
                  </span>
                  {activeTrack ? (
                    <button
                      type="button"
                      onClick={toggleMusicPlay}
                      aria-label={isMusicPlaying ? 'Pause music' : 'Play music'}
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20 active:scale-95"
                    >
                      {isMusicPlaying ? (
                        <Pause className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <Play className="ml-0.5 h-3 w-3 fill-current" aria-hidden="true" />
                      )}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      )}

      {/* Minimal Slide-Over Customize Drawer */}
      <DeskCustomizeDrawer embedded={embedded} />
    </div>
  );
}
