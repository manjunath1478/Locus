import { useEffect, useMemo, useRef } from 'react';
import { ambientAudio } from '@/lib/ambientAudio';
import {
  computeHarmonicWaveLevels,
  computeIdleWaveLevels,
  computeSpectrumBands,
  DEFAULT_WAVE_BAR_COUNT,
  hashTrackSeed,
  isWaveSettled,
  smoothWaveLevels,
} from '@/lib/audioWaveSync';
import { cn } from '@/lib/utils';
import { useThemeStore } from '@/stores/useThemeStore';

export interface TopbarSyncWaveProps {
  active: boolean;
  volume: number;
  isMuted: boolean;
  trackId: string | null;
  barCount?: number;
  testId?: string;
  className?: string;
}

/**
 * Audio-synced multi-bar waveform for the Topbar Music Player.
 * - Uses real-time Web Audio AnalyserNode FFT bins for Focus Soundscapes,
 *   Ambient Mixer channels, and local uploaded audio files.
 * - Falls back seamlessly to a volume- and track-synced harmonic wave for
 *   cross-origin YouTube IFrame audio.
 * - Updates bar scaleY transforms directly via refs inside requestAnimationFrame
 *   (zero 60Hz React re-renders, compositor-only transform, 0% CPU when settled idle).
 */
export function TopbarSyncWave({
  active,
  volume,
  isMuted,
  trackId,
  barCount = DEFAULT_WAVE_BAR_COUNT,
  testId,
  className,
}: TopbarSyncWaveProps) {
  const motionMode = useThemeStore((s) => s.motionMode);
  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const containerRef = useRef<HTMLSpanElement | null>(null);
  const currentLevelsRef = useRef<number[]>(computeIdleWaveLevels(barCount));

  const effectivelyActive = active && !isMuted && volume > 0.005;
  const seed = useMemo(() => hashTrackSeed(trackId), [trackId]);
  const idleLevels = useMemo(() => computeIdleWaveLevels(barCount), [barCount]);

  useEffect(() => {
    const prefersReduced =
      motionMode === 'minimal' ||
      (typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    const applyLevelsToDom = (levels: readonly number[], isPlayingNow: boolean) => {
      for (let i = 0; i < barCount; i += 1) {
        const el = barRefs.current[i];
        if (!el) continue;
        const lvl = levels[i] ?? 0.2;
        el.style.transform = `scaleY(${lvl.toFixed(3)})`;
        el.style.opacity = isPlayingNow
          ? (0.65 + lvl * 0.35).toFixed(2)
          : '0.52';
      }
    };

    if (prefersReduced) {
      const staticLevels = effectivelyActive
        ? computeHarmonicWaveLevels(1.35, barCount, volume, seed)
        : idleLevels;
      currentLevelsRef.current = staticLevels;
      applyLevelsToDom(staticLevels, effectivelyActive);
      if (containerRef.current) {
        containerRef.current.dataset.waveSource = effectivelyActive
          ? 'static'
          : 'idle';
      }
      return;
    }

    let rafId = 0;
    let cancelled = false;
    const fftBuffer = new Uint8Array(
      new ArrayBuffer(Math.max(64, ambientAudio.getFrequencyBinCount())),
    );
    const startTs = performance.now();

    const frame = (now: number) => {
      if (cancelled) return;

      let targetLevels: number[];
      let waveSource: 'fft' | 'harmonic' | 'idle' = 'idle';

      if (effectivelyActive) {
        const hasContext = ambientAudio.readFrequencyData(fftBuffer);
        if (hasContext) {
          const spectrum = computeSpectrumBands(fftBuffer, barCount);
          if (spectrum.hasSignal) {
            targetLevels = spectrum.levels;
            waveSource = 'fft';
          } else {
            const elapsedSec = (now - startTs) / 1000;
            targetLevels = computeHarmonicWaveLevels(
              elapsedSec,
              barCount,
              volume,
              seed,
            );
            waveSource = 'harmonic';
          }
        } else {
          const elapsedSec = (now - startTs) / 1000;
          targetLevels = computeHarmonicWaveLevels(
            elapsedSec,
            barCount,
            volume,
            seed,
          );
          waveSource = 'harmonic';
        }
      } else {
        targetLevels = idleLevels;
        waveSource = 'idle';
      }

      const smoothed = smoothWaveLevels(
        currentLevelsRef.current,
        targetLevels,
        0.44,
        0.18,
      );
      currentLevelsRef.current = smoothed;
      applyLevelsToDom(smoothed, effectivelyActive);

      if (containerRef.current && containerRef.current.dataset.waveSource !== waveSource) {
        containerRef.current.dataset.waveSource = waveSource;
      }

      if (effectivelyActive || !isWaveSettled(smoothed, idleLevels)) {
        rafId = window.requestAnimationFrame(frame);
      }
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [effectivelyActive, volume, seed, barCount, idleLevels, motionMode]);

  return (
    <span
      ref={containerRef}
      data-testid={testId}
      data-wave-state={effectivelyActive ? 'active' : 'idle'}
      data-wave-source={effectivelyActive ? 'harmonic' : 'idle'}
      aria-hidden="true"
      className={cn(
        'inline-flex h-[18px] shrink-0 items-center justify-center gap-[2px]',
        className,
      )}
    >
      {idleLevels.map((initialLevel, idx) => (
        <span
          key={idx}
          ref={(el) => {
            barRefs.current[idx] = el;
          }}
          style={{
            transform: `scaleY(${initialLevel})`,
            opacity: effectivelyActive ? 0.85 : 0.52,
          }}
          className={cn(
            'h-full w-[2.5px] origin-center rounded-full will-change-transform transition-colors duration-200',
            effectivelyActive
              ? idx % 2 === 0
                ? 'bg-[var(--accent-primary)]'
                : 'bg-[var(--accent-secondary)]'
              : 'bg-[var(--text-muted)]',
          )}
        />
      ))}
    </span>
  );
}
