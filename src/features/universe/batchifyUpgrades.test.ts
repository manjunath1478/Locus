import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyRouteUniverse,
  computeTransitionTimings,
  cycleUniverseScope,
  getGuardRedirectPath,
  getUniverseScopeLabel,
  getUniverseWordmarkSpec,
  isBatchifyPath,
  isItemVisibleInUniverse,
  resolveUniversePalette,
  sanitizeStudyVibeRoute,
} from './universeUtils';
import {
  getTransitionAssetSpec,
  THEME_TRANSITION_ASSETS,
} from '../../theme/transitionAssets';
import {
  buildVisualRevisionPrintHtml,
  computeCroppedCaptureRect,
  escapeHtmlForPrint,
  formatCaptureTimestamp,
  groupScreenshotsByFolder,
  sanitizeVideoFolderName,
  type VideoScreenshotMeta,
} from '../video-screenshots/screenshotUtils';

test('isBatchifyPath, classifyRouteUniverse, and getGuardRedirectPath enforce strict 2-universe isolation', () => {
  assert.equal(isBatchifyPath('/batches'), true);
  assert.equal(isBatchifyPath('/batches/batch-123'), true);
  assert.equal(isBatchifyPath('/batches/batch-123/roadmap'), true);
  assert.equal(isBatchifyPath('/batches/batch-123/studio'), true);
  assert.equal(isBatchifyPath('/code-studio'), true);
  assert.equal(isBatchifyPath('/library'), false);
  assert.equal(isBatchifyPath('/'), false);

  // Route classification
  assert.equal(classifyRouteUniverse('/'), 'studyvibe');
  assert.equal(classifyRouteUniverse('/tasks'), 'studyvibe');
  assert.equal(classifyRouteUniverse('/music'), 'studyvibe');
  assert.equal(classifyRouteUniverse('/batches'), 'batchify');
  assert.equal(classifyRouteUniverse('/batches/b-1'), 'batchify');
  assert.equal(classifyRouteUniverse('/batches/b-1/roadmap'), 'batchify');
  assert.equal(classifyRouteUniverse('/code-studio'), 'batchify');
  assert.equal(classifyRouteUniverse('/planner'), 'shared');
  assert.equal(classifyRouteUniverse('/habits'), 'shared');
  assert.equal(classifyRouteUniverse('/revision'), 'shared');
  assert.equal(classifyRouteUniverse('/library'), 'shared');
  assert.equal(classifyRouteUniverse('/tools'), 'shared');
  assert.equal(classifyRouteUniverse('/ai-studio'), 'shared');
  assert.equal(classifyRouteUniverse('/settings'), 'shared');
  assert.equal(classifyRouteUniverse('/themes/create'), 'shared');
  assert.equal(classifyRouteUniverse('/auth'), 'auth');

  // Strict Route Guards
  assert.equal(getGuardRedirectPath('studyvibe', '/batches'), '/');
  assert.equal(getGuardRedirectPath('studyvibe', '/batches/b-1'), '/');
  assert.equal(getGuardRedirectPath('studyvibe', '/code-studio'), '/');
  assert.equal(getGuardRedirectPath('studyvibe', '/'), null);
  assert.equal(getGuardRedirectPath('studyvibe', '/planner'), null);
  assert.equal(getGuardRedirectPath('studyvibe', '/habits'), null);
  assert.equal(getGuardRedirectPath('studyvibe', '/revision'), null);
  assert.equal(getGuardRedirectPath('studyvibe', '/tools'), null);
  assert.equal(getGuardRedirectPath('studyvibe', '/library'), null);

  assert.equal(getGuardRedirectPath('batchify', '/'), '/batches');
  assert.equal(getGuardRedirectPath('batchify', '/tasks'), '/batches');
  assert.equal(getGuardRedirectPath('batchify', '/music'), '/batches');
  assert.equal(getGuardRedirectPath('batchify', '/batches'), null);
  assert.equal(getGuardRedirectPath('batchify', '/batches/b-1/roadmap'), null);
  assert.equal(getGuardRedirectPath('batchify', '/code-studio'), null);
  assert.equal(getGuardRedirectPath('batchify', '/planner'), null);
  assert.equal(getGuardRedirectPath('batchify', '/habits'), null);
  assert.equal(getGuardRedirectPath('batchify', '/revision'), null);
  assert.equal(getGuardRedirectPath('batchify', '/tools'), null);
  assert.equal(getGuardRedirectPath('batchify', '/ai-studio'), null);
  assert.equal(getGuardRedirectPath('batchify', '/settings'), null);

  assert.equal(sanitizeStudyVibeRoute('/music'), '/music');
  assert.equal(sanitizeStudyVibeRoute('/batches/b-1'), '/');
  assert.equal(sanitizeStudyVibeRoute('/code-studio'), '/');
  assert.equal(sanitizeStudyVibeRoute('/auth'), '/');
  assert.equal(sanitizeStudyVibeRoute(''), '/');
  assert.equal(sanitizeStudyVibeRoute(null), '/');
});

