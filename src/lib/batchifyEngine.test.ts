import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyCanonicalPositionsToVideos,
  buildPlannerStudyBlocksForBatch,
  buildSmartCurriculumAiPrompt,
  computeCourseCompletionStats,
  computeCourseRankScore,
  computeRecentCompletionVelocity,
  computeTargetDatePacing,
  filterVideosForExamCram,
  formatRemainingCourseDuration,
  getCanonicalOrderedVideos,
  parseSmartCurriculumJson,
  rankCoursesForCatalog,
  reorderModulesList,
  reorderVideoAcrossModules,
  resolveAdjacentActiveVideos,
  resolveAutoAdvanceTarget,
  resolveResumeVideo,
  type BatchModule,
  type BatchRankingInput,
} from './batchifyEngine';
import type { ScheduleBlock } from './scheduleUtils';

test('rankCoursesForCatalog computes weighted scores and strictly excludes Hero from catalog grid', () => {
  const nowIso = '2026-12-05T10:00:00.000Z';
  const inputs: BatchRankingInput[] = [
    {
      id: 'b-low',
      title: 'Intro Logic',
      updatedAt: nowIso,
      inProgressCount: 0,
      watchedFraction: 0,
      activeCount: 5,
      completedCount: 0,
      dueRevisionCount: 0,
      examDaysRemaining: null,
      targetDateIso: null,
      weakFlagCount: 0,
      isPinnedToWorkspace: false,
      isInUpNextQueue: false,
    },
    {
      id: 'b-hero',
      title: 'Neural Nets CIE Unit 3',
      updatedAt: nowIso,
      inProgressCount: 1,
      watchedFraction: 0.6,
      activeCount: 4,
      completedCount: 1,
      dueRevisionCount: 4,
      examDaysRemaining: 2,
      targetDateIso: '2026-12-07',
      weakFlagCount: 3,
      isPinnedToWorkspace: true,
      isInUpNextQueue: true,
    },
    {
      id: 'b-done',
      title: 'Linear Algebra Completed',
      updatedAt: nowIso,
      inProgressCount: 0,
      watchedFraction: 1,
      activeCount: 4,
      completedCount: 4,
      dueRevisionCount: 0,
      examDaysRemaining: null,
      targetDateIso: null,
      weakFlagCount: 0,
      isPinnedToWorkspace: false,
      isInUpNextQueue: false,
    },
  ];

  assert.ok(
    computeCourseRankScore(inputs[1]!) > computeCourseRankScore(inputs[0]!),
  );

  const ranked = rankCoursesForCatalog(inputs);
  assert.equal(ranked.heroBatchId, 'b-hero');
  assert.equal(ranked.catalogIds.includes('b-hero'), false);
  assert.equal(ranked.upNextQueueIds.includes('b-hero'), false);
  assert.equal(ranked.examSprintIds.includes('b-hero'), false);
  assert.deepEqual(ranked.catalogIds, ['b-low']);
  assert.deepEqual(ranked.completedIds, ['b-done']);
});

test('computeCourseCompletionStats excludes skipped lectures from total active progress denominator', () => {
  const stats = computeCourseCompletionStats([
    { duration_sec: 600, last_watched_sec: 600, is_completed: true },
    { duration_sec: 600, last_watched_sec: 0, is_completed: false, skipped: true },
    { duration_sec: 600, last_watched_sec: 120, is_completed: false },
  ]);

  assert.equal(stats.totalCount, 3);
  assert.equal(stats.skippedCount, 1);
  assert.equal(stats.activeCount, 2);
  assert.equal(stats.completedCount, 1);
  assert.equal(stats.remainingCount, 1);
  assert.equal(stats.completionPct, 50);
  assert.equal(stats.totalDurationSec, 1200);
  assert.equal(stats.remainingDurationSec, 480);
});

