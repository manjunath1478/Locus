import { useThemeStore } from '@/stores/useThemeStore';
import { playThemeSfx, type SfxCue } from '@/theme/sfx';

export type TactileKind = 'tap' | 'success' | 'unlock' | 'unwrap';

const HAPTIC_PATTERNS: Record<TactileKind, number | number[]> = {
  tap: 8,
  success: [10, 35, 16],
  unlock: [12, 40, 22],
  unwrap: [14, 30, 10, 25, 18],
};

const SFX_MAP: Record<TactileKind, SfxCue> = {
  tap: 'tap',
  success: 'complete',
  unlock: 'milestone',
  unwrap: 'milestone',
};

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * Cross-modal tactile feedback combining subtle haptics + theme-tuned audio cues
 * while respecting reduced-motion and user SFX preferences.
 */
export function triggerTactileFeedback(kind: TactileKind): void {
  const { themeId, themeOverride, sfxOn } = useThemeStore.getState();
  const effectiveTheme = themeOverride ?? themeId;

  if (sfxOn) {
    try {
      playThemeSfx(effectiveTheme, SFX_MAP[kind], true);
    } catch {
      // Ignore Web Audio autoplay blocks
    }
  }

  if (
    !prefersReducedMotion() &&
    typeof navigator !== 'undefined' &&
    typeof navigator.vibrate === 'function'
  ) {
    try {
      navigator.vibrate(HAPTIC_PATTERNS[kind]);
    } catch {
      // Ignore unsupported desktop vibration
    }
  }
}
