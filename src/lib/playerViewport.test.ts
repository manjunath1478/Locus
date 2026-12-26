import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeNormalizedPointOnStage,
  isEditableKeyboardTarget,
  isMobileOrTabletViewport,
  resolvePlayerShortcut,
  resolveStageDoubleTapAction,
  shouldUseLandscapeRotationFallback,
} from './playerViewport';
import { usePlayerStore } from '../stores/usePlayerStore';

test('resolvePlayerShortcut maps all LOCUS study & A-B shortcuts and ignores typing contexts', () => {
  assert.deepEqual(resolvePlayerShortcut({ key: ' ' }, false), { type: 'togglePlay' });
  assert.deepEqual(resolvePlayerShortcut({ key: 'K' }, false), { type: 'togglePlay' });
  assert.deepEqual(resolvePlayerShortcut({ key: ' ', shiftKey: true }, false), {
    type: 'startTwoX',
  });
  assert.deepEqual(resolvePlayerShortcut({ key: 'j' }, false), {
    type: 'seekRelative',
    deltaSec: -10,
  });
  assert.deepEqual(resolvePlayerShortcut({ key: 'l' }, false), {
    type: 'seekRelative',
    deltaSec: 10,
  });
  assert.deepEqual(resolvePlayerShortcut({ key: 'ArrowLeft' }, false), {
    type: 'seekRelative',
    deltaSec: -5,
  });
  assert.deepEqual(resolvePlayerShortcut({ key: 'ArrowRight' }, false), {
    type: 'seekRelative',
    deltaSec: 5,
  });
  assert.deepEqual(resolvePlayerShortcut({ key: 'ArrowUp' }, false), {
    type: 'adjustVolume',
    delta: 0.1,
  });
  assert.deepEqual(resolvePlayerShortcut({ key: 'ArrowDown' }, false), {
    type: 'adjustVolume',
    delta: -0.1,
  });
  for (let digit = 0; digit <= 9; digit += 1) {
    assert.deepEqual(resolvePlayerShortcut({ key: String(digit) }, false), {
      type: 'seekPercent',
      percent: digit * 10,
    });
  }
  assert.deepEqual(resolvePlayerShortcut({ key: '<' }, false), {
    type: 'stepSpeed',
    delta: -1,
  });
  assert.deepEqual(resolvePlayerShortcut({ key: '>' }, false), {
    type: 'stepSpeed',
    delta: 1,
  });
  // Both A/B and [/]/\ work for A-B Loop
  assert.deepEqual(resolvePlayerShortcut({ key: 'a' }, false), { type: 'setLoopA' });
  assert.deepEqual(resolvePlayerShortcut({ key: '[' }, false), { type: 'setLoopA' });
  assert.deepEqual(resolvePlayerShortcut({ key: 'b' }, false), { type: 'setLoopB' });
  assert.deepEqual(resolvePlayerShortcut({ key: ']' }, false), { type: 'setLoopB' });
  assert.deepEqual(resolvePlayerShortcut({ key: '\\' }, false), { type: 'clearAbLoop' });
  assert.deepEqual(resolvePlayerShortcut({ key: 'n' }, false), { type: 'pinNote' });
  assert.deepEqual(resolvePlayerShortcut({ key: 'r' }, false), { type: 'flagRevision' });
  assert.deepEqual(resolvePlayerShortcut({ key: 'p' }, false), { type: 'togglePdfSplit' });
  assert.deepEqual(resolvePlayerShortcut({ key: 'i' }, false), {
    type: 'toggleMiniPlayer',
  });
  assert.deepEqual(resolvePlayerShortcut({ key: 't' }, false), { type: 'toggleTheater' });
  assert.deepEqual(resolvePlayerShortcut({ key: 'f' }, false), {
    type: 'toggleFullscreen',
  });
  assert.deepEqual(resolvePlayerShortcut({ key: 'c' }, false), {
    type: 'toggleCaptions',
  });
  assert.deepEqual(resolvePlayerShortcut({ key: 'm' }, false), { type: 'toggleMute' });
  assert.deepEqual(resolvePlayerShortcut({ key: 'Escape' }, false), {
    type: 'escapeFullscreen',
  });

  // Never intercept typing inside note composer / AI tutor inputs or modifier combos
  for (const key of [
    ' ',
    'j',
    'k',
    'l',
    'f',
    'a',
    'b',
    'n',
    'r',
    'p',
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    '0',
    '5',
  ]) {
    assert.equal(resolvePlayerShortcut({ key }, true), null);
  }
  assert.equal(resolvePlayerShortcut({ key: 'f', ctrlKey: true }, false), null);
  assert.equal(resolvePlayerShortcut({ key: 'a', metaKey: true }, false), null);
});

