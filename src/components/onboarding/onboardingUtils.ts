export const ONBOARDING_REPLAY_EVENT = 'locus:replay-onboarding';

export function getOnboardingStorageKey(userId?: string | null): string {
  const safeId = userId && userId.trim().length > 0 ? userId.trim() : 'local-guest';
  return `locus_onboarding_completed_v1_${safeId}`;
}

export function hasCompletedOnboarding(
  userId?: string | null,
  metadataCompleted?: boolean | null,
): boolean {
  if (metadataCompleted === true) {
    return true;
  }
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    return window.localStorage.getItem(getOnboardingStorageKey(userId)) === '1';
  } catch {
    return false;
  }
}

export function markOnboardingCompleted(userId?: string | null): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(getOnboardingStorageKey(userId), '1');
  } catch {
    // Ignore storage quota restrictions
  }
}

export interface OnboardingWorkspacePreset {
  name: string;
  badgeColor: string;
  icon: string;
}

export const ONBOARDING_WORKSPACE_PRESETS: readonly OnboardingWorkspacePreset[] = [
  { name: 'Exam', badgeColor: '#C98A2E', icon: 'exam' },
  { name: 'Semester', badgeColor: '#6366F1', icon: 'dashboard' },
  { name: 'DSA & Coding', badgeColor: '#2B8EA8', icon: 'tools' },
  { name: 'Projects', badgeColor: '#4D8B6F', icon: 'workspace' },
  { name: 'GATE / JEE', badgeColor: '#C85A6B', icon: 'revision' },
] as const;

export type TourPlacement = 'top' | 'bottom' | 'left' | 'right';

export interface ProductTourStop {
  id: string;
  title: string;
  body: string;
  selectors: readonly string[];
  unionSelectors?: boolean;
  preferredPlacement: TourPlacement;
}

export const PRODUCT_TOUR_STOPS: readonly ProductTourStop[] = [
  {
    id: 'workspace',
    title: 'Your workspace',
    body: 'Switch workspaces or create a new one for another course or project.',
    selectors: ['.hud-context button'],
    preferredPlacement: 'bottom',
  },
  {
    id: 'settings',
    title: 'Workspace settings',
    body: 'Change your appearance, study preferences and account details here.',
    selectors: ['[data-testid="tophud-profile-avatar"]'],
    preferredPlacement: 'bottom',
  },
  {
    id: 'navigation',
    title: 'Find a module',
    body: 'Open a module from the sidebar. On your phone, More lists every destination.',
    selectors: ['.workspace-sidebar [data-destination="/"]', '[data-testid="mobile-bottom-nav"]'],
    preferredPlacement: 'bottom',
  },
  {
    id: 'command-palette',
    title: 'Command Palette (⌘K)',
    body: 'Press ⌘K (or Ctrl+K) anywhere to search notes, lectures, and tasks, or jump workspaces without lifting your hands.',
    selectors: ['[data-testid="top-hud-search-btn"]'],
    preferredPlacement: 'bottom',
  },
] as const;

export interface RectLike {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface TooltipPositionResult {
  top: number;
  left: number;
  placement: TourPlacement;
}

export function computeTourTooltipPosition(
  targetRect: RectLike | null,
  viewport: { width: number; height: number },
  cardSize: { width: number; height: number },
  preferredPlacement: TourPlacement = 'bottom',
): TooltipPositionResult {
  const margin = 16;
  const gap = 16;

  if (!targetRect || targetRect.width <= 0 || targetRect.height <= 0) {
    return {
      top: Math.max(margin, Math.round((viewport.height - cardSize.height) / 2)),
      left: Math.max(margin, Math.round((viewport.width - cardSize.width) / 2)),
      placement: 'bottom',
    };
  }

  const targetBottom = targetRect.top + targetRect.height;
  const targetRight = targetRect.left + targetRect.width;
  const targetCenterX = targetRect.left + targetRect.width / 2;
  const targetCenterY = targetRect.top + targetRect.height / 2;

  const clampLeft = (rawLeft: number) =>
    Math.max(
      margin,
      Math.min(viewport.width - cardSize.width - margin, Math.round(rawLeft)),
    );

  const clampTop = (rawTop: number) =>
    Math.max(
      margin,
      Math.min(viewport.height - cardSize.height - margin, Math.round(rawTop)),
    );

  // If the target is a tall vertical left rail, prefer placing to its right
  if (
    targetRect.height > targetRect.width * 2 &&
    targetRect.left < viewport.width * 0.25 &&
    targetRight + gap + cardSize.width + margin <= viewport.width
  ) {
    return {
      top: clampTop(targetCenterY - cardSize.height / 2),
      left: Math.round(targetRight + gap),
      placement: 'right',
    };
  }

  const fitsBelow = targetBottom + gap + cardSize.height + margin <= viewport.height;
  const fitsAbove = targetRect.top - gap - cardSize.height >= margin;

  let placement: TourPlacement = preferredPlacement;
  if (placement === 'bottom' && !fitsBelow && fitsAbove) {
    placement = 'top';
  } else if (placement === 'top' && !fitsAbove && fitsBelow) {
    placement = 'bottom';
  }

  if (placement === 'top') {
    return {
      top: clampTop(targetRect.top - gap - cardSize.height),
      left: clampLeft(targetCenterX - cardSize.width / 2),
      placement: 'top',
    };
  }

  return {
    top: clampTop(targetBottom + gap),
    left: clampLeft(targetCenterX - cardSize.width / 2),
    placement: 'bottom',
  };
}
