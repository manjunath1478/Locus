import { useLibraryStore } from '@/stores/useLibraryStore';
import { useEffect, useMemo, useRef, useState } from 'react';
import { router } from '@/router';
import { useLumiPresenceStore } from '@/stores/useLumiPresenceStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { useThemeStore } from '@/stores/useThemeStore';
import {
  normalizeCinemaSceneRecipe,
  resolveCinemaPageKey,
  type CinemaMobileAnchor,
  type CinemaSceneRecipe,
} from '@/theme/cinemaScene';
import {
  CharacterCursorCompanion,
  classifyCompanionReaction,
  type CompanionReactionMood,
} from '@/components/theme/CharacterCursorCompanion';

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(5, 8, 17, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getMobileAnchorClasses(anchor: CinemaMobileAnchor): string {
  switch (anchor) {
    case 'hidden':
      return 'hidden';
    case 'top-right':
      return 'sm:hidden right-2 top-14 left-auto bottom-auto';
    case 'bottom-center':
      return 'sm:hidden left-1/2 bottom-16 -translate-x-1/2 right-auto top-auto';
    case 'bottom-right':
    default:
      return 'sm:hidden right-2 bottom-16 left-auto top-auto';
  }
}

const MOBILE_SPARKLE_OFFSETS = [
  { dx: -26, dy: -32, delay: '0ms', size: 7 },
  { dx: 24, dy: -28, delay: '70ms', size: 6 },
  { dx: -14, dy: -42, delay: '120ms', size: 8 },
  { dx: 18, dy: -40, delay: '140ms', size: 6 },
] as const;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  colorIdx: 0 | 1;
}

/**
 * 3-Layer GPU-Accelerated Cinema Theme Engine (NO video loops):
 * Layer 1: Base Scene Backdrop + theme scrim (0.4x depth parallax)
 * Layer 2: Optional Transparent Character Cutout PNG (1.0x depth parallax; mouse / mobile tilt / scroll fallback)
 * Layer 3: Lightweight 2D Canvas FX (auto-pauses on hidden tab, disabled in Battery Saver & Motion Off)
 */
