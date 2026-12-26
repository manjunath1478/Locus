import { useEffect, useId, useRef, useState } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import { LOCUS_SPOTLIGHT_TOUR_EVENT, LocusInteractiveTour } from '@/components/tour/LocusInteractiveTour';
import { LumiAvatarStage } from '@/components/lumi/avatars/LumiAvatarStage';
import { LumiAvatarStudio } from '@/components/lumi/avatars/LumiAvatarStudio';
import { useLumiMusicSync } from '@/components/lumi/avatars/useLumiMusicSync';
import { LumiQuickCard } from '@/components/lumi/LumiQuickCard';
import { toLocalIsoDate } from '@/lib/habitUtils';
import { useBatchStore } from '@/stores/useBatchStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { useDeskBotStore } from '@/stores/useDeskBotStore';
import { useLumiPresenceStore } from '@/stores/useLumiPresenceStore';
import { usePlayerStore } from '@/stores/usePlayerStore';
import {
  getAuraMeta,
  useLumiPreferencesStore,
  type LumiAccessoryId,
  type LumiArchetypeId,
  type LumiAuraId,
  type LumiAuraMeta,
} from '@/stores/lumiPreferencesStore';
import { JarvisPill } from './JarvisPill';

export const poses = {
  idle: [1, 1.035, 1],
  listening: [1, 1.09, 1],
  speaking: [1.01, 1.11, 1.03, 1.12, 1.01],
  thinking: [0.95, 1.02, 0.95],
  sleepy: [0.95, 0.98, 0.95],
  celebrating: [1, 1.2, 1],
  breathing: [0.85, 1.14, 1.14, 0.85, 0.85],
  working: [1, 1.025, 1],
};
export type Pose = keyof typeof poses | 'acting' | 'error';

const POSE_SCALE: Record<Pose, number[]> = {
  ...poses,
  acting: [0.98, 1.08, 0.98],
  error: [1, 0.96, 1.02, 1],
};

export interface LumiAvatarProps {
  pose?: Pose;
  size?: number | 'sm' | 'md' | 'lg';
  level?: number;
  archetype?: LumiArchetypeId;
  aura?: LumiAuraId;
  accessory?: LumiAccessoryId;
  className?: string;
}

function resolveSizePx(size: number | 'sm' | 'md' | 'lg'): number {
  if (typeof size === 'number') return size;
  if (size === 'sm') return 32;
  if (size === 'lg') return 144;
  return 40;
}

