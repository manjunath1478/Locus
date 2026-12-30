import { pushSmartToast } from '@/components/ui/SmartToast';
import { memo, useEffect, useMemo, useRef } from 'react';
import {
  YouTubeVideo,
  type YouTubeAdapter,
  type YouTubeSource,
} from '@videojs/react/media/youtube-video';
import {
  createPlayerCommandQueue,
  parseYouTubePostMessage,
  postYouTubeIframeCommand,
} from '@/lib/playerReliability';
import {
  accumulateWatchedDelta,
  resolveAbLoopTarget,
  shouldAutoCompleteWithWatchTime,
} from '@/lib/youtube';
import {
  usePlayerSettingsStore,
  type CaptionLanguagePref,
} from '@/stores/playerSettingsStore';
import { usePlayerStore } from '@/stores/usePlayerStore';

export interface YouTubeEngineProps {
  youtubeId: string;
  initialWatchedSec?: number;
  onDurationDiscovered?: (durationSec: number) => void;
  onSaveProgress: (
    sec: number,
    completed?: boolean,
    options?: { silent?: boolean; watchedSeconds?: number; durationSec?: number },
  ) => void;
}

interface YouTubeIframeApiPlayer {
  loadModule?: (moduleName: string) => void;
  unloadModule?: (moduleName: string) => void;
  getOption?: (moduleName: string, option: string) => unknown;
  setOption?: (moduleName: string, option: string, value: unknown) => void;
  setPlaybackRate?: (suggestedRate: number) => void;
  addEventListener?: (event: string, listener: (e: unknown) => void) => void;
}

function applyYouTubePlaybackRate(
  adapter: YouTubeAdapter | null,
  iframe: HTMLIFrameElement | null,
  rate: number,
): void {
  const clamped = Math.max(0.25, Math.min(2, Number.isFinite(rate) ? rate : 1));
  if (adapter) {
    try {
      const ytPlayer = adapter.engine as YouTubeIframeApiPlayer | null;
      ytPlayer?.setPlaybackRate?.(clamped);
    } catch {
      // fallback below
    }
    try {
      adapter.playbackRate = clamped;
    } catch {
      // fallback below
    }
  }
  postYouTubeIframeCommand(iframe, 'setPlaybackRate', [clamped]);
}

interface YouTubeCaptionTrack {
  languageCode?: string;
  displayName?: string;
}

function applyYouTubeCaptions(
  adapter: YouTubeAdapter | null,
  enabled: boolean,
  preferredLang: CaptionLanguagePref = 'auto',
): { applied: boolean; hasTracks: boolean } {
  if (!adapter) return { applied: false, hasTracks: false };
  try {
    const ytPlayer = adapter.engine as YouTubeIframeApiPlayer | null;
    const textTracks = Array.from(adapter.textTracks);

    if (enabled) {
      ytPlayer?.loadModule?.('captions');
      const rawTracklist = ytPlayer?.getOption?.('captions', 'tracklist');
      const tracklist = Array.isArray(rawTracklist)
        ? (rawTracklist as YouTubeCaptionTrack[])
        : [];
      const hasTracks = tracklist.length > 0 || textTracks.length > 0;

      const pickTrackCode = (): string | undefined => {
        const codes = [
          ...tracklist.map((t) => t.languageCode).filter((c): c is string => Boolean(c)),
          ...textTracks.map((t) => t.language).filter(Boolean),
        ];
        if (!codes.length) return undefined;
        if (preferredLang !== 'auto') {
          const exact = codes.find((c) => c.toLowerCase() === preferredLang);
          if (exact) return exact;
          const prefix = codes.find((c) => c.toLowerCase().startsWith(preferredLang));
          if (prefix) return prefix;
        }
        const enExact = codes.find((c) => c.toLowerCase() === 'en');
        if (enExact) return enExact;
        const enPrefix = codes.find((c) => c.toLowerCase().startsWith('en'));
        if (enPrefix) return enPrefix;
        return codes[0];
      };

      const chosenLang = pickTrackCode();
      if (!chosenLang) {
        return { applied: false, hasTracks: false };
      }

      for (const track of textTracks) {
        track.mode = track.language === chosenLang ? 'showing' : 'disabled';
      }

      ytPlayer?.setOption?.('captions', 'track', { languageCode: chosenLang });
      ytPlayer?.setOption?.('cc', 'track', { languageCode: chosenLang });
      return { applied: true, hasTracks };
    }

    for (const track of textTracks) {
      track.mode = 'disabled';
    }
    ytPlayer?.setOption?.('captions', 'track', {});
    ytPlayer?.setOption?.('cc', 'track', {});
    ytPlayer?.unloadModule?.('captions');
    ytPlayer?.unloadModule?.('cc');
    return { applied: true, hasTracks: true };
  } catch {
    return { applied: false, hasTracks: false };
  }
}

