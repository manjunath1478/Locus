import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildStudyHeatmapDays,
  computeGlobalStreak,
  computeNextReview,
  filterRevisionItems,
  filterTasks,
  getCinematicQuote,
  getHeatmapIntensityLevel,
  parseRevisionDeepLink,
  pickRecentContinueLecture,
  pickRecentOfflinePdf,
} from './commandUtils';
import type {
  Batch,
  BatchVideo,
  FocusSession,
  Material,
  PdfAnnotation,
  RevisionQueueItem,
  Task,
} from '@/types/database';

function makeSession(daysAgo: number, mins: number, workspaceId: string | null): FocusSession {
  const d = new Date(2026, 10, 22, 14, 0, 0); // Nov 22, 2026 local noon
  d.setDate(d.getDate() - daysAgo);
  const iso = d.toISOString();
  return {
    id: `sess-${daysAgo}-${mins}-${workspaceId ?? 'all'}`,
    user_id: 'u1',
    workspace_id: workspaceId,
    mode: 'pomodoro',
    duration_mins: mins,
    batch_id: null,
    completed_at: iso,
    created_at: iso,
    updated_at: iso,
  };
}

test('buildStudyHeatmapDays produces 90 ordered days and aggregates across ALL workspaces', () => {
  const now = new Date(2026, 10, 22, 18, 0, 0);
  const sessions: FocusSession[] = [
    makeSession(0, 25, 'ws-exam'),
    makeSession(0, 50, 'ws-cie'), // Total today = 75m -> level 3
    makeSession(2, 130, 'ws-upgrade-yourself'), // 130m -> level 4
    makeSession(5, 15, 'ws-exam'), // 15m -> level 1
  ];

  const days = buildStudyHeatmapDays(sessions, 90, now);
  assert.equal(days.length, 90);
  assert.equal(days[89].minutes, 75);
  assert.equal(days[89].sessionCount, 2);
  assert.equal(days[89].level, 3);
  assert.equal(days[87].minutes, 130);
  assert.equal(days[87].level, 4);
  assert.equal(days[84].level, 1);
  assert.equal(days[88].level, 0);
});

test('getHeatmapIntensityLevel maps study minute thresholds cleanly', () => {
  assert.equal(getHeatmapIntensityLevel(0), 0);
  assert.equal(getHeatmapIntensityLevel(15), 1);
  assert.equal(getHeatmapIntensityLevel(25), 2);
  assert.equal(getHeatmapIntensityLevel(60), 3);
  assert.equal(getHeatmapIntensityLevel(120), 4);
});

test('computeGlobalStreak counts consecutive days across workspaces and honors yesterday grace window', () => {
  const now = new Date(2026, 10, 22, 18, 0, 0);
  const sessionsActiveToday: FocusSession[] = [
    makeSession(0, 25, 'ws-exam'),
    makeSession(1, 50, 'ws-cie'),
    makeSession(2, 25, 'ws-upgrade-yourself'),
    makeSession(5, 50, 'ws-exam'),
  ];
  const streakToday = computeGlobalStreak(sessionsActiveToday, now);
  assert.equal(streakToday.currentStreakDays, 3);
  assert.equal(streakToday.longestStreakDays, 3);
  assert.equal(streakToday.todayMinutes, 25);
  assert.equal(streakToday.totalMinutes90d, 150);

  // If today has 0 mins, streak ending yesterday is still alive
  const sessionsYesterdayGrace: FocusSession[] = [
    makeSession(1, 50, 'ws-cie'),
    makeSession(2, 25, 'ws-exam'),
  ];
  const streakGrace = computeGlobalStreak(sessionsYesterdayGrace, now);
  assert.equal(streakGrace.currentStreakDays, 2);
  assert.equal(streakGrace.todayMinutes, 0);

  // Gap of 2 days breaks current streak
  const broken = computeGlobalStreak([makeSession(3, 50, 'ws-exam')], now);
  assert.equal(broken.currentStreakDays, 0);
  assert.equal(broken.longestStreakDays, 1);
});

