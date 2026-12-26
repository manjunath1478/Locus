import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatSmartClock,
  formatSmartDuration,
  formatSmartDurationFromSeconds,
} from './durationFormat.ts';

test('formatSmartDuration displays minutes only when under 1 hour', () => {
  assert.equal(formatSmartDuration(0), '0m');
  assert.equal(formatSmartDuration(1), '1m');
  assert.equal(formatSmartDuration(25), '25m');
  assert.equal(formatSmartDuration(45), '45m');
  assert.equal(formatSmartDuration(59), '59m');
});

test('formatSmartDuration displays hours only when minutes remainder is 0', () => {
  assert.equal(formatSmartDuration(60), '1h');
  assert.equal(formatSmartDuration(120), '2h');
  assert.equal(formatSmartDuration(180), '3h');
  assert.equal(formatSmartDuration(240), '4h');
});

test('formatSmartDuration displays hours and minutes when both are non-zero', () => {
  assert.equal(formatSmartDuration(61), '1h 1m');
  assert.equal(formatSmartDuration(75), '1h 15m');
  assert.equal(formatSmartDuration(90), '1h 30m');
  assert.equal(formatSmartDuration(185), '3h 5m');
  assert.equal(formatSmartDuration(348), '5h 48m');
});

test('formatSmartDuration handles verbose mode and invalid/negative numbers', () => {
  assert.equal(formatSmartDuration(45, { verbose: true }), '45 min');
  assert.equal(formatSmartDuration(120, { verbose: true }), '2 hr');
  assert.equal(formatSmartDuration(90, { verbose: true }), '1 hr 30 min');
  assert.equal(formatSmartDuration(-15), '0m');
  assert.equal(formatSmartDuration(Number.NaN), '0m');
});

test('formatSmartClock switches dynamically between MM:SS and H:MM:SS', () => {
  assert.equal(formatSmartClock(0), '00:00');
  assert.equal(formatSmartClock(59), '00:59');
  assert.equal(formatSmartClock(1500), '25:00');
  assert.equal(formatSmartClock(3599), '59:59');
  assert.equal(formatSmartClock(3600), '1:00:00');
  assert.equal(formatSmartClock(5400), '1:30:00');
  assert.equal(formatSmartClock(7384), '2:03:04');
  assert.equal(formatSmartClock(-10), '00:00');
});

test('formatSmartDurationFromSeconds rounds cleanly to dynamic hours/minutes', () => {
  assert.equal(formatSmartDurationFromSeconds(1500), '25m');
  assert.equal(formatSmartDurationFromSeconds(3600), '1h');
  assert.equal(formatSmartDurationFromSeconds(5400), '1h 30m');
});
