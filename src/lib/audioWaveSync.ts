/**
 * Pure audio waveform synthesis & FFT-to-bar mapping helpers for the Topbar
 * Music Player synced visualizer. Zero DOM or React dependencies.
 */

export const DEFAULT_WAVE_BAR_COUNT = 7;
export const MIN_WAVE_LEVEL = 0.16;
export const MAX_WAVE_LEVEL = 1.0;

/**
 * Clamp a wave bar scale factor cleanly within [MIN_WAVE_LEVEL, MAX_WAVE_LEVEL].
 */
export function clampWaveLevel(value: number): number {
  if (!Number.isFinite(value)) return MIN_WAVE_LEVEL;
  if (value < MIN_WAVE_LEVEL) return MIN_WAVE_LEVEL;
  if (value > MAX_WAVE_LEVEL) return MAX_WAVE_LEVEL;
  return value;
}

/**
 * Deterministic positive hash from a track ID so each track has a unique
 * rhythmic phase signature when real FFT PCM is unavailable (e.g. YouTube IFrame).
 */
export function hashTrackSeed(trackId: string | null | undefined): number {
  if (!trackId) return 17;
  let hash = 2166136261;
  for (let i = 0; i < trackId.length; i += 1) {
    hash ^= trackId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 997 + 1;
}

/**
 * Calm symmetrical resting waveform silhouette when audio is paused or muted.
 */
export function computeIdleWaveLevels(
  barCount: number = DEFAULT_WAVE_BAR_COUNT,
): number[] {
  const count = Math.max(3, Math.floor(barCount));
  const center = (count - 1) / 2;
  const levels: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const normDist = center > 0 ? Math.abs(i - center) / center : 0;
    // Slight gentle arch in the middle: ~0.28 center down to ~0.18 edges
    const level = 0.18 + (1 - normDist * normDist) * 0.1;
    levels.push(Number(clampWaveLevel(level).toFixed(3)));
  }
  return levels;
}

export interface SpectrumBandResult {
  levels: number[];
  hasSignal: boolean;
  peakEnergy: number;
}

/**
 * Maps raw AnalyserNode `getByteFrequencyData` bins (0..255) into `barCount`
 * symmetrical-center-weighted visualizer bars for the topbar waveform.
 */
export function computeSpectrumBands(
  fftData: ArrayLike<number>,
  barCount: number = DEFAULT_WAVE_BAR_COUNT,
  gain: number = 1.35,
): SpectrumBandResult {
  const count = Math.max(3, Math.floor(barCount));
  const binCount = fftData.length;

  if (binCount === 0) {
    return {
      levels: computeIdleWaveLevels(count),
      hasSignal: false,
      peakEnergy: 0,
    };
  }

  // Focus on musical frequency range (first ~72% of FFT bins)
  const usableBins = Math.max(count, Math.floor(binCount * 0.72));
  const rawBands: number[] = [];
  let peakEnergy = 0;

  for (let b = 0; b < count; b += 1) {
    // Logarithmic bin edges so bass, mids, and treble each get clear representation
    const startRatio = Math.pow(b / count, 1.35);
    const endRatio = Math.pow((b + 1) / count, 1.35);
    const startIdx = Math.min(usableBins - 1, Math.floor(startRatio * usableBins));
    const endIdx = Math.max(
      startIdx + 1,
      Math.min(usableBins, Math.ceil(endRatio * usableBins)),
    );

    let sum = 0;
    let maxInBand = 0;
    for (let i = startIdx; i < endIdx; i += 1) {
      const val = (fftData[i] ?? 0) / 255;
      sum += val;
      if (val > maxInBand) maxInBand = val;
    }
    const avg = sum / (endIdx - startIdx);
    // Blend average and peak for punchy musical response
    const energy = Math.min(1, (avg * 0.55 + maxInBand * 0.45) * gain);
    if (energy > peakEnergy) peakEnergy = energy;
    rawBands.push(energy);
  }

  const hasSignal = peakEnergy > 0.025;
  if (!hasSignal) {
    return {
      levels: computeIdleWaveLevels(count),
      hasSignal: false,
      peakEnergy,
    };
  }

  // Symmetrical center-weighted layout: map low/mid energy near center & shimmer on edges
  const center = (count - 1) / 2;
  const levels: number[] = new Array(count);
  for (let i = 0; i < count; i += 1) {
    const distFromCenter = Math.abs(i - center);
    const bandIdx = Math.min(
      count - 1,
      Math.round((distFromCenter / Math.max(1, center)) * (count - 1)),
    );
    // Mix direct linear band with center-mirrored band so left/right still dance independently
    const mixed = rawBands[i] * 0.58 + rawBands[bandIdx] * 0.42;
    const curved = Math.pow(Math.max(0, Math.min(1, mixed)), 0.85);
    levels[i] = clampWaveLevel(MIN_WAVE_LEVEL + curved * (MAX_WAVE_LEVEL - MIN_WAVE_LEVEL));
  }

  return { levels, hasSignal: true, peakEnergy };
}

