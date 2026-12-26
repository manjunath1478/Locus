import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canApplyStreakFreeze,
  computeHabitStreaks,
  getCurrentWeekMonToSun,
  getLastNDates,
  shiftIsoDate,
} from './habitUtils';

test('getLastNDates returns chronological YYYY-MM-DD window ending on todayIso', () => {
  const dates = getLastNDates(7, '2026-11-28');
  assert.equal(dates.length, 7);
  assert.equal(dates[0], '2026-11-22');
  assert.equal(dates[6], '2026-11-28');
});

test('getCurrentWeekMonToSun returns Monday to Sunday for the week containing todayIso', () => {
  // 2026-11-28 is a Saturday
  const week = getCurrentWeekMonToSun('2026-11-28');
  assert.equal(week.length, 7);
  assert.equal(week[0], '2026-11-23'); // Monday
  assert.equal(week[6], '2026-11-29'); // Sunday
});

test('computes active streak including today and best historical streak', () => {
  const today = '2026-11-28';
  const logs = [
    '2026-11-01',
    '2026-11-02',
    '2026-11-03',
    '2026-11-04',
    '2026-11-05', // 5-day best streak
    '2026-11-26',
    '2026-11-27',
    '2026-11-28', // 3-day current streak
  ];

  const stats = computeHabitStreaks(logs, today);
  assert.equal(stats.completedToday, true);
  assert.equal(stats.currentStreak, 3);
  assert.equal(stats.bestStreak, 5);
  assert.equal(stats.last7Completed, 3);
});

test('preserves active streak through yesterday when today is not yet ticked', () => {
  const today = '2026-11-28';
  const logs = [shiftIsoDate(today, -2), shiftIsoDate(today, -1)];
  const stats = computeHabitStreaks(logs, today);
  assert.equal(stats.completedToday, false);
  assert.equal(stats.currentStreak, 2);
  assert.equal(stats.bestStreak, 2);
});

test('1-Day Streak Freeze shield bridges a missed day without inflating completion count', () => {
  const today = '2026-11-28';
  // Completed Nov 25, Nov 26, missed Nov 27 (frozen), completed Nov 28
  const logs = ['2026-11-25', '2026-11-26', '2026-11-28'];
  const freezes = ['2026-11-27'];
  const stats = computeHabitStreaks(logs, today, freezes);
  assert.equal(stats.currentStreak, 3);
  assert.equal(stats.bestStreak, 3);
  assert.equal(stats.freezeAvailableThisWeek, false);
});

test('canApplyStreakFreeze strictly limits habit streak freezes to 1 per 7 days', () => {
  assert.equal(canApplyStreakFreeze([], '2026-11-28').allowed, true);
  // Already used 2 days ago -> blocked
  const blocked = canApplyStreakFreeze(['2026-11-26'], '2026-11-28');
  assert.equal(blocked.allowed, false);
  assert.match(blocked.reason ?? '', /7 days/i);
  // Used 7+ days ago -> allowed again
  assert.equal(canApplyStreakFreeze(['2026-11-21'], '2026-11-28').allowed, true);
  // Toggling OFF an existing freeze date is always allowed
  assert.equal(canApplyStreakFreeze(['2026-11-28'], '2026-11-28').allowed, true);
});
