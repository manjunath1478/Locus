import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAnalyticsCsv,
  computeExamReadinessPace,
  computeHabitFocusCorrelation,
  computePeakProductivityMatrix,
  computeTimeframeAnalytics,
} from './analyticsUtils';
import type { FocusSession } from '@/types/database';

function makeSession(
  id: string,
  isoTimestamp: string,
  durationMins: number,
  workspaceId = 'ws-exam',
): FocusSession {
  return {
    id,
    user_id: 'u1',
    workspace_id: workspaceId,
    batch_id: null,
    mode: 'pomodoro',
    duration_mins: durationMins,
    completed_at: isoTimestamp,
    created_at: isoTimestamp,
    updated_at: isoTimestamp,
  };
}

test('computeTimeframeAnalytics calculates 7D vs previous 7D deltas accurately', () => {
  const now = new Date('2026-12-05T15:00:00');
  const sessions: FocusSession[] = [
    // Current 7d: 90m total
    makeSession('s1', '2026-12-05T10:00:00', 50),
    makeSession('s2', '2026-12-04T11:00:00', 40),
    // Previous 7d: 45m total -> +100% increase
    makeSession('s3', '2026-11-26T09:00:00', 45),
  ];

  const summary = computeTimeframeAnalytics({
    timeframe: '7d',
    focusSessions: sessions,
    tasks: [],
    habitLogsById: {},
    habitCount: 0,
    dailyGoalMins: 60,
    now,
  });

  assert.equal(summary.focusMinutes.value, 90);
  assert.equal(summary.focusMinutes.previousValue, 45);
  assert.equal(summary.focusMinutes.deltaPct, 100);
  assert.equal(summary.focusMinutes.direction, 'up');
  assert.equal(summary.periodSeries.length, 7);
});

test('computePeakProductivityMatrix identifies peak time-of-day bucket and hour', () => {
  const sessions: FocusSession[] = [
    makeSession('s1', '2026-12-05T08:15:00', 60), // morning
    makeSession('s2', '2026-12-05T08:45:00', 30), // morning
    makeSession('s3', '2026-12-05T20:00:00', 25), // evening
  ];
  const matrix = computePeakProductivityMatrix(sessions);
  assert.equal(matrix.peakBucket?.id, 'morning');
  assert.equal(matrix.peakHour, 8);
  assert.equal(matrix.hourlyMinutes[8], 90);
});

test('computeHabitFocusCorrelation compares >=70% habit days against <70% habit days', () => {
  const now = new Date('2026-12-05T15:00:00');
  const sessions: FocusSession[] = [
    makeSession('s1', '2026-12-05T10:00:00', 90), // 2/2 habits = 100%
    makeSession('s2', '2026-12-04T10:00:00', 30), // 1/2 habits = 50%
  ];
  const corr = computeHabitFocusCorrelation({
    focusSessions: sessions,
    habitLogsById: {
      h1: ['2026-12-05', '2026-12-04'],
      h2: ['2026-12-05'],
    },
    activeHabitIds: ['h1', 'h2'],
    windowDays: 7,
    now,
  });

  assert.equal(corr.hasEnoughData, true);
  assert.equal(corr.avgFocusHighHabitMins, 90);
  assert.equal(corr.avgFocusLowHabitMins, 30);
  assert.equal(corr.liftMins, 60);
});

test('computeExamReadinessPace computes remaining lectures per day needed', () => {
  const now = new Date('2026-12-05T12:00:00Z');
  const pace = computeExamReadinessPace({
    batches: {},
    videosByBatch: {
      b1: [
        { id: 'v1', is_completed: true } as never,
        { id: 'v2', is_completed: false } as never,
        { id: 'v3', is_completed: false } as never,
        { id: 'v4', is_completed: false } as never,
        { id: 'v5', is_completed: false } as never,
      ],
    },
    countdowns: [{ title: 'Finals', targetDate: '2026-12-07T12:00:00Z' }],
    now,
  });

  assert.equal(pace.totalLectures, 5);
  assert.equal(pace.remainingLectures, 4);
  assert.equal(pace.daysUntilExam, 2);
  assert.equal(pace.lecturesPerDayNeeded, 2);
});

test('buildAnalyticsCsv serializes header and session rows safely', () => {
  const csv = buildAnalyticsCsv(
    [makeSession('s1', '2026-12-05T10:00:00', 45, 'ws-exam')],
    { 'ws-exam': { id: 'ws-exam', name: 'Exam Prep' } as never },
  );
  assert.match(csv, /^date,time,workspace,mode,duration_mins,completed_fully/);
  assert.match(csv, /"Exam Prep",pomodoro,45,true/);
});