/**
 * Generates a natural, beat-like multi-harmonic waveform synchronized to elapsed
 * playback time and volume when real Web Audio FFT is unavailable (e.g. YouTube IFrames).
 */
export function computeHarmonicWaveLevels(
  timeSec: number,
  barCount: number = DEFAULT_WAVE_BAR_COUNT,
  volume: number = 0.7,
  trackSeed: number = 17,
): number[] {
  const count = Math.max(3, Math.floor(barCount));
  const clampedVol = Number.isFinite(volume)
    ? Math.max(0, Math.min(1, volume))
    : 0;

  if (clampedVol <= 0.005) {
    return computeIdleWaveLevels(count);
  }

  const center = (count - 1) / 2;
  // Tempo subtly varies by track seed (between ~86 and ~122 BPM feel)
  const bpmHz = 1.45 + ((trackSeed % 37) / 37) * 0.6;
  const volScale = 0.48 + clampedVol * 0.52;
  const levels: number[] = [];

  for (let i = 0; i < count; i += 1) {
    const normDist = center > 0 ? Math.abs(i - center) / center : 0;
    const envelope = 1 - normDist * 0.34;
    const phase = i * 0.92 + (trackSeed % 19) * 0.37;

    // 3 layered organic harmonics + subtle beat pulse
    const beatPulse = Math.pow(
      0.5 + 0.5 * Math.sin(timeSec * Math.PI * 2 * bpmHz - normDist * 0.9),
      2,
    );
    const midGroove =
      0.5 + 0.5 * Math.sin(timeSec * (4.1 + i * 0.55) + phase);
    const shimmer =
      0.5 + 0.5 * Math.cos(timeSec * (7.3 + (count - i) * 0.4) - phase * 1.4);

    const combined =
      (beatPulse * 0.48 + midGroove * 0.34 + shimmer * 0.18) *
      envelope *
      volScale;

    levels.push(
      clampWaveLevel(
        MIN_WAVE_LEVEL + combined * (MAX_WAVE_LEVEL - MIN_WAVE_LEVEL),
      ),
    );
  }

  return levels;
}

/**
 * Asymmetric attack/release smoothing for responsive, jitter-free audio bars.
 */
export function smoothWaveLevels(
  previous: readonly number[],
  target: readonly number[],
  attack: number = 0.42,
  release: number = 0.18,
): number[] {
  const len = target.length;
  const out: number[] = new Array(len);
  for (let i = 0; i < len; i += 1) {
    const prev = previous[i] ?? MIN_WAVE_LEVEL;
    const next = target[i] ?? MIN_WAVE_LEVEL;
    const alpha = next > prev ? attack : release;
    out[i] = clampWaveLevel(prev + (next - prev) * alpha);
  }
  return out;
}

/**
 * Returns true if all bars have settled close enough to the idle targets to
 * safely stop the animation loop.
 */
export function isWaveSettled(
  current: readonly number[],
  target: readonly number[],
  epsilon: number = 0.012,
): boolean {
  if (current.length !== target.length) return false;
  for (let i = 0; i < current.length; i += 1) {
    if (Math.abs((current[i] ?? 0) - (target[i] ?? 0)) > epsilon) {
      return false;
    }
  }
  return true;
}
