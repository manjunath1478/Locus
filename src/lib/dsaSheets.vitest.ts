import { beforeEach, describe, expect, it } from 'vitest';
import {
  BUILTIN_DSA_SHEETS,
  CANONICAL_DSA_PROBLEMS,
  STRIVER_A2Z_MODULES,
  buildCppStarterTemplate,
  buildLeetCodeUrl,
  extractYouTubeIdFromUrl,
  parseDsaSheetImport,
} from '@/data/dsaSheetsCatalog';
import {
  buildCompactCloudPayload,
  mergeCloudPayloadIntoLocal,
  useDsaSheetStore,
} from '@/stores/useDsaSheetStore';

describe('DSA Sheets Catalog & Parser', () => {
  it('defines all 20 Striver A2Z modules with canonical problems and shared Blind 75 IDs', () => {
    expect(STRIVER_A2Z_MODULES).toHaveLength(20);
    const a2z = BUILTIN_DSA_SHEETS.find((s) => s.id === 'striver-a2z');
    const blind75 = BUILTIN_DSA_SHEETS.find((s) => s.id === 'blind-75');
    expect(a2z).toBeDefined();
    expect(blind75).toBeDefined();
    expect(a2z!.problemIds.length).toBe(CANONICAL_DSA_PROBLEMS.length);

    // Every Blind 75 problem ID must exist in Striver A2Z so progress is shared
    const a2zSet = new Set(a2z!.problemIds);
    for (const id of blind75!.problemIds) {
      expect(a2zSet.has(id)).toBe(true);
    }
  });

  it('builds valid LeetCode URLs, extracts YouTube IDs, and builds C++ templates', () => {
    expect(buildLeetCodeUrl('two-sum').endsWith('/problems/two-sum/')).toBe(true);
    expect(extractYouTubeIdFromUrl('UXDSeD9mN-k')).toBe('UXDSeD9mN-k');
    const tpl = buildCppStarterTemplate(CANONICAL_DSA_PROBLEMS[0]);
    expect(tpl).toContain('#include <bits/stdc++.h>');
    expect(tpl).toContain(CANONICAL_DSA_PROBLEMS[0].title);
  });

  it('parses CSV and JSON custom sheet imports cleanly', () => {
    const csv = [
      'title,module,difficulty,pattern,leetcodeSlug,youtubeId',
      'Two Sum,Arrays,Easy,Hashing,two-sum,UXDSeD9mN-k',
      'Burst Balloons,DP,Hard,Partition DP,burst-balloons,Yz4LlDSlkns',
    ].join('\n');

    const csvRes = parseDsaSheetImport(csv, 'My Sprint', 'csv');
    expect(csvRes.error).toBeUndefined();
    expect(csvRes.result?.problems).toHaveLength(2);
    expect(csvRes.result?.problems[0].leetcodeSlug).toBe('two-sum');
    expect(csvRes.result?.problems[0].youtubeId).toBe('UXDSeD9mN-k');
    expect(csvRes.result?.sheet.modules).toHaveLength(2);

    const jsonRes = parseDsaSheetImport(
      JSON.stringify([
        { title: 'LRU Cache', module: 'Design', difficulty: 'Medium', leetcodeSlug: 'lru-cache' },
      ]),
      'JSON Sheet',
      'json',
    );
    expect(jsonRes.error).toBeUndefined();
    expect(jsonRes.result?.problems[0].title).toBe('LRU Cache');
  });
});