test('B-15: computeCourseCompletionStats and formatRemainingCourseDuration never report Done for untimed unfinished lectures', () => {
  const untimedStats = computeCourseCompletionStats([
    { duration_sec: 0, last_watched_sec: 0, is_completed: false },
    { duration_sec: 0, last_watched_sec: 0, is_completed: false },
  ]);
  assert.equal(untimedStats.unknownDurationCount, 2);
  assert.equal(untimedStats.remainingUnknownDurationCount, 2);
  assert.equal(formatRemainingCourseDuration(untimedStats), 'Duration pending');

  const mixedStats = computeCourseCompletionStats([
    { duration_sec: 1800, last_watched_sec: 0, is_completed: false },
    { duration_sec: 0, last_watched_sec: 0, is_completed: false },
  ]);
  assert.equal(formatRemainingCourseDuration(mixedStats), '30m left (+1 untimed)');

  const finishedUntimedStats = computeCourseCompletionStats([
    { duration_sec: 0, last_watched_sec: 0, is_completed: true },
  ]);
  assert.equal(formatRemainingCourseDuration(finishedUntimedStats), 'Done');
});

test('B-10 / B-11 / B-20: canonical ordering, skip semantics, and module/lecture reordering stay synchronized', () => {
  const rawVideos: Array<{
    id: string;
    title: string;
    position: number;
    original_position?: number | null;
    last_watched_sec: number;
    is_completed: boolean;
    skipped?: boolean;
    module_id?: string | null;
  }> = [
    { id: 'v1', title: 'L1', position: 0, last_watched_sec: 0, is_completed: false, skipped: true },
    { id: 'v2', title: 'L2', position: 1, last_watched_sec: 0, is_completed: false, skipped: false },
    { id: 'v3', title: 'L3', position: 2, last_watched_sec: 0, is_completed: false, skipped: true },
    { id: 'v4', title: 'L4', position: 3, last_watched_sec: 0, is_completed: false, skipped: false },
  ];
  const modules: BatchModule[] = [
    { id: 'm1', title: 'Part 1', recallPrompts: [], videoIds: ['v4', 'v3'] },
    { id: 'm2', title: 'Part 2', recallPrompts: [], videoIds: ['v1', 'v2'] },
  ];

  const ordered = getCanonicalOrderedVideos(modules, rawVideos);
  assert.deepEqual(
    ordered.map((v) => v.id),
    ['v4', 'v3', 'v1', 'v2'],
  );

  // Resume skips skipped lectures and follows canonical sequence
  assert.equal(resolveResumeVideo(ordered)?.id, 'v4');

  // Adjacent navigation skips over skipped lectures v3 & v1
  const adjFromV4 = resolveAdjacentActiveVideos(ordered, 'v4');
  assert.equal(adjFromV4.activeIndex, 0);
  assert.equal(adjFromV4.prevVideo, null);
  assert.equal(adjFromV4.nextVideo?.id, 'v2');

  const adjFromV2 = resolveAdjacentActiveVideos(ordered, 'v2');
  assert.equal(adjFromV2.prevVideo?.id, 'v4');
  assert.equal(adjFromV2.nextVideo, null);

  // Module & lecture reordering + position sync
  const swappedMods = reorderModulesList(modules, 0, 1);
  assert.deepEqual(
    swappedMods.map((m) => m.id),
    ['m2', 'm1'],
  );
  const movedMods = reorderVideoAcrossModules(swappedMods, 'v4', 'm2', 0);
  assert.deepEqual(movedMods[0]?.videoIds, ['v4', 'v1', 'v2']);
  assert.deepEqual(movedMods[1]?.videoIds, ['v3']);

  const positioned = applyCanonicalPositionsToVideos(movedMods, rawVideos);
  assert.deepEqual(
    positioned.map((v) => [v.id, v.position, v.original_position]),
    [
      ['v4', 0, 3],
      ['v1', 1, 0],
      ['v2', 2, 1],
      ['v3', 3, 2],
    ],
  );
});

