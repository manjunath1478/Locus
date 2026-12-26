import { useEffect, useId, useRef, useState } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import { cn } from '@/lib/utils';
import { useRetentionStore } from '@/stores/retentionStore';
import {
  getLumi25Avatar,
  useLumiPresenceStore,
  type Lumi6AuraId,
  type Lumi7AccessoryId,
  type LumiAvatar25Id,
  type LumiEventType,
} from '@/stores/useLumiPresenceStore';
import { LumiBodyShape } from './LumiBodyShapes';
import {
  AccessoryLayer,
  AuraLayer,
  AutoPropLayer,
  FaceExpressionLayer,
  ParticleLayer,
} from './LumiLayers';
import type { LumiStageSize } from './types';

const SIZE_PX: Record<LumiStageSize, number> = {
  hud: 32,
  sm: 44,
  md: 72,
  lg: 120,
  hero: 144,
};

export interface LumiAvatarStageProps {
  size?: LumiStageSize;
  interactive?: boolean;
  avatarId?: LumiAvatar25Id;
  accessoryId?: Lumi7AccessoryId;
  auraId?: Lumi6AuraId;
  eventOverride?: LumiEventType;
  musicPlayingOverride?: boolean;
  className?: string;
}

export function LumiAvatarStage({
  size = 'md',
  interactive = true,
  avatarId: avatarOverride,
  accessoryId: accessoryOverride,
  auraId: auraOverride,
  eventOverride,
  musicPlayingOverride,
  className,
}: LumiAvatarStageProps) {
  const uid = useId().replace(/:/g, '');
  const reduceMotion = Boolean(useReducedMotion());
  const svgRef = useRef<SVGSVGElement | null>(null);

  const equippedAvatarId = useLumiPresenceStore((s) => s.equippedAvatarId);
  const equippedAccessoryId = useLumiPresenceStore((s) => s.equippedAccessoryId);
  const equippedAuraId = useLumiPresenceStore((s) => s.equippedAuraId);
  const storeEvent = useLumiPresenceStore((s) => s.activeEvent);
  const storeMusic = useLumiPresenceStore((s) => s.isMusicPlaying);
  const audioEnergy = useLumiPresenceStore((s) => s.audioEnergy);
  const emitLumiEvent = useLumiPresenceStore((s) => s.emitLumiEvent);
  const streakDays = useRetentionStore((s) => s.currentStreak);

  const avatarId = avatarOverride ?? equippedAvatarId;
  const accessoryId = accessoryOverride ?? equippedAccessoryId;
  const auraId = auraOverride ?? equippedAuraId;
  const event = eventOverride ?? storeEvent;
  const isMusicPlaying = musicPlayingOverride ?? storeMusic;
  const avatar = getLumi25Avatar(avatarId);

  const [hidden, setHidden] = useState(
    () => typeof document !== 'undefined' && document.hidden,
  );
  const [blinking, setBlinking] = useState(false);
  const [idleStyle, setIdleStyle] = useState<'drift' | 'look'>('drift');

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const pupilX = useSpring(rawX, { stiffness: 260, damping: 24 });
  const pupilY = useSpring(rawY, { stiffness: 260, damping: 24 });

  // Track visibility to pause ambient animations in background tabs
  useEffect(() => {
    const onVis = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Natural randomized blink every 3-6s
  useEffect(() => {
    if (reduceMotion || hidden) return;
    let blinkTimer = 0;
    let unblinkTimer = 0;
    const schedule = () => {
      const delay = 3000 + Math.random() * 3000;
      blinkTimer = window.setTimeout(() => {
        setBlinking(true);
        unblinkTimer = window.setTimeout(() => {
          setBlinking(false);
          schedule();
        }, 125);
      }, delay);
    };
    schedule();
    return () => {
      window.clearTimeout(blinkTimer);
      window.clearTimeout(unblinkTimer);
    };
  }, [reduceMotion, hidden]);

  // Organic idle rotation every 18s (Infinity Drift vs Curious Look-Around)
  useEffect(() => {
    if (reduceMotion || hidden || event !== 'idle') return;
    const iv = window.setInterval(() => {
      setIdleStyle((prev) => (prev === 'drift' ? 'look' : 'drift'));
    }, 18000);
    return () => window.clearInterval(iv);
  }, [reduceMotion, hidden, event]);

  // Curious look-around glance or cursor tracking within 180px
  useEffect(() => {
    if (reduceMotion || hidden) return;
    if (event === 'ai_thinking') {
      rawX.set(2.4);
      rawY.set(-2.4);
      return;
    }

    const onPointerMove = (e: PointerEvent) => {
      const el = svgRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist <= 180) {
        rawX.set(Math.max(-3.2, Math.min(3.2, dx / 42)));
        rawY.set(Math.max(-2.6, Math.min(2.6, dy / 42)));
      } else {
        rawX.set(0);
        rawY.set(0);
      }
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', onPointerMove);
  }, [event, reduceMotion, hidden, rawX, rawY]);

  // Tactile tap easter eggs: single tap, 3x rapid tap -> dizzy, long press >= 500ms
  const tapTimesRef = useRef<number[]>([]);
  const pressTimerRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);

  const handlePointerDown = () => {
    if (!interactive || eventOverride) return;
    longPressedRef.current = false;
    pressTimerRef.current = window.setTimeout(() => {
      longPressedRef.current = true;
      emitLumiEvent('long_press', 1600);
    }, 500);
  };

  const handlePointerUp = () => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    if (!interactive || eventOverride || longPressedRef.current) return;
    const now = Date.now();
    tapTimesRef.current = [...tapTimesRef.current.filter((t) => now - t < 1200), now];
    if (tapTimesRef.current.length >= 3) {
      tapTimesRef.current = [];
      emitLumiEvent('tap_dizzy', 1500);
    } else {
      emitLumiEvent('tap_happy', 900);
    }
  };

  // Choreographed motion target based on active event & audio energy
  const animatePose = (() => {
    if (reduceMotion || hidden) return {};
    if (isMusicPlaying && (event === 'music_vibe' || event === 'idle')) {
      const bounce = 1.5 + audioEnergy * 3.8;
      return {
        y: [0, -bounce, 0],
        rotate: [-2.2, 2.2, -2.2],
        scale: [1, 1 + audioEnergy * 0.04, 1],
      };
    }
    switch (event) {
      case 'ignition_launch':
        return { y: [2, -10, 0], scale: [0.94, 1.09, 1] };
      case 'tap_happy':
        return { scale: [1, 0.89, 1.08, 1], y: [0, 2, -4, 0] };
      case 'tap_dizzy':
        return { rotate: [-8, 8, -6, 6, 0] };
      case 'habit_complete':
        return { rotate: [0, 360], scale: [1, 1.1, 1] };
      case 'crown_salute':
      case 'trifecta_done':
        return { y: [0, -5, 0, -5, 0], scale: [1, 1.06, 1] };
      case 'tab_nudge':
        return { scale: [1, 1.09, 1], y: [0, -3, 0] };
      case 'deep_focus':
        return { scale: [1, 1.02, 1] };
      case 'focus_break':
        return { y: [0, -3, 0], rotate: [-1.5, 1.5, -1.5] };
      case 'long_press':
        return { scale: 1.07 };
      case 'sleepy':
      case 'late_night':
        return { y: [0, 1.5, 0], scale: [0.97, 0.99, 0.97] };
      default:
        return idleStyle === 'drift'
          ? { y: [0, -2.2, 0, 2.2, 0], x: [0, 1.8, 0, -1.8, 0] }
          : { rotate: [0, -3, 0, 3, 0] };
    }
  })();

  const animDuration =
    isMusicPlaying && event === 'music_vibe'
      ? 0.52
      : event === 'ignition_launch' || event === 'tap_happy' || event === 'crown_salute'
        ? 0.75
        : event === 'deep_focus'
          ? 4.6
          : 5.5;

  const px = SIZE_PX[size];

  const layerProps = {
    uid,
    avatarId,
    primaryHex: avatar.primaryHex,
    secondaryHex: avatar.secondaryHex,
    event,
    auraId,
    accessoryId,
    isMusicPlaying,
    audioEnergy,
    pupilX,
    pupilY,
    blinking,
    reduceMotion,
    hidden,
    streakDays,
  };

  return (
    <motion.svg
      ref={svgRef}
      viewBox="0 0 100 100"
      width={px}
      height={px}
      role="img"
      aria-label={`${avatar.name} companion avatar`}
      data-testid={`lumi-avatar-stage-${size}`}
      data-lumi-avatar={avatarId}
      data-lumi-event={event}
      data-lumi-music={isMusicPlaying ? 'true' : 'false'}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        if (pressTimerRef.current !== null) {
          window.clearTimeout(pressTimerRef.current);
          pressTimerRef.current = null;
        }
      }}
      animate={animatePose}
      transition={{
        duration: animDuration,
        ease: 'easeInOut',
        repeat:
          event === 'tap_happy' ||
          event === 'tap_dizzy' ||
          event === 'habit_complete' ||
          event === 'ignition_launch'
            ? 0
            : Infinity,
      }}
      className={cn(
        'select-none overflow-visible',
        interactive && !eventOverride && 'cursor-pointer',
        className,
      )}
    >
      <AuraLayer {...layerProps} />
      <LumiBodyShape
        uid={uid}
        avatarId={avatarId}
        primaryHex={avatar.primaryHex}
        secondaryHex={avatar.secondaryHex}
      />
      <FaceExpressionLayer {...layerProps} />
      <AccessoryLayer {...layerProps} />
      <AutoPropLayer {...layerProps} />
      <ParticleLayer {...layerProps} />
    </motion.svg>
  );
}
