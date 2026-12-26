import assert from 'node:assert/strict';
import test from 'node:test';
import { computeTargetDatePacing, paceLabel, parseLocalIsoDate } from './batchifyEngine';
test('local dates and inclusive target pace across DST and UTC offsets', () => {
  const previous = process.env.TZ;
  try {
    for (const zone of ['Asia/Kolkata', 'America/New_York', 'Pacific/Honolulu', 'UTC']) {
      process.env.TZ = zone;
      for (const raw of ['2027-01-06', '06-01-2027']) {
        const pace = computeTargetDatePacing(315, 6868 * 60, raw, new Date(2026, 11, 24, 22));
        assert.equal(pace.daysRemaining, 14);
        assert.equal(pace.lecturesPerDay, 22.5);
        assert.equal(pace.minsPerDay, 491);
        assert.equal(paceLabel(pace), '22.5 lectures/day · 8h 11m/day · 14 days left');
      }
      assert.equal(
        computeTargetDatePacing(3, 180, '2026-11-02', new Date(2026, 9, 31)).daysRemaining,
        3,
      );
      assert.equal(parseLocalIsoDate('2026-02-31'), null);
    }
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});