test('isEditableKeyboardTarget detects inputs, textareas, selects, contenteditable, and role=textbox', () => {
  assert.equal(isEditableKeyboardTarget({ tagName: 'INPUT' } as unknown as EventTarget), true);
  assert.equal(
    isEditableKeyboardTarget({ tagName: 'TEXTAREA' } as unknown as EventTarget),
    true,
  );
  assert.equal(isEditableKeyboardTarget({ tagName: 'SELECT' } as unknown as EventTarget), true);
  assert.equal(
    isEditableKeyboardTarget({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget),
    true,
  );
  assert.equal(
    isEditableKeyboardTarget({
      tagName: 'DIV',
      getAttribute: (name: string) => (name === 'role' ? 'textbox' : null),
    } as unknown as EventTarget),
    true,
  );
  assert.equal(isEditableKeyboardTarget({ tagName: 'BUTTON' } as unknown as EventTarget), false);
  assert.equal(isEditableKeyboardTarget(null), false);
});

test('mobile/tablet detection and iOS landscape rotation fallback decisions', () => {
  assert.equal(isMobileOrTabletViewport(375, true), true);
  assert.equal(isMobileOrTabletViewport(768, false), true);
  assert.equal(isMobileOrTabletViewport(1280, true), true);
  assert.equal(isMobileOrTabletViewport(1440, false), false);

  // Portrait phone where orientation.lock is unsupported (e.g. iOS Safari) -> fallback enabled
  assert.equal(
    shouldUseLandscapeRotationFallback({
      isMobileOrTablet: true,
      viewportWidth: 375,
      viewportHeight: 812,
      nativeFullscreenActive: true,
      orientationLockSucceeded: false,
    }),
    true,
  );

  // Portrait phone where native fullscreen + orientation.lock succeeded (Android Chrome/Edge) -> native landscape handles rotation
  assert.equal(
    shouldUseLandscapeRotationFallback({
      isMobileOrTablet: true,
      viewportWidth: 375,
      viewportHeight: 812,
      nativeFullscreenActive: true,
      orientationLockSucceeded: true,
    }),
    false,
  );

  // Phone already physically rotated to landscape -> no CSS rotation needed
  assert.equal(
    shouldUseLandscapeRotationFallback({
      isMobileOrTablet: true,
      viewportWidth: 812,
      viewportHeight: 375,
      nativeFullscreenActive: true,
      orientationLockSucceeded: false,
    }),
    false,
  );

  // Desktop -> never rotates
  assert.equal(
    shouldUseLandscapeRotationFallback({
      isMobileOrTablet: false,
      viewportWidth: 1440,
      viewportHeight: 900,
      nativeFullscreenActive: true,
      orientationLockSucceeded: false,
    }),
    false,
  );
});

test('computeNormalizedPointOnStage maps scrub and double-tap axes in normal and 90deg fallback modes', () => {
  const normal = computeNormalizedPointOnStage({
    clientX: 250,
    clientY: 150,
    rect: { left: 100, top: 100, width: 200, height: 100 },
    isRotatedLandscape: false,
  });
  assert.equal(normal.pctX, 0.75);
  assert.equal(normal.pctY, 0.5);

  // Rotated 90deg clockwise on a 375x812 portrait screen:
  // visual left edge is top (y=0), visual right edge is bottom (y=812)
  const rotatedRightSide = computeNormalizedPointOnStage({
    clientX: 187.5,
    clientY: 609, // 75% down screen -> 75% along visual horizontal scrub/right tap zone
    rect: { left: 0, top: 0, width: 375, height: 812 },
    isRotatedLandscape: true,
  });
  assert.equal(rotatedRightSide.pctX, 0.75);
  assert.equal(rotatedRightSide.pctY, 0.5);

  const rotatedLeftEdge = computeNormalizedPointOnStage({
    clientX: 187.5,
    clientY: 81.2, // 10% down screen -> 10% along visual left tap zone (-10s)
    rect: { left: 0, top: 0, width: 375, height: 812 },
    isRotatedLandscape: true,
  });
  assert.ok(Math.abs(rotatedLeftEdge.pctX - 0.1) < 0.001);
});

test('resolveStageDoubleTapAction handles center play/pause, left -10s, right +10s, and ignores single taps', () => {
  const firstCenter = resolveStageDoubleTapAction({
    pctX: 0.5,
    nowMs: 1000,
    lastTap: { time: 0, side: 'center' },
  });
  assert.deepEqual(firstCenter, { type: 'singleTap', side: 'center' });

  const doubleCenter = resolveStageDoubleTapAction({
    pctX: 0.52,
    nowMs: 1220,
    lastTap: { time: 1000, side: 'center' },
  });
  assert.deepEqual(doubleCenter, { type: 'togglePlay', side: 'center' });

  const doubleLeft = resolveStageDoubleTapAction({
    pctX: 0.15,
    nowMs: 2200,
    lastTap: { time: 2000, side: 'left' },
  });
  assert.deepEqual(doubleLeft, { type: 'seekRelative', deltaSec: -10, side: 'left' });

  const doubleRight = resolveStageDoubleTapAction({
    pctX: 0.85,
    nowMs: 3200,
    lastTap: { time: 3000, side: 'right' },
  });
  assert.deepEqual(doubleRight, { type: 'seekRelative', deltaSec: 10, side: 'right' });

  // Too slow (> 320ms) stays a single tap
  const slowCenter = resolveStageDoubleTapAction({
    pctX: 0.5,
    nowMs: 1500,
    lastTap: { time: 1000, side: 'center' },
  });
  assert.deepEqual(slowCenter, { type: 'singleTap', side: 'center' });
});

test('YouTube player switches cleanly between Custom LOCUS Player and Native YouTube Iframe while preserving timestamp', () => {
  const store = usePlayerStore.getState();
  store.registerEngine({
    play: () => undefined,
    pause: () => undefined,
    seekTo: () => undefined,
    setPlaybackRate: () => undefined,
    setVolume: () => undefined,
    setMuted: () => undefined,
    getLiveTime: () => 248,
  });
  store.syncTime(240, 1200);
  store.setHasStarted(true);
  store.setPlayingState(true);
  store.setCleanEmbedMode(true);

  // Switch to Native YouTube Iframe player
  usePlayerStore.getState().toggleCleanEmbedMode();
  let state = usePlayerStore.getState();
  assert.equal(state.cleanEmbedMode, false);
  assert.equal(state.currentTime, 248);
  assert.equal(state.pendingSeekSec, 248);
  assert.ok(state.embedSwitchGuardUntil > Date.now());

  // Switch back to Custom LOCUS Player
  usePlayerStore.getState().toggleCleanEmbedMode();
  state = usePlayerStore.getState();
  assert.equal(state.cleanEmbedMode, true);
  assert.equal(state.pendingSeekSec, 248);

  // Loading a new video always defaults back to Custom LOCUS Player (cleanEmbedMode: true)
  usePlayerStore.getState().loadTrack({
    batchId: 'batch-1',
    batchTitle: 'Linear Algebra',
    videoId: 'vid-new-99',
    title: 'Eigenvalues',
    sourceType: 'youtube',
    youtubeId: 'PFDu9oVAE-g',
    storagePath: null,
    localUrl: null,
    durationSec: 1035,
    lastWatchedSec: 45,
    linkedMaterialId: null,
  });
  const loaded = usePlayerStore.getState();
  assert.equal(loaded.cleanEmbedMode, true);
  assert.equal(loaded.hasStarted, false);
  assert.equal(loaded.isPlaying, false);

  // Strict Click-to-Load: calling play() before engine mounts sets hasStarted & isPlaying true
  usePlayerStore.getState().registerEngine(null);
  usePlayerStore.getState().play();
  assert.equal(usePlayerStore.getState().hasStarted, true);
  assert.equal(usePlayerStore.getState().isPlaying, true);

  // Captions toggle updates store state and calls engine.setCaptions
  const captionCalls: boolean[] = [];
  usePlayerStore.getState().registerEngine({
    play: () => undefined,
    pause: () => undefined,
    seekTo: () => undefined,
    setPlaybackRate: () => undefined,
    setVolume: () => undefined,
    setMuted: () => undefined,
    setCaptions: (enabled) => captionCalls.push(enabled),
  });
  const initialCaptions = usePlayerStore.getState().captionsEnabled;
  usePlayerStore.getState().toggleCaptions();
  assert.equal(usePlayerStore.getState().captionsEnabled, !initialCaptions);
  usePlayerStore.getState().toggleCaptions();
  assert.equal(usePlayerStore.getState().captionsEnabled, initialCaptions);
  assert.deepEqual(captionCalls, [!initialCaptions, initialCaptions]);

  // Clean up
  usePlayerStore.getState().registerEngine(null);
});


