import { useEffect, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  BatteryCharging,
  Camera,
  Eye,
  Flame,
  Hand,
  Heart,
  Sparkles,
  Wind,
  Zap,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  computeBreathing478Phase,
  resolveDeskBotEmotion,
} from '@/components/desk-display/deskDisplayUtils';
import { computeGlobalStreak } from '@/lib/commandUtils';
import { useCommandStore } from '@/stores/useCommandStore';
import {
  DESK_BOT_CLOSET_ITEMS,
  DESK_BOT_EYE_COLORS,
  DESK_BOT_EYE_STYLES,
  DESK_BOT_SHELLS,
  useDeskBotStore,
  type DeskBotEmotion,
  type DeskBotEyePackId,
} from '@/stores/useDeskBotStore';
import { useMusicStore } from '@/stores/useMusicStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { useThemeStore } from '@/stores/useThemeStore';

interface LumiBuddyViewProps {
  compact?: boolean;
  einkMode?: boolean;
}

const EYE_PACKS: ReadonlyArray<{ id: DeskBotEyePackId; label: string }> = [
  { id: 'cute-kawaii', label: 'Cute / Kawaii' },
  { id: 'animals-puppy', label: 'Animals / Puppy' },
  { id: 'fantasy-dragon', label: 'Fantasy / Dragon' },
  { id: 'retro-crt', label: 'Retro' },
  { id: 'scifi-galaxy', label: 'Sci-Fi / Galaxy' },
  { id: 'minimal-geom', label: 'Minimal' },
];

const QUICK_MOODS: ReadonlyArray<{ id: DeskBotEmotion; label: string }> = [
  { id: 'idle', label: 'Calm' },
  { id: 'focus-glasses', label: 'Deep Focus' },
  { id: 'happy-pat', label: 'Happy' },
  { id: 'poked-wobble', label: 'Playful Sulk' },
  { id: 'music-nod', label: 'Grooving' },
  { id: 'cozy-scarf', label: 'Cozy Rain' },
  { id: 'coffee-sip', label: 'Morning Chai' },
  { id: 'curious-tilt', label: 'Curious' },
  { id: 'proud-sparkle', label: 'Proud' },
  { id: 'zen-meditate', label: 'Zen' },
  { id: 'exam-locked', label: 'Exam Mode' },
  { id: 'streak-fire', label: 'Streak Fire' },
];