export const YouTubeEngine = memo(function YouTubeEngine({
  youtubeId,
  initialWatchedSec = 0,
  onDurationDiscovered,
  onSaveProgress,
}: YouTubeEngineProps) {
  const cleanEmbedMode = usePlayerStore((s) => s.cleanEmbedMode);
  // Video.js 10 contract: `ref` is the HTMLIFrameElement, `mediaRef` is the YouTubeAdapter.
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const adapterRef = useRef<YouTubeAdapter | null>(null);
  const isPlayerReadyRef = useRef(false);
  const captionsReadyRef = useRef(false);
  const apiChangeBoundForRef = useRef<unknown>(null);
  const commandQueueRef = useRef(createPlayerCommandQueue());
  const lastSavedSecRef = useRef<number>(0);
  const completedSentRef = useRef<boolean>(false);
  const initialWatchedSecRef = useRef<number>(Math.max(0, initialWatchedSec));
  initialWatchedSecRef.current = Math.max(0, initialWatchedSec);
  const watchedSecRef = useRef<number>(Math.max(0, initialWatchedSec));
  const prevTickSecRef = useRef<number | null>(null);
  const durationReportedRef = useRef<number>(0);
  const captionRetryTimerRef = useRef<number | null>(null);
  const waitingTimerRef = useRef<number | null>(null);
  const onSaveProgressRef = useRef(onSaveProgress);
  onSaveProgressRef.current = onSaveProgress;
  const onDurationDiscoveredRef = useRef(onDurationDiscovered);
  onDurationDiscoveredRef.current = onDurationDiscovered;

  const initialPlayerPrefs = useMemo(() => {
    const store = usePlayerStore.getState();
    const prefs = usePlayerSettingsStore.getState();
    return {
      autoPlay: Boolean(store.hasStarted && store.isPlaying),
      ccEnabled: Boolean(store.captionsEnabled || prefs.defaultCaptions),
      ccLang: prefs.captionLanguage,
    };
  }, [cleanEmbedMode]);

  // Keep engine.youtube object shape stable across lesson switches so @videojs/youtube-video
  // updates via loadVideoById/cueVideoById inside the single stable iframe instead of tearing down.
  const ytSource = useMemo<YouTubeSource>(
    () => ({
      src: `https://www.youtube.com/watch?v=${youtubeId}`,
      engine: {
        youtube: {
          controls: cleanEmbedMode ? 0 : 1,
          fs: cleanEmbedMode ? 0 : 1,
          disablekb: cleanEmbedMode ? 1 : 0,
          modestbranding: 1,
          rel: 0,
          iv_load_policy: 3,
          enablejsapi: 1,
          playsinline: 1,
          origin: typeof window !== 'undefined' ? window.location.origin : undefined,
          cc_load_policy: (initialPlayerPrefs.ccEnabled ? 1 : 0) as 1,
          ...(initialPlayerPrefs.ccLang !== 'auto'
            ? { cc_lang_pref: initialPlayerPrefs.ccLang }
            : {}),
        },
      },
    }),
    [youtubeId, cleanEmbedMode, initialPlayerPrefs.ccEnabled, initialPlayerPrefs.ccLang],
  );

  useEffect(() => {
    const queue = commandQueueRef.current;
    queue.reset();
    isPlayerReadyRef.current = false;
    captionsReadyRef.current = false;
    completedSentRef.current = false;
    lastSavedSecRef.current = 0;
    watchedSecRef.current = Math.max(0, initialWatchedSecRef.current);
    prevTickSecRef.current = null;
    durationReportedRef.current = 0;

    const clearCaptionRetry = () => {
      if (captionRetryTimerRef.current !== null) {
        window.clearTimeout(captionRetryTimerRef.current);
        captionRetryTimerRef.current = null;
      }
    };

    const clearWaitingTimer = () => {
      if (waitingTimerRef.current !== null) {
        window.clearTimeout(waitingTimerRef.current);
        waitingTimerRef.current = null;
      }
    };

    const reportDurationIfValid = (dur: number) => {
      if (Number.isFinite(dur) && dur > 0 && Math.abs(dur - durationReportedRef.current) > 1) {
        durationReportedRef.current = dur;
        onDurationDiscoveredRef.current?.(dur);
      }
    };

    const mountedMedia = adapterRef.current;
    const persistCurrentTime = (silent = false) => {
      const adapter = adapterRef.current ?? mountedMedia;
      if (!adapter) return;
      try {
        const cur = Number.isFinite(adapter.currentTime) ? adapter.currentTime : 0;
        const dur = Number.isFinite(adapter.duration) ? adapter.duration : 0;
        reportDurationIfValid(dur);
        if (cur >= 1 && Math.floor(cur) !== Math.floor(lastSavedSecRef.current)) {
          lastSavedSecRef.current = cur;
          const reached = shouldAutoCompleteWithWatchTime({
            currentSec: cur,
            durationSec: dur,
            watchedSec: watchedSecRef.current,
          });
          if (reached) completedSentRef.current = true;
          onSaveProgressRef.current(cur, reached ? true : undefined, {
            silent: silent && !reached,
            watchedSeconds: Math.floor(watchedSecRef.current),
            durationSec: dur > 0 ? dur : undefined,
          });
        }
      } catch {
        // Ignore teardown race
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) persistCurrentTime(false);
    };
    const handlePageHide = () => persistCurrentTime(false);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);

    // Origin-checked low-level postMessage listener for YouTube iframe fallback sync
    const handlePostMessage = (event: MessageEvent) => {
      if (
        iframeRef.current &&
        event.source &&
        event.source !== iframeRef.current.contentWindow
      ) {
        return;
      }
      const payload = parseYouTubePostMessage({
        origin: event.origin,
        data: event.data,
      });
      if (!payload) return;

      const s = usePlayerStore.getState();
      if (payload.type === 'onReady') {
        isPlayerReadyRef.current = true;
        s.setAdapterReady(true);
        queue.markReady();
        applyYouTubePlaybackRate(adapterRef.current, iframeRef.current, s.playbackRate);
        return;
      }

      if (payload.type === 'infoDelivery') {
        if (payload.duration && payload.duration > 0) {
          reportDurationIfValid(payload.duration);
          s.syncTime(
            s.isPlaying ? (payload.currentTime ?? s.currentTime) : s.currentTime,
            payload.duration,
          );
        } else if (payload.currentTime !== undefined && !adapterRef.current && s.hasStarted) {
          s.syncTime(payload.currentTime, s.duration);
        }
      }

      if (payload.type === 'onStateChange' && !adapterRef.current) {
        // YouTube player states: 1 = playing, 2 = paused, 0 = ended, 3 = buffering
        if (payload.state === 1 && s.hasStarted && (s.isPlaying || !cleanEmbedMode)) {
          s.setPlayingState(true);
          s.setBuffering(false);
          s.setEndScreenVisible(false);
        } else if (payload.state === 2 && Date.now() >= s.embedSwitchGuardUntil) {
          s.setPlayingState(false);
          s.setBuffering(false);
        } else if (payload.state === 3 && s.hasStarted) {
          s.setBuffering(true);
        } else if (payload.state === 0) {
          s.setPlayingState(false);
          s.setBuffering(false);
          s.setEndScreenVisible(true);
        }
      }
    };
    window.addEventListener('message', handlePostMessage);

    const store = usePlayerStore.getState();
    store.setAdapterReady(false);
    store.setMediaTracks({
      qualityLevels: [],
      selectedQualityId: 'auto',
      audioTracks: [],
      selectedAudioTrackId: null,
    });

    store.registerEngine({
      play: () => {
        const executePlay = () => {
          const adapter = adapterRef.current;
          const s = usePlayerStore.getState();
          if (s.pendingSeekSec !== null) {
            prevTickSecRef.current = null;
            if (adapter) {
              adapter.currentTime = Math.max(0, s.pendingSeekSec);
            } else {
              postYouTubeIframeCommand(iframeRef.current, 'seekTo', [
                Math.max(0, s.pendingSeekSec),
                true,
              ]);
            }
            s.clearPendingSeek();
          }
          if (adapter) {
            const res = adapter.play();
            if (res && typeof res.catch === 'function') {
              void res.catch(() => {
                postYouTubeIframeCommand(iframeRef.current, 'playVideo');
              });
            }
          } else {
            postYouTubeIframeCommand(iframeRef.current, 'playVideo');
          }
        };

        // Call synchronously when adapter is already hydrated (mobile autoplay compliance);
        // otherwise queue until onLoadedMetadata / onReady fires.
        if (queue.isReady() && adapterRef.current) {
          try {
            executePlay();
          } catch {
            postYouTubeIframeCommand(iframeRef.current, 'playVideo');
          }
        } else {
          // Best-effort synchronous trigger for user-gesture compliance if adapter already exists
          if (adapterRef.current) {
            try {
              const res = adapterRef.current.play();
              if (res && typeof res.catch === 'function') {
                void res.catch(() => undefined);
              }
            } catch {
              // Queue below handles replay once ready
            }
          }
          queue.enqueue('play', executePlay);
        }
      },
      pause: () => {
        prevTickSecRef.current = null;
        queue.enqueue('pause', () => {
          const adapter = adapterRef.current;
          if (adapter) {
            adapter.pause();
          } else {
            postYouTubeIframeCommand(iframeRef.current, 'pauseVideo');
          }
        });
        persistCurrentTime();
      },
      seekTo: (sec) => {
        const clamped = Math.max(0, sec);
        prevTickSecRef.current = null;
        queue.enqueue('seek', () => {
          const adapter = adapterRef.current;
          if (adapter) {
            adapter.currentTime = clamped;
          } else {
            postYouTubeIframeCommand(iframeRef.current, 'seekTo', [clamped, true]);
          }
        });
      },
      setPlaybackRate: (rate) => {
        // Apply immediately for responsive feedback, and also enqueue if player is still hydrating
        applyYouTubePlaybackRate(adapterRef.current, iframeRef.current, rate);
        queue.enqueue('playbackRate', () => {
          applyYouTubePlaybackRate(adapterRef.current, iframeRef.current, rate);
        });
      },
      setVolume: (vol) => {
        const clamped = Math.max(0, Math.min(1, vol));
        queue.enqueue('volume', () => {
          const adapter = adapterRef.current;
          if (adapter) {
            adapter.volume = clamped;
          } else {
            postYouTubeIframeCommand(iframeRef.current, 'setVolume', [
              Math.round(clamped * 100),
            ]);
          }
        });
      },
      setMuted: (muted) => {
        queue.enqueue('muted', () => {
          const adapter = adapterRef.current;
          if (adapter) {
            adapter.muted = muted;
          } else {
            postYouTubeIframeCommand(iframeRef.current, muted ? 'mute' : 'unMute');
          }
        });
      },
      getLiveTime: () => {
        const adapter = adapterRef.current;
        if (!adapter) return usePlayerStore.getState().currentTime;
        try {
          const cur = adapter.currentTime;
          return Number.isFinite(cur) && cur > 0 ? cur : usePlayerStore.getState().currentTime;
        } catch {
          return usePlayerStore.getState().currentTime;
        }
      },
      setCaptions: (enabled) => {
        clearCaptionRetry();
        queue.enqueue('captions', () => {
          const prefLang = usePlayerSettingsStore.getState().captionLanguage;
          const res = applyYouTubeCaptions(adapterRef.current, enabled, prefLang);
          if (enabled && !res.applied) {
            captionRetryTimerRef.current = window.setTimeout(() => {
              if (!usePlayerStore.getState().captionsEnabled) return;
              const retryLang = usePlayerSettingsStore.getState().captionLanguage;
              const retry = applyYouTubeCaptions(adapterRef.current, true, retryLang);
              if (!retry.applied && !retry.hasTracks) {
                usePlayerStore.setState({ captionsEnabled: false });
                pushSmartToast('No captions available for this video', 'info');
              }
            }, 650);
          }
        });
      },
    });

    // High-precision 250ms heartbeat for smooth scrub sync, genuine watch-time tracking, A-B loop wrap, and end interception
    const pollTimer = window.setInterval(() => {
      const adapter = adapterRef.current;
      if (!adapter) return;
      const s = usePlayerStore.getState();
      if (!s.isPlaying) {
        prevTickSecRef.current = null;
        return;
      }

      let cur = 0;
      let dur = s.duration;
      try {
        cur = Number.isFinite(adapter.currentTime) ? adapter.currentTime : 0;
        dur = Number.isFinite(adapter.duration) ? adapter.duration : s.duration;
      } catch {
        return;
      }
      if (cur === 0 && s.pendingSeekSec !== null && s.pendingSeekSec > 0) {
        return;
      }
      reportDurationIfValid(dur);
      s.syncTime(cur, dur);

      const maxStep = Math.max(1.5, (s.playbackRate || 1) * 1.4);
      watchedSecRef.current += accumulateWatchedDelta(prevTickSecRef.current, cur, maxStep);
      prevTickSecRef.current = cur;

      const loopTarget = resolveAbLoopTarget(cur, s.abLoop.a, s.abLoop.b);
      if (loopTarget !== null) {
        prevTickSecRef.current = null;
        try {
          adapter.currentTime = loopTarget;
        } catch {
          postYouTubeIframeCommand(iframeRef.current, 'seekTo', [loopTarget, true]);
        }
        s.syncTime(loopTarget, dur);
        return;
      }

      const effectiveWatchedSec = watchedSecRef.current;

      if (
        !completedSentRef.current &&
        shouldAutoCompleteWithWatchTime({
          currentSec: cur,
          durationSec: dur,
          watchedSec: effectiveWatchedSec,
        })
      ) {
        completedSentRef.current = true;
        onSaveProgressRef.current(cur, true, {
          silent: false,
          watchedSeconds: Math.floor(effectiveWatchedSec),
          durationSec: dur > 0 ? dur : undefined,
        });
      }

    }, 250);

    const autoSaveTimer = window.setInterval(() => persistCurrentTime(true), 3000);

    return () => {
      queue.reset();
      clearCaptionRetry();
      clearWaitingTimer();
      window.removeEventListener('message', handlePostMessage);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
      window.clearInterval(pollTimer);
      window.clearInterval(autoSaveTimer);
      persistCurrentTime(false);
      const latest = usePlayerStore.getState();
      latest.setAdapterReady(false);
      latest.registerEngine(null);
    };
  }, [youtubeId, cleanEmbedMode]);

  return (
    <div
      data-testid="yt-frame-wrapper"
      data-clean-embed={cleanEmbedMode ? 'true' : 'false'}
      className={
        cleanEmbedMode
          ? 'pointer-events-none absolute inset-0 h-full w-full'
          : 'pointer-events-auto absolute inset-0 h-full w-full'
      }
    >
      <YouTubeVideo
        key={cleanEmbedMode ? 'locus-yt-shield' : 'locus-yt-native'}
        ref={iframeRef}
        mediaRef={adapterRef}
        source={ytSource}
        controls={!cleanEmbedMode}
        playsInline
        preload="metadata"
        autoPlay={initialPlayerPrefs.autoPlay}
        onLoadedMetadata={() => {
          const adapter = adapterRef.current;
          if (!adapter) return;
          isPlayerReadyRef.current = true;
          const s = usePlayerStore.getState();
          const prefs = usePlayerSettingsStore.getState();
          const ytEngine = adapter.engine as YouTubeIframeApiPlayer | null;
          if (ytEngine && apiChangeBoundForRef.current !== ytEngine) {
            apiChangeBoundForRef.current = ytEngine;
            ytEngine.addEventListener?.('onApiChange', () => {
              captionsReadyRef.current = true;
              const latest = usePlayerStore.getState();
              const latestPrefs = usePlayerSettingsStore.getState();
              applyYouTubeCaptions(
                adapterRef.current,
                Boolean(latest.captionsEnabled),
                latestPrefs.captionLanguage,
              );
            });
            adapter.textTracks.addEventListener('addtrack', () => {
              captionsReadyRef.current = true;
              const latest = usePlayerStore.getState();
              if (latest.captionsEnabled) {
                applyYouTubeCaptions(
                  adapterRef.current,
                  true,
                  usePlayerSettingsStore.getState().captionLanguage,
                );
              }
            });
          }

          const dur = Number.isFinite(adapter.duration) ? adapter.duration : 0;
          if (dur > 0) {
            s.syncTime(s.pendingSeekSec ?? s.currentTime, dur);
            if (Math.abs(dur - durationReportedRef.current) > 1) {
              durationReportedRef.current = dur;
              onDurationDiscoveredRef.current?.(dur);
            }
          }
          try {
            applyYouTubePlaybackRate(adapter, iframeRef.current, s.playbackRate);
            adapter.volume = s.volume;
            adapter.muted = s.isMuted;

            const resumeTarget =
              s.pendingSeekSec !== null
                ? Math.max(0, s.pendingSeekSec)
                : s.currentTime > 1 && (!Number.isFinite(adapter.currentTime) || adapter.currentTime < 1)
                  ? s.currentTime
                  : null;
            if (resumeTarget !== null) {
              adapter.currentTime = resumeTarget;
              if (s.hasStarted && s.pendingSeekSec !== null) {
                s.clearPendingSeek();
              }
            }
            applyYouTubeCaptions(adapter, Boolean(s.captionsEnabled), prefs.captionLanguage);
          } catch {
            // Queue flush below will retry if needed
          }

          s.setAdapterReady(true);
          commandQueueRef.current.markReady();

          if (!usePlayerStore.getState().isPlaying) {
            adapter.pause();
            postYouTubeIframeCommand(iframeRef.current, 'pauseVideo');
          } else if (s.hasStarted && adapter.paused) {
            void adapter.play().catch(() => undefined);
          }
        }}
        onDurationChange={() => {
          const adapter = adapterRef.current;
          if (!adapter) return;
          const dur = Number.isFinite(adapter.duration) ? adapter.duration : 0;
          if (dur > 0) {
            const s = usePlayerStore.getState();
            s.syncTime(s.currentTime, dur);
            if (Math.abs(dur - durationReportedRef.current) > 1) {
              durationReportedRef.current = dur;
              onDurationDiscoveredRef.current?.(dur);
            }
          }
        }}
        onPlay={() => {
          if (waitingTimerRef.current !== null) {
            window.clearTimeout(waitingTimerRef.current);
            waitingTimerRef.current = null;
          }
          const s = usePlayerStore.getState();
          if (!s.hasStarted || (cleanEmbedMode && !s.isPlaying)) {
            adapterRef.current?.pause();
            s.setPlayingState(false);
            s.setBuffering(false);
            return;
          }
          s.setAdapterReady(true);
          commandQueueRef.current.markReady();
          applyYouTubePlaybackRate(adapterRef.current, iframeRef.current, s.playbackRate);
          if (adapterRef.current) {
            const cur = adapterRef.current.currentTime;
            const target =
              s.pendingSeekSec !== null
                ? Math.max(0, s.pendingSeekSec)
                : s.currentTime > 2 && (!Number.isFinite(cur) || cur < 1)
                  ? s.currentTime
                  : null;
            if (target !== null && (!Number.isFinite(cur) || Math.abs(cur - target) > 2)) {
              adapterRef.current.currentTime = target;
            }
            if (s.pendingSeekSec !== null) {
              s.clearPendingSeek();
            }
          }
          s.setPlayingState(true);
          s.setBuffering(false);
          s.setEndScreenVisible(false);
        }}
        onPlaying={() => {
          if (waitingTimerRef.current !== null) {
            window.clearTimeout(waitingTimerRef.current);
            waitingTimerRef.current = null;
          }
          const s = usePlayerStore.getState();
          if (!s.hasStarted || (cleanEmbedMode && !s.isPlaying)) return;
          s.setPlayingState(true);
          s.setBuffering(false);
          applyYouTubePlaybackRate(adapterRef.current, iframeRef.current, s.playbackRate);
          applyYouTubeCaptions(
            adapterRef.current,
            Boolean(s.captionsEnabled),
            usePlayerSettingsStore.getState().captionLanguage,
          );
        }}
        onWaiting={() => {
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
        }}
        onPause={() => {
          if (waitingTimerRef.current !== null) {
            window.clearTimeout(waitingTimerRef.current);
            waitingTimerRef.current = null;
          }
          prevTickSecRef.current = null;
          const adapter = adapterRef.current;
          const s = usePlayerStore.getState();
          if (Date.now() < s.embedSwitchGuardUntil) {
            return;
          }
          s.setPlayingState(false);
          s.setBuffering(false);
          if (adapter) {
            const cur = Number.isFinite(adapter.currentTime) ? adapter.currentTime : 0;
            const dur = Number.isFinite(adapter.duration) ? adapter.duration : s.duration;
            if (cur >= 1 && Math.floor(cur) !== Math.floor(lastSavedSecRef.current)) {
              lastSavedSecRef.current = cur;
              const done = shouldAutoCompleteWithWatchTime({
                currentSec: cur,
                durationSec: dur,
                watchedSec: watchedSecRef.current,
              });
              if (done) completedSentRef.current = true;
              onSaveProgressRef.current(cur, done ? true : undefined, {
                silent: false,
                watchedSeconds: Math.floor(watchedSecRef.current),
                durationSec: dur > 0 ? dur : undefined,
              });
            }
          }
        }}
        onEnded={() => {
          if (waitingTimerRef.current !== null) {
            window.clearTimeout(waitingTimerRef.current);
            waitingTimerRef.current = null;
          }
          prevTickSecRef.current = null;
          const adapter = adapterRef.current;
          const s = usePlayerStore.getState();
          const dur =
            adapter && Number.isFinite(adapter.duration) && adapter.duration > 0
              ? adapter.duration
              : s.duration;
          if (dur > 0) s.syncTime(dur, dur);
          s.setPlayingState(false);
          s.setBuffering(false);
          s.setEndScreenVisible(true);
          const effectiveWatchedSec = watchedSecRef.current;
          const earnedComplete =
            completedSentRef.current ||
            shouldAutoCompleteWithWatchTime({
              currentSec: dur,
              durationSec: dur,
              watchedSec: effectiveWatchedSec,
              ended: true,
            });
          if (earnedComplete) completedSentRef.current = true;
          onSaveProgressRef.current(dur, earnedComplete ? true : undefined, {
            silent: false,
            watchedSeconds: Math.floor(effectiveWatchedSec),
            durationSec: dur > 0 ? dur : undefined,
          });
        }}
      />
    </div>
  );
});
