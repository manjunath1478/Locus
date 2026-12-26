import type { ColorMode, SurfaceFinish } from '@/types/database';

export const DEFAULT_RADIUS_SCALE = 50;
export const DEFAULT_GLASS_LIQUIDITY = 55;

export type RadiusPresetId = 'sharp' | 'crisp' | 'apple' | 'plush' | 'max';

export const DEFAULT_RADIUS_PRESET: RadiusPresetId = 'apple';

export interface LocusRadiusPresetSpec {
  id: RadiusPresetId;
  label: string;
  scale: number;
  xsPx: number;
  smPx: number;
  mdPx: number;
  lgPx: number;
}

export const LOCUS_RADIUS_PRESETS: readonly LocusRadiusPresetSpec[] = [
  { id: 'sharp', label: 'Sharp', scale: 0, xsPx: 4, smPx: 6, mdPx: 10, lgPx: 14 },
  { id: 'crisp', label: 'Crisp', scale: 25, xsPx: 6, smPx: 9, mdPx: 14, lgPx: 18 },
  { id: 'apple', label: 'Apple', scale: 50, xsPx: 8, smPx: 12, mdPx: 18, lgPx: 24 },
  { id: 'plush', label: 'Plush', scale: 75, xsPx: 10, smPx: 15, mdPx: 22, lgPx: 28 },
  { id: 'max', label: 'Max', scale: 100, xsPx: 12, smPx: 18, mdPx: 26, lgPx: 32 },
] as const;

export interface LocusRadiusTokens {
  preset: RadiusPresetId;
  scale: number; // 0..100
  isExactPreset: boolean;
  xsPx: number;
  smPx: number;
  mdPx: number;
  lgPx: number;
}

export function resolveRadiusPresetFromScale(radiusScale: number): RadiusPresetId {
  const pct = clampPercent(radiusScale, DEFAULT_RADIUS_SCALE);
  if (pct <= 12) return 'sharp';
  if (pct <= 37) return 'crisp';
  if (pct <= 62) return 'apple';
  if (pct <= 87) return 'plush';
  return 'max';
}

export function computeLocusRadiusTokens(
  scaleOrPreset: number | RadiusPresetId,
): LocusRadiusTokens {
  if (typeof scaleOrPreset === 'string') {
    const found =
      LOCUS_RADIUS_PRESETS.find((p) => p.id === scaleOrPreset) ??
      LOCUS_RADIUS_PRESETS[2];
    return {
      preset: found.id,
      scale: found.scale,
      isExactPreset: true,
      xsPx: found.xsPx,
      smPx: found.smPx,
      mdPx: found.mdPx,
      lgPx: found.lgPx,
    };
  }

  const pct = clampPercent(scaleOrPreset, DEFAULT_RADIUS_SCALE);
  const exact = LOCUS_RADIUS_PRESETS.find((p) => p.scale === pct);
  if (exact) {
    return {
      preset: exact.id,
      scale: exact.scale,
      isExactPreset: true,
      xsPx: exact.xsPx,
      smPx: exact.smPx,
      mdPx: exact.mdPx,
      lgPx: exact.lgPx,
    };
  }

  const t = pct / 100;
  const lgPx =
    pct <= 25
      ? 14 + (pct / 25) * 4
      : pct <= 50
        ? 18 + ((pct - 25) / 25) * 6
        : pct <= 75
          ? 24 + ((pct - 50) / 25) * 4
          : 28 + ((pct - 75) / 25) * 4;

  return {
    preset: resolveRadiusPresetFromScale(pct),
    scale: pct,
    isExactPreset: false,
    xsPx: Number((4 + t * 8).toFixed(1)),
    smPx: Number((6 + t * 12).toFixed(1)),
    mdPx: Number((10 + t * 16).toFixed(1)),
    lgPx: Number(lgPx.toFixed(1)),
  };
}

export interface RadiusTokens {
  scale: number; // 0.00 .. 1.00
  smPx: number;
  mdPx: number;
  cardPx: number;
  modalPx: number;
  dockPx: number;
}

export interface GlassTokens {
  liquidity: number; // 0..100
  blurPx: number;
  saturatePct: number;
  opacity: number;
  dockOpacity: number;
  hudOpacity: number;
  rimAlpha: number;
  sheenOpacity: number;
  inferredFinish: SurfaceFinish;
}

