import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_WAVE_BAR_COUNT,
  MIN_WAVE_LEVEL,
  MAX_WAVE_LEVEL,
  clampWaveLevel,
  computeHarmonicWaveLevels,
  computeIdleWaveLevels,
  computeSpectrumBands,
  hashTrackSeed,
  isWaveSettled,
  smoothWaveLevels,
} from './audioWaveSync';

test('computeIdleWaveLevels returns symmetrical calm baseline bars within bounds', () => {
  const levels = computeIdleWaveLevels(DEFAULT_WAVE_BAR_COUNT);
  assert.equal(levels.length, DEFAULT_WAVE_BAR_COUNT);
  assert.equal(levels[0], levels[levels.length - 1]);
  assert.ok(levels[3] > levels[0], 'center bar should slightly arch over edges');
  for (const lvl of levels) {
    assert.ok(lvl >= MIN_WAVE_LEVEL && lvl <= 0.35);
  }
});

test('computeSpectrumBands detects silence and falls back to idle levels', () => {
  const silent = new Uint8Array(64);
  const res = computeSpectrumBands(silent, 7);
  assert.equal(res.hasSignal, false);
  assert.equal(res.peakEnergy, 0);
  assert.deepEqual(res.levels, computeIdleWaveLevels(7));
});

test('computeSpectrumBands maps active FFT energy into punchy bar heights', () => {
  const fft = new Uint8Array(64);
  // Strong bass + mid energy
  for (let i = 0; i < 24; i += 1) {
    fft[i] = 210;
  }
  for (let i = 24; i < 48; i += 1) {
    fft[i] = 120;
  }
  const res = computeSpectrumBands(fft, 7);
  assert.equal(res.hasSignal, true);
  assert.ok(res.peakEnergy > 0.5);
  assert.equal(res.levels.length, 7);
  assert.ok(
    res.levels.some((v) => v > 0.7),
    'active FFT signal should push bars high',
  );
  for (const lvl of res.levels) {
    assert.ok(lvl >= MIN_WAVE_LEVEL && lvl <= MAX_WAVE_LEVEL);
  }
});

test('computeHarmonicWaveLevels reacts to time, volume, and mute', () => {
  const muted = computeHarmonicWaveLevels(2.5, 7, 0, 42);
  assert.deepEqual(muted, computeIdleWaveLevels(7));

  const lowVol = computeHarmonicWaveLevels(1.2, 7, 0.25, 42);
  const highVol = computeHarmonicWaveLevels(1.2, 7, 1.0, 42);
  const avgLow = lowVol.reduce((a, b) => a + b, 0) / lowVol.length;
  const avgHigh = highVol.reduce((a, b) => a + b, 0) / highVol.length;
  assert.ok(avgHigh > avgLow, 'higher volume must yield taller harmonic waves');

  const t1 = computeHarmonicWaveLevels(0.5, 7, 0.8, 42);
  const t2 = computeHarmonicWaveLevels(1.15, 7, 0.8, 42);
  assert.notDeepEqual(t1, t2, 'waveform must animate over time');
});

test('smoothWaveLevels uses faster attack than release and detects settlement', () => {
  const prev = [0.2, 0.8];
  const target = [0.9, 0.2];
  const next = smoothWaveLevels(prev, target, 0.5, 0.2);

  // Rising bar moves 50% toward 0.9 => 0.55
  assert.ok(Math.abs(next[0] - 0.55) < 0.001);
  // Falling bar moves 20% toward 0.2 => 0.68
  assert.ok(Math.abs(next[1] - 0.68) < 0.001);

  assert.equal(isWaveSettled([0.2, 0.25], [0.205, 0.255], 0.01), true);
  assert.equal(isWaveSettled([0.2, 0.6], [0.2, 0.25], 0.01), false);
});

test('hashTrackSeed and clampWaveLevel handle edge inputs deterministically', () => {
  assert.equal(hashTrackSeed('track-a'), hashTrackSeed('track-a'));
  assert.notEqual(hashTrackSeed('track-a'), hashTrackSeed('track-b'));
  assert.equal(clampWaveLevel(Number.NaN), MIN_WAVE_LEVEL);
  assert.equal(clampWaveLevel(5), MAX_WAVE_LEVEL);
  assert.equal(clampWaveLevel(-2), MIN_WAVE_LEVEL);
});