test('filterTasks scopes by workspace, applies filter tabs, and supports cross-workspace Urgent mode', () => {
  const now = new Date(2026, 10, 22, 10, 0, 0);
  const todayIso = new Date(2026, 10, 22, 23, 0, 0).toISOString();
  const futureIso = new Date(2026, 10, 28, 23, 0, 0).toISOString();

  const tasks: Task[] = [
    {
      id: 't1',
      user_id: 'u1',
      workspace_id: 'ws-exam',
      title: 'Solve Eigenvalue past paper',
      notes: null,
      priority: 'critical',
      batch_id: 'batch-linear-algebra',
      due_at: todayIso,
      is_done: false,
      created_at: todayIso,
      updated_at: todayIso,
    },
    {
      id: 't2',
      user_id: 'u1',
      workspace_id: 'ws-exam',
      title: 'Organize notebook index',
      notes: null,
      priority: 'low',
      batch_id: null,
      due_at: futureIso,
      is_done: false,
      created_at: todayIso,
      updated_at: todayIso,
    },
    {
      id: 't3',
      user_id: 'u1',
      workspace_id: 'ws-cie',
      title: 'Submit CIE Unit 3 backprop derivation',
      notes: null,
      priority: 'high',
      batch_id: 'batch-neural-cie',
      due_at: todayIso,
      is_done: false,
      created_at: todayIso,
      updated_at: todayIso,
    },
    {
      id: 't4',
      user_id: 'u1',
      workspace_id: 'ws-exam',
      title: 'Watch vectors chapter 1',
      notes: null,
      priority: 'medium',
      batch_id: null,
      due_at: todayIso,
      is_done: true,
      created_at: todayIso,
      updated_at: todayIso,
    },
  ];

  const examAll = filterTasks(tasks, {
    activeWorkspaceId: 'ws-exam',
    filter: 'all',
    now,
  });
  assert.deepEqual(
    examAll.map((t) => t.id),
    ['t1', 't2', 't4'],
  );

  const examHigh = filterTasks(tasks, {
    activeWorkspaceId: 'ws-exam',
    filter: 'high',
    now,
  });
  assert.deepEqual(
    examHigh.map((t) => t.id),
    ['t1'],
  );

  const examCompleted = filterTasks(tasks, {
    activeWorkspaceId: 'ws-exam',
    filter: 'completed',
    now,
  });
  assert.deepEqual(
    examCompleted.map((t) => t.id),
    ['t4'],
  );

  const crossWorkspaceUrgent = filterTasks(tasks, {
    activeWorkspaceId: 'ws-exam',
    showAllWorkspacesUrgent: true,
    filter: 'all',
    now,
  });
  assert.deepEqual(
    crossWorkspaceUrgent.map((t) => t.id),
    ['t1', 't3'],
  );
});

test('parseRevisionDeepLink parses Batchify timestamp and Library PDF page deep-links cleanly', () => {
  const videoLink = parseRevisionDeepLink(
    '/batches/batch-linear-algebra?v=vid-la-1&t=125',
  );
  assert.equal(videoLink.kind, 'batch');
  if (videoLink.kind === 'batch') {
    assert.equal(videoLink.batchId, 'batch-linear-algebra');
    assert.equal(videoLink.videoId, 'vid-la-1');
    assert.equal(videoLink.timeSec, 125);
    assert.equal(videoLink.ctaLabel, 'Jump to 2:05');
  }

  const pdfLink = parseRevisionDeepLink(
    '/library?materialId=mat-linear-algebra-notes&page=3',
  );
  assert.equal(pdfLink.kind, 'library');
  if (pdfLink.kind === 'library') {
    assert.equal(pdfLink.materialId, 'mat-linear-algebra-notes');
    assert.equal(pdfLink.page, 3);
    assert.equal(pdfLink.ctaLabel, 'Open Page 3');
  }
});

test('computeNextReview advances spaced-repetition mastery and resolves at level 5', () => {
  const now = new Date('2026-11-22T12:00:00.000Z');
  const again = computeNextReview(2, 'again', now);
  assert.equal(again.masteryLevel, 1);
  assert.equal(again.isResolved, false);

  const good1 = computeNextReview(0, 'good', now);
  assert.equal(good1.masteryLevel, 1);
  assert.equal(good1.isResolved, false);

  const goodMax = computeNextReview(4, 'good', now);
  assert.equal(goodMax.masteryLevel, 5);
  assert.equal(goodMax.isResolved, true);

  const mastered = computeNextReview(1, 'mastered', now);
  assert.equal(mastered.masteryLevel, 5);
  assert.equal(mastered.isResolved, true);
});

