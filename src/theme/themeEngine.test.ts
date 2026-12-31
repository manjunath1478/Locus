import { existsSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeWorkspaceSwitchDirection,
  createStarterWorkspaces,
  normalizeWorkspaces,
  slugifyWorkspaceName,
} from '../stores/useWorkspaceStore';
import {
  normalizeColorMode,
  resolveModeAndFinishFromLegacy,
  useThemeStore,
} from '../stores/useThemeStore';
import {
  buildCustomIconPrompt,
  exportCustomThemeZip,
  extractIconsFromZip,
  matchIconFileName,
  removeExteriorWhitePixels,
} from './customThemeEngine';
import {
  COLOR_MODES,
  getIconFallbackGradient,
  getThemeIconPath,
  hasDedicatedBuiltinWebp,
  ICON_SLOTS,
  SURFACE_FINISHES,
  THEME_ICON_FILES,
  THEME_PACKS,
} from './iconRegistry';
import { getRitualCopy } from './ritualCopy';

test('3-axis theme engine exposes 2 modes x 3 finishes x 9 built-in themes = 54 combinations with Spider-Man & Avengers and zero normal dark mode', () => {
  assert.equal(COLOR_MODES.length, 2);
  assert.equal(SURFACE_FINISHES.length, 3);
  assert.equal(THEME_PACKS.length, 9);
  assert.equal(
    COLOR_MODES.length * SURFACE_FINISHES.length * THEME_PACKS.length,
    54,
  );

  const modeIds = COLOR_MODES.map((m) => m.id);
  assert.deepEqual(modeIds, ['extra-dark', 'light']);
  assert.equal((modeIds as string[]).includes('dark'), false);

  const finishIds = SURFACE_FINISHES.map((f) => f.id);
  assert.deepEqual(finishIds, ['liquid-glass', 'frosted-glass', 'minimalist']);

  const themeIds = THEME_PACKS.map((t) => t.id);
  assert.deepEqual(themeIds, [
    'default',
    'baahubali',
    'rrr',
    'kgf',
    'ramayana',
    'cricket',
    'spiderman',
    'avengers',
    'custom',
  ]);
});

test('legacy dark values auto-map to extra-dark and mode/finish update independently', () => {
  assert.equal(normalizeColorMode('dark'), 'extra-dark');
  assert.equal(normalizeColorMode('extra-dark'), 'extra-dark');
  assert.equal(normalizeColorMode('light'), 'light');

  assert.deepEqual(resolveModeAndFinishFromLegacy({ surfaceMode: 'dark' }), {
    colorMode: 'extra-dark',
    surfaceFinish: 'frosted-glass',
  });
  assert.deepEqual(
    resolveModeAndFinishFromLegacy({
      colorMode: 'dark',
      surfaceFinish: 'liquid-glass',
    }),
    {
      colorMode: 'extra-dark',
      surfaceFinish: 'liquid-glass',
    },
  );
  assert.deepEqual(resolveModeAndFinishFromLegacy({ surfaceMode: 'light' }), {
    colorMode: 'light',
    surfaceFinish: 'frosted-glass',
  });

  useThemeStore.getState().setColorMode('light');
  useThemeStore.getState().setSurfaceFinish('liquid-glass');
  assert.equal(useThemeStore.getState().colorMode, 'light');
  assert.equal(useThemeStore.getState().surfaceFinish, 'liquid-glass');

  useThemeStore.getState().setColorMode('dark');
  assert.equal(useThemeStore.getState().colorMode, 'extra-dark');
  assert.equal(useThemeStore.getState().surfaceFinish, 'liquid-glass');

  useThemeStore.getState().setSurfaceFinish('frosted-glass');
});

