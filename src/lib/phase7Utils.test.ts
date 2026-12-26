import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  buildExternalAiPrompt,
  buildWeeklyGoalSeries,
  buildWorkspaceAiContext,
  buildWorkspaceBreakdown,
  computeAnalyticsKpis,
  computeStorageQuota,
  formatBytesCompact,
} from './phase7Utils';
import type {
  BatchVideo,
  FocusSession,
  Material,
  PdfAnnotation,
  RevisionQueueItem,
  VideoNote,
  Workspace,
} from '@/types/database';

const NOW = new Date('2026-11-23T12:00:00Z');

const SAMPLE_WORKSPACES: Record<string, Workspace> = {
  'ws-upgrade-yourself': {
    id: 'ws-upgrade-yourself',
    user_id: 'u1',
    name: 'Upgrade Yourself',
    slug: 'upgrade-yourself',
    icon: 'upgrade-yourself',
    badge_color: '#00F0FF',
    theme_override: null,
    sort_order: 0,
    is_archived: false,
    created_at: NOW.toISOString(),
    updated_at: NOW.toISOString(),
  },
  'ws-exam': {
    id: 'ws-exam',
    user_id: 'u1',
    name: 'Exam',
    slug: 'exam',
    icon: 'exam',
    badge_color: '#F59E0B',
    theme_override: null,
    sort_order: 1,
    is_archived: false,
    created_at: NOW.toISOString(),
    updated_at: NOW.toISOString(),
  },
};

const SAMPLE_SESSIONS: FocusSession[] = [
  {
    id: 'fs-1',
    user_id: 'u1',
    workspace_id: 'ws-exam',
    mode: 'deep',
    duration_mins: 50,
    batch_id: null,
    completed_at: '2026-11-23T09:00:00Z',
    created_at: '2026-11-23T09:00:00Z',
    updated_at: '2026-11-23T09:00:00Z',
  },
  {
    id: 'fs-2',
    user_id: 'u1',
    workspace_id: 'ws-exam',
    mode: 'pomodoro',
    duration_mins: 40,
    batch_id: null,
    completed_at: '2026-11-22T15:00:00Z',
    created_at: '2026-11-22T15:00:00Z',
    updated_at: '2026-11-22T15:00:00Z',
  },
  {
    id: 'fs-3',
    user_id: 'u1',
    workspace_id: 'ws-upgrade-yourself',
    mode: 'pomodoro',
    duration_mins: 30,
    batch_id: null,
    completed_at: '2026-11-22T18:00:00Z',
    created_at: '2026-11-22T18:00:00Z',
    updated_at: '2026-11-22T18:00:00Z',
  },
];

test('computeAnalyticsKpis calculates total hours, streak, 90%+ mastered lectures, and queue clearance', () => {
  const videosByBatch: Record<string, BatchVideo[]> = {
    b1: [
      {
        id: 'v1',
        user_id: 'u1',
        batch_id: 'b1',
        source_type: 'youtube',
        youtube_id: 'abc12345678',
        storage_path: null,
        title: 'Vectors',
        position: 0,
        duration_sec: 1000,
        last_watched_sec: 920, // 92% mastered
        is_completed: false,
        linked_material_id: null,
        created_at: NOW.toISOString(),
        updated_at: NOW.toISOString(),
      },
      {
        id: 'v2',
        user_id: 'u1',
        batch_id: 'b1',
        source_type: 'youtube',
        youtube_id: 'def12345678',
        storage_path: null,
        title: 'Matrices',
        position: 1,
        duration_sec: 1000,
        last_watched_sec: 200,
        is_completed: false,
        linked_material_id: null,
        created_at: NOW.toISOString(),
        updated_at: NOW.toISOString(),
      },
    ],
  };

  const revisionQueue: RevisionQueueItem[] = [
    {
      id: 'r1',
      user_id: 'u1',
      workspace_ids: ['ws-exam'],
      source_type: 'video_note',
      title: 'Basis',
      excerpt: null,
      deep_link: '/batches/b1?v=v1&t=120',
      priority: 'high',
      next_review_at: null,
      mastery_level: 5,
      is_resolved: true,
      created_at: NOW.toISOString(),
      updated_at: NOW.toISOString(),
    },
    {
      id: 'r2',
      user_id: 'u1',
      workspace_ids: ['ws-exam'],
      source_type: 'pdf_highlight',
      title: 'Eigenvalues',
      excerpt: null,
      deep_link: '/library?materialId=m1&page=3',
      priority: 'critical',
      next_review_at: null,
      mastery_level: 1,
      is_resolved: false,
      created_at: NOW.toISOString(),
      updated_at: NOW.toISOString(),
    },
  ];

  const kpis = computeAnalyticsKpis(SAMPLE_SESSIONS, videosByBatch, revisionQueue, NOW);
  assert.equal(kpis.totalFocusMinutes, 120);
  assert.equal(kpis.totalFocusHours, 2);
  assert.equal(kpis.currentStreakDays, 2);
  assert.equal(kpis.lecturesMastered, 1);
  assert.equal(kpis.totalLectures, 2);
  assert.equal(kpis.examQueueClearancePct, 50);
});

