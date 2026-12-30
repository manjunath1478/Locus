import { pushSmartToast } from '@/components/ui/SmartToast';
import { memo, useCallback, useEffect, useMemo, useRef, type SyntheticEvent } from 'react';
import { HlsJsVideo, type HlsJsAdapter } from '@videojs/react/media/hlsjs-video';
import { Video } from '@videojs/react/video';
import {
  createPlayerCommandQueue,
  formatQualityLevelLabel,
  isHlsStreamUrl,
  type PlayerAudioTrackOption,
  type PlayerQualityOption,
} from '@/lib/playerReliability';
import {
  accumulateWatchedDelta,
  resolveAbLoopTarget,
  shouldAutoCompleteWithWatchTime,
  shouldInterceptEndScreen,
} from '@/lib/youtube';
import { usePlayerStore } from '@/stores/usePlayerStore';

export interface Html5EngineProps {
  src: string;
  initialWatchedSec?: number;
  onDurationDiscovered?: (durationSec: number) => void;
  onSaveProgress: (
    sec: number,
    completed?: boolean,
    options?: { silent?: boolean; watchedSeconds?: number; durationSec?: number },
  ) => void;
}

interface BrowserAudioTrackLike {
  id?: string;
  label?: string;
  language?: string;
  enabled?: boolean;
}

interface BrowserAudioTrackListLike {
  length: number;
  [index: number]: BrowserAudioTrackLike | undefined;
}