export function CinemaThemeBackdrop() {
  const themeId = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const activeCustomThemeId = useThemeStore((s) => s.activeCustomThemeId);
  const customThemes = useThemeStore((s) => s.customThemes);
  const customWallpaperUrls = useThemeStore((s) => s.customWallpaperUrls);
  const customCharacterUrls = useThemeStore((s) => s.customCharacterUrls);
  const batterySaverMode = useThemeStore((s) => s.batterySaverMode);
  const motionMode = useThemeStore((s) => s.motionMode);
  const isFocusRunning = usePomodoroStore((s) => s.isRunning);
  const activeEvent = useLumiPresenceStore((s) => s.activeEvent);

  const [mobileReaction, setMobileReaction] = useState<{
    mood: CompanionReactionMood;
    seq: number;
  }>({ mood: 'idle', seq: 0 });

  useEffect(() => {
    const mood = classifyCompanionReaction(activeEvent);
    if (mood === 'idle') return;
    setMobileReaction((prev) => ({ mood, seq: prev.seq + 1 }));
    const durationMs = mood === 'excited' ? 1500 : mood === 'oops' ? 750 : 1200;
    const timer = window.setTimeout(() => {
      setMobileReaction((prev) => ({ ...prev, mood: 'idle' }));
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [activeEvent]);

  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/',
  );

  useEffect(() => {
    const update = () => {
      setPathname(router.state.location.pathname || window.location.pathname || '/');
    };
    update();
    const unsub = router.subscribe('onResolved', update);
    return () => unsub();
  }, []);

  const activeTheme = useMemo(() => {
    if (themeId !== 'custom' || !activeCustomThemeId) return null;
    return customThemes.find((t) => t.id === activeCustomThemeId) ?? null;
  }, [themeId, activeCustomThemeId, customThemes]);

  const recipe: CinemaSceneRecipe | null = useMemo(() => {
    if (!activeTheme) return null;
    return normalizeCinemaSceneRecipe(
      activeTheme.sceneRecipe,
      activeTheme.primaryHex,
      activeTheme.secondaryHex,
    );
  }, [activeTheme]);

  const backdropUrl = activeTheme ? customWallpaperUrls[activeTheme.id] ?? null : null;
  const characterUrl = activeTheme ? customCharacterUrls[activeTheme.id] ?? null : null;

  const pdfOpen = useLibraryStore(s => !!s.activeMaterialId &&
    s.materialsById[s.activeMaterialId]?.file_type === 'pdf');
  const pageKey = pathname === '/library' && pdfOpen ? 'pdf' : resolveCinemaPageKey(pathname);
  const isPageEnabled = recipe ? Boolean(recipe.pageVisibility[pageKey]) : false;
  const hasAnyLayer = Boolean(
    backdropUrl || characterUrl || (recipe && recipe.fx !== 'none'),
  );
  const shouldRender = Boolean(activeTheme && recipe && isPageEnabled && hasAnyLayer);

  const backdropLayerRef = useRef<HTMLDivElement | null>(null);
  const characterLayerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Layer 1 & 2 Parallax Controller (Desktop pointer + Mobile tilt ON by default when Battery Saver is off + scroll fallback)
  useEffect(() => {
    if (!shouldRender || !recipe) return;
    const strength = batterySaverMode || motionMode === 'minimal' ? 0 : recipe.parallaxStrength;
    if (strength <= 0) {
      if (backdropLayerRef.current) backdropLayerRef.current.style.transform = 'translate3d(0,0,0)';
      if (characterLayerRef.current) characterLayerRef.current.style.transform = 'translate3d(0,0,0)';
      return;
    }

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let rafId = 0;
    let hasTiltSignal = false;

    const schedule = () => {
      if (!document.hidden && !rafId) rafId = requestAnimationFrame(tick);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      schedule();
      targetX = Math.max(-1, Math.min(1, nx));
      targetY = Math.max(-1, Math.min(1, ny));
    };

    const onDeviceOrientation = (e: DeviceOrientationEvent) => {
      if (e.gamma == null && e.beta == null) return;
      schedule();
      hasTiltSignal = true;
      const gx = ((e.gamma ?? 0) / 30);
      const gy = (((e.beta ?? 45) - 45) / 30);
      targetX = Math.max(-1, Math.min(1, gx));
      targetY = Math.max(-1, Math.min(1, gy));
    };

    const onScroll = (event: Event) => {
      if (hasTiltSignal) return;
      const el = event.target instanceof Element ? event.target : document.documentElement;
      const ratio = Math.min(1, Math.max(0, el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight)));
      schedule();
      targetY = (ratio - 0.5) * 1.4;
    };

    const tick = () => {
      rafId = 0;
      if (!document.hidden) {
        currentX += (targetX - currentX) * 0.08;
        currentY += (targetY - currentY) * 0.08;
        const bx = (-currentX * strength * 0.4).toFixed(2);
        const by = (-currentY * strength * 0.4).toFixed(2);
        const cx = (currentX * strength).toFixed(2);
        const cy = (currentY * strength).toFixed(2);
        if (backdropLayerRef.current) {
          backdropLayerRef.current.style.transform = `translate3d(${bx}px, ${by}px, 0) scale(1.04)`;
        }
        if (characterLayerRef.current) {
          characterLayerRef.current.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
        }
      }
      if (Math.abs(currentX - targetX) + Math.abs(currentY - targetY) > 0.001) schedule();
    };
    const visibility = () => {
      cancelAnimationFrame(rafId);
      rafId = 0;
      schedule();
    };
    document.addEventListener('visibilitychange', visibility);

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    if (recipe.mobileTiltEnabled && !batterySaverMode && typeof DeviceOrientationEvent !== 'undefined') {
      window.addEventListener('deviceorientation', onDeviceOrientation, { passive: true });
    }
    schedule();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll, true);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('deviceorientation', onDeviceOrientation);
    };
  }, [shouldRender, recipe, batterySaverMode, motionMode]);

  // Layer 3: Lightweight 2D Canvas Ambient FX (zero video, battery-safe, auto-pauses when tab hidden)
  useEffect(() => {
    if (!shouldRender || !recipe || recipe.fx === 'none' || batterySaverMode || motionMode === 'minimal') {
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isMobile = window.innerWidth < 768;
    const targetFps = isMobile ? 28 : 48;
    const frameInterval = 1000 / targetFps;
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width;
      canvas.height = height;
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    const baseCount =
      recipe.fx === 'scanlines' || recipe.fx === 'aurora'
        ? 0
        : Math.max(
            12,
            Math.min(
              isMobile ? 42 : 78,
              Math.round((isMobile ? 28 : 54) * recipe.fxDensity),
            ),
          );

    const speedMult =
      recipe.fxSpeed *
      (isFocusRunning
        ? recipe.focusReaction === 'embers-boost'
          ? 1.3
          : recipe.focusReaction === 'calm'
            ? 0.55
            : 1.0
        : 1.0);

    const particles: Particle[] = Array.from({ length: baseCount }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.6,
      vy:
        recipe.fx === 'embers'
          ? -(0.4 + Math.random() * 1.1)
          : recipe.fx === 'rain'
            ? 5.5 + Math.random() * 4.5
            : recipe.fx === 'snow' || recipe.fx === 'petals'
              ? 0.45 + Math.random() * 0.9
              : (Math.random() - 0.5) * 0.3,
      size:
        recipe.fx === 'stars'
          ? 0.9 + Math.random() * 1.8
          : recipe.fx === 'petals'
            ? 3.5 + Math.random() * 3.5
            : recipe.fx === 'rain'
              ? 1 + Math.random() * 0.7
              : 1.2 + Math.random() * 2.4,
      alpha: 0.22 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2,
      colorIdx: idx % 3 === 0 ? 1 : 0,
    }));

    let rafId = 0;
    let lastDraw = 0;
    const primary = recipe.fxColor;
    const secondary = recipe.fxSecondaryColor || recipe.fxColor;

    const renderFrame = (ts: number) => {
      rafId = requestAnimationFrame(renderFrame);
      if (document.hidden || ts - lastDraw < frameInterval) return;
      lastDraw = ts;

      ctx.clearRect(0, 0, width, height);

      if (recipe.fx === 'scanlines') {
        ctx.fillStyle = hexToRgba(primary, 0.045);
        for (let y = 0; y < height; y += 4) {
          ctx.fillRect(0, y, width, 1);
        }
        return;
      }

      if (recipe.fx === 'aurora') {
        const t = ts * 0.00035 * speedMult;
        const g1 = ctx.createRadialGradient(
          width * (0.3 + Math.sin(t) * 0.2),
          height * 0.22,
          20,
          width * 0.5,
          height * 0.25,
          width * 0.65,
        );
        g1.addColorStop(0, hexToRgba(primary, 0.16));
        g1.addColorStop(0.5, hexToRgba(secondary, 0.08));
        g1.addColorStop(1, 'transparent');
        ctx.fillStyle = g1;
        ctx.fillRect(0, 0, width, height);
        return;
      }

      for (const p of particles) {
        p.phase += 0.025 * speedMult;
        if (recipe.fx === 'stars') {
          const twinkle = p.alpha * (0.45 + 0.55 * Math.sin(p.phase));
          ctx.fillStyle = hexToRgba(p.colorIdx === 0 ? primary : secondary, twinkle);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }

        if (recipe.fx === 'rain') {
          p.x -= 0.7 * speedMult;
          p.y += p.vy * speedMult;
          if (p.y > height + 20) {
            p.y = -20;
            p.x = Math.random() * width;
          }
          ctx.strokeStyle = hexToRgba(primary, p.alpha * 0.65);
          ctx.lineWidth = p.size;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - 2, p.y + 14);
          ctx.stroke();
          continue;
        }

        p.x += (p.vx + Math.sin(p.phase) * 0.35) * speedMult;
        p.y += p.vy * speedMult;

        if (p.y < -12) p.y = height + 12;
        if (p.y > height + 12) p.y = -12;
        if (p.x < -12) p.x = width + 12;
        if (p.x > width + 12) p.x = -12;

        const color = p.colorIdx === 0 ? primary : secondary;
        ctx.fillStyle = hexToRgba(color, p.alpha);
        if (recipe.fx === 'petals') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.phase);
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const visibility = () => {
      cancelAnimationFrame(rafId);
      if (!document.hidden) rafId = requestAnimationFrame(renderFrame);
    };
    document.addEventListener('visibilitychange', visibility);
    visibility();
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [shouldRender, recipe, batterySaverMode, motionMode, isFocusRunning]);

  if (!shouldRender || !recipe) return null;

  return (
    <>
      <div
        data-testid="cinema-theme-backdrop"
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      >
        {/* Layer 1: Base Scene Backdrop + Readability Scrim */}
        {backdropUrl ? (
          <div
            ref={backdropLayerRef}
            className="absolute inset-0 will-change-transform"
            style={{ transform: 'translate3d(0,0,0) scale(1.04)' }}
          >
            <img
              src={backdropUrl}
              alt=""
              decoding="async"
              className="h-full w-full object-cover"
            />
          </div>
        ) : null}

        {/* Tint Scrim for guaranteed UI legibility */}
        <div
          className="absolute inset-0"
          style={{
            background: backdropUrl
              ? `linear-gradient(135deg, ${hexToRgba(recipe.tintHex, Math.min(0.92, recipe.scrimOpacity + 0.14))} 0%, ${hexToRgba(recipe.tintHex, recipe.scrimOpacity)} 60%, ${hexToRgba(recipe.tintHex, Math.min(0.9, recipe.scrimOpacity + 0.08))} 100%)`
              : `radial-gradient(90% 80% at 80% 15%, ${hexToRgba(recipe.fxColor, 0.12)}, transparent 65%)`,
          }}
        />

        {/* Layer 2 (Mobile-Only): Compact Reactive Corner Companion */}
        {characterUrl && recipe.characterMobileAnchor !== 'hidden' ? (
          <div
            data-testid="mobile-corner-companion"
            className={`absolute ${getMobileAnchorClasses(recipe.characterMobileAnchor)}`}
            style={{
              opacity: recipe.characterOpacity,
            }}
          >
            <div ref={characterLayerRef} className="relative will-change-transform">
              <div
                key={mobileReaction.seq}
                className={
                  !batterySaverMode && motionMode !== 'minimal'
                    ? mobileReaction.mood === 'excited'
                      ? 'locus-companion-excited relative'
                      : mobileReaction.mood === 'oops'
                        ? 'locus-companion-oops relative'
                        : mobileReaction.mood === 'vibe'
                          ? 'locus-companion-vibe relative'
                          : 'relative'
                    : 'relative'
                }
              >
                <img
                  src={characterUrl}
                  alt=""
                  decoding="async"
                  className="max-h-[22vh] w-auto max-w-[34vw] object-contain drop-shadow-[0_14px_28px_rgba(0,0,0,0.45)]"
                  style={{
                    transform: `scale(${Math.min(1.15, recipe.characterScale)})`,
                    transformOrigin: 'bottom right',
                  }}
                />
                {mobileReaction.mood === 'excited' &&
                !batterySaverMode &&
                motionMode !== 'minimal'
                  ? MOBILE_SPARKLE_OFFSETS.map((sp, idx) => (
                      <span
                        key={idx}
                        className="locus-companion-sparkle pointer-events-none absolute top-1/3 left-1/2 rounded-full"
                        style={
                          {
                            width: `${sp.size}px`,
                            height: `${sp.size}px`,
                            backgroundColor:
                              idx % 2 === 0
                                ? recipe.fxColor
                                : recipe.fxSecondaryColor ?? '#F59E0B',
                            boxShadow: `0 0 8px ${idx % 2 === 0 ? recipe.fxColor : recipe.fxSecondaryColor ?? '#F59E0B'}`,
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
          </div>
        ) : null}

        {/* Layer 3: Lightweight 2D Canvas FX */}
        {recipe.fx !== 'none' && !batterySaverMode && motionMode !== 'minimal' ? (
          <canvas
            ref={canvasRef}
            className="absolute inset-0 h-full w-full"
          />
        ) : null}
      </div>

      {/* Desktop-Only ((pointer: fine)) Animated Cursor Companion floating above UI */}
      {characterUrl ? (
        <CharacterCursorCompanion
          characterUrl={characterUrl}
          characterScale={recipe.characterScale}
          characterOpacity={recipe.characterOpacity}
          accentColor={recipe.fxColor}
          secondaryColor={recipe.fxSecondaryColor}
          disabled={batterySaverMode || motionMode === 'minimal'}
        />
      ) : null}
    </>
  );
}
