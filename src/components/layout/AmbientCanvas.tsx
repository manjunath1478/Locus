import { useEffect, useRef } from 'react';
import { useThemeStore } from '@/stores/useThemeStore';
import { prefersReducedMotion } from '@/theme/motion';
import type { ThemeId } from '@/types/database';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  hue: 'primary' | 'secondary';
  phase: number;
}

function getThemeColors(theme: ThemeId, primaryHex: string, secondaryHex: string): [string, string] {
  switch (theme) {
    case 'baahubali':
      return ['#E5A93C', '#F97316'];
    case 'rrr':
      return ['#EF4444', '#0EA5E9'];
    case 'kgf':
      return ['#D4AF37', '#FBBF24'];
    case 'ramayana':
      return ['#F59E0B', '#EA580C'];
    case 'cricket':
      return ['#10B981', '#E11D48'];
    case 'spiderman':
      return ['#DC2626', '#2563EB'];
    case 'avengers':
      return ['#38BDF8', '#D97706'];
    case 'custom':
    case 'default':
    default:
      return [primaryHex, secondaryHex];
  }
}

export function AmbientCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const colorMode = useThemeStore((s) => s.colorMode);
  const surfaceFinish = useThemeStore((s) => s.surfaceFinish);
  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const primaryHex = useThemeStore((s) => s.primaryHex);
  const secondaryHex = useThemeStore((s) => s.secondaryHex);
  const motionMode = useThemeStore((s) => s.motionMode);

  const isDisabled =
    surfaceFinish === 'minimalist' ||
    colorMode === 'light' ||
    motionMode === 'minimal' ||
    prefersReducedMotion();

  useEffect(() => {
    if (isDisabled) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    let rafId = 0;
    let isPaused = document.hidden;
    let isLowBattery = false;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let lastFrameTime = 0;

    // Whisper-quiet ambient drift (~16fps) that preserves pure #000000 OLED clarity
    const frameInterval = motionMode === 'subtle' ? 80 : 62;
    const particleCount = motionMode === 'subtle' ? 8 : 14;
    const [colorA, colorB] = getThemeColors(effectiveTheme, primaryHex, secondaryHex);

    const resize = (force = false) => {
      const nextW = window.innerWidth;
      const nextH = window.innerHeight;
      if (
        !force &&
        Math.abs(nextW - width) <= 2 &&
        Math.abs(nextH - height) <= 2
      ) {
        return;
      }
      width = nextW;
      height = nextH;
      canvas.width = Math.floor(width);
      canvas.height = Math.floor(height);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      lastFrameTime = 0;
    };

    resize(true);

    const particles: Particle[] = Array.from({ length: particleCount }, (_, idx) => {
      const isRain = effectiveTheme === 'rrr' && idx % 2 === 1;
      const isEmber = effectiveTheme === 'baahubali' || effectiveTheme === 'kgf';
      const isBokeh = effectiveTheme === 'ramayana';

      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: isRain ? -1.1 : (Math.random() - 0.5) * 0.25,
        vy: isRain
          ? 2.8 + Math.random() * 1.6
          : isEmber
            ? -(0.25 + Math.random() * 0.45)
            : (Math.random() - 0.5) * 0.2,
        r: isBokeh
          ? 2 + Math.random() * 3
          : isRain
            ? 0.9
            : 1 + Math.random() * 1.4,
        alpha: isBokeh
          ? 0.04 + Math.random() * 0.06
          : 0.05 + Math.random() * 0.08,
        hue: idx % 5 === 0 ? 'secondary' : 'primary',
        phase: Math.random() * Math.PI * 2,
      };
    });

    const handleVisibility = () => {
      isPaused = document.hidden;
      if (!isPaused && !isLowBattery) {
        lastFrameTime = 0;
        rafId = window.requestAnimationFrame(draw);
      }
    };

    // Respect Battery Status API when available
    const navWithBattery = navigator as Navigator & {
      getBattery?: () => Promise<{
        level: number;
        charging: boolean;
        addEventListener: (type: string, cb: () => void) => void;
        removeEventListener: (type: string, cb: () => void) => void;
      }>;
    };

    let cleanupBattery: (() => void) | undefined;
    if (typeof navWithBattery.getBattery === 'function') {
      void navWithBattery.getBattery().then((battery) => {
        const updateBattery = () => {
          isLowBattery = !battery.charging && battery.level < 0.2;
        };
        updateBattery();
        battery.addEventListener('levelchange', updateBattery);
        battery.addEventListener('chargingchange', updateBattery);
        cleanupBattery = () => {
          battery.removeEventListener('levelchange', updateBattery);
          battery.removeEventListener('chargingchange', updateBattery);
        };
      }).catch(() => undefined);
    }

    const draw = (now: number) => {
      if (isPaused || isLowBattery) {
        return;
      }

      rafId = window.requestAnimationFrame(draw);
      if (now - lastFrameTime < frameInterval) {
        return;
      }
      lastFrameTime = now;

      ctx.clearRect(0, 0, width, height);

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.phase += 0.03;

        if (p.x < -12) p.x = width + 12;
        if (p.x > width + 12) p.x = -12;
        if (p.y < -12) p.y = height + 12;
        if (p.y > height + 12) p.y = -12;

        const twinkle = 0.72 + Math.sin(p.phase) * 0.28;
        ctx.globalAlpha = p.alpha * twinkle;
        ctx.fillStyle = p.hue === 'primary' ? colorA : colorB;
        ctx.strokeStyle = p.hue === 'primary' ? colorA : colorB;

        if (effectiveTheme === 'rrr' && p.vy > 2) {
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.vx * 3.5, p.y - p.vy * 3.5);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalAlpha = 1;
    };

    const onResize = () => resize(false);
    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);
    rafId = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', handleVisibility);
      cleanupBattery?.();
    };
  }, [isDisabled, effectiveTheme, primaryHex, secondaryHex, motionMode]);

  if (isDisabled) {
    return null;
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="ambient-canvas"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full [contain:strict] [transform:translateZ(0)]"
    />
  );
}