export function clampPercent(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * OriginOS 6 continuous border-radius morphing math.
 * Drives `--radius-scale` (0..1) and derived `--radius-*` CSS variables in O(1) time.
 */
export function computeRadiusTokens(radiusScale: number): RadiusTokens {
  const pct = clampPercent(radiusScale, DEFAULT_RADIUS_SCALE);
  const scale = Number((pct / 100).toFixed(3));
  return {
    scale,
    smPx: Number((4 + scale * 8).toFixed(1)),
    mdPx: Number((6 + scale * 12).toFixed(1)),
    cardPx: Number((8 + scale * 22).toFixed(1)),
    modalPx: Number((10 + scale * 24).toFixed(1)),
    dockPx: Number((12 + scale * 24).toFixed(1)),
  };
}

/**
 * Continuous Glass Liquidity (0..100) math with WCAG contrast clamp:
 * - 0% Matte: 0px blur, 100% saturate, opaque surface (0.96 dark / 0.98 light), 0 rim
 * - 55% Frosted: ~20px blur, ~160% saturate
 * - 100% Pure Liquid: 36px blur, 210% saturate, 0.10 dark / 0.48 light clamped, 0.22 specular rim
 */
export function computeGlassTokens(
  glassLiquidity: number,
  colorMode: ColorMode,
): GlassTokens {
  const pct = clampPercent(glassLiquidity, DEFAULT_GLASS_LIQUIDITY);
  const t = pct / 100;

  const blurPx = Number((t * 36).toFixed(1));
  const saturatePct = Math.round(100 + t * 110);

  // Light mode clamped at >= 0.48 opacity so dark text keeps >= 4.5:1 contrast even at 100% liquidity
  const rawOpacity =
    colorMode === 'light'
      ? 0.98 - t * (0.98 - 0.48)
      : 0.96 - t * (0.96 - 0.10);

  const rawDockOpacity =
    colorMode === 'light'
      ? 0.98 - t * (0.98 - 0.62)
      : 0.96 - t * (0.96 - 0.46);

  const rawHudOpacity =
    colorMode === 'light'
      ? 0.96 - t * (0.96 - 0.62)
      : 0.96 - t * (0.96 - 0.48);

  const rimAlpha = Number((t * (colorMode === 'light' ? 0.92 : 0.22)).toFixed(3));
  const sheenOpacity = pct >= 70 ? Number(((pct - 65) / 35).toFixed(2)) : 0;

  const inferredFinish: SurfaceFinish =
    pct <= 12 ? 'minimalist' : pct >= 75 ? 'liquid-glass' : 'frosted-glass';

  return {
    liquidity: pct,
    blurPx,
    saturatePct,
    opacity: Number(rawOpacity.toFixed(3)),
    dockOpacity: Number(rawDockOpacity.toFixed(3)),
    hudOpacity: Number(rawHudOpacity.toFixed(3)),
    rimAlpha,
    sheenOpacity,
    inferredFinish,
  };
}

/**
 * Clamps any user-selected accent hex color to calm study saturation (<= maxSatPercent, default 58%)
 * and comfortable contrast lightness (34%..64%) so the UI stays serene and non-neon.
 */
export function clampCalmAccentHex(
  hex: string,
  maxSatPercent = 58,
): string {
  const clean = hex.trim().replace(/^#/, '');
  const expanded =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => `${c}${c}`)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) {
    return '#5B6AD0';
  }

  const r = parseInt(expanded.slice(0, 2), 16) / 255;
  const g = parseInt(expanded.slice(2, 4), 16) / 255;
  const b = parseInt(expanded.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;

  let h = 0;
  let l = (max + min) / 2;
  let s = 0;

  if (delta !== 0) {
    s = delta / (1 - Math.abs(2 * l - 1));
    if (max === r) {
      h = ((g - b) / delta) % 6;
    } else if (max === g) {
      h = (b - r) / delta + 2;
    } else {
      h = (r - g) / delta + 4;
    }
    h = h * 60;
    if (h < 0) h += 360;
  }

  const maxS = Math.max(0.1, Math.min(1, maxSatPercent / 100));
  s = Math.min(s, maxS);
  l = Math.max(0.34, Math.min(0.64, l));

  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (h < 60) {
    [r1, g1, b1] = [c, x, 0];
  } else if (h < 120) {
    [r1, g1, b1] = [x, c, 0];
  } else if (h < 180) {
    [r1, g1, b1] = [0, c, x];
  } else if (h < 240) {
    [r1, g1, b1] = [0, x, c];
  } else if (h < 300) {
    [r1, g1, b1] = [x, 0, c];
  } else {
    [r1, g1, b1] = [c, 0, x];
  }

  const toHex = (v: number) =>
    Math.round(Math.max(0, Math.min(255, (v + m) * 255)))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();

  return `#${toHex(r1)}${toHex(g1)}${toHex(b1)}`;
}

/**
 * Converts a 0..100 paper warmth slider into a subtle percentage tint (0%..16%)
 * applied to Light mode canvas & card surfaces.
 */
export function computePaperWarmthPct(warmth: number): number {
  const clamped = clampPercent(warmth, 0);
  return Number(((clamped / 100) * 16).toFixed(1));
}