test('B-05: resolveAutoAdvanceTarget advances within course, skips skipped items, and transitions across Up Next queue', () => {
  const batches = {
    b1: { id: 'b1', title: 'Course 1', modules: null },
    b2: { id: 'b2', title: 'Course 2', modules: null },
  };
  const videosByBatch = {
    b1: [
      { id: 'v1', title: 'C1 L1', position: 0, last_watched_sec: 100, is_completed: true },
      { id: 'v2', title: 'C1 L2', position: 1, last_watched_sec: 0, is_completed: false, skipped: true },
      { id: 'v3', title: 'C1 L3', position: 2, last_watched_sec: 0, is_completed: false },
    ],
    b2: [
      { id: 'v2-1', title: 'C2 L1', position: 0, last_watched_sec: 0, is_completed: false, skipped: true },
      { id: 'v2-2', title: 'C2 L2', position: 1, last_watched_sec: 45, is_completed: false },
    ],
  };

  // Within course: skips v2 and lands on v3
  const nextInCourse = resolveAutoAdvanceTarget({
    currentBatchId: 'b1',
    currentVideoId: 'v1',
    autoAdvanceUpNext: true,
    batches,
    videosByBatch,
    upNextBatchIds: ['b2'],
  });
  assert.equal(nextInCourse.kind, 'lecture');
  if (nextInCourse.kind === 'lecture') {
    assert.equal(nextInCourse.video.id, 'v3');
  }

  // At end of b1 with Auto-Advance ON: advances to b2's first active unfinished lecture (v2-2)
  const crossCourse = resolveAutoAdvanceTarget({
    currentBatchId: 'b1',
    currentVideoId: 'v3',
    autoAdvanceUpNext: true,
    batches,
    videosByBatch,
    upNextBatchIds: ['b2'],
  });
  assert.equal(crossCourse.kind, 'course');
  if (crossCourse.kind === 'course') {
    assert.equal(crossCourse.batchId, 'b2');
    assert.equal(crossCourse.video.id, 'v2-2');
  }

  // At end of b1 with Auto-Advance OFF: stops cleanly with course-complete
  const disabledAdvance = resolveAutoAdvanceTarget({
    currentBatchId: 'b1',
    currentVideoId: 'v3',
    autoAdvanceUpNext: false,
    batches,
    videosByBatch,
    upNextBatchIds: ['b2'],
  });
  assert.equal(disabledAdvance.kind, 'course-complete');
});

test('B-18: computeRecentCompletionVelocity and computeTargetDatePacing evaluate real velocity honestly', () => {
  const now = new Date(2026, 11, 5, 12, 0, 0);

  // Without recent completion history, pacing honestly reports Not Enough History
  const noHistory = computeTargetDatePacing(6, 7200, '2026-12-08', now);
  assert.equal(noHistory.daysRemaining, 4);
  assert.equal(noHistory.lecturesPerDay, 1.5);
  assert.equal(noHistory.minsPerDay, 30);
  assert.equal(noHistory.status, 'Not Enough History');
  assert.equal(noHistory.recentLecturesPerDay, null);

  // With sufficient recent completion velocity
  const onTrack = computeTargetDatePacing(6, 7200, '2026-12-08', now, 1.5);
  assert.equal(onTrack.status, 'On Track');

  const ahead = computeTargetDatePacing(6, 7200, '2026-12-08', now, 2.2);
  assert.equal(ahead.status, 'Ahead');

  const behind = computeTargetDatePacing(6, 7200, '2026-12-08', now, 0.5);
  assert.equal(behind.status, 'Behind');

  // Velocity derived directly from recent completed lecture timestamps (last 7 days)
  const velocity = computeRecentCompletionVelocity(
    [
      { is_completed: true, duration_sec: 1800, updated_at: '2026-12-04T10:00:00Z' },
      { is_completed: true, duration_sec: 1800, updated_at: '2026-12-03T10:00:00Z' },
      { is_completed: true, duration_sec: 1800, updated_at: '2026-12-02T10:00:00Z' },
      { is_completed: true, duration_sec: 1800, updated_at: '2026-12-01T10:00:00Z' },
      { is_completed: true, duration_sec: 1800, updated_at: '2026-11-30T10:00:00Z' },
      { is_completed: true, duration_sec: 1800, updated_at: '2026-11-29T10:00:00Z' },
      { is_completed: true, duration_sec: 1800, updated_at: '2026-12-05T08:00:00Z' },
    ],
    now,
  );
  assert.equal(velocity.hasEnoughHistory, true);
  assert.equal(velocity.windowDays, 7);
  assert.equal(velocity.recentLecturesPerDay, 1);

  const blocks = buildPlannerStudyBlocksForBatch({
    batchId: 'batch-algo',
    courseTitle: 'Algorithms Core',
    lecturesPerDay: onTrack.lecturesPerDay,
    minsPerDay: onTrack.minsPerDay,
    startHour: 19,
    daysCount: 3,
    startDate: now,
  });
  assert.equal(blocks.length, 3);
  assert.equal(blocks[0]?.sourceKey, 'batchify:batch-algo:2026-12-05');
  assert.equal(blocks[0]?.dateIso, '2026-12-05');
  assert.equal(blocks[0]?.startTime, '19:00');
  assert.equal(blocks[0]?.endTime, '19:30');
});