test('Shared Tools per-item universeScope visibility and cycling behave accurately', () => {
  // Legacy undefined/null items default to 'both' (visible everywhere)
  assert.equal(isItemVisibleInUniverse(undefined, 'studyvibe'), true);
  assert.equal(isItemVisibleInUniverse(undefined, 'batchify'), true);
  assert.equal(isItemVisibleInUniverse('both', 'studyvibe'), true);
  assert.equal(isItemVisibleInUniverse('both', 'batchify'), true);

  assert.equal(isItemVisibleInUniverse('studyvibe', 'studyvibe'), true);
  assert.equal(isItemVisibleInUniverse('studyvibe', 'batchify'), false);
  assert.equal(isItemVisibleInUniverse('batchify', 'batchify'), true);
  assert.equal(isItemVisibleInUniverse('batchify', 'studyvibe'), false);

  assert.equal(cycleUniverseScope('studyvibe'), 'batchify');
  assert.equal(cycleUniverseScope('batchify'), 'both');
  assert.equal(cycleUniverseScope('both'), 'studyvibe');
  assert.equal(cycleUniverseScope(undefined), 'studyvibe');

  assert.equal(getUniverseScopeLabel('studyvibe'), 'StudyVibe Only');
  assert.equal(getUniverseScopeLabel('batchify'), 'Batchify Only');
  assert.equal(getUniverseScopeLabel('both'), 'Both');
});

test('getUniverseWordmarkSpec returns RRR hero anchor letters B and Y', () => {
  const batchify = getUniverseWordmarkSpec('batchify');
  assert.equal(batchify.eyebrow, 'ENTERING BATCHIFY');
  assert.equal(batchify.hero, 'B');
  assert.equal(`${batchify.before}${batchify.hero}${batchify.after}`, 'BATCHIFY');

  const studyvibe = getUniverseWordmarkSpec('studyvibe');
  assert.equal(studyvibe.eyebrow, 'ENTERING STUDYVIBE');
  assert.equal(studyvibe.hero, 'Y');
  assert.equal(`${studyvibe.before}${studyvibe.hero}${studyvibe.after}`, 'STUDY VIBE');
});

test('computeTransitionTimings respects rrr, curtain, blade, shutter, fast, off, and reduced-motion', () => {
  const rrr = computeTransitionTimings('rrr', false);
  assert.equal(rrr.enabled, true);
  assert.equal(rrr.totalMs, 950);
  assert.equal(rrr.routeSwitchMs, 480);
  assert.equal(rrr.flareAtMs, 260);
  assert.equal(rrr.reducedMotion, false);

  const curtain = computeTransitionTimings('curtain', false);
  assert.equal(curtain.enabled, true);
  assert.equal(curtain.totalMs, 950);

  const blade = computeTransitionTimings('blade', false);
  assert.equal(blade.totalMs, 850);

  const shutter = computeTransitionTimings('shutter', false);
  assert.equal(shutter.totalMs, 900);

  const fast = computeTransitionTimings('fast', false);
  assert.equal(fast.enabled, true);
  assert.equal(fast.totalMs, 250);
  assert.equal(fast.routeSwitchMs, 120);

  const off = computeTransitionTimings('off', false);
  assert.equal(off.enabled, false);
  assert.equal(off.totalMs, 0);

  // OS prefers-reduced-motion gracefully uses a gentle 250ms crossfade
  const reduced = computeTransitionTimings('rrr', true);
  assert.equal(reduced.enabled, true);
  assert.equal(reduced.reducedMotion, true);
  assert.equal(reduced.totalMs, 250);
});