test('filterRevisionItems filters by activeWorkspaceId, source, priority, and status', () => {
  const now = '2026-11-22T12:00:00.000Z';
  const items: RevisionQueueItem[] = [
    {
      id: 'r1',
      user_id: 'u1',
      workspace_ids: ['ws-exam'],
      source_type: 'video_note',
      title: 'Eigenvector span proof',
      excerpt: 'det(A - lambda I) = 0',
      deep_link: '/batches/batch-linear-algebra?v=vid-la-4&t=210',
      priority: 'critical',
      next_review_at: now,
      mastery_level: 1,
      is_resolved: false,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'r2',
      user_id: 'u1',
      workspace_ids: ['ws-exam', 'ws-cie'],
      source_type: 'pdf_highlight',
      title: 'Rank-Nullity theorem',
      excerpt: 'Page 3 highlight',
      deep_link: '/library?materialId=mat-linear-algebra-notes&page=3',
      priority: 'high',
      next_review_at: now,
      mastery_level: 2,
      is_resolved: false,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'r3',
      user_id: 'u1',
      workspace_ids: ['ws-upgrade-yourself'],
      source_type: 'pdf_highlight',
      title: 'Dijkstra heap complexity',
      excerpt: 'O((V+E) log V)',
      deep_link: '/library?materialId=mat-dsa-cheatsheet&page=2',
      priority: 'medium',
      next_review_at: now,
      mastery_level: 5,
      is_resolved: true,
      created_at: now,
      updated_at: now,
    },
  ];

  const examActive = filterRevisionItems(items, {
    activeWorkspaceId: 'ws-exam',
    sourceFilter: 'all',
    statusFilter: 'active',
    priorityFilter: 'all',
  });
  assert.deepEqual(
    examActive.map((i) => i.id),
    ['r1', 'r2'],
  );

  const ciePdfOnly = filterRevisionItems(items, {
    activeWorkspaceId: 'ws-cie',
    sourceFilter: 'pdf_highlight',
    statusFilter: 'active',
    priorityFilter: 'all',
  });
  assert.deepEqual(
    ciePdfOnly.map((i) => i.id),
    ['r2'],
  );
});

test('Continue Learning selectors pick active workspace lecture and offline-pinned PDF', () => {
  const now = '2026-11-22T12:00:00.000Z';
  const batch: Batch = {
    id: 'batch-linear-algebra',
    user_id: 'u1',
    workspace_ids: ['ws-exam'],
    playlist_id: null,
    title: 'Linear Algebra',
    channel_title: '3Blue1Brown',
    thumbnail_url: null,
    linked_folder_id: null,
    created_at: now,
    updated_at: now,
  };
  const video: BatchVideo = {
    id: 'vid-la-1',
    user_id: 'u1',
    batch_id: batch.id,
    source_type: 'youtube',
    youtube_id: 'fNk_zzaMoSs',
    storage_path: null,
    title: 'Vectors',
    position: 0,
    duration_sec: 600,
    last_watched_sec: 120,
    is_completed: false,
    linked_material_id: null,
    created_at: now,
    updated_at: now,
  };

  const lecture = pickRecentContinueLecture(
    { [batch.id]: batch },
    [batch.id],
    { [batch.id]: [video] },
    { [video.id]: [] },
    'ws-exam',
  );
  assert.ok(lecture);
  assert.equal(lecture.progressPercent, 20);
  assert.equal(
    lecture.deepLink,
    '/batches/batch-linear-algebra?v=vid-la-1&t=120',
  );

  const pdf: Material = {
    id: 'mat-linear-algebra-notes',
    user_id: 'u1',
    folder_id: null,
    workspace_ids: ['ws-exam'],
    title: 'Linear Algebra Notes',
    file_type: 'pdf',
    content_md: null,
    storage_path: null,
    file_size_bytes: 1024,
    is_offline_pinned: true,
    linked_batch_id: null,
    created_at: now,
    updated_at: now,
  };
  const ann: PdfAnnotation = {
    id: 'a1',
    user_id: 'u1',
    material_id: pdf.id,
    page_number: 3,
    strokes_json: [{ id: 's1' }],
    highlights_json: [{ id: 'h1' }],
    comments_json: [],
    created_at: now,
    updated_at: now,
  };

  const pdfSummary = pickRecentOfflinePdf(
    { [pdf.id]: pdf },
    [pdf.id],
    { 'mat-linear-algebra-notes:3': ann },
    'ws-exam',
  );
  assert.ok(pdfSummary);
  assert.equal(pdfSummary.currentPage, 3);
  assert.equal(pdfSummary.totalPages, 5);
  assert.equal(pdfSummary.highlightCount, 2);
  assert.equal(
    pdfSummary.deepLink,
    '/library?materialId=mat-linear-algebra-notes&page=3',
  );

  const quote = getCinematicQuote('ramayana', 0);
  assert.ok(quote.text.length > 10);
});
