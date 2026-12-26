import test from 'node:test';
import assert from 'node:assert/strict';
import { getWidgetSkinStyle, skins, widgetPrefs, type WidgetSkinId } from './widgetSkins';
test('old desk preferences default to glass and silence, malformed settings are constrained', () => {
  assert.deepEqual(widgetPrefs(), {
    widgetSkin: 'glass',
    widgetSurfaceOpacity: 0.92,
    widgetBorderGlowOpacity: 0.35,
    widgetRadiusPreset: 'rounded',
    smartStackPeekCards: false,
    hourlyChimeEnabled: false,
  });
  const repaired = widgetPrefs({
    widgetSkin: 'unknown' as WidgetSkinId,
    widgetSurfaceOpacity: -1,
    widgetBorderGlowOpacity: 4,
  });
  assert.equal(repaired.widgetSkin, 'glass');
  assert.equal(repaired.widgetSurfaceOpacity, 0.2);
  assert.equal(repaired.widgetBorderGlowOpacity, 1);
});
test('every study skin separates the surface from the rim without fading content', () => {
  for (const skin of Object.keys(skins) as WidgetSkinId[]) {
    const a = getWidgetSkinStyle(skin, 0.2, 1, 'sharp');
    const b = getWidgetSkinStyle(skin, 1, 1, 'sharp');
    const c = getWidgetSkinStyle(skin, 1, 0, 'sharp');
    assert.equal(a.style.opacity, undefined);
    assert.equal(a.style['--rim-alpha'], b.style['--rim-alpha']);
    assert.notEqual(a.style['--surface-alpha'], b.style['--surface-alpha']);
    assert.equal(b.style['--surface-alpha'], c.style['--surface-alpha']);
    assert.notEqual(b.style['--rim-alpha'], c.style['--rim-alpha']);
  }
});