describe('useDsaSheetStore offline state & zero-migration cloud merge', () => {
  beforeEach(() => {
    useDsaSheetStore.setState({
      activeSheetId: 'striver-a2z',
      progressByProblemId: {},
      customSheets: [],
      customProblemsById: {},
      syncStatus: 'idle',
      lastSyncedAt: null,
      hydrated: true,
    });
  });

  it('toggles solved, increments revision count, and saves Brute/Better/Optimal notes', () => {
    const store = useDsaSheetStore.getState();
    store.toggleSolved('two-sum');
    expect(useDsaSheetStore.getState().progressByProblemId['two-sum']?.solved).toBe(true);

    store.incrementRevisionCount('two-sum');
    store.incrementRevisionCount('two-sum');
    expect(useDsaSheetStore.getState().progressByProblemId['two-sum']?.revisionCount).toBe(2);

    store.updateNotes('two-sum', {
      intuition: 'Hash complement lookup',
      optimal: 'Single pass unordered_map',
      optimalTc: 'O(N)',
      optimalSc: 'O(N)',
    });
    const notes = useDsaSheetStore.getState().progressByProblemId['two-sum']?.notes;
    expect(notes?.optimalTc).toBe('O(N)');
    expect(notes?.intuition).toBe('Hash complement lookup');
  });

  it('builds compact cloud payload and merges without losing local progress', () => {
    const store = useDsaSheetStore.getState();
    store.toggleSolved('two-sum');
    store.incrementRevisionCount('two-sum');

    const cloudPayload = buildCompactCloudPayload(
      'striver-a2z',
      useDsaSheetStore.getState().progressByProblemId,
    );
    expect(cloudPayload.v).toBe(1);
    expect(cloudPayload.solved).toContain('two-sum');
    expect(cloudPayload.revCounts['two-sum']).toBe(1);

    const merged = mergeCloudPayloadIntoLocal(
      {
        'lru-cache': {
          solved: true,
          revisit: true,
          revisionCount: 3,
          updatedAt: new Date().toISOString(),
        },
      },
      cloudPayload,
    );
    expect(merged['two-sum']?.solved).toBe(true);
    expect(merged['lru-cache']?.solved).toBe(true);
    expect(merged['lru-cache']?.revisionCount).toBe(3);
  });
});

describe('Phase 2 Power-Ups (Planly, Library Export, Socratic AI, Zen Solve)', () => {
  it('computes Planly-style study blocks respecting rest days and daily problem target', async () => {
    const { buildDsaPacePlan, formatDsaProblemNoteMarkdown, buildSocraticHintPrompt, recommendedZenDurationMins } =
      await import('@/lib/dsaPhase2Utils');
    const sample = CANONICAL_DSA_PROBLEMS.slice(0, 5);
    const plan = buildDsaPacePlan(
      sample,
      {
        sheetId: 'striver-a2z',
        sheetTitle: "Striver's A2Z",
        problemsPerDay: 2,
        startTime: '20:00',
        durationMins: 60,
        studyDays: [1, 2, 3, 4, 5],
        workspaceId: null,
        alarmChime: true,
        autoEnterStudyMode: true,
      },
      new Date(2026, 11, 28), // Monday
    );

    expect(plan.remainingCount).toBe(5);
    expect(plan.studyDaysNeeded).toBe(3);
    expect(plan.blocks).toHaveLength(3);
    expect(plan.blocks[0].startTime).toBe('20:00');
    expect(plan.blocks[0].endTime).toBe('21:00');
    expect(plan.estimatedCompletionIso).toBe('2026-12-30');

    const md = formatDsaProblemNoteMarkdown(
      sample[0],
      {
        intuition: 'Check invariant',
        brute: 'Nested loop',
        bruteTc: 'O(N^2)',
        bruteSc: 'O(1)',
        better: 'Sort',
        betterTc: 'O(N log N)',
        betterSc: 'O(1)',
        optimal: 'Linear scan',
        optimalTc: 'O(N)',
        optimalSc: 'O(1)',
        edgeCases: 'Empty array',
        updatedAt: '2026-12-31T00:00:00.000Z',
      },
      2,
    );
    expect(md).toContain(`# ${sample[0].title}`);
    expect(md).toContain('| Optimal | O(N) | O(1) | Linear scan |');

    const hint1 = buildSocraticHintPrompt(sample[0], 1);
    expect(hint1.initialPrompt).toContain('Do NOT give code');
    expect(recommendedZenDurationMins('Hard')).toBe(45);
    expect(recommendedZenDurationMins('Medium')).toBe(35);
    expect(recommendedZenDurationMins('Easy')).toBe(25);
  });
});
