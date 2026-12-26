import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSessionOutcome,
  formatSessionBreakdownLabel,
} from './timerSession';

test('discards focus session ended under 60 seconds without logging full planned duration', () => {
  const outcome = computeSessionOutcome({
    mode: 'pomodoro', // 25m = 1500s
    timeLeftSec: 1475, // only 25s elapsed
    isNaturalCompletion: false,
  });

  assert.equal(outcome.shouldLog, false);
  assert.equal(outcome.actualElapsedSec, 25);
  assert.equal(outcome.durationMins, 0);
  assert.equal(outcome.completedFully, false);
  assert.equal(outcome.summaryLabel, 'Session under 1 min — not logged');
});

test('logs exact elapsed minutes and marks ended early when terminated between 1m and planned duration', () => {
  const outcome = computeSessionOutcome({
    mode: 'pomodoro', // 25m = 1500s
    timeLeftSec: 1500 - 4 * 60, // 4m elapsed
    isNaturalCompletion: false,
  });

  assert.equal(outcome.shouldLog, true);
  assert.equal(outcome.actualElapsedSec, 240);
  assert.equal(outcome.durationMins, 4);
  assert.equal(outcome.plannedMins, 25);
  assert.equal(outcome.completedFully, false);
  assert.equal(outcome.summaryLabel, '4m of 25m focused — Ended early');
});

test('logs full session and completedFully true on natural countdown completion', () => {
  const outcome = computeSessionOutcome({
    mode: 'deep-work', // 50m
    timeLeftSec: 0,
    isNaturalCompletion: true,
  });

  assert.equal(outcome.shouldLog, true);
  assert.equal(outcome.durationMins, 50);
  assert.equal(outcome.completedFully, true);
  assert.equal(outcome.summaryLabel, '50m focused');
});

test('handles stopwatch mode using elapsed seconds directly', () => {
  const shortRun = computeSessionOutcome({
    mode: 'stopwatch',
    timeLeftSec: 45,
    isNaturalCompletion: false,
  });
  assert.equal(shortRun.shouldLog, false);

  const longRun = computeSessionOutcome({
    mode: 'stopwatch',
    timeLeftSec: 60 * 18,
    isNaturalCompletion: false,
  });
  assert.equal(longRun.shouldLog, true);
  assert.equal(longRun.durationMins, 18);
  assert.equal(longRun.completedFully, true);
});

test('formats ended-early breakdown label for debrief and analytics', () => {
  assert.equal(
    formatSessionBreakdownLabel({
      mode: 'pomodoro',
      duration_mins: 4,
      actual_seconds: 242,
      completed_fully: false,
    }),
    '4m of 25m focused — Ended early',
  );
  assert.equal(
    formatSessionBreakdownLabel({
      mode: 'pomodoro',
      duration_mins: 25,
      actual_seconds: 1500,
      completed_fully: true,
    }),
    '25m focused',
  );
  assert.equal(
    formatSessionBreakdownLabel({
      mode: 'custom',
      duration_mins: 12,
      actual_seconds: 720,
      completed_fully: false,
      planned_mins: 45,
    }),
    '12m of 45m focused — Ended early',
  );
  assert.equal(
    formatSessionBreakdownLabel({
      mode: 'custom',
      duration_mins: 12,
      actual_seconds: 720,
      completed_fully: false,
    }),
    '12m focused — Ended early',
  );
});

test('custom mode respects overrideDurationSec for <60s discard, early stop, and natural completion', () => {
  const tooShort = computeSessionOutcome({
    mode: 'custom',
    overrideDurationSec: 45 * 60,
    timeLeftSec: 45 * 60 - 40,
    isNaturalCompletion: false,
  });
  assert.equal(tooShort.shouldLog, false);
  assert.equal(tooShort.plannedMins, 45);
  assert.equal(tooShort.summaryLabel, 'Session under 1 min — not logged');

  const earlyStop = computeSessionOutcome({
    mode: 'custom',
    overrideDurationSec: 45 * 60,
    timeLeftSec: 33 * 60,
    isNaturalCompletion: false,
  });
  assert.equal(earlyStop.shouldLog, true);
  assert.equal(earlyStop.durationMins, 12);
  assert.equal(earlyStop.plannedMins, 45);
  assert.equal(earlyStop.completedFully, false);
  assert.equal(earlyStop.summaryLabel, '12m of 45m focused — Ended early');

  const natural = computeSessionOutcome({
    mode: 'custom',
    overrideDurationSec: 45 * 60,
    timeLeftSec: 0,
    isNaturalCompletion: true,
  });
  assert.equal(natural.shouldLog, true);
  assert.equal(natural.durationMins, 45);
  assert.equal(natural.completedFully, true);
  assert.equal(natural.summaryLabel, '45m focused');
});