test('B-17: buildPlannerStudyBlocksForBatch avoids colliding with existing user schedule blocks', () => {
  const now = new Date(2026, 11, 5);
  const existingUserBlock: ScheduleBlock = {
    id: 'user-block-1',
    title: 'Manual Physics Drill',
    workspaceId: 'ws-phys',
    subjectTag: 'Physics',
    recurrence: 'one-time',
    date: '2026-12-05',
    daysOfWeek: [],
    startTime: '18:00',
    endTime: '19:30',
    linkedCountdownId: null,
    alarmChime: true,
    autoEnterStudyMode: false,
    createdAt: '2026-12-01T00:00:00Z',
  };

  const blocks = buildPlannerStudyBlocksForBatch({
    batchId: 'batch-cs',
    courseTitle: 'Operating Systems',
    lecturesPerDay: 1,
    minsPerDay: 45,
    startHour: 18,
    daysCount: 1,
    startDate: now,
    existingBlocks: [existingUserBlock],
  });
  assert.equal(blocks[0]?.startTime, '19:30');
  assert.equal(blocks[0]?.endTime, '20:15');
});

test('B-19: rankCoursesForCatalog returns null heroBatchId when all courses are completed and preserves Up Next order', () => {
  const nowIso = '2026-12-05T10:00:00.000Z';
  const allDone = rankCoursesForCatalog([
    {
      id: 'done-1',
      title: 'Finished Course A',
      updatedAt: nowIso,
      inProgressCount: 0,
      watchedFraction: 1,
      activeCount: 5,
      completedCount: 5,
      dueRevisionCount: 0,
      examDaysRemaining: null,
      targetDateIso: null,
      weakFlagCount: 0,
      isPinnedToWorkspace: false,
      isInUpNextQueue: false,
    },
  ]);
  assert.equal(allDone.heroBatchId, null);
  assert.deepEqual(allDone.completedIds, ['done-1']);

  const withQueue = rankCoursesForCatalog(
    [
      {
        id: 'hero-1',
        title: 'Hero Course',
        updatedAt: nowIso,
        inProgressCount: 2,
        watchedFraction: 0.7,
        activeCount: 5,
        completedCount: 3,
        dueRevisionCount: 3,
        examDaysRemaining: 2,
        targetDateIso: null,
        weakFlagCount: 2,
        isPinnedToWorkspace: true,
        isInUpNextQueue: false,
      },
      {
        id: 'q-a',
        title: 'Queue A',
        updatedAt: nowIso,
        inProgressCount: 0,
        watchedFraction: 0,
        activeCount: 4,
        completedCount: 0,
        dueRevisionCount: 0,
        examDaysRemaining: null,
        targetDateIso: null,
        weakFlagCount: 0,
        isPinnedToWorkspace: false,
        isInUpNextQueue: true,
      },
      {
        id: 'q-b',
        title: 'Queue B',
        updatedAt: nowIso,
        inProgressCount: 0,
        watchedFraction: 0,
        activeCount: 4,
        completedCount: 0,
        dueRevisionCount: 0,
        examDaysRemaining: null,
        targetDateIso: null,
        weakFlagCount: 0,
        isPinnedToWorkspace: false,
        isInUpNextQueue: true,
      },
    ],
    ['q-b', 'q-a'],
  );
  assert.deepEqual(withQueue.upNextQueueIds, ['q-b', 'q-a']);
});

