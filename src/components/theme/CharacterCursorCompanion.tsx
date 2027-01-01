import { useEffect, useMemo, useRef, useState } from 'react';
import { useLumiPresenceStore, type LumiEventType } from '@/stores/useLumiPresenceStore';

export type CompanionReactionMood = 'idle' | 'excited' | 'oops' | 'vibe';

const EXCITED_EVENTS = new Set<LumiEventType>([
  'habit_complete',
  'code_passed',
  'flashcard_combo_3',
  'flashcard_combo_5',
  'trifecta_done',
  'crown_salute',
  'lecture_note_spark',
  'ignition_launch',
  'shield_recharge',
]);

const OOPS_EVENTS = new Set<LumiEventType>([
  'code_error',
  'flashcard_miss',
  'tab_nudge',
]);

const VIBE_EVENTS = new Set<LumiEventType>([
  'deep_focus',
  'ai_thinking',
  'ai_speaking',
  'code_running',
  'music_vibe',
]);

export function classifyCompanionReaction(
  eventType: LumiEventType | null | undefined,
): CompanionReactionMood {
  if (!eventType) return 'idle';
  if (EXCITED_EVENTS.has(eventType)) return 'excited';
  if (OOPS_EVENTS.has(eventType)) return 'oops';
  if (VIBE_EVENTS.has(eventType)) return 'vibe';
  return 'idle';
}

export function computeCursorCompanionSizePx(characterScale: number): number {
  const safeScale = Number.isFinite(characterScale) ? characterScale : 0.95;
  return Math.round(Math.max(32, Math.min(64, 44 * safeScale)));
}

interface CharacterCursorCompanionProps {
  characterUrl: string;
  characterScale: number;
  characterOpacity: number;
  accentColor: string;
  secondaryColor?: string;
  disabled?: boolean;
}

const SPARKLE_OFFSETS = [
  { dx: -22, dy: -26, delay: '0ms', size: 7 },
  { dx: 24, dy: -22, delay: '60ms', size: 6 },
  { dx: -28, dy: 6, delay: '120ms', size: 5 },
  { dx: 28, dy: 8, delay: '90ms', size: 7 },
  { dx: 0, dy: -32, delay: '40ms', size: 8 },
  { dx: 16, dy: -30, delay: '150ms', size: 5 },
] as const;

/**
 * Desktop-only ((pointer: fine)) animated Character Cursor Companion.
 * Smooth 60fps requestAnimationFrame spring follow (zero React re-renders per mousemove),
 * auto horizontal flip, velocity lean, hover perk-up, click squish-hop, auto-fade over
 * inputs/code editors, and joyful excitement reactions wired to useLumiPresenceStore.
 */