export function LumiBuddyView({ compact = false, einkMode = false }: LumiBuddyViewProps) {
  const navigate = useNavigate();

  const botName = useDeskBotStore((s) => s.botName);
  const setBotName = useDeskBotStore((s) => s.setBotName);
  const shellFinish = useDeskBotStore((s) => s.shellFinish);
  const setShellFinish = useDeskBotStore((s) => s.setShellFinish);
  const eyeColor = useDeskBotStore((s) => s.eyeColor);
  const setEyeColor = useDeskBotStore((s) => s.setEyeColor);
  const eyeStyle = useDeskBotStore((s) => s.eyeStyle);
  const setEyeStyle = useDeskBotStore((s) => s.setEyeStyle);
  const closetAccessory = useDeskBotStore((s) => s.closetAccessory);
  const setClosetAccessory = useDeskBotStore((s) => s.setClosetAccessory);
  const cursorFollowEnabled = useDeskBotStore((s) => s.cursorFollowEnabled);
  const setCursorFollowEnabled = useDeskBotStore((s) => s.setCursorFollowEnabled);
  const cameraPresenceEnabled = useDeskBotStore((s) => s.cameraPresenceEnabled);
  const setCameraPresenceEnabled = useDeskBotStore((s) => s.setCameraPresenceEnabled);
  const manualMoodOverride = useDeskBotStore((s) => s.manualMoodOverride);
  const setManualMoodOverride = useDeskBotStore((s) => s.setManualMoodOverride);
  const isBatteryCharging = useDeskBotStore((s) => s.isBatteryCharging);
  const batteryLevelPct = useDeskBotStore((s) => s.batteryLevelPct);
  const setBatteryStatus = useDeskBotStore((s) => s.setBatteryStatus);

  const happyUntilMs = useDeskBotStore((s) => s.happyUntilMs);
  const pokedUntilMs = useDeskBotStore((s) => s.pokedUntilMs);
  const breathingUntilMs = useDeskBotStore((s) => s.breathingUntilMs);
  const eyeRestUntilMs = useDeskBotStore((s) => s.eyeRestUntilMs);
  const sessionStartedAtMs = useDeskBotStore((s) => s.sessionStartedAtMs);
  const caption = useDeskBotStore((s) => s.caption);
  const patBot = useDeskBotStore((s) => s.patBot);
  const pokeBot = useDeskBotStore((s) => s.pokeBot);
  const startBreathingRitual = useDeskBotStore((s) => s.startBreathingRitual);
  const stopBreathingRitual = useDeskBotStore((s) => s.stopBreathingRitual);
  const startEyeRestTimer = useDeskBotStore((s) => s.startEyeRestTimer);
  const stopEyeRestTimer = useDeskBotStore((s) => s.stopEyeRestTimer);
  const setCaption = useDeskBotStore((s) => s.setCaption);

  const isPomoRunning = usePomodoroStore((s) => s.isRunning);
  const startPomo = usePomodoroStore((s) => s.start);
  const isMusicPlaying = useMusicStore((s) => s.isPlaying);
  const rainGain = useMusicStore((s) => s.ambientVolumes.rain ?? 0);
  const focusSessions = useCommandStore((s) => s.focusSessions);
  const motionMode = useThemeStore((s) => s.motionMode);
  const reducedMotion = motionMode === 'minimal';

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedPack, setSelectedPack] = useState<DeskBotEyePackId>('cute-kawaii');
  const [ventText, setVentText] = useState('');
  const [ventReleased, setVentReleased] = useState(false);
  const [pupilOffset, setPupilOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const visorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  // Web Battery API charging reaction
  useEffect(() => {
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{
        charging: boolean;
        level: number;
        addEventListener: (ev: string, cb: () => void) => void;
      }>;
    };
    if (typeof nav.getBattery !== 'function') return;
    let mounted = true;
    nav
      .getBattery()
      .then((bat) => {
        if (!mounted) return;
        const update = () => {
          setBatteryStatus(Boolean(bat.charging), Math.round((bat.level || 1) * 100));
        };
        update();
        bat.addEventListener('chargingchange', update);
        bat.addEventListener('levelchange', update);
      })
      .catch(() => {
        // Ignore if blocked
      });
    return () => {
      mounted = false;
    };
  }, [setBatteryStatus]);

  // Smooth cursor-follow pupil tracking
  useEffect(() => {
    if (!cursorFollowEnabled) {
      setPupilOffset({ x: 0, y: 0 });
      return;
    }
    const onMove = (e: MouseEvent) => {
      const rect = visorRef.current?.getBoundingClientRect();
      if (!rect) return;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / 240));
      const dy = Math.max(-1, Math.min(1, (e.clientY - cy) / 180));
      setPupilOffset({ x: Math.round(dx * 10), y: Math.round(dy * 7) });
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, [cursorFollowEnabled]);

  const shellMeta =
    DESK_BOT_SHELLS.find((s) => s.id === shellFinish) ?? DESK_BOT_SHELLS[0]!;
  const eyeColorMeta =
    DESK_BOT_EYE_COLORS.find((c) => c.id === eyeColor) ?? DESK_BOT_EYE_COLORS[0]!;
  const eyeStyleMeta =
    DESK_BOT_EYE_STYLES.find((e) => e.id === eyeStyle) ?? DESK_BOT_EYE_STYLES[0]!;

  const streakStats = computeGlobalStreak(focusSessions, new Date(nowMs));
  const streakAtRisk =
    streakStats.currentStreakDays > 0 && streakStats.todayMinutes === 0;

  const autoEmotion = resolveDeskBotEmotion({
    isPomoRunning,
    isMusicPlaying,
    isRainActive: rainGain > 0.05,
    happyUntilMs,
    breathingUntilMs,
    eyeRestUntilMs,
    sessionStartedAtMs,
    nowMs,
    hourOfDay: new Date(nowMs).getHours(),
    streakAtRisk,
  });

  const activeEmotion: DeskBotEmotion =
    pokedUntilMs > nowMs
      ? 'poked-wobble'
      : manualMoodOverride ?? (isBatteryCharging && autoEmotion === 'idle' ? 'charging-joy' : autoEmotion);

  const isBreathing = breathingUntilMs > nowMs;
  const breathingElapsedSec = isBreathing
    ? Math.max(0, (60_000 - (breathingUntilMs - nowMs)) / 1000)
    : 0;
  const breathPhase = computeBreathing478Phase(breathingElapsedSec);

  const isEyeRest = eyeRestUntilMs > nowMs;
  const eyeRestSecLeft = isEyeRest
    ? Math.max(0, Math.ceil((eyeRestUntilMs - nowMs) / 1000))
    : 0;

  const packStyles = DESK_BOT_EYE_STYLES.filter((s) => s.pack === selectedPack);

  const renderEyeGlyph = (side: 'left' | 'right') => {
    const color = einkMode ? '#161616' : eyeColorMeta.hex;
    if (activeEmotion === 'poked-wobble') {
      return (
        <span className="font-mono text-3xl font-black sm:text-5xl" style={{ color }}>
          {side === 'left' ? '>' : '<'}
        </span>
      );
    }
    if (activeEmotion === 'happy-pat' || eyeStyleMeta.shape === 'arc') {
      return (
        <div
          className="h-7 w-12 rounded-t-full border-t-[5px] sm:h-10 sm:w-16"
          style={{ borderColor: color }}
        />
      );
    }
    if (eyeStyleMeta.shape === 'star') {
      return (
        <div
          className="flex h-11 w-11 items-center justify-center rounded-full sm:h-14 sm:w-14"
          style={{
            backgroundColor: `${color}22`,
            border: `2px solid ${color}`,
            boxShadow: einkMode ? 'none' : `0 0 20px ${color}`,
          }}
        >
          <Sparkles className="h-6 w-6 sm:h-8 sm:w-8" style={{ color }} />
        </div>
      );
    }
    if (eyeStyleMeta.shape === 'slit') {
      return (
        <div
          className="flex h-11 w-11 items-center justify-center rounded-full border-2 sm:h-14 sm:w-14"
          style={{ borderColor: color }}
        >
          <div className="h-8 w-2 rounded-full" style={{ backgroundColor: color }} />
        </div>
      );
    }
    if (eyeStyleMeta.shape === 'ring') {
      return (
        <div
          className="flex h-12 w-12 items-center justify-center rounded-full border-[4px] sm:h-15 sm:w-15"
          style={{
            borderColor: color,
            boxShadow: einkMode ? 'none' : `0 0 18px ${color}`,
          }}
        >
          <div className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: color }} />
        </div>
      );
    }
    if (eyeStyleMeta.shape === 'pixel') {
      return (
        <div
          className="h-10 w-10 sm:h-13 sm:w-13"
          style={{
            backgroundColor: color,
            boxShadow: einkMode ? 'none' : `0 0 16px ${color}`,
          }}
        />
      );
    }
    if (eyeStyleMeta.shape === 'visor') {
      return (
        <div
          className="h-4 w-14 rounded-sm sm:h-5 sm:w-18"
          style={{
            backgroundColor: color,
            boxShadow: einkMode ? 'none' : `0 0 18px ${color}`,
          }}
        />
      );
    }
    // Default pill / round with pupil highlight
    return (
      <div
        className={`relative flex items-center justify-center ${
          eyeStyleMeta.shape === 'round'
            ? 'h-11 w-11 rounded-full sm:h-14 sm:w-14'
            : 'h-12 w-9 rounded-full sm:h-15 sm:w-11'
        }`}
        style={{
          backgroundColor: color,
          boxShadow: einkMode ? 'none' : `0 0 22px ${color}`,
        }}
      >
        <span className="absolute top-2 right-2 h-2.5 w-2.5 rounded-full bg-white/90" />
      </div>
    );
  };

  if (compact) {
    return (
      <div
        ref={visorRef}
        data-testid="lumi-buddy-compact"
        className="flex h-full w-full flex-col items-center justify-between p-2"
      >
        <div className="flex w-full items-center justify-between text-[10px] font-semibold tracking-wider uppercase opacity-70">
          <span>{botName}</span>
          <span>{activeEmotion.replace('-', ' ')}</span>
        </div>
        <button
          type="button"
          onClick={patBot}
          onDoubleClick={pokeBot}
          className="relative flex h-24 w-full max-w-[190px] items-center justify-center gap-5 rounded-locus-md border border-white/15 bg-[#0A0C10] shadow-inner transition-transform active:scale-95"
        >
          <div
            className="flex items-center gap-5 transition-transform duration-150"
            style={{
              transform: `translate(${pupilOffset.x}px, ${pupilOffset.y}px)`,
            }}
          >
            {renderEyeGlyph('left')}
            {renderEyeGlyph('right')}
          </div>
        </button>
        <div className="flex items-center gap-1.5 text-[10px]">
          <button
            type="button"
            onClick={patBot}
            className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            Pet
          </button>
          <button
            type="button"
            onClick={pokeBot}
            className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            Poke
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="lumi-buddy-view"
      className="grid h-full w-full grid-cols-1 gap-4 overflow-y-auto p-3 sm:p-5 lg:grid-cols-12"
    >
      {/* Left 7 Columns: Tactile Physical LUMI Shell + Interactive OLED Visor */}
      <div className="flex flex-col items-center justify-between rounded-locus-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] lg:col-span-7">
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
            <input
              type="text"
              value={botName}
              onChange={(e) => setBotName(e.target.value)}
              aria-label="LUMI Companion Name"
              className="w-28 rounded-locus-sm border border-transparent bg-transparent px-1.5 py-0.5 font-mono text-sm font-bold tracking-wider uppercase text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
            />
            <span className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
              {eyeStyleMeta.packLabel} · {eyeStyleMeta.label}
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs">
            {isBatteryCharging ? (
              <span className="flex items-center gap-1 rounded-locus-sm border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-1 text-emerald-600 dark:text-emerald-300">
                <BatteryCharging className="h-3.5 w-3.5" />
                {batteryLevelPct}% Charging
              </span>
            ) : null}
            <button
              type="button"
              data-testid="lumi-pet-btn"
              onClick={patBot}
              className="flex items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1 font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
            >
              <Heart className="h-3.5 w-3.5 text-rose-500" />
              Pet
            </button>
            <button
              type="button"
              data-testid="lumi-poke-btn"
              onClick={pokeBot}
              className="flex items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1 font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
            >
              <Hand className="h-3.5 w-3.5 text-amber-500" />
              Poke
            </button>
          </div>
        </div>

        {/* Sculpted LUMI Desk Gadget Body + Curved OLED Visor */}
        <div className="my-4 flex flex-col items-center">
          {/* Optional Closet Hat / Crown / Headset Badge */}
          {closetAccessory !== 'none' ? (
            <div className="mb-2 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)]">
              Wearing:{' '}
              {DESK_BOT_CLOSET_ITEMS.find((i) => i.id === closetAccessory)?.label}
            </div>
          ) : null}

          <motion.div
            ref={visorRef}
            onClick={patBot}
            onDoubleClick={pokeBot}
            animate={
              reducedMotion
                ? undefined
                : activeEmotion === 'happy-pat' || activeEmotion === 'proud-sparkle'
                  ? { y: [0, -7, 0], scale: [1, 1.03, 1] }
                  : { y: [0, -2.5, 0] }
            }
            transition={
              reducedMotion
                ? undefined
                : activeEmotion === 'happy-pat' || activeEmotion === 'proud-sparkle'
                  ? { duration: 0.6, repeat: 2, ease: 'easeInOut' }
                  : { duration: 3.8, repeat: Infinity, ease: 'easeInOut' }
            }
            className={`relative flex h-44 w-72 cursor-pointer flex-col items-center justify-center rounded-[38px] border-4 p-4 shadow-[0_24px_60px_rgba(0,0,0,0.65)] transition-transform duration-200 sm:h-52 sm:w-88 ${
              activeEmotion === 'poked-wobble' ? 'rotate-2 scale-95' : 'hover:scale-[1.01]'
            }`}
            style={{
              backgroundColor: einkMode ? '#EAE6DC' : shellMeta.bodyHex,
              borderColor: einkMode ? '#161616' : shellMeta.accentHex,
            }}
          >
            {/* Inner Black OLED Visor Screen */}
            <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-locus-lg border border-white/15 bg-[#07090E] shadow-inner">
              {isBreathing ? (
                <div className="flex flex-col items-center gap-2">
                  <div
                    className="flex h-20 w-20 items-center justify-center rounded-full border-2 transition-transform duration-500"
                    style={{
                      borderColor: eyeColorMeta.hex,
                      transform: `scale(${breathPhase.scale})`,
                    }}
                  >
                    <span className="font-mono text-lg font-bold text-white">
                      {breathPhase.phaseSecLeft}s
                    </span>
                  </div>
                  <span className="text-xs font-semibold tracking-wider uppercase text-white/80">
                    {breathPhase.label}
                  </span>
                </div>
              ) : isEyeRest ? (
                <div className="flex flex-col items-center gap-1.5 text-center">
                  <Eye className="h-8 w-8 text-sky-300" />
                  <span className="font-mono text-2xl font-bold text-white">
                    {eyeRestSecLeft}s
                  </span>
                  <span className="text-[11px] text-white/70">
                    20-20-20 Eye Rest · Look 20 ft away
                  </span>
                </div>
              ) : (
                <div
                  className="flex items-center gap-8 transition-transform duration-150 sm:gap-11"
                  style={{
                    transform: `translate(${pupilOffset.x}px, ${pupilOffset.y}px)`,
                  }}
                >
                  {renderEyeGlyph('left')}
                  {renderEyeGlyph('right')}
                </div>
              )}

              {/* Glasses overlay when focus-glasses or scholar-glasses active */}
              {(activeEmotion === 'focus-glasses' ||
                closetAccessory === 'scholar-glasses') &&
              !isBreathing &&
              !isEyeRest ? (
                <div className="pointer-events-none absolute flex items-center gap-4">
                  <div className="h-16 w-18 rounded-locus-md border-2 border-[#F5B971]/70" />
                  <div className="h-0.5 w-4 bg-[#F5B971]/70" />
                  <div className="h-16 w-18 rounded-locus-md border-2 border-[#F5B971]/70" />
                </div>
              ) : null}
            </div>
          </motion.div>

          {streakAtRisk && !caption ? (
            <p className="mt-3 rounded-locus-sm border border-amber-500/35 bg-amber-500/12 px-3.5 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-200">
              Your {streakStats.currentStreakDays}-day streak is waiting — one short focus sprint keeps it alive.
            </p>
          ) : null}

          {caption ? (
            <p className="mt-3 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)]">
              &ldquo;{caption}&rdquo;
            </p>
          ) : null}
        </div>

        {/* Wellness & Study Ignition Quick Actions */}
        <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4">
          <button
            type="button"
            onClick={() =>
              isBreathing ? stopBreathingRitual() : startBreathingRitual()
            }
            className="flex items-center justify-center gap-1.5 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            <Wind className="h-3.5 w-3.5 text-sky-500" />
            {isBreathing ? 'Stop 4-7-8' : '4-7-8 Breath'}
          </button>

          <button
            type="button"
            onClick={() => (isEyeRest ? stopEyeRestTimer() : startEyeRestTimer())}
            className="flex items-center justify-center gap-1.5 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            <Eye className="h-3.5 w-3.5 text-emerald-500" />
            20-20-20 Rest
          </button>

          <button
            type="button"
            onClick={() => {
              startPomo();
              setCaption('2-Minute Ignition started. Just open the page.');
            }}
            className="flex items-center justify-center gap-1.5 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            <Zap className="h-3.5 w-3.5 text-amber-500" />
            2m Ignition
          </button>

          <button
            type="button"
            onClick={() => void navigate({ to: '/ai-studio' })}
            className="flex items-center justify-center gap-1.5 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            <Flame className="h-3.5 w-3.5 text-rose-500" />
            Feynman Quiz
          </button>
        </div>
      </div>

      {/* Right 5 Columns: 6 Eye Packs (22 Eyes), Buddy's Closet, 5 Shell Finishes & Ephemeral Vent Box */}
      <div className="flex flex-col justify-between gap-3 rounded-locus-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] lg:col-span-5">
        {/* 6 Eye Style Packs + 22 Eyes */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-bold tracking-[0.2em] uppercase text-[var(--text-secondary)]">
              22 Eye Styles · 6 Packs
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">{eyeStyleMeta.label}</span>
          </div>
          <div className="mb-2 flex flex-wrap gap-1">
            {EYE_PACKS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedPack(p.id)}
                className={`rounded-locus-sm px-2 py-1 text-[11px] font-medium transition-colors ${
                  selectedPack === p.id
                    ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-primary)] ring-1 ring-[var(--accent-border)]'
                    : 'bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {packStyles.map((st) => (
              <button
                key={st.id}
                type="button"
                data-testid={`lumi-eye-style-${st.id}`}
                onClick={() => setEyeStyle(st.id)}
                className={`rounded-locus-sm border px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors ${
                  eyeStyle === st.id
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] font-semibold text-[var(--accent-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        {/* Reactive Mood Previewer + Eye Glow + Physical Shell Finish */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div>
            <span className="mb-1 block text-[10px] font-bold tracking-[0.2em] uppercase text-[var(--text-secondary)]">
              Eye Color &amp; Shell
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {DESK_BOT_EYE_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setEyeColor(c.id)}
                  title={c.label}
                  className={`h-6 w-6 rounded-full border-2 ${
                    eyeColor === c.id
                      ? 'scale-110 border-[var(--text-primary)]'
                      : 'border-transparent opacity-75'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
              {DESK_BOT_SHELLS.map((sh) => (
                <button
                  key={sh.id}
                  type="button"
                  onClick={() => setShellFinish(sh.id)}
                  title={sh.label}
                  className={`rounded-locus-sm border px-2 py-0.5 text-[10px] font-medium ${
                    shellFinish === sh.id
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                  }`}
                >
                  {sh.label.split(' ')[1]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="mb-1 block text-[10px] font-bold tracking-[0.2em] uppercase text-[var(--text-secondary)]">
              Buddy&apos;s Closet (Guilt-Free)
            </span>
            <div className="flex flex-wrap gap-1">
              {DESK_BOT_CLOSET_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setClosetAccessory(item.id)}
                  className={`rounded-locus-sm border px-2 py-0.5 text-[10px] font-medium ${
                    closetAccessory === item.id
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                  }`}
                >
                  {item.label.split(' ').slice(-1)[0]}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 24+ Mood Switcher & Presence Toggles */}
        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="text-[10px] font-bold tracking-[0.2em] uppercase text-[var(--text-secondary)]">
              Mood Expression ({activeEmotion})
            </span>
            <div className="flex items-center gap-2 text-[11px]">
              <button
                type="button"
                onClick={() => setCursorFollowEnabled(!cursorFollowEnabled)}
                className={`rounded-locus-sm border px-2 py-0.5 font-medium ${
                  cursorFollowEnabled
                    ? 'border-sky-500/40 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                    : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                }`}
              >
                Cursor Track
              </button>
              <button
                type="button"
                onClick={() => setCameraPresenceEnabled(!cameraPresenceEnabled)}
                className={`flex items-center gap-1 rounded-locus-sm border px-2 py-0.5 font-medium ${
                  cameraPresenceEnabled
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                    : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                }`}
                title="100% On-Device Front-Camera Presence Check (never saves frames)"
              >
                <Camera className="h-3 w-3" />
                On-Device Presence
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setManualMoodOverride(null)}
              className={`rounded-locus-sm px-2 py-0.5 text-[10px] font-semibold ${
                manualMoodOverride === null
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] ring-1 ring-[var(--accent-border)]'
                  : 'bg-[var(--bg-pill-track)] text-[var(--text-secondary)]'
              }`}
            >
              Auto
            </button>
            {QUICK_MOODS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setManualMoodOverride(m.id)}
                className={`rounded-locus-sm px-2 py-0.5 text-[10px] transition-colors ${
                  manualMoodOverride === m.id
                    ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-primary)] ring-1 ring-[var(--accent-border)]'
                    : 'bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* Ephemeral Vent & Release Box (never stored) */}
        <div className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
          <div className="flex items-center justify-between text-[10px] font-semibold tracking-wider uppercase text-[var(--text-secondary)]">
            <span>Ephemeral Vent &amp; Release Box (Never Stored)</span>
            {ventReleased ? (
              <span className="text-emerald-600 dark:text-emerald-300">
                Dissolved into quiet air
              </span>
            ) : null}
          </div>
          <div className="mt-1.5 flex gap-2">
            <input
              type="text"
              value={ventText}
              onChange={(e) => setVentText(e.target.value)}
              placeholder="Type a distraction or worry and let it dissolve..."
              className="flex-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                setVentText('');
                setVentReleased(true);
                patBot();
                window.setTimeout(() => setVentReleased(false), 3000);
              }}
              className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
            >
              Release
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