test('getRitualCopy returns Spider-Man, Avengers, and custom theme copy accurately', () => {
  assert.equal(getRitualCopy('baahubali', true).focusCta, 'Command the Session');
  assert.equal(getRitualCopy('rrr', true).focusCta, 'Ignite Sprint');
  assert.equal(getRitualCopy('kgf', true).focusCta, 'Forge Mastery');
  assert.equal(getRitualCopy('ramayana', true).focusCta, 'Begin Tapasya');
  assert.equal(getRitualCopy('cricket', true).focusCta, 'Start Innings');
  assert.equal(getRitualCopy('default', true).focusCta, 'Enter Deep Focus');

  const spidey = getRitualCopy('spiderman', true);
  assert.equal(spidey.greeting, 'With Great Focus...');
  assert.equal(spidey.focusCta, 'Swing Into Focus');
  assert.equal(spidey.streakLabel, 'Web-Slinger Streak');

  const avengers = getRitualCopy('avengers', true);
  assert.equal(avengers.greeting, 'Suit Up, Avenger');
  assert.equal(avengers.focusCta, 'Assemble Focus');
  assert.equal(avengers.streakLabel, "Earth's Mightiest Streak");

  const customOverride = getRitualCopy('custom', true, {
    name: 'Interstellar',
    greeting: 'Stay focused across time.',
    focusCta: 'Enter Gargantua Focus',
  });
  assert.equal(customOverride.greeting, 'Stay focused across time.');
  assert.equal(customOverride.focusCta, 'Enter Gargantua Focus');
  assert.equal(customOverride.streakLabel, 'Interstellar Streak');

  // Toggle off falls back cleanly to standard UI copy
  assert.equal(getRitualCopy('spiderman', false).focusCta, 'Start Focus Session');
  assert.equal(getRitualCopy('avengers', false).focusCta, 'Start Focus Session');
});

test('iconRegistry exposes exact 12 active Dock slots and binds all 9 themes strictly to their own WebP assets on disk', () => {
  assert.deepEqual(THEME_ICON_FILES, [
    'dashboard',
    'tasks',
    'planner',
    'habits',
    'library',
    'sticky-walls',
    'tools',
    'music',
    'ai',
    'analytics',
    'batches',
    'revision',
  ]);
  assert.equal(THEME_PACKS.length * THEME_ICON_FILES.length, 108);

  for (const newSlot of ['planner', 'habits', 'sticky-walls'] as const) {
    assert.equal(hasDedicatedBuiltinWebp(newSlot), true);
  }

  for (const pack of THEME_PACKS) {
    for (const file of THEME_ICON_FILES) {
      const iconUrl = getThemeIconPath(pack.id, file);
      assert.equal(
        iconUrl,
        `/icons/themes/${pack.id}/${file}.webp`,
        `Theme ${pack.id} must resolve ${file} directly to its dedicated WebP asset`,
      );
      const diskPath = join(process.cwd(), 'public', iconUrl.slice(1));
      assert.ok(existsSync(diskPath), `Missing WebP icon on disk: ${diskPath}`);
    }

    for (const slot of ICON_SLOTS) {
      const slotUrl = getThemeIconPath(pack.id, slot);
      assert.ok(
        slotUrl.startsWith(`/icons/themes/${pack.id}/`),
        `Slot ${slot} leaked outside theme ${pack.id}: ${slotUrl}`,
      );
      const slotDiskPath = join(process.cwd(), 'public', slotUrl.slice(1));
      assert.ok(
        existsSync(slotDiskPath),
        `Slot ${slot} resolved to missing WebP asset: ${slotDiskPath}`,
      );

      const grad = getIconFallbackGradient(pack.id, slot);
      assert.ok(grad.from.startsWith('#'), `Missing gradient for ${pack.id}/${slot}`);
      assert.ok(grad.to.startsWith('#'));
    }
  }
});