export function CharacterCursorCompanion({
  characterUrl,
  characterScale,
  characterOpacity,
  accentColor,
  secondaryColor = '#F59E0B',
  disabled = false,
}: CharacterCursorCompanionProps) {
  const activeEvent = useLumiPresenceStore((s) => s.activeEvent);

  const [isDesktopFinePointer, setIsDesktopFinePointer] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(pointer: fine) and (min-width: 640px)').matches;
  });

  const [hasPointerMoved, setHasPointerMoved] = useState(false);
  const [reaction, setReaction] = useState<{ mood: CompanionReactionMood; seq: number }>({
    mood: 'idle',
    seq: 0,
  });

  const rootRef = useRef<HTMLDivElement | null>(null);
  const spriteRef = useRef<HTMLImageElement | null>(null);

  const sizePx = useMemo(
    () => computeCursorCompanionSizePx(characterScale),
    [characterScale],
  );

  // Track pointer media query (desktop fine pointer vs touch mobile)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(pointer: fine) and (min-width: 640px)');
    const update = () => setIsDesktopFinePointer(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  // React to LOCUS win / error / vibe events
  useEffect(() => {
    const mood = classifyCompanionReaction(activeEvent);
    if (mood === 'idle') return;
    setReaction((prev) => ({ mood, seq: prev.seq + 1 }));
    const durationMs = mood === 'excited' ? 1600 : mood === 'oops' ? 800 : 1200;
    const timer = window.setTimeout(() => {
      setReaction((prev) => ({ ...prev, mood: 'idle' }));
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [activeEvent]);

  // 60fps spring-follow loop (DOM transform only, zero React re-renders on mousemove)
  useEffect(() => {
    if (disabled || !isDesktopFinePointer) return;

    let targetX = window.innerWidth * 0.65;
    let targetY = window.innerHeight * 0.65;
    let curX = targetX;
    let curY = targetY;
    let facing: 1 | -1 = 1;
    let isHoverInteractive = false;
    let isOverTextInput = false;
    let clickHopEnergy = 0;
    let revealed = false;
    let rafId = 0;
    let lastTime = performance.now();

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      const offsetX = 18;
      const offsetY = 18;
      const maxX = Math.max(12, window.innerWidth - sizePx - 8);
      const maxY = Math.max(12, window.innerHeight - sizePx - 8);
      targetX = Math.max(8, Math.min(maxX, e.clientX + offsetX));
      targetY = Math.max(8, Math.min(maxY, e.clientY + offsetY));

      if (!revealed) {
        revealed = true;
        curX = targetX;
        curY = targetY;
        setHasPointerMoved(true);
      }

      const el = e.target as HTMLElement | null;
      if (el) {
        isOverTextInput = Boolean(
          el.closest(
            'input[type="text"], input[type="search"], input[type="email"], input[type="password"], input[type="url"], input:not([type]), textarea, [contenteditable="true"], .monaco-editor',
          ),
        );
        isHoverInteractive =
          !isOverTextInput &&
          Boolean(
            el.closest(
              'button, a, [role="button"], input[type="checkbox"], input[type="radio"], [data-interactive="true"]',
            ),
          );
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      clickHopEnergy = 1;
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.008, (now - lastTime) / 1000));
      lastTime = now;

      // Smooth spring-lerp toward cursor
      const lerpFactor = 1 - Math.exp(-13 * dt);
      const dx = targetX - curX;
      const dy = targetY - curY;
      curX += dx * lerpFactor;
      curY += dy * lerpFactor;

      if (Math.abs(dx) > 2.2) {
        facing = dx < 0 ? -1 : 1;
      }

      // Decay click hop
      if (clickHopEnergy > 0.005) {
        clickHopEnergy = Math.max(0, clickHopEnergy - dt * 4.4);
      } else {
        clickHopEnergy = 0;
      }

      // Velocity tilt & idle floating bob
      const tiltDeg = Math.max(-16, Math.min(16, dx * 0.22));
      const idleBobY = Math.sin(now * 0.0032) * 2.5;
      const hopY = -Math.sin(clickHopEnergy * Math.PI) * 11;
      const scaleX = (isHoverInteractive ? 1.12 : 1) * (1 + Math.sin(clickHopEnergy * Math.PI) * 0.14);
      const scaleY = (isHoverInteractive ? 1.12 : 1) * (1 - Math.sin(clickHopEnergy * Math.PI) * 0.12);

      if (rootRef.current) {
        rootRef.current.style.transform = `translate3d(${curX.toFixed(1)}px, ${(curY + idleBobY + hopY).toFixed(1)}px, 0)`;
        rootRef.current.style.opacity = String(
          isOverTextInput ? Math.min(0.26, characterOpacity) : characterOpacity,
        );
      }

      if (spriteRef.current) {
        spriteRef.current.style.transform = `scaleX(${facing}) rotate(${(tiltDeg * facing).toFixed(1)}deg) scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.cancelAnimationFrame(rafId);
    };
  }, [disabled, isDesktopFinePointer, sizePx, characterOpacity]);

  if (disabled || !isDesktopFinePointer || !characterUrl) return null;

  return (
    <div
      ref={rootRef}
      data-testid="character-cursor-companion"
      data-mood={reaction.mood}
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 z-[9999] hidden select-none will-change-transform transition-opacity duration-150 sm:block"
      style={{
        width: `${sizePx}px`,
        height: `${sizePx}px`,
        opacity: hasPointerMoved ? characterOpacity : 0,
      }}
    >
      {/* Reaction wrapper for CSS excitement / oops / vibe keyframes */}
      <div
        key={reaction.seq}
        className={
          reaction.mood === 'excited'
            ? 'locus-companion-excited relative h-full w-full'
            : reaction.mood === 'oops'
              ? 'locus-companion-oops relative h-full w-full'
              : reaction.mood === 'vibe'
                ? 'locus-companion-vibe relative h-full w-full'
                : 'relative h-full w-full'
        }
      >
        <img
          ref={spriteRef}
          src={characterUrl}
          alt=""
          decoding="async"
          draggable={false}
          className="h-full w-full object-contain will-change-transform"
          style={{
            filter:
              reaction.mood === 'excited'
                ? `drop-shadow(0 0 10px ${accentColor}) drop-shadow(0 6px 14px rgba(0,0,0,0.42))`
                : `drop-shadow(0 6px 14px rgba(0,0,0,0.38))`,
          }}
        />

        {/* Sparkle burst particles on excitement wins */}
        {reaction.mood === 'excited'
          ? SPARKLE_OFFSETS.map((sp, idx) => (
              <span
                key={idx}
                className="locus-companion-sparkle pointer-events-none absolute top-1/2 left-1/2 rounded-full"
                style={
                  {
                    width: `${sp.size}px`,
                    height: `${sp.size}px`,
                    backgroundColor: idx % 2 === 0 ? accentColor : secondaryColor,
                    boxShadow: `0 0 8px ${idx % 2 === 0 ? accentColor : secondaryColor}`,
                    animationDelay: sp.delay,
                    '--sp-dx': `${sp.dx}px`,
                    '--sp-dy': `${sp.dy}px`,
                  } as React.CSSProperties
                }
              />
            ))
          : null}
      </div>
    </div>
  );
}