test('resolveUniversePalette and THEME_TRANSITION_ASSETS map every built-in theme cleanly', () => {
  const rrr = resolveUniversePalette('rrr');
  assert.equal(rrr.primary, '#FF5A1F');
  assert.equal(rrr.secondary, '#00D4FF');

  const baahubali = resolveUniversePalette('baahubali');
  assert.equal(baahubali.primary, '#E5A93C');

  const kgf = resolveUniversePalette('kgf');
  assert.equal(kgf.primary, '#D4AF37');

  const spiderman = resolveUniversePalette('spiderman');
  assert.equal(spiderman.primary, '#EF4444');
  assert.equal(spiderman.secondary, '#2563EB');

  const def = resolveUniversePalette('default', '#123456', '#abcdef');
  assert.equal(def.primary, '#123456');
  assert.equal(def.secondary, '#abcdef');

  for (const id of ['rrr', 'baahubali', 'kgf', 'ramayana', 'cricket', 'spiderman', 'avengers', 'default'] as const) {
    assert.ok(THEME_TRANSITION_ASSETS[id], `missing transition asset spec for ${id}`);
    assert.equal(THEME_TRANSITION_ASSETS[id].imagePath, `/assets/transitions/${id}.webp`);
  }

  const customSpec = getTransitionAssetSpec('custom', '#11AAFF', '#FF5500');
  assert.equal(customSpec.imagePath, null);
  assert.equal(customSpec.primaryHex, '#11AAFF');
  assert.equal(customSpec.secondaryHex, '#FF5500');
});

test('computeCroppedCaptureRect scales DOM player bounds accurately and clamps maxWidth', () => {
  const crop = computeCroppedCaptureRect({
    playerRect: { left: 40, top: 100, width: 900, height: 506 },
    viewportWidth: 1440,
    viewportHeight: 900,
    captureVideoWidth: 2880,
    captureVideoHeight: 1800,
    maxOutputWidth: 1600,
  });

  assert.equal(crop.sx, 80);
  assert.equal(crop.sy, 200);
  assert.equal(crop.sw, 1800);
  assert.equal(crop.sh, 1012);
  assert.equal(crop.dw, 1600);
  assert.ok(crop.dh >= 898 && crop.dh <= 901);
});

test('sanitizeVideoFolderName and formatCaptureTimestamp normalize lecture metadata', () => {
  assert.equal(
    sanitizeVideoFolderName('  Lec 04:\nBackpropagation\tIntuition  '),
    'Lec 04: Backpropagation Intuition',
  );
  assert.equal(sanitizeVideoFolderName('   '), 'Untitled Lecture');
  assert.equal(formatCaptureTimestamp(872), '14:32');
  assert.equal(formatCaptureTimestamp(3665), '1:01:05');
});

test('groupScreenshotsByFolder groups by videoId, puts pinned slides first, then sorts by timestamp', () => {
  const base: Omit<VideoScreenshotMeta, 'id' | 'timestampSeconds' | 'timestampLabel' | 'pinned' | 'createdAt'> = {
    userId: 'u1',
    workspaceId: 'ws-exam',
    batchId: 'b1',
    batchName: 'Linear Algebra',
    videoId: 'v1',
    videoTitle: 'Eigenvectors & Eigenvalues',
    folderName: 'Eigenvectors & Eigenvalues',
    caption: '',
    tags: [],
  };

  const list: VideoScreenshotMeta[] = [
    { ...base, id: 's1', timestampSeconds: 320, timestampLabel: '05:20', pinned: false, createdAt: 1000 },
    { ...base, id: 's2', timestampSeconds: 90, timestampLabel: '01:30', pinned: false, createdAt: 2000 },
    { ...base, id: 's3', timestampSeconds: 510, timestampLabel: '08:30', pinned: true, createdAt: 1500 },
  ];

  const grouped = groupScreenshotsByFolder(list);
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0]!.pinnedCount, 1);
  assert.deepEqual(
    grouped[0]!.screenshots.map((s) => s.id),
    ['s3', 's2', 's1'],
  );
});

test('buildVisualRevisionPrintHtml escapes XSS payloads and renders slides + notes', () => {
  assert.equal(escapeHtmlForPrint('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');

  const html = buildVisualRevisionPrintHtml({
    folderName: 'Lecture <1> & Matrix',
    batchName: 'Linear Algebra',
    slides: [
      {
        timestampLabel: '14:32',
        caption: 'Eigenvalue formula <img src=x onerror=alert(1)>',
        pinned: true,
        dataUrl: 'data:image/webp;base64,AAA',
      },
    ],
    notes: [
      {
        title: 'AI Tutor Notes',
        contentMd: 'Key theorem: det(A - lambda I) = 0',
      },
    ],
  });

  assert.ok(html.includes('Lecture &lt;1&gt; &amp; Matrix'));
  assert.ok(html.includes('14:32'));
  assert.ok(html.includes('KEY SLIDE'));
  assert.ok(!html.includes('<img src=x onerror=alert(1)>'));
  assert.ok(html.includes('Saved AI Tutor &amp; Lecture Notes (1)'));
});