test('customThemeEngine builds color-free character-infused 28-icon prompts, resolves aliases, strips exterior white, and round-trips .zip packs', async () => {
  const prompt = buildCustomIconPrompt('Interstellar', 'Cosmic black hole horizon');
  assert.ok(prompt.includes('inspired by "Interstellar"'));
  assert.equal(prompt.includes('#38BDF8'), false);
  assert.ok(prompt.includes('4 columns by 3 rows grid of 12 separate'));
  assert.ok(prompt.includes('CHARACTER RULE'));
  assert.ok(prompt.includes('astronomical calendar dial'));
  assert.ok(prompt.includes('botanical sprout'));
  assert.ok(prompt.includes('folded corner memo note'));

  assert.equal(matchIconFileName('icons/dashboard.webp'), 'dashboard');
  assert.equal(matchIconFileName('03_planner.png'), 'planner');
  assert.equal(matchIconFileName('schedule.webp'), 'planner');
  assert.equal(matchIconFileName('study-planner.png'), 'planner');
  assert.equal(matchIconFileName('habit.webp'), 'habits');
  assert.equal(matchIconFileName('streak.webp'), 'streak');
  assert.equal(matchIconFileName('bell.png'), 'notifications');
  assert.equal(matchIconFileName('menu.png'), 'more');
  assert.equal(matchIconFileName('study-group.png'), 'study');
  assert.equal(matchIconFileName('sticky.png'), 'sticky-walls');
  assert.equal(matchIconFileName('stickies.webp'), 'sticky-walls');
  assert.equal(matchIconFileName('notes-wall.png'), 'sticky-walls');
  assert.equal(matchIconFileName('focus.webp'), 'focus'); // Pack 2 first-class icon slot
  assert.equal(matchIconFileName('11_batches.png'), 'batches');
  assert.equal(matchIconFileName('__MACOSX/._dashboard.webp'), null);
  assert.equal(matchIconFileName('readme.txt'), null);

  // Synthetic 6x6 RGBA grid: white outer border, colored 2x2 center square at (2..3, 2..3)
  const w = 6;
  const h = 6;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const isCenter = x >= 2 && x <= 3 && y >= 2 && y <= 3;
      rgba[i] = isCenter ? 220 : 255;
      rgba[i + 1] = isCenter ? 38 : 255;
      rgba[i + 2] = isCenter ? 38 : 255;
      rgba[i + 3] = 255;
    }
  }
  const bbox = removeExteriorWhitePixels(rgba, w, h);
  assert.equal(bbox.isEmpty, false);
  assert.equal(bbox.minX, 2);
  assert.equal(bbox.maxX, 3);
  assert.equal(bbox.minY, 2);
  assert.equal(bbox.maxY, 3);
  assert.equal(rgba[3], 0); // corner white pixel stripped to alpha 0
  assert.equal(rgba[(2 * w + 2) * 4 + 3], 255); // center crimson pixel preserved

  // Round-trip JSZip export -> extract
  const sampleIcons = {
    dashboard: new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/webp' }),
    planner: new Blob([new Uint8Array([5, 6, 7, 8])], { type: 'image/webp' }),
    'sticky-walls': new Blob([new Uint8Array([9, 10, 11, 12])], { type: 'image/webp' }),
  };
  const zipBlob = await exportCustomThemeZip({
    id: 'user-theme-interstellar',
    name: 'Interstellar',
    primaryHex: '#38BDF8',
    secondaryHex: '#F59E0B',
    greeting: 'Stay focused across time.',
    focusCta: 'Enter Gargantua Focus',
    icons: sampleIcons,
    wallpaperBlob: null,
  });
  const imported = await extractIconsFromZip(await zipBlob.arrayBuffer());
  assert.equal(imported.matchedCount, 3);
  assert.ok(imported.icons.dashboard instanceof Blob);
  assert.ok(imported.icons.planner instanceof Blob);
  assert.ok(imported.icons['sticky-walls'] instanceof Blob);
  assert.equal(imported.manifest?.name, 'Interstellar');
  assert.equal(imported.manifest?.primaryHex, '#38BDF8');
});

test('workspace normalization and directional parallax pan compute accurately in O(1)', () => {
  const starters = createStarterWorkspaces('user-1');
  const { workspaces, workspaceOrder } = normalizeWorkspaces(starters);

  assert.deepEqual(workspaceOrder, ['ws-upgrade-yourself', 'ws-cie', 'ws-exam']);
  assert.equal(workspaces['ws-exam']?.name, 'Exam');

  assert.equal(
    computeWorkspaceSwitchDirection(workspaceOrder, 'ws-upgrade-yourself', 'ws-exam'),
    1,
  );
  assert.equal(
    computeWorkspaceSwitchDirection(workspaceOrder, 'ws-exam', 'ws-cie'),
    -1,
  );
  assert.equal(
    computeWorkspaceSwitchDirection(workspaceOrder, 'ws-exam', 'all'),
    1,
  );
  assert.equal(slugifyWorkspaceName('GATE 2027 Prep!'), 'gate-2027-prep');
});