function ArchetypeSvg({
  archetype,
  aura,
  pose,
  id,
  sx,
  sy,
  reduce,
}: {
  archetype: LumiArchetypeId;
  aura: LumiAuraMeta;
  pose: Pose;
  id: string;
  sx: ReturnType<typeof useSpring>;
  sy: ReturnType<typeof useSpring>;
  reduce: boolean | null;
}) {
  const isBlinking = pose === 'sleepy';
  const eyeRy = isBlinking ? 1.5 : pose === 'listening' ? 8.2 : 6.8;
  const isSpeaking = pose === 'speaking';
  const isThinking = pose === 'thinking';
  const isActing = pose === 'acting';

  if (archetype === 'halo-drone' || archetype === 'nova-core' || archetype === 'pulse-waveform') {
    const drone = archetype === 'halo-drone',
      wave = archetype === 'pulse-waveform';
    return (
      <>
        <defs>
          <radialGradient id={id + 'plasma'} cx=".32" cy=".22" r=".8">
            <stop stopColor="white" />
            <stop offset=".24" stopColor={aura.secondary} />
            <stop offset=".62" stopColor={aura.primary} />
            <stop offset=".89" stopColor="#151136" />
            <stop offset="1" stopColor="#80edff" />
          </radialGradient>
        </defs>
        <circle
          cx="50"
          cy="50"
          r="40"
          fill={wave ? '#10132c' : 'url(#' + id + 'plasma)'}
          stroke={aura.secondary}
        />
        <motion.g
          animate={reduce ? {} : { rotate: 360 }}
          transition={{ duration: isThinking ? 2 : 16, ease: 'linear', repeat: Infinity }}
        >
          {wave
            ? Array.from({ length: 48 }, (_, i) => (
                <motion.line
                  key={i}
                  transform={'rotate(' + i * 7.5 + ' 50 50)'}
                  strokeLinecap="round"
                  stroke={i % 3 ? aura.secondary : '#94f9ff'}
                  strokeWidth="2.8"
                  x1={50}
                  y1={29}
                  x2={50}
                  y2={20}
                  style={{ originX: '50px', originY: '29px' }}
                  animate={
                    reduce
                      ? {}
                      : { scaleY: [1, isSpeaking ? 2.6 : 1.9, 1] }
                  }
                  transition={{ duration: 1.3, delay: i * 0.06, repeat: Infinity }}
                />
              ))
            : [-35, 35].map((angle) => (
                <ellipse
                  key={angle}
                  transform={'rotate(' + angle + ' 50 50)'}
                  cx="50"
                  cy="50"
                  rx="52"
                  ry={drone ? 31 : 19}
                  fill="none"
                  stroke={angle > 0 ? '#dffaff' : aura.secondary}
                  strokeWidth="2"
                />
              ))}
        </motion.g>
        {drone && (
          <motion.g style={{ x: sx, y: sy }}>
            <circle cx="50" cy="50" r="23" fill="#10132c" stroke="white" />
            <circle
              cx="50"
              cy="50"
              r={isThinking ? 6 : 13}
              fill={aura.primary}
              stroke="#90faff"
              strokeWidth="4"
            />
            <circle cx="44" cy="43" r="5" fill="white" />
          </motion.g>
        )}
      </>
    );
  }
  if (archetype === 'mecha-visor') {
    return (
      <g>
        <defs>
          <linearGradient id={`${id}-shell`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="55%" stopColor="#CBD5E1" />
            <stop offset="100%" stopColor={aura.secondary} stopOpacity="0.85" />
          </linearGradient>
          <linearGradient id={`${id}-visor`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#090D16" />
            <stop offset="100%" stopColor="#1E293B" />
          </linearGradient>
        </defs>
        {/* Antenna */}
        <line
          x1="50"
          y1="14"
          x2="50"
          y2="4"
          stroke={aura.primary}
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <motion.circle
          cx="50"
          cy="4"
          r="4"
          fill={aura.secondary}
          animate={
            reduce ? {} : { opacity: isActing || isThinking ? [0.5, 1, 0.5] : [0.75, 1, 0.75] }
          }
          transition={{ duration: 1.2, repeat: Infinity }}
        />
        {/* Side ears */}
        <rect x="6" y="40" width="9" height="22" rx="4.5" fill={aura.primary} />
        <rect x="85" y="40" width="9" height="22" rx="4.5" fill={aura.primary} />
        {/* Head */}
        <rect
          x="13"
          y="15"
          width="74"
          height="70"
          rx="26"
          fill={`url(#${id}-shell)`}
          stroke={aura.primary}
          strokeWidth="2"
        />
        {/* Visor */}
        <rect
          x="21"
          y="30"
          width="58"
          height="36"
          rx="14"
          fill={`url(#${id}-visor)`}
          stroke={aura.secondary}
          strokeWidth="1.5"
          strokeOpacity="0.7"
        />
        {/* LED Eyes */}
        <motion.g style={{ x: sx, y: sy }}>
          {[36, 64].map((cx) => (
            <motion.g
              key={cx}
              style={{ transformOrigin: 'center', transformBox: 'fill-box' }}
              animate={reduce ? {} : { scaleY: isBlinking ? 0.15 : [1, 1, 0.15, 1] }}
              transition={{ duration: 4, times: [0, 0.92, 0.96, 1], repeat: Infinity }}
            >
              {Array.from({ length: 15 }, (_, i) => (
                <circle
                  key={i}
                  cx={cx + ((i % 3) - 1) * 3.5}
                  cy={48 + (Math.floor(i / 3) - 2) * eyeRy * 0.48}
                  r="1.45"
                  fill={isSpeaking ? 'white' : aura.secondary}
                />
              ))}
            </motion.g>
          ))}
        </motion.g>
      </g>
    );
  }

  if (archetype === 'kitsune-cyber') {
    return (
      <g>
        <defs>
          <radialGradient id={`${id}-kit`} cx="0.4" cy="0.3" r="0.75">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="55%" stopColor={aura.secondary} />
            <stop offset="100%" stopColor={aura.primary} />
          </radialGradient>
        </defs>
        {/* Twin spirit tail aura arcs */}
        <motion.path
          d="M14 78 Q2 52 18 34"
          fill="none"
          stroke={aura.secondary}
          strokeWidth="4"
          strokeLinecap="round"
          strokeOpacity="0.55"
          animate={reduce ? {} : { pathLength: [0.7, 1, 0.7] }}
          transition={{ duration: 2.8, repeat: Infinity }}
        />
        <motion.path
          d="M86 78 Q98 52 82 34"
          fill="none"
          stroke={aura.secondary}
          strokeWidth="4"
          strokeLinecap="round"
          strokeOpacity="0.55"
          animate={reduce ? {} : { pathLength: [0.7, 1, 0.7] }}
          transition={{ duration: 2.8, repeat: Infinity, delay: 0.4 }}
        />
        {/* Fox ears */}
        <polygon
          points="18,42 15,8 42,24"
          fill={aura.primary}
          stroke="#FFFFFF88"
          strokeWidth="1.5"
        />
        <polygon
          points="82,42 85,8 58,24"
          fill={aura.primary}
          stroke="#FFFFFF88"
          strokeWidth="1.5"
        />
        <polygon points="22,36 20,16 37,26" fill={aura.secondary} fillOpacity="0.8" />
        <polygon points="78,36 80,16 63,26" fill={aura.secondary} fillOpacity="0.8" />
        {/* Fox head */}
        <path
          d="M10 40 33 23 50 29 67 23 90 40 80 66 50 91 20 66Z"
          fill={`url(#${id}-kit)`}
          stroke="#FFFFFFAA"
          strokeWidth="1.8"
        />
        {/* Forehead gem */}
        <polygon points="50,28 54,35 50,42 46,35" fill="#FFFFFF" fillOpacity="0.92" />
        {/* Eyes & nose */}
        <motion.g style={{ x: sx, y: sy }}>
          <path d="M18 41 44 52 46 61 28 55Z M82 41 56 52 54 61 72 55Z" fill="#110d31" />
          <path d="M26 48 41 55M74 48 59 55" stroke="#a4ffff" strokeWidth="3" />
          <path d="M42 69 58 69 50 79Z" fill="#170e35" />
        </motion.g>
      </g>
    );
  }

  if (archetype === 'prism-sentinel') {
    return (
      <g>
        <defs>
          <linearGradient id={`${id}-cube1`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={aura.secondary} stopOpacity="0.95" />
            <stop offset="100%" stopColor={aura.primary} stopOpacity="0.88" />
          </linearGradient>
          <linearGradient id={`${id}-cube2`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={aura.primary} />
            <stop offset="100%" stopColor="#0F172A" stopOpacity="0.85" />
          </linearGradient>
        </defs>
        {/* Top isometric face */}
        <polygon
          points="50,10 86,29 50,48 14,29"
          fill={`url(#${id}-cube1)`}
          stroke="#FFFFFFAA"
          strokeWidth="1.5"
        />
        {/* Left face */}
        <polygon
          points="14,29 50,48 50,90 14,71"
          fill={`url(#${id}-cube2)`}
          stroke="#FFFFFF88"
          strokeWidth="1.5"
        />
        {/* Right face */}
        <polygon
          points="86,29 50,48 50,90 86,71"
          fill={aura.primary}
          fillOpacity="0.72"
          stroke="#FFFFFF88"
          strokeWidth="1.5"
        />
        {/* Inner glowing prism core */}
        <motion.circle
          cx="50"
          cy="50"
          r="15"
          fill="#FFFFFF"
          fillOpacity="0.24"
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          animate={reduce ? {} : { scale: isSpeaking ? [0.88, 1.2, 0.88] : [0.88, 1.08, 0.88] }}
          transition={{ duration: isSpeaking ? 0.45 : 2.2, repeat: Infinity }}
        />
        <motion.g
          animate={reduce ? {} : { rotate: 360 }}
          transition={{ duration: isThinking ? 3 : 12, repeat: Infinity, ease: 'linear' }}
        >
          <path d="M50 23 72 50 50 77 28 50Z" stroke="#fff" fill={aura.secondary} />
          <path d="M50 23 50 77 28 50Z" fill="#fff" opacity=".7" />
          <path d="M28 50 72 50 50 77Z" fill={aura.primary} opacity=".65" />
        </motion.g>
      </g>
    );
  }

  return null;
}

function AccessoryOverlay({
  accessory,
  aura,
  reduce,
}: {
  accessory: LumiAccessoryId;
  aura: LumiAuraMeta;
  reduce: boolean | null;
}) {
  if (accessory === 'none') return null;
  if (accessory === 'halo-ring') {
    return (
      <motion.ellipse
        cx="50"
        cy="6"
        rx="24"
        ry="5.5"
        fill="none"
        stroke="#FDE68A"
        strokeWidth="3"
        animate={reduce ? {} : { y: [-1, 1.5, -1] }}
        transition={{ duration: 2.6, repeat: Infinity }}
      />
    );
  }
  if (accessory === 'mini-crown') {
    return (
      <polygon
        points="35,14 39,2 46,9 50,0 54,9 61,2 65,14"
        fill="#FBBF24"
        stroke="#FEF3C7"
        strokeWidth="1.2"
      />
    );
  }
  if (accessory === 'headphones') {
    return (
      <g>
        <path
          d="M12 46 C12 12, 88 12, 88 46"
          fill="none"
          stroke="#1E293B"
          strokeWidth="5.5"
          strokeLinecap="round"
        />
        <path
          d="M12 46 C12 12, 88 12, 88 46"
          fill="none"
          stroke={aura.secondary}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <rect
          x="4"
          y="39"
          width="10"
          height="22"
          rx="5"
          fill="#0F172A"
          stroke={aura.primary}
          strokeWidth="1.6"
        />
        <rect
          x="86"
          y="39"
          width="10"
          height="22"
          rx="5"
          fill="#0F172A"
          stroke={aura.primary}
          strokeWidth="1.6"
        />
      </g>
    );
  }
  if (accessory === 'cyber-visor') {
    return (
      <g>
        <rect
          x="24"
          y="42"
          width="52"
          height="14"
          rx="7"
          fill={aura.primary}
          fillOpacity="0.34"
          stroke={aura.secondary}
          strokeWidth="1.8"
        />
        <line
          x1="29"
          y1="49"
          x2="71"
          y2="49"
          stroke="#FFFFFF"
          strokeOpacity="0.55"
          strokeWidth="1.2"
        />
      </g>
    );
  }
  if (accessory === 'orbiting-sparks') {
    return (
      <motion.g
        animate={reduce ? {} : { rotate: 360 }}
        transition={{ duration: 6, repeat: Infinity, ease: 'linear' }}
        style={{ originX: '50px', originY: '50px' }}
      >
        <circle cx="8" cy="24" r="3" fill="#FDE68A" />
        <circle cx="92" cy="74" r="2.8" fill={aura.secondary} />
        <path d="M84 10l1.8 4.5 4.5 1.8-4.5 1.8-1.8 4.5-1.8-4.5-4.5-1.8 4.5-1.8Z" fill="#FFFFFF" />
      </motion.g>
    );
  }
  return null;
}

export function LumiAvatar({
  pose = 'idle',
  size = 36,
  level = 0,
  archetype: archetypeOverride,
  aura: auraOverride,
  accessory: accessoryOverride,
  className,
}: LumiAvatarProps) {
  const id = useId().replace(/:/g, '');
  const glow = useLumiPreferencesStore((s) => s.glow);
  const storeArchetype = useLumiPreferencesStore((s) => s.archetype);
  const storeAura = useLumiPreferencesStore((s) => s.aura);
  const storeAccessory = useLumiPreferencesStore((s) => s.accessory);

  const archetype = archetypeOverride ?? storeArchetype;
  const aura = getAuraMeta(auraOverride ?? storeAura);
  const accessory = accessoryOverride ?? storeAccessory;
  const px = resolveSizePx(size);

  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 180, damping: 20 });
  const sy = useSpring(y, { stiffness: 180, damping: 20 });
  const reduce = useReducedMotion();

  useEffect(() => {
    if (reduce || typeof window === 'undefined') return;
    function move(e: PointerEvent) {
      x.set(10 * (e.clientX / window.innerWidth - 0.5));
      y.set(8 * (e.clientY / window.innerHeight - 0.5));
    }
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, [reduce, x, y]);

  return (
    <motion.svg
      width={px}
      height={px}
      viewBox="-6 -8 112 114"
      aria-hidden="true"
      data-pose={pose}
      data-archetype={archetype}
      data-aura={aura.id}
      className={className}
      style={{
        pointerEvents: 'none',
        overflow: 'visible',
        filter: `drop-shadow(0 2px ${glow * px * 0.16}px ${aura.glow})`,
        opacity: pose === 'sleepy' ? 0.78 : 1,
      }}
      animate={
        reduce
          ? {}
          : {
              scale: level ? 1 + level * 0.15 : POSE_SCALE[pose],
              y: pose === 'celebrating' ? [0, -8, 0] : 0,
              x: pose === 'error' ? [0, -4, 4, -3, 0] : 0,
            }
      }
      transition={{
        duration: level
          ? 0.08
          : pose === 'speaking'
            ? 0.65
            : pose === 'celebrating' || pose === 'error'
              ? 0.55
              : pose === 'listening' || pose === 'acting'
                ? 1.3
                : 3,
        repeat: level || pose === 'celebrating' || pose === 'error' ? 0 : Infinity,
      }}
    >
      {level > 0 && (
        <circle
          cx="50"
          cy="50"
          r={43 + level * 10}
          stroke={aura.secondary}
          opacity=".7"
          fill="none"
        />
      )}
      <ArchetypeSvg
        key={archetype}
        archetype={archetype}
        aura={aura}
        pose={pose}
        id={id}
        sx={sx}
        sy={sy}
        reduce={reduce}
      />
      <AccessoryOverlay accessory={accessory} aura={aura} reduce={reduce} />
      {pose === 'celebrating' && (
        <path d="M84 -2l4 10 10 4-10 4-4 10-4-10-10-4 10-4Z" fill="#FBBF24" />
      )}
    </motion.svg>
  );
}

export function LumiPet() {
  useLumiMusicSync(true);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const opened = useDeskBotStore((s) => s.modalOpen);
  const playing = usePlayerStore((s) => s.isPlaying);
  const displayName = useLumiPreferencesStore((s) => s.displayName);
  const aura = useLumiPreferencesStore((s) => s.aura);
  const auraMeta = getAuraMeta(aura);

  const [quickCardOpen, setQuickCardOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [streams, setStreams] = useState(0);
  const [hint, setHint] = useState(() =>
    typeof sessionStorage !== 'undefined' &&
    sessionStorage.getItem('lumi-day') === new Date().toDateString()
      ? ''
      : 'Your daily brief',
  );

  // Morning 05:00-10:00 once-per-day greeting
  useEffect(() => {
    const hr = new Date().getHours();
    const todayIso = toLocalIsoDate();
    const presence = useLumiPresenceStore.getState();
    if (hr >= 5 && hr < 10 && presence.lastMorningGreetIso !== todayIso) {
      presence.markMorningGreeted(todayIso);
      presence.emitLumiEvent('morning_greet', 2000);
    }
  }, []);

  useEffect(() => {
    function celebrate() {
      useLumiPresenceStore.getState().emitLumiEvent('trifecta_done', 1800);
    }
    function onStream(e: Event) {
      setStreams((n) => Math.max(0, n + Number((e as CustomEvent).detail || 0)));
    }
    function onOpenStudio() {
      setQuickCardOpen(false);
      setStudioOpen(true);
    }
    function onOpenTour() {
      setQuickCardOpen(false);
      setTourOpen(true);
    }

    const unsubTasks = useCommandStore.subscribe((s, p) => {
      if (
        s.tasksById !== p.tasksById &&
        Object.values(s.tasksById).some((t) => t.is_done && p.tasksById[t.id]?.is_done === false)
      ) {
        useLumiPresenceStore.getState().emitLumiEvent('tap_happy', 1200);
      }
    });
    const unsubLessons = useBatchStore.subscribe((s, p) => {
      if (s.videosByBatch === p.videosByBatch) return;
      for (const [id, list] of Object.entries(s.videosByBatch)) {
        const old = p.videosByBatch[id];
        if (
          old &&
          old !== list &&
          list.some((v, i) => v.is_completed && old[i]?.id === v.id && !old[i].is_completed)
        ) {
          useLumiPresenceStore.getState().emitLumiEvent('lecture_note_spark', 1400);
          setHint('Generate 3 flashcards?');
          break;
        }
      }
    });

    window.addEventListener('lumi-win', celebrate);
    window.addEventListener('lumi-stream', onStream);
    window.addEventListener('locus:open-lumi-studio', onOpenStudio);
    window.addEventListener(LOCUS_SPOTLIGHT_TOUR_EVENT, onOpenTour);
    return () => {
      unsubTasks();
      unsubLessons();
      window.removeEventListener('lumi-win', celebrate);
      window.removeEventListener('lumi-stream', onStream);
      window.removeEventListener('locus:open-lumi-studio', onOpenStudio);
      window.removeEventListener(LOCUS_SPOTLIGHT_TOUR_EVENT, onOpenTour);
    };
  }, []);

  useEffect(() => {
    useLumiPresenceStore.getState().setAiState(streams > 0 ? 'ai_thinking' : null);
  }, [streams]);

  useEffect(() => {
    if (playing) {
      useLumiPresenceStore.getState().emitLumiEvent('lecture_watch', 1600);
    }
  }, [playing]);

  useEffect(() => {
    if (hint && typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem('lumi-day', new Date().toDateString());
      const t = window.setTimeout(() => setHint(''), 12000);
      return () => window.clearTimeout(t);
    }
  }, [hint]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-testid="lumi-top-trigger"
        aria-expanded={quickCardOpen || opened}
        aria-haspopup="dialog"
        aria-label="Open Lumi"
        title={hint || `${displayName} · Alt + Space`}
        className="relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-transform duration-150 hover:scale-105 active:scale-95 outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
        onClick={() => {
          setHint('');
          setQuickCardOpen((v) => !v);
        }}
      >
        <LumiAvatarStage size="hud" interactive={false} />
        {hint && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-0 top-0 h-2 w-2 rounded-full ring-2 ring-[var(--bg-surface)]"
            style={{ backgroundColor: auraMeta.primary }}
          />
        )}
      </button>
      <LumiQuickCard
        open={quickCardOpen}
        onClose={() => setQuickCardOpen(false)}
        anchorRef={triggerRef}
        onOpenStudio={() => setStudioOpen(true)}
      />
      <LumiAvatarStudio open={studioOpen} onClose={() => setStudioOpen(false)} />
      <LocusInteractiveTour open={tourOpen} onClose={() => setTourOpen(false)} />
      <JarvisPill />
    </>
  );
}
