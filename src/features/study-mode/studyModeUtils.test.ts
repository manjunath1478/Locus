import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSessionDebriefMarkdown,
  clampSidePanelWidth,
  computeFocusIntegrity,
  computeHoldProgress,
  formatStopwatchClock,
  getDefaultStudyModeConfig,
  isModuleAllowed,
  loadStudyModeConfig,
  parseYouTubeAmbientLoop,
  saveStudyModeConfig,
  SIDE_PANEL_DEFAULT_WIDTH,
  SIDE_PANEL_MAX_WIDTH,
  SIDE_PANEL_MIN_WIDTH,
  STUDY_MODULES,
  toggleAllowlistModule,
  type StudyModuleId,
} from './studyModeUtils';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

test('StudyMode allowlist & Strict Guard enforce unlocked vs locked modules cleanly', () => {
  assert.equal(STUDY_MODULES.length, 8);
  const initial: StudyModuleId[] = ['library', 'music'];

  const added = toggleAllowlistModule(initial, 'tools');
  assert.deepEqual(added, ['library', 'music', 'tools']);

  const removed = toggleAllowlistModule(added, 'music');
  assert.deepEqual(removed, ['library', 'tools']);

  // Strict Guard ON blocks non-allowlisted modules
  assert.equal(isModuleAllowed(removed, true, 'library'), true);
  assert.equal(isModuleAllowed(removed, true, 'ai-studio'), false);
  assert.equal(isModuleAllowed(removed, true, 'batchify'), false);

  // Strict Guard OFF keeps everything accessible
  assert.equal(isModuleAllowed(removed, false, 'ai-studio'), true);
});

test('StudyMode config persists and sanitizes allowlist, sliders, and side-panel width', () => {
  const storage = createMemoryStorage();
  const base = getDefaultStudyModeConfig();
  saveStudyModeConfig(
    {
      ...base,
      workspaceId: 'ws-exam',
      intentionTitle: 'OS Unit 3 Deadlocks',
      allowlist: ['batchify', 'library'],
      strictGuard: true,
      clockStyle: 'mechanical-flip',
      backdropDim: 72,
      backdropBlur: 12,
      backdropGrain: 40,
      sidePanelWidth: 520,
    },
    storage,
  );

  const loaded = loadStudyModeConfig(storage);
  assert.equal(loaded.workspaceId, 'ws-exam');
  assert.equal(loaded.intentionTitle, 'OS Unit 3 Deadlocks');
  assert.deepEqual(loaded.allowlist, ['batchify', 'library']);
  assert.equal(loaded.clockStyle, 'mechanical-flip');
  assert.equal(loaded.backdropDim, 72);
  assert.equal(loaded.backdropBlur, 12);
  assert.equal(loaded.backdropGrain, 40);
  assert.equal(loaded.sidePanelWidth, 520);

  // Corrupted payload falls back safely
  storage.setItem('locus_study_mode_config_v2', '{broken-json');
  const recovered = loadStudyModeConfig(storage);
  assert.equal(recovered.sidePanelWidth, SIDE_PANEL_DEFAULT_WIDTH);
});

test('Focus Integrity %, Hold-to-End progress, and side-panel width clamping stay deterministic', () => {
  assert.equal(computeFocusIntegrity(0, 1500), 100);
  assert.equal(computeFocusIntegrity(2, 600), 84);
  assert.equal(computeFocusIntegrity(3, 1800), 85);
  assert.equal(computeFocusIntegrity(50, 300), 20);

  assert.equal(computeHoldProgress(0, 3500), 0);
  assert.equal(computeHoldProgress(1750, 3500), 0.5);
  assert.equal(computeHoldProgress(5000, 3500), 1);

  assert.equal(clampSidePanelWidth(100, 1440), SIDE_PANEL_MIN_WIDTH);
  assert.equal(clampSidePanelWidth(900, 1440), SIDE_PANEL_MAX_WIDTH);
  assert.equal(clampSidePanelWidth(680, 960), 600);
});

test('YouTube ambient loop parser, stopwatch clock formatting, and debrief markdown builder work cleanly', () => {
  const valid = parseYouTubeAmbientLoop('https://www.youtube.com/watch?v=n61ULEU7CO0');
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.videoId, 'n61ULEU7CO0');
  }

  const bad = parseYouTubeAmbientLoop('https://example.com/not-youtube');
  assert.equal(bad.ok, false);

  assert.equal(formatStopwatchClock(0), '00:00');
  assert.equal(formatStopwatchClock(125), '02:05');
  assert.equal(formatStopwatchClock(3665), '01:01:05');

  const md = buildSessionDebriefMarkdown({
    workspaceName: 'Exam',
    intentionTitle: 'OS Unit 3',
    modeLabel: 'Deep Work',
    focusedMinutes: 50,
    integrityPercent: 95,
    tabSwitches: 1,
    completedAtIso: '2026-11-27T12:00:00.000Z',
    modeId: 'deep-work',
  });
  assert.ok(md.title.includes('OS Unit 3'));
  assert.ok(md.content.includes('50 min'));
  assert.ok(md.content.includes('95%'));
});
