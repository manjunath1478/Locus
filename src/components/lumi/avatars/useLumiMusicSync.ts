import { useEffect } from 'react';
import { ambientAudio } from '@/lib/ambientAudio';
import { countActiveAmbientChannels } from '@/lib/musicUtils';
import { useMusicStore } from '@/stores/useMusicStore';
import { useLumiPresenceStore } from '@/stores/useLumiPresenceStore';

/**
 * Throttled (~24fps) Web Audio AnalyserNode + ambient BPM sine envelope bridge
 * updating `useLumiPresenceStore.setMusicTelemetry` while pausing cleanly when hidden.
 */
export function useLumiMusicSync(enabled = true): void {
  const isPlaying = useMusicStore((s) => s.isPlaying);
  const activeTrackId = useMusicStore((s) => s.activeTrackId);
  const activeTrack = useMusicStore((s) =>
    s.activeTrackId ? s.tracksById[s.activeTrackId] ?? null : null,
  );
  const ambientVolumes = useMusicStore((s) => s.ambientVolumes);
  const isAmbientPaused = useMusicStore((s) => s.isAmbientPaused);

  const activeAmbientCount = countActiveAmbientChannels(ambientVolumes);
  const ambientLive = !isAmbientPaused && activeAmbientCount > 0;
  const anyMusicPlaying = Boolean((isPlaying && activeTrackId) || ambientLive);
  const isPureAmbient =
    !isPlaying || Boolean(activeTrack?.ambient_id) || (!isPlaying && ambientLive);

  useEffect(() => {
    if (!enabled) return;

    const presence = useLumiPresenceStore.getState();
    if (!anyMusicPlaying) {
      presence.setMusicTelemetry(false, 'off', 0);
      return;
    }

    const mode = isPureAmbient ? 'ambient' : 'beat';
    const bins = new Uint8Array(Math.max(16, ambientAudio.getFrequencyBinCount()));
    let rafId = 0;
    let lastTick = 0;
    let smoothed = 0.28;

    const step = (ts: number) => {
      rafId = window.requestAnimationFrame(step);
      if (typeof document !== 'undefined' && document.hidden) return;
      if (ts - lastTick < 42) return; // ~24 fps budget
      lastTick = ts;

      let raw = 0;
      if (ambientAudio.readFrequencyData(bins)) {
        let bassSum = 0;
        const count = Math.min(8, bins.length);
        for (let i = 0; i < count; i += 1) {
          bassSum += bins[i] ?? 0;
        }
        raw = bassSum / (count * 255);
      }

      if (raw < 0.04) {
        // Gentle low-CPU lo-fi sway pulse when YT iframe or gentle ambient drone plays
        const bpmHz = mode === 'beat' ? 1.45 : 0.65;
        raw = 0.25 + 0.2 * (0.5 + 0.5 * Math.sin((ts / 1000) * Math.PI * 2 * bpmHz));
      }

      smoothed = smoothed * 0.65 + raw * 0.35;
      useLumiPresenceStore.getState().setMusicTelemetry(true, mode, smoothed);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [enabled, anyMusicPlaying, isPureAmbient]);
}