test('Stage 5: parseSmartCurriculumJson reports duplicates, unknown indices, omitted lectures, and invalid tags while never dropping lectures', () => {
  const videos = [
    { id: 'v1', title: 'Vectors' },
    { id: 'v2', title: 'Matrices' },
    { id: 'v3', title: 'Eigenvalues' },
  ];
  const prompt = buildSmartCurriculumAiPrompt({
    courseTitle: 'Linear Algebra',
    channelTitle: '3Blue1Brown',
    lectures: videos,
  });
  assert.match(prompt, /1\. Vectors/);

  const rawAi = [
    '```json',
    '{',
    '  "objective": "Master geometric linear algebra for CIE",',
    '  "targetDays": 10,',
    '  "modules": [',
    '    {',
    '      "title": "Module 1: Foundations",',
    '      "recallPrompts": ["Define span geometrically"],',
    '      "lectureIndices": [1, 2, 2, 99],',
    '      "tags": { "1": "core", "2": "exam-high-yield", "3": "bogus-tag" },',
    '    },',
    '  ]',
    '}',
    '```',
  ].join('\n');

  const parsed = parseSmartCurriculumJson(rawAi, videos);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.objective, 'Master geometric linear algebra for CIE');
    assert.equal(parsed.targetDays, 10);
    assert.equal(parsed.modules.length, 1);
    assert.deepEqual(parsed.modules[0]?.videoIds, ['v1', 'v2', 'v3']);
    assert.equal(parsed.tagsByVideoId['v2'], 'exam-high-yield');
    assert.equal(parsed.validation.assignedByJsonCount, 2);
    assert.equal(parsed.validation.duplicateReferences.length, 1);
    assert.deepEqual(parsed.validation.unknownReferences, ['99']);
    assert.deepEqual(parsed.validation.omittedVideoIds, ['v3']);
    assert.deepEqual(parsed.validation.omittedTitles, ['Eigenvalues']);
    assert.equal(parsed.validation.ignoredTags.length, 1);
  }
});

test('Stage 5: filterVideosForExamCram filters non-destructively across all criteria modes', () => {
  const sample = [
    { id: 'v1', tag: 'exam-high-yield' as const },
    { id: 'v2', tag: 'core' as const },
    { id: 'v3', tag: 'optional' as const },
    { id: 'v4', tag: 'optional' as const, needs_revision: true },
    { id: 'v5', tag: 'exam-high-yield' as const, skipped: true },
  ];
  const dueSet = new Set(['v2']);

  assert.deepEqual(
    filterVideosForExamCram(sample, 'exam-high-yield', dueSet).map((v) => v.id),
    ['v1'],
  );
  assert.deepEqual(
    filterVideosForExamCram(sample, 'flagged-revision', dueSet).map((v) => v.id),
    ['v2', 'v4'],
  );
  assert.deepEqual(
    filterVideosForExamCram(sample, 'core', dueSet).map((v) => v.id),
    ['v2'],
  );
  assert.deepEqual(
    filterVideosForExamCram(sample, 'all-priority', dueSet).map((v) => v.id),
    ['v1', 'v2', 'v4'],
  );
  // Original array untouched
  assert.equal(sample.length, 5);
});