test('buildWorkspaceBreakdown and buildWeeklyGoalSeries compute workspace shares and 7-day goal points', () => {
  const breakdown = buildWorkspaceBreakdown(SAMPLE_SESSIONS, SAMPLE_WORKSPACES, [
    'ws-upgrade-yourself',
    'ws-exam',
  ]);
  assert.equal(breakdown.length, 2);
  assert.equal(breakdown[0]?.minutes, 30);
  assert.equal(breakdown[0]?.sharePct, 25);
  assert.equal(breakdown[1]?.minutes, 90);
  assert.equal(breakdown[1]?.hours, 1.5);
  assert.equal(breakdown[1]?.sharePct, 75);

  const weekly = buildWeeklyGoalSeries(SAMPLE_SESSIONS, 60, NOW);
  assert.equal(weekly.length, 7);
  assert.equal(weekly[6]?.minutes, 50);
  assert.equal(weekly[6]?.metGoal, false);
  assert.equal(weekly[5]?.minutes, 70);
  assert.equal(weekly[5]?.metGoal, true);
});

test('buildWorkspaceAiContext and buildExternalAiPrompt assemble scoped notes, highlights, and revision items', () => {
  const notesByVideo: Record<string, VideoNote[]> = {
    v1: [
      {
        id: 'n1',
        user_id: 'u1',
        batch_id: 'b1',
        video_id: 'v1',
        workspace_ids: ['ws-exam'],
        timestamp_sec: 125,
        content_md: 'Determinant scales signed area.',
        is_revision_flagged: true,
        created_at: NOW.toISOString(),
        updated_at: NOW.toISOString(),
      },
    ],
  };

  const materialsById: Record<string, Material> = {
    m1: {
      id: 'm1',
      user_id: 'u1',
      folder_id: null,
      workspace_ids: ['ws-exam'],
      title: 'Linear Algebra Deck.pdf',
      file_type: 'pdf',
      content_md: null,
      storage_path: null,
      file_size_bytes: 120000,
      is_offline_pinned: true,
      linked_batch_id: null,
      created_at: NOW.toISOString(),
      updated_at: NOW.toISOString(),
    },
  };

  const annotationsByKey: Record<string, PdfAnnotation> = {
    'm1:3': {
      id: 'a1',
      user_id: 'u1',
      material_id: 'm1',
      page_number: 3,
      strokes_json: [],
      highlights_json: [{ text: 'rank(A) + nullity(A) = n' }],
      comments_json: [],
      created_at: NOW.toISOString(),
      updated_at: NOW.toISOString(),
    },
  };

  const revisionQueue: RevisionQueueItem[] = [
    {
      id: 'r1',
      user_id: 'u1',
      workspace_ids: ['ws-exam'],
      source_type: 'pdf_highlight',
      title: 'Rank-Nullity Theorem',
      excerpt: 'Check det(A) != 0 before inverting.',
      deep_link: '/library?materialId=m1&page=3',
      priority: 'critical',
      next_review_at: null,
      mastery_level: 2,
      is_resolved: false,
      created_at: NOW.toISOString(),
      updated_at: NOW.toISOString(),
    },
  ];

  const ctx = buildWorkspaceAiContext({
    workspaceName: 'Exam',
    activeWorkspaceId: 'ws-exam',
    chips: { lectureNotes: true, pdfHighlights: true, revisionQueue: true },
    notesByVideo,
    annotationsByKey,
    materialsById,
    revisionQueue,
  });

  assert.equal(ctx.counts.lectureNotes, 1);
  assert.equal(ctx.counts.pdfHighlights, 1);
  assert.equal(ctx.counts.revisionItems, 1);
  assert.match(ctx.summaryText, /\[2:05\] Determinant scales signed area\./);
  assert.match(ctx.summaryText, /Linear Algebra Deck\.pdf \(p\. 3\): rank\(A\) \+ nullity\(A\) = n/);
  assert.match(ctx.summaryText, /\[CRITICAL\] Rank-Nullity Theorem/);

  const prompt = buildExternalAiPrompt({
    platform: 'claude',
    workspaceName: 'Exam',
    userPrompt: 'Quiz me on determinants',
    contextSummary: ctx.summaryText,
  });
  assert.match(prompt, /Workspace: Exam/);
  assert.match(prompt, /Quiz me on determinants/);
  assert.match(prompt, /Rank-Nullity Theorem/);
});

test('storage quota formatting and managed AI gateway contract checks', () => {
  assert.equal(formatBytesCompact(512), '512 B');
  assert.equal(formatBytesCompact(1536), '1.5 KB');
  assert.equal(formatBytesCompact(5 * 1024 * 1024), '5.0 MB');

  const quota = computeStorageQuota(128 * 1024 * 1024);
  assert.equal(quota.usedMb, 128);
  assert.equal(quota.limitMb, 1024);
  assert.equal(quota.percent, 12.5);

  const edgeSrc =
    fs.readFileSync(path.resolve(process.cwd(), 'supabase/functions/ai-gateway/index.ts'), 'utf8') +
    fs.readFileSync(path.resolve(process.cwd(), 'supabase/functions/_shared/cors.ts'), 'utf8');
  assert.match(edgeSrc, /auth\.getUser/);
  assert.match(edgeSrc, /body\.stream === true/);
  assert.match(edgeSrc, /text\/event-stream/);
  assert.match(edgeSrc, /image_url/);
  assert.match(edgeSrc, /Access-Control-Allow-Origin/);
});
