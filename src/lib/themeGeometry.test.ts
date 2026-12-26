import test from 'node:test';
import assert from 'node:assert/strict';
import { computeGlassTokens, computeRadiusTokens } from './themeGeometry';

test('OriginOS radius tokens scale cleanly from 0 (square) to 100 (pill-round)', () => {
  const square = computeRadiusTokens(0);
  assert.equal(square.scale, 0);
  assert.equal(square.cardPx, 8);
  assert.equal(square.dockPx, 12);

  const round = computeRadiusTokens(100);
  assert.equal(round.scale, 1);
  assert.equal(round.cardPx, 30);
  assert.equal(round.dockPx, 36);
});

test('Glass liquidity clamps Light Mode opacity for WCAG readability while OLED reaches 0.10', () => {
  const matteDark = computeGlassTokens(0, 'extra-dark');
  assert.equal(matteDark.blurPx, 0);
  assert.equal(matteDark.saturatePct, 100);
  assert.equal(matteDark.opacity, 0.96);
  assert.equal(matteDark.rimAlpha, 0);
  assert.equal(matteDark.inferredFinish, 'minimalist');

  const liquidDark = computeGlassTokens(100, 'extra-dark');
  assert.equal(liquidDark.blurPx, 36);
  assert.equal(liquidDark.saturatePct, 210);
  assert.equal(liquidDark.opacity, 0.1);
  assert.equal(liquidDark.rimAlpha, 0.22);
  assert.equal(liquidDark.inferredFinish, 'liquid-glass');

  const liquidLight = computeGlassTokens(100, 'light');
  assert.equal(liquidLight.opacity, 0.48);
  assert.ok(liquidLight.opacity >= 0.48);
});
