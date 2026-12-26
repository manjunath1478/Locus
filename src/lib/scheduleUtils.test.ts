import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildMonSunWeekStrip,
  computeScheduleDurationMins,
  doesScheduleBlockOccurOnDate,
  findAvailableStudyWindow,
  formatRecurrenceSummary,
  formatScheduleDuration,
  isBlockReadyToStart,
  resolveBlockStatusForDate,
  sumScheduledFocusMinutes,
  type ScheduleBlock,
} from './scheduleUtils';

const sampleRecurring: ScheduleBlock = {
  id: 'sched-1',
  title: 'Organic Mechanisms Drill',
  workspaceId: 'ws-exam',
  subjectTag: 'Chemistry',
  recurrence: 'recurring',
  date: '2026-11-23',
  daysOfWeek: [1, 3, 5], // Mon, Wed, Fri
  startTime: '07:30',
  endTime: '09:00',
  linkedCountdownId: null,
  alarmChime: true,
  autoEnterStudyMode: true,
  createdAt: '2026-11-20T00:00:00Z',
};

const sampleOneTime: ScheduleBlock = {
  id: 'sched-2',
  title: 'Mock Paper Review',
  workspaceId: 'ws-exam',
  subjectTag: 'Physics',
  recurrence: 'one-time',
  date: '2026-11-25',
  daysOfWeek: [],
  startTime: '14:00',
  endTime: '15:30',
  linkedCountdownId: 'cd-1',
  alarmChime: true,
  autoEnterStudyMode: false,
  createdAt: '2026-11-20T00:00:00Z',
};

test('computeScheduleDurationMins and formatScheduleDuration handle standard blocks', () => {
  assert.equal(computeScheduleDurationMins('07:30', '09:00'), 90);
  assert.equal(computeScheduleDurationMins('14:00', '14:45'), 45);
  assert.equal(formatScheduleDuration(90), '1h 30m');
  assert.equal(formatScheduleDuration(60), '1h');
  assert.equal(formatScheduleDuration(45), '45m');
});

test('buildMonSunWeekStrip returns 7 Mon..Sun days with today flag', () => {
  // 2026-11-25 is a Wednesday
  const strip = buildMonSunWeekStrip('2026-11-25', '2026-11-25');
  assert.equal(strip.length, 7);
  assert.equal(strip[0]?.shortLabel, 'Mon');
  assert.equal(strip[0]?.isoDate, '2026-11-23');
  assert.equal(strip[2]?.isoDate, '2026-11-25');
  assert.equal(strip[2]?.isToday, true);
  assert.equal(strip[6]?.shortLabel, 'Sun');
  assert.equal(strip[6]?.isoDate, '2026-11-29');
});

test('doesScheduleBlockOccurOnDate and sumScheduledFocusMinutes match one-time and recurring blocks', () => {
  // 2026-11-25 is Wednesday (day 3)
  assert.equal(doesScheduleBlockOccurOnDate(sampleRecurring, '2026-11-25'), true);
  assert.equal(doesScheduleBlockOccurOnDate(sampleRecurring, '2026-11-24'), false); // Tue
  assert.equal(doesScheduleBlockOccurOnDate(sampleOneTime, '2026-11-25'), true);
  assert.equal(doesScheduleBlockOccurOnDate(sampleOneTime, '2026-11-26'), false);

  assert.equal(
    sumScheduledFocusMinutes([sampleRecurring, sampleOneTime], '2026-11-25'),
    180,
  );
  assert.equal(formatRecurrenceSummary(sampleRecurring), 'Mon · Wed · Fri');
  assert.equal(formatRecurrenceSummary(sampleOneTime), 'One-Time');
});

test('resolveBlockStatusForDate and isBlockReadyToStart trigger alarm only within start window', () => {
  const beforeStart = new Date(2026, 10, 25, 7, 15);
  const atStart = new Date(2026, 10, 25, 7, 32);
  const afterEnd = new Date(2026, 10, 25, 10, 0);

  assert.equal(isBlockReadyToStart(sampleRecurring, beforeStart, undefined), false);
  assert.equal(isBlockReadyToStart(sampleRecurring, atStart, undefined), true);
  assert.equal(isBlockReadyToStart(sampleRecurring, atStart, 'live'), false);
  assert.equal(isBlockReadyToStart(sampleRecurring, atStart, 'paused'), false);
  assert.equal(resolveBlockStatusForDate(sampleRecurring, '2026-11-25', undefined, afterEnd), 'ended');
  assert.equal(resolveBlockStatusForDate(sampleRecurring, '2026-11-25', 'live', afterEnd), 'live');
});

test('B-17: findAvailableStudyWindow avoids overlapping user blocks and ignores same-batch generated blocks', () => {
  const occupiedEvening: ScheduleBlock = {
    ...sampleOneTime,
    id: 'user-evening',
    date: '2026-12-05',
    startTime: '18:00',
    endTime: '19:00',
  };
  const sameBatchBlock: ScheduleBlock = {
    ...sampleOneTime,
    id: 'batch-gen-1',
    date: '2026-12-05',
    startTime: '19:00',
    endTime: '19:45',
    sourceType: 'batchify',
    sourceBatchId: 'b-1',
    sourceKey: 'batchify:b-1:2026-12-05',
  };

  // Should skip 18:00–19:00 (user block) and land on 19:00–19:45 (ignoring same batch's own prior block)
  const slot = findAvailableStudyWindow(
    [occupiedEvening, sameBatchBlock],
    '2026-12-05',
    45,
    18 * 60,
    'b-1',
  );
  assert.equal(slot.startTime, '19:00');
  assert.equal(slot.endTime, '19:45');
});