test('Phase 1: UI click SFX cues are 100% silent, 5 Study Atmospheres are curated, and liquidity + calm saturation clamping work', async () => {
  const { playThemeSfx } = await import('./sfx');
  const { STUDY_THEME_PACKS } = await import('./iconRegistry');
  const { clampCalmAccentHex, computeGlassTokens, computePaperWarmthPct } =
    await import('../lib/themeGeometry');

  // 1. UI click cues ('tap', 'switch', 'complete') are strict silent no-ops
  assert.equal(playThemeSfx('studio-matte', 'tap', true), false);
  assert.equal(playThemeSfx('studio-matte', 'switch', true), false);
  assert.equal(playThemeSfx('studio-matte', 'complete', true), false);

  // 2. 5 curated Study Atmospheres exist and resolve icons safely to existing disk assets
  assert.deepEqual(
    STUDY_THEME_PACKS.map((p) => p.id),
    [
      'studio-matte',
      'warm-paper',
      'botanical-sage',
      'nordic-code',
      'midnight-library',
    ],
  );
  for (const studyPack of STUDY_THEME_PACKS) {
    const iconUrl = getThemeIconPath(studyPack.id, 'dashboard');
    const diskPath = join(process.cwd(), 'public', iconUrl.slice(1));
    assert.ok(existsSync(diskPath), `Missing icon for ${studyPack.id}`);
    const grad = getIconFallbackGradient(studyPack.id, 'dashboard');
    assert.ok(grad.from.startsWith('#'));
  }

  // 3. Unified Glass Liquidity thresholds: <=12 minimalist, <=74 frosted, >=75 liquid
  assert.equal(computeGlassTokens(0, 'extra-dark').inferredFinish, 'minimalist');
  assert.equal(computeGlassTokens(12, 'extra-dark').inferredFinish, 'minimalist');
  assert.equal(computeGlassTokens(13, 'extra-dark').inferredFinish, 'frosted-glass');
  assert.equal(computeGlassTokens(50, 'light').inferredFinish, 'frosted-glass');
  assert.equal(computeGlassTokens(74, 'extra-dark').inferredFinish, 'frosted-glass');
  assert.equal(computeGlassTokens(75, 'extra-dark').inferredFinish, 'liquid-glass');
  assert.equal(computeGlassTokens(100, 'light').inferredFinish, 'liquid-glass');

  // 4. Calm accent saturation clamping prevents neon saturation (>58%)
  const neonClamped = clampCalmAccentHex('#FF00FF', 58);
  assert.match(neonClamped, /^#[0-9A-F]{6}$/);
  assert.notEqual(neonClamped, '#FF00FF');
  assert.equal(computePaperWarmthPct(0), 0);
  assert.equal(computePaperWarmthPct(100), 16);
});

test('Fix Prompt A: 18-font categorized library, text scale presets, and store state update cleanly', async () => {
  const {
    CURATED_FONTS,
    FONT_CATEGORIES,
    buildGoogleFontStylesheetUrl,
    getFontById,
    resolveTextScaleFactor,
  } = await import('../lib/theme/fontLibrary');

  assert.equal(FONT_CATEGORIES.length, 5);
  assert.equal(CURATED_FONTS.length, 18);
  assert.equal(new Set(CURATED_FONTS.map((f) => f.id)).size, 18);
  assert.equal(getFontById('kalam').name, 'Kalam');
  assert.equal(getFontById('ibm-plex-mono').category, 'coding-mono');
  assert.equal(getFontById('unknown-font').id, 'sf-inter');

  assert.ok(
    buildGoogleFontStylesheetUrl(getFontById('patrick-hand')).includes(
      'Patrick+Hand',
    ),
  );

  assert.equal(resolveTextScaleFactor('compact'), 0.94);
  assert.equal(resolveTextScaleFactor('default'), 1);
  assert.equal(resolveTextScaleFactor('comfortable'), 1.08);

  useThemeStore.getState().setFontId('kalam');
  useThemeStore.getState().setFontScope('reading');
  useThemeStore.getState().setTextScale('comfortable');

  assert.equal(useThemeStore.getState().fontId, 'kalam');
  assert.equal(useThemeStore.getState().fontScope, 'reading');
  assert.equal(useThemeStore.getState().textScale, 'comfortable');

  // Reset defaults
  useThemeStore.getState().setFontId('sf-inter');
  useThemeStore.getState().setFontScope('entire');
  useThemeStore.getState().setTextScale('default');
});