export const Html5Engine = memo(function Html5Engine({
  src,
  initialWatchedSec = 0,
  onDurationDiscovered,
  onSaveProgress,
}: Html5EngineProps) {
  const isHls = useMemo(() => isHlsStreamUrl(src), [src]);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsAdapterRef = useRef<HlsJsAdapter | null>(null);
  const commandQueueRef = useRef(createPlayerCommandQueue());
  const completedSentRef = useRef(false);
  const lastSavedSecRef = useRef(0);
  const initialWatchedSecRef = useRef(Math.max(0, initialWatchedSec));
  initialWatchedSecRef.current = Math.max(0, initialWatchedSec);
  const watchedSecRef = useRef(Math.max(0, initialWatchedSec));
  const prevTickSecRef = useRef<number | null>(null);
  const durationReportedRef = useRef(0);
  const waitingTimerRef = useRef<number | null>(null);
  const onSaveProgressRef = useRef(onSaveProgress);
  onSaveProgressRef.current = onSaveProgress;
  const onDurationDiscoveredRef = useRef(onDurationDiscovered);
  onDurationDiscoveredRef.current = onDurationDiscovered;

  const syncAvailableTracks = useCallback(() => {
    const adapter = hlsAdapterRef.current;
    const el = videoRef.current;
    const qualityLevels: PlayerQualityOption[] = [];
    const audioTracks: PlayerAudioTrackOption[] = [];
    let selectedAudioTrackId: string | null = null;
    let selectedQualityId = usePlayerStore.getState().selectedQualityId || 'auto';

    if (isHls && adapter) {
      const hls = adapter.engine;
      if (hls && Array.isArray(hls.levels) && hls.levels.length > 0) {
        const seenHeights = new Set<string>();
        hls.levels.forEach((lvl, idx) => {
          const label = formatQualityLevelLabel(lvl.height, lvl.bitrate, idx);
          if (!seenHeights.has(`${label}-${lvl.bitrate ?? idx}`)) {
            seenHeights.add(`${label}-${lvl.bitrate ?? idx}`);
            qualityLevels.push({
              id: String(idx),
              label,
              height: lvl.height || undefined,
              bitrate: lvl.bitrate || undefined,
            });
          }
        });
        qualityLevels.sort((a, b) => (b.height ?? 0) - (a.height ?? 0));
        selectedQualityId = hls.currentLevel >= 0 ? String(hls.currentLevel) : 'auto';
      } else if (adapter.videoRenditions && adapter.videoRenditions.length > 0) {
        for (let i = 0; i < adapter.videoRenditions.length; i += 1) {
          const r = adapter.videoRenditions[i];
          if (!r) continue;
          qualityLevels.push({
            id: r.id || String(i),
            label: formatQualityLevelLabel(r.height, r.bitrate, i),
            height: r.height || undefined,
            bitrate: r.bitrate || undefined,
          });
          if (r.selected) selectedQualityId = r.id || String(i);
        }
      }

      if (hls && Array.isArray(hls.audioTracks) && hls.audioTracks.length > 0) {
        hls.audioTracks.forEach((tr, idx) => {
          const id = String(idx);
          audioTracks.push({
            id,
            label: tr.name || tr.lang || `Audio ${idx + 1}`,
            language: tr.lang || undefined,
          });
          if (hls.audioTrack === idx) {
            selectedAudioTrackId = id;
          }
        });
      } else if (adapter.audioTracks && adapter.audioTracks.length > 0) {
        for (let i = 0; i < adapter.audioTracks.length; i += 1) {
          const tr = adapter.audioTracks[i];
          if (!tr) continue;
          const id = tr.id || String(i);
          audioTracks.push({
            id,
            label: tr.label || tr.language || `Audio ${i + 1}`,
            language: tr.language || undefined,
          });
          if (tr.enabled) selectedAudioTrackId = id;
        }
      }
    } else if (el) {
      // Optional multi-track audio on native MP4 streams (browser support varies)
      const nativeAudio = (
        el as HTMLVideoElement & {
          audioTracks?: BrowserAudioTrackListLike;
        }
      ).audioTracks;
      if (nativeAudio && nativeAudio.length > 1) {
        for (let i = 0; i < nativeAudio.length; i += 1) {
          const tr = nativeAudio[i];
          if (!tr) continue;
          const id = tr.id || String(i);
          audioTracks.push({
            id,
            label: tr.label || tr.language || `Audio ${i + 1}`,
            language: tr.language || undefined,
          });
          if (tr.enabled) selectedAudioTrackId = id;
        }
      }
    }

    usePlayerStore.getState().setMediaTracks({
      qualityLevels,
      selectedQualityId,
      audioTracks,
      selectedAudioTrackId,
    });
  }, [isHls]);

  useEffect(() => {
    const queue = commandQueueRef.current;
    queue.reset();
    completedSentRef.current = false;
    lastSavedSecRef.current = 0;
    watchedSecRef.current = Math.max(0, initialWatchedSecRef.current);
    prevTickSecRef.current = null;
    durationReportedRef.current = 0;

    const getEl = () => videoRef.current;

    const reportDurationIfValid = (dur: number) => {
      if (Number.isFinite(dur) && dur > 0 && Math.abs(dur - durationReportedRef.current) > 1) {
        durationReportedRef.current = dur;
        onDurationDiscoveredRef.current?.(dur);
      }
    };

    const mountedMedia = videoRef.current;
    const persistCurrentTime = (silent = false) => {
      const el = getEl() ?? mountedMedia;
      if (!el) return;
      const cur = el.currentTime || 0;
      const dur = Number.isFinite(el.duration) ? el.duration : 0;
      reportDurationIfValid(dur);
      if (cur >= 1 && Math.floor(cur) !== Math.floor(lastSavedSecRef.current)) {
        lastSavedSecRef.current = cur;
        const done = shouldAutoCompleteWithWatchTime({
          currentSec: cur,
          durationSec: dur,
          watchedSec: watchedSecRef.current,
        });
        if (done) completedSentRef.current = true;
        onSaveProgressRef.current(cur, done ? true : undefined, {
          silent: silent && !done,
          watchedSeconds: Math.floor(watchedSecRef.current),
          durationSec: dur > 0 ? dur : undefined,
        });
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) persistCurrentTime(false);
    };
    const handlePageHide = () => persistCurrentTime(false);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);

    const store = usePlayerStore.getState();
    store.setAdapterReady(false);
    store.setMediaTracks({
      qualityLevels: [],
      selectedQualityId: 'auto',
      audioTracks: [],
      selectedAudioTrackId: null,
    });

    const el = getEl();
    if (el) {
      el.playbackRate = store.playbackRate;
      el.volume = store.volume;
      el.muted = store.isMuted;
    }

    store.registerEngine({
      play: () => {
        const currentEl = getEl();
        if (currentEl) {
          // Trigger synchronously inside user gesture handler for mobile autoplay compliance
          const p = currentEl.play();
          if (p && typeof p.catch === 'function') {
            void p.catch(() => undefined);
          }
        }
        queue.enqueue('play', () => {
          const readyEl = getEl();
          if (readyEl && readyEl.paused) {
            void readyEl.play().catch(() => undefined);
          }
        });
      },
      pause: () => {
        prevTickSecRef.current = null;
        queue.enqueue('pause', () => {
          getEl()?.pause();
        });
        persistCurrentTime();
      },
      seekTo: (sec) => {
        const clamped = Math.max(0, sec);
        prevTickSecRef.current = null;
        queue.enqueue('seek', () => {
          const readyEl = getEl();
          if (readyEl) {
            readyEl.currentTime = clamped;
          }
        });
      },
      setPlaybackRate: (rate) => {
        queue.enqueue('playbackRate', () => {
          const readyEl = getEl();
          if (readyEl) readyEl.playbackRate = rate;
        });
      },
      setVolume: (vol) => {
        const clamped = Math.max(0, Math.min(1, vol));
        queue.enqueue('volume', () => {
          const readyEl = getEl();
          if (readyEl) readyEl.volume = clamped;
        });
      },
      setMuted: (muted) => {
        queue.enqueue('muted', () => {
          const readyEl = getEl();
          if (readyEl) readyEl.muted = muted;
        });
      },
      getLiveTime: () => {
        const readyEl = getEl();
        if (readyEl && Number.isFinite(readyEl.currentTime)) {
          return readyEl.currentTime;
        }
        return usePlayerStore.getState().currentTime;
      },
      setCaptions: (enabled) => {
        queue.enqueue('captions', () => {
          const readyEl = getEl();
          if (!readyEl) return;
          const tracks = readyEl.textTracks;
          if (enabled && !tracks.length) {
            usePlayerStore.setState({ captionsEnabled: false });
            pushSmartToast('No captions', 'info');
            return;
          }
          for (let i = 0; i < tracks.length; i += 1) {
            tracks[i]!.mode = enabled && i === 0 ? 'showing' : 'disabled';
          }
        });
      },
      setQualityLevel: (qualityId) => {
        queue.enqueue('quality', () => {
          const adapter = hlsAdapterRef.current;
          if (!adapter) return;
          const hls = adapter.engine;
          if (hls) {
            hls.currentLevel = qualityId === 'auto' ? -1 : Number(qualityId);
          } else if (adapter.videoRenditions) {
            for (let i = 0; i < adapter.videoRenditions.length; i += 1) {
              const r = adapter.videoRenditions[i];
              if (!r) continue;
              r.selected = qualityId === 'auto' ? true : (r.id || String(i)) === qualityId;
            }
          }
          usePlayerStore.getState().setMediaTracks({ selectedQualityId: qualityId });
        });
      },
      setAudioTrack: (trackId) => {
        queue.enqueue('audio', () => {
          const adapter = hlsAdapterRef.current;
          const readyEl = getEl();
          if (isHls && adapter) {
            const hls = adapter.engine;
            if (hls && Array.isArray(hls.audioTracks) && hls.audioTracks.length > 0) {
              const idx = Number(trackId);
              if (Number.isInteger(idx) && idx >= 0 && idx < hls.audioTracks.length) {
                hls.audioTrack = idx;
              }
            } else if (adapter.audioTracks) {
              for (let i = 0; i < adapter.audioTracks.length; i += 1) {
                const tr = adapter.audioTracks[i];
                if (!tr) continue;
                tr.enabled = (tr.id || String(i)) === trackId;
              }
            }
          } else if (readyEl) {
            const nativeAudio = (
              readyEl as HTMLVideoElement & {
                audioTracks?: BrowserAudioTrackListLike;
              }
            ).audioTracks;
            if (nativeAudio) {
              for (let i = 0; i < nativeAudio.length; i += 1) {
                const tr = nativeAudio[i];
                if (!tr) continue;
                tr.enabled = (tr.id || String(i)) === trackId;
              }
            }
          }
          usePlayerStore.getState().setMediaTracks({ selectedAudioTrackId: trackId });
        });
      },
    });

    const autoSaveTimer = window.setInterval(() => persistCurrentTime(true), 3000);

    return () => {
      queue.reset();
      if (waitingTimerRef.current !== null) {
        window.clearTimeout(waitingTimerRef.current);
        waitingTimerRef.current = null;
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
      window.clearInterval(autoSaveTimer);
      persistCurrentTime(false);
      const latest = usePlayerStore.getState();
      latest.setAdapterReady(false);
      latest.setMediaTracks({
        qualityLevels: [],
        selectedQualityId: 'auto',
        audioTracks: [],
        selectedAudioTrackId: null,
      });
      latest.registerEngine(null);
    };
  }, [src, isHls]);

  const handleLoadedMetadata = (e: SyntheticEvent<HTMLVideoElement>) => {
    const el = e.currentTarget;
    const s = usePlayerStore.getState();
    const dur = Number.isFinite(el.duration) ? el.duration : 0;
    if (dur > 0 && Math.abs(dur - durationReportedRef.current) > 1) {
      durationReportedRef.current = dur;
      onDurationDiscoveredRef.current?.(dur);
    }
    const startSec = s.pendingSeekSec ?? s.currentTime;
    if (startSec > 0 && dur > 0) {
      el.currentTime = Math.min(startSec, dur);
      s.clearPendingSeek();
    }
    el.playbackRate = s.playbackRate;
    el.volume = s.volume;
    el.muted = s.isMuted;
    s.syncTime(el.currentTime, dur);
    s.setAdapterReady(true);
    commandQueueRef.current.markReady();
    syncAvailableTracks();
    // Schedule one extra pass for HLS manifests that expose renditions right after metadata
    if (isHls) {
      window.setTimeout(syncAvailableTracks, 350);
    }
    if (s.hasStarted && s.isPlaying && el.paused) {
      void el.play().catch(() => undefined);
    }
  };

  const handleDurationChange = (e: SyntheticEvent<HTMLVideoElement>) => {
    const dur = Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0;
    if (dur > 0 && Math.abs(dur - durationReportedRef.current) > 1) {
      durationReportedRef.current = dur;
      usePlayerStore.getState().syncTime(e.currentTarget.currentTime || 0, dur);
      onDurationDiscoveredRef.current?.(dur);
    }
  };

  const handlePlay = () => {
    if (waitingTimerRef.current !== null) {
      window.clearTimeout(waitingTimerRef.current);
      waitingTimerRef.current = null;
    }
    const s = usePlayerStore.getState();
    s.setAdapterReady(true);
    commandQueueRef.current.markReady();
    s.setPlayingState(true);
    s.setBuffering(false);
    s.setHasStarted(true);
    s.setEndScreenVisible(false);
  };

  const handlePlaying = () => {
    if (waitingTimerRef.current !== null) {
      window.clearTimeout(waitingTimerRef.current);
      waitingTimerRef.current = null;
    }
    const s = usePlayerStore.getState();
    s.setPlayingState(true);
    s.setBuffering(false);
    syncAvailableTracks();
  };

  const handleWaiting = () => {
    if (waitingTimerRef.current !== null) {
      window.clearTimeout(waitingTimerRef.current);
    }
    waitingTimerRef.current = window.setTimeout(() => {
      waitingTimerRef.current = null;
      const s = usePlayerStore.getState();
      if (s.hasStarted && s.isPlaying) {
        s.setBuffering(true);
      }
    }, 350);
  };

  const handlePause = () => {
    if (waitingTimerRef.current !== null) {
      window.clearTimeout(waitingTimerRef.current);
      waitingTimerRef.current = null;
    }
    prevTickSecRef.current = null;
    const s = usePlayerStore.getState();
    s.setPlayingState(false);
    s.setBuffering(false);
  };

  const handleTimeUpdate = (e: SyntheticEvent<HTMLVideoElement>) => {
    const el = e.currentTarget;
    const cur = el.currentTime || 0;
    const dur = Number.isFinite(el.duration) ? el.duration : 0;
    const s = usePlayerStore.getState();
    s.syncTime(cur, dur);

    if (s.isPlaying && !el.paused) {
      const maxStep = Math.max(2.5, (el.playbackRate || 1) * 2.2);
      watchedSecRef.current += accumulateWatchedDelta(prevTickSecRef.current, cur, maxStep);
      prevTickSecRef.current = cur;
    }

    const loopTarget = resolveAbLoopTarget(cur, s.abLoop.a, s.abLoop.b);
    if (loopTarget !== null) {
      prevTickSecRef.current = null;
      el.currentTime = loopTarget;
      s.syncTime(loopTarget, dur);
      return;
    }

    if (
      !completedSentRef.current &&
      shouldAutoCompleteWithWatchTime({
        currentSec: cur,
        durationSec: dur,
        watchedSec: watchedSecRef.current,
      })
    ) {
      completedSentRef.current = true;
      onSaveProgressRef.current(cur, true, {
        silent: false,
        watchedSeconds: Math.floor(watchedSecRef.current),
        durationSec: dur > 0 ? dur : undefined,
      });
    }

    if (shouldInterceptEndScreen(cur, dur)) {
      el.pause();
      prevTickSecRef.current = null;
      s.setPlayingState(false);
      s.setEndScreenVisible(true);
      const earnedComplete = shouldAutoCompleteWithWatchTime({
        currentSec: dur,
        durationSec: dur,
        watchedSec: watchedSecRef.current,
        ended: true,
      });
      onSaveProgressRef.current(dur, earnedComplete ? true : undefined, {
        silent: false,
        watchedSeconds: Math.floor(watchedSecRef.current),
        durationSec: dur > 0 ? dur : undefined,
      });
    }
  };

  const handleEnded = () => {
    if (waitingTimerRef.current !== null) {
      window.clearTimeout(waitingTimerRef.current);
      waitingTimerRef.current = null;
    }
    prevTickSecRef.current = null;
    const s = usePlayerStore.getState();
    s.setPlayingState(false);
    s.setBuffering(false);
    s.setEndScreenVisible(true);
    const earnedComplete = shouldAutoCompleteWithWatchTime({
      currentSec: s.duration,
      durationSec: s.duration,
      watchedSec: watchedSecRef.current,
      ended: true,
    });
    onSaveProgressRef.current(s.duration, earnedComplete ? true : undefined, {
      silent: false,
      watchedSeconds: Math.floor(watchedSecRef.current),
      durationSec: s.duration > 0 ? s.duration : undefined,
    });
  };

  const sharedVideoProps = {
    src,
    playsInline: true,
    preload: 'metadata' as const,
    controls: false,
    className: 'absolute inset-0 h-full w-full bg-black object-contain',
    onLoadedMetadata: handleLoadedMetadata,
    onDurationChange: handleDurationChange,
    onPlay: handlePlay,
    onPlaying: handlePlaying,
    onWaiting: handleWaiting,
    onPause: handlePause,
    onTimeUpdate: handleTimeUpdate,
    onEnded: handleEnded,
  };

  if (isHls) {
    return (
      <HlsJsVideo
        key={`hls-${src}`}
        ref={videoRef}
        mediaRef={hlsAdapterRef}
        data-testid="hls-video-engine"
        {...sharedVideoProps}
      />
    );
  }

  return (
    <Video
      key={`mp4-${src}`}
      ref={videoRef}
      data-testid="html5-video-engine"
      {...sharedVideoProps}
    />
  );
});
