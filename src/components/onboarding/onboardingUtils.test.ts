import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeTourTooltipPosition,
  getOnboardingStorageKey,
  ONBOARDING_WORKSPACE_PRESETS,
  PRODUCT_TOUR_STOPS,
} from './onboardingUtils';

describe('onboardingUtils', () => {
  it('builds a stable user-scoped onboarding storage key', () => {
    assert.equal(
      getOnboardingStorageKey('user-42'),
      'locus_onboarding_completed_v1_user-42',
    );
    assert.equal(
      getOnboardingStorageKey(null),
      'locus_onboarding_completed_v1_local-guest',
    );
  });

  it('defines 5 workspace presets and 4 interactive tour stops', () => {
    assert.equal(ONBOARDING_WORKSPACE_PRESETS.length, 5);
    assert.equal(PRODUCT_TOUR_STOPS.length, 4);
    assert.deepEqual(
      PRODUCT_TOUR_STOPS.map((stop) => stop.id),
      ['workspace', 'settings', 'navigation', 'command-palette'],
    );
  });

  it('positions tooltips below top-bar targets and clamps inside viewport edges', () => {
    const pos = computeTourTooltipPosition(
      { top: 10, left: 1320, width: 88, height: 34 },
      { width: 1440, height: 900 },
      { width: 320, height: 180 },
      'bottom',
    );
    assert.equal(pos.placement, 'bottom');
    assert.equal(pos.top, 60);
    assert.ok(pos.left + 320 <= 1440 - 16);
  });

  it('places tooltips above floating bottom-dock targets and beside tall edge targets', () => {
    const dockPos = computeTourTooltipPosition(
      { top: 824, left: 480, width: 480, height: 56 },
      { width: 1440, height: 900 },
      { width: 320, height: 180 },
      'top',
    );
    assert.equal(dockPos.placement, 'top');
    assert.ok(dockPos.top + 180 <= 824 - 16);

    const tallEdgePos = computeTourTooltipPosition(
      { top: 80, left: 12, width: 64, height: 640 },
      { width: 1440, height: 900 },
      { width: 320, height: 180 },
      'top',
    );
    assert.equal(tallEdgePos.placement, 'right');
    assert.equal(tallEdgePos.left, 92);
  });

  it('falls back to centered placement when target rect is missing', () => {
    const pos = computeTourTooltipPosition(
      null,
      { width: 1440, height: 900 },
      { width: 320, height: 180 },
      'bottom',
    );
    assert.equal(pos.left, 560);
    assert.equal(pos.top, 360);
  });
});
