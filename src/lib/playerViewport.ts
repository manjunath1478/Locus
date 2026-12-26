export type PlayerShortcutAction =
  | { type: 'startTwoX' }
  | { type: 'togglePlay' }
  | { type: 'seekRelative'; deltaSec: number }
  | { type: 'seekPercent'; percent: number }
  | { type: 'adjustVolume'; delta: number }
  | { type: 'stepSpeed'; delta: -1 | 1 }
  | { type: 'setLoopA' }
  | { type: 'setLoopB' }
  | { type: 'clearAbLoop' }
  | { type: 'pinNote' }
  | { type: 'flagRevision' }
  | { type: 'togglePdfSplit' }
  | { type: 'toggleMiniPlayer' }
  | { type: 'toggleTheater' }
  | { type: 'toggleFullscreen' }
  | { type: 'toggleCaptions' }
  | { type: 'toggleMute' }
  | { type: 'escapeFullscreen' };

export interface ShortcutKeyInput {
  key: string;
  shiftKey?: boolean;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
}

/**
 * Returns true if the given DOM target (or activeElement) is an editable text
 * control where global player shortcuts (Space, J, K, L, F, A, B, etc.) must
 * never fire.
 */
export function isEditableKeyboardTarget(target: EventTarget | null | undefined): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as {
    tagName?: string;
    isContentEditable?: boolean;
    getAttribute?: (name: string) => string | null;
    closest?: (selector: string) => unknown;
  };
  const tag = (el.tagName ?? '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  if (el.isContentEditable) {
    return true;
  }
  if (typeof el.getAttribute === 'function') {
    const role = el.getAttribute('role');
    if (role === 'textbox' || role === 'combobox' || role === 'searchbox') {
      return true;
    }
  }
  if (typeof el.closest === 'function') {
    if (
      el.closest(
        '[contenteditable="true"], [role="textbox"], .monaco-editor, .cm-editor, .xterm',
      )
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Pure keyboard shortcut mapper preserving 100% of LOCUS Batchify hotkeys
 * (including both `[ / ] / \` and `A / B` for A-B concept loops).
 */
export function resolvePlayerShortcut(
  input: ShortcutKeyInput,
  isTyping: boolean,
): PlayerShortcutAction | null {
  if (input.key === 'Escape') {
    return { type: 'escapeFullscreen' };
  }
  if (isTyping || input.metaKey || input.ctrlKey || input.altKey) {
    return null;
  }

  const { key, shiftKey = false } = input;
  const lower = key.toLowerCase();

  if (key === ' ' && shiftKey) return { type: 'startTwoX' };
  if (key === ' ' || lower === 'k') return { type: 'togglePlay' };
  if (lower === 'j') return { type: 'seekRelative', deltaSec: -10 };
  if (lower === 'l') return { type: 'seekRelative', deltaSec: 10 };
  if (key === 'ArrowLeft') return { type: 'seekRelative', deltaSec: -5 };
  if (key === 'ArrowRight') return { type: 'seekRelative', deltaSec: 5 };
  if (key === 'ArrowUp') return { type: 'adjustVolume', delta: 0.1 };
  if (key === 'ArrowDown') return { type: 'adjustVolume', delta: -0.1 };
  if (!shiftKey && /^[0-9]$/.test(key)) {
    return { type: 'seekPercent', percent: Number(key) * 10 };
  }
  if (key === '<' || key === ',') return { type: 'stepSpeed', delta: -1 };
  if (key === '>' || key === '.') return { type: 'stepSpeed', delta: 1 };
  if (key === '[' || lower === 'a') return { type: 'setLoopA' };
  if (key === ']' || lower === 'b') return { type: 'setLoopB' };
  if (key === '\\') return { type: 'clearAbLoop' };
  if (lower === 'n') return { type: 'pinNote' };
  if (lower === 'r') return { type: 'flagRevision' };
  if (lower === 'p') return { type: 'togglePdfSplit' };
  if (lower === 'i') return { type: 'toggleMiniPlayer' };
  if (lower === 't') return { type: 'toggleTheater' };
  if (lower === 'f') return { type: 'toggleFullscreen' };
  if (lower === 'c') return { type: 'toggleCaptions' };
  if (lower === 'm') return { type: 'toggleMute' };

  return null;
}

/**
 * Mobile phones & tablets (< 1024px or coarse touch pointer) trigger
 * auto-landscape fullscreen when tapping Expand / Fullscreen.
 */
export function isMobileOrTabletViewport(
  viewportWidth: number,
  hasCoarsePointer: boolean,
): boolean {
  return viewportWidth < 1024 || hasCoarsePointer;
}

/**
 * Determines whether the player should apply a full-viewport rotated landscape
 * CSS container (`fixed inset-0 z-[99999]`) when native fullscreen or
 * `screen.orientation.lock('landscape')` is unavailable (e.g. iOS Safari or
 * portrait-locked mobile browsers).
 */
export function shouldUseLandscapeRotationFallback(params: {
  isMobileOrTablet: boolean;
  viewportWidth: number;
  viewportHeight: number;
  nativeFullscreenActive: boolean;
  orientationLockSucceeded: boolean;
}): boolean {
  if (!params.isMobileOrTablet) return false;
  const isPortrait = params.viewportHeight > params.viewportWidth;
  if (!isPortrait) return false;
  return !params.nativeFullscreenActive || !params.orientationLockSucceeded;
}

export interface StageBoundsRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Maps screen pointer coordinates `(clientX, clientY)` onto `[0, 1]` stage-local
 * `(pctX, pctY)` fractions, accounting for 90-degree clockwise CSS rotation when
 * the iOS/portrait landscape fallback is active.
 */
export function computeNormalizedPointOnStage(params: {
  clientX: number;
  clientY: number;
  rect: StageBoundsRect;
  isRotatedLandscape: boolean;
}): { pctX: number; pctY: number } {
  const { clientX, clientY, rect, isRotatedLandscape } = params;
  const safeW = Math.max(1, rect.width);
  const safeH = Math.max(1, rect.height);

  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

  if (!isRotatedLandscape) {
    return {
      pctX: clamp01((clientX - rect.left) / safeW),
      pctY: clamp01((clientY - rect.top) / safeH),
    };
  }

  // With 90deg clockwise rotation:
  // visual left->right corresponds to screen top->bottom (clientY)
  // visual top->bottom corresponds to screen right->left (1 - clientX)
  return {
    pctX: clamp01((clientY - rect.top) / safeH),
    pctY: clamp01(1 - (clientX - rect.left) / safeW),
  };
}

export type StageTapSide = 'left' | 'right' | 'center';

export type StageDoubleTapAction =
  | { type: 'seekRelative'; deltaSec: -10 | 10; side: 'left' | 'right' }
  | { type: 'togglePlay'; side: 'center' }
  | { type: 'singleTap'; side: StageTapSide };

/**
 * Classifies a video stage tap using normalized horizontal position `pctX`.
 * - Single tap NEVER toggles play/pause.
 * - Double-tap (< thresholdMs) left (< 30%): seek -10s
 * - Double-tap (< thresholdMs) right (> 70%): seek +10s
 * - Double-tap (< thresholdMs) center (30%..70%): toggle play/pause
 */
export function resolveStageDoubleTapAction(params: {
  pctX: number;
  nowMs: number;
  lastTap: { time: number; side: StageTapSide };
  thresholdMs?: number;
}): StageDoubleTapAction {
  const { pctX, nowMs, lastTap, thresholdMs = 320 } = params;
  const side: StageTapSide =
    pctX < 0.3 ? 'left' : pctX > 0.7 ? 'right' : 'center';

  const isDoubleTap =
    lastTap.time > 0 &&
    nowMs - lastTap.time < thresholdMs &&
    lastTap.side === side;

  if (!isDoubleTap) {
    return { type: 'singleTap', side };
  }

  if (side === 'left') {
    return { type: 'seekRelative', deltaSec: -10, side: 'left' };
  }
  if (side === 'right') {
    return { type: 'seekRelative', deltaSec: 10, side: 'right' };
  }
  return { type: 'togglePlay', side: 'center' };
}

export type FullscreenOutcomeMode = 'native' | 'rotated-fallback' | 'none';

export interface EnterLandscapeFullscreenResult {
  entered: boolean;
  mode: FullscreenOutcomeMode;
  orientationLocked: boolean;
}

type FullscreenCapableElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

type WebkitVideoElement = HTMLVideoElement & {
  webkitEnterFullscreen?: () => void;
};

type DocumentWithWebkit = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type ScreenOrientationWithLock = ScreenOrientation & {
  lock?: (orientation: 'landscape' | 'portrait' | 'any' | 'natural') => Promise<void>;
  unlock?: () => void;
};

export function hasCoarsePointerDevice(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(pointer: coarse)').matches;
}

export function getActiveFullscreenElement(): Element | null {
  if (typeof document === 'undefined') return null;
  const doc = document as DocumentWithWebkit;
  return document.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

/**
 * Android Chrome/Edge Priority:
 * 1. Request native fullscreen on the player container FIRST.
 * 2. Immediately request `screen.orientation.lock('landscape')` on mobile/tablet.
 * 3. If native fullscreen + landscape lock succeeds (or screen is already landscape),
 *    stay in pure native landscape fullscreen (zero CSS rotation).
 * 4. Only if native fullscreen OR landscape lock fails on a portrait phone (e.g.
 *    iOS Safari), cleanly release any portrait native fullscreen and return
 *    `mode: 'rotated-fallback'`.
 */
export async function enterLandscapeFullscreen(params: {
  container: HTMLElement | null;
  videoElement?: HTMLVideoElement | null;
  isMobileOrTablet: boolean;
  onBeforeFallbackExitNative?: () => void;
}): Promise<EnterLandscapeFullscreenResult> {
  const { container, videoElement, isMobileOrTablet, onBeforeFallbackExitNative } =
    params;
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { entered: false, mode: 'none', orientationLocked: false };
  }

  const fsTarget = container as FullscreenCapableElement | null;
  let nativeFullscreenActive = Boolean(getActiveFullscreenElement());

  // Step 1: Request native fullscreen on the player container FIRST
  if (!nativeFullscreenActive && fsTarget) {
    try {
      if (typeof fsTarget.requestFullscreen === 'function') {
        await fsTarget.requestFullscreen();
        nativeFullscreenActive = Boolean(getActiveFullscreenElement());
      } else if (typeof fsTarget.webkitRequestFullscreen === 'function') {
        await fsTarget.webkitRequestFullscreen();
        nativeFullscreenActive = Boolean(getActiveFullscreenElement());
      }
    } catch {
      nativeFullscreenActive = false;
    }
  }

  // Step 2: Immediately request landscape orientation lock on mobile/tablet
  let orientationLocked = false;
  if (isMobileOrTablet && nativeFullscreenActive) {
    try {
      const orientation = window.screen?.orientation as
        | ScreenOrientationWithLock
        | undefined;
      if (orientation && typeof orientation.lock === 'function') {
        await orientation.lock('landscape');
        // Allow 1 frame for viewport/orientation metrics to settle on real Android devices
        await new Promise<void>((resolve) => window.setTimeout(resolve, 60));
        const orientationType = String(window.screen?.orientation?.type ?? '');
        const actuallyLandscape =
          window.innerWidth > window.innerHeight ||
          orientationType.startsWith('landscape');
        // Guard against desktop-emulated / portrait-locked browsers where lock() resolves as a no-op
        // while keeping a portrait viewport (innerHeight > innerWidth)
        orientationLocked = actuallyLandscape && window.innerWidth >= window.innerHeight;
      }
    } catch {
      orientationLocked = false;
    }
  }

  // Step 3: Stay in pure native fullscreen whenever native + landscape succeeded (or desktop/already landscape)
  const needsRotatedFallback = shouldUseLandscapeRotationFallback({
    isMobileOrTablet,
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    nativeFullscreenActive,
    orientationLockSucceeded: orientationLocked,
  });

  if (needsRotatedFallback) {
    // Notify caller BEFORE exiting portrait native fullscreen so `fullscreenchange` cannot race
    onBeforeFallbackExitNative?.();
    if (nativeFullscreenActive) {
      await exitNativeFullscreenOnly();
    }
    return {
      entered: true,
      mode: 'rotated-fallback',
      orientationLocked: false,
    };
  }

  if (nativeFullscreenActive) {
    return {
      entered: true,
      mode: 'native',
      orientationLocked,
    };
  }

  // On non-mobile desktop where requestFullscreen was rejected, try webkit video fallback if available
  const wkVideo = videoElement as WebkitVideoElement | null | undefined;
  if (
    !isMobileOrTablet &&
    wkVideo &&
    typeof wkVideo.webkitEnterFullscreen === 'function'
  ) {
    try {
      wkVideo.webkitEnterFullscreen();
      return { entered: true, mode: 'native', orientationLocked: false };
    } catch {
      // Fall through
    }
  }

  if (isMobileOrTablet) {
    return { entered: true, mode: 'rotated-fallback', orientationLocked: false };
  }

  return { entered: false, mode: 'none', orientationLocked: false };
}

async function exitNativeFullscreenOnly(): Promise<void> {
  if (typeof document === 'undefined') return;
  const doc = document as DocumentWithWebkit;
  if (!getActiveFullscreenElement()) return;
  try {
    if (typeof document.exitFullscreen === 'function') {
      await document.exitFullscreen();
    } else if (typeof doc.webkitExitFullscreen === 'function') {
      await doc.webkitExitFullscreen();
    }
  } catch {
    // Ignore exit failures
  }
}

export function unlockScreenOrientation(): void {
  if (typeof window === 'undefined') return;
  try {
    const orientation = window.screen?.orientation as
      | ScreenOrientationWithLock
      | undefined;
    if (orientation && typeof orientation.unlock === 'function') {
      orientation.unlock();
    }
  } catch {
    // Ignore orientation unlock errors
  }
}

export async function exitLandscapeFullscreen(): Promise<void> {
  await exitNativeFullscreenOnly();
  unlockScreenOrientation();
}
