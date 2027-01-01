import { describe, expect, it } from 'vitest';
import {
  classifyCompanionReaction,
  computeCursorCompanionSizePx,
} from './CharacterCursorCompanion';
import { computeGlassTokens } from '@/lib/themeGeometry';

describe('CharacterCursorCompanion helpers', () => {
  it('classifies win, error, vibe, and idle Lumi presence events accurately', () => {
    expect(classifyCompanionReaction('habit_complete')).toBe('excited');
    expect(classifyCompanionReaction('code_passed')).toBe('excited');
    expect(classifyCompanionReaction('flashcard_combo_5')).toBe('excited');
    expect(classifyCompanionReaction('trifecta_done')).toBe('excited');

    expect(classifyCompanionReaction('code_error')).toBe('oops');
    expect(classifyCompanionReaction('flashcard_miss')).toBe('oops');

    expect(classifyCompanionReaction('deep_focus')).toBe('vibe');
    expect(classifyCompanionReaction('music_vibe')).toBe('vibe');

    expect(classifyCompanionReaction(null)).toBe('idle');
    expect(classifyCompanionReaction(undefined)).toBe('idle');
  });

  it('clamps desktop cursor companion size cleanly between 32px and 64px', () => {
    expect(computeCursorCompanionSizePx(0.5)).toBe(32);
    expect(computeCursorCompanionSizePx(1.0)).toBe(44);
    expect(computeCursorCompanionSizePx(1.4)).toBe(62);
    expect(computeCursorCompanionSizePx(2.0)).toBe(64);
    expect(computeCursorCompanionSizePx(Number.NaN)).toBe(42);
  });
});

describe('Site-wide glass liquidity token progression', () => {
  it('smoothly lowers opacity and raises blur from matte (0%) to liquid (100%)', () => {
    const matteLight = computeGlassTokens(0, 'light');
    const frostedLight = computeGlassTokens(55, 'light');
    const liquidLight = computeGlassTokens(100, 'light');

    expect(matteLight.blurPx).toBe(0);
    expect(frostedLight.blurPx).toBeGreaterThan(matteLight.blurPx);
    expect(liquidLight.blurPx).toBeGreaterThan(frostedLight.blurPx);
    expect(matteLight.opacity).toBeGreaterThan(frostedLight.opacity);
    expect(frostedLight.opacity).toBeGreaterThan(liquidLight.opacity);
    expect(liquidLight.opacity).toBeGreaterThanOrEqual(0.48);

    const matteDark = computeGlassTokens(0, 'extra-dark');
    const liquidDark = computeGlassTokens(100, 'extra-dark');
    expect(matteDark.opacity).toBeGreaterThan(liquidDark.opacity);
    expect(liquidDark.opacity).toBe(0.1);
  });
});
