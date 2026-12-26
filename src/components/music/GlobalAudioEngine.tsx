import { useEffect, useRef, useState } from 'react';
import { ambientAudio } from '@/lib/ambientAudio';
import { useMusicStore } from '@/stores/useMusicStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';

interface YtAudioPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  loadVideoById: (videoId: string) => void;
  cueVideoById: (videoId: string) => void;
  loadPlaylist?: (opts: { listType: string; list: string }) => void;
  destroy: () => void;
}

interface YtGlobalNamespace {
  Player: new (
    element: HTMLElement | string,
    config: {
      height?: string | number;
      width?: string | number;
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YtAudioPlayerInstance }) => void;
        onStateChange?: (event: {
          data: number;
          target: YtAudioPlayerInstance;
        }) => void;
      };
    },
  ) => YtAudioPlayerInstance;
  PlayerState?: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
  };
}

interface SlotRect {
  top: number;
  left: number;
  width: number;
  height: number;
  zIndex: number;
}

let ytScriptPromise: Promise<YtGlobalNamespace | null> | null = null;

function loadYouTubeIframeApi(): Promise<YtGlobalNamespace | null> {
  if (typeof window === 'undefined') {
    return Promise.resolve(null);
  }
  const win = window as unknown as {
    YT?: YtGlobalNamespace;
    onYouTubeIframeAPIReady?: () => void;
  };
  if (win.YT?.Player) {
    return Promise.resolve(win.YT);
  }
  if (ytScriptPromise) {
    return ytScriptPromise;
  }

  ytScriptPromise = new Promise<YtGlobalNamespace | null>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]',
    );
    const prevReady = win.onYouTubeIframeAPIReady;
    const finish = () => {
      resolve(win.YT?.Player ? win.YT : null);
    };

    win.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      finish();
    };

    if (!existing) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => resolve(null);
      document.head.appendChild(tag);
    } else {
      let tries = 0;
      const poll = window.setInterval(() => {
        tries += 1;
        if (win.YT?.Player) {
          window.clearInterval(poll);
          finish();
        } else if (tries > 40) {
          window.clearInterval(poll);
          resolve(null);
        }
      }, 150);
    }
  });

  return ytScriptPromise;
}

/**
 * Persistent global singleton mounted outside the workspace-keyed stage.
 * - Guarantees 0ms audio interruption across workspace switches and route changes.
 * - Drives all 3 sources: Web Audio Focus Soundscapes, Dexie Local Audio Blobs,
 *   and a compliant minimum 200x200px YouTube / YouTube Music IFrame player that
 *   docks seamlessly into either the expanded Dynamic Island Music Card or the
 *   Music Studio Now Playing stage without ever reloading the iframe.
 * - Drives the single global 1-second Pomodoro ticker.
 */
export function GlobalAudioEngine() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ytHostRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YtAudioPlayerInstance | null>(null);
  const ytReadyRef = useRef(false);
  const loadedYtIdRef = useRef<string | null>(null);
  const loadedAudioTrackIdRef = useRef<string | null>(null);
  const pendingRestoreSeekRef = useRef<{ trackId: string; sec: number } | null>(
    null,
  );

  const activeTrackId = useMusicStore((s) => s.activeTrackId);
  const activeTrack = useMusicStore((s) =>
    s.activeTrackId ? s.tracksById[s.activeTrackId] ?? null : null,
  );
  const isPlaying = useMusicStore((s) => s.isPlaying);
  const volume = useMusicStore((s) => s.volume);
  const isMuted = useMusicStore((s) => s.isMuted);
  const ytSlotIslandEl = useMusicStore((s) => s.ytSlotIslandEl);
  const ytSlotStudioEl = useMusicStore((s) => s.ytSlotStudioEl);
  const registerEngine = useMusicStore((s) => s.registerEngine);
  const syncProgress = useMusicStore((s) => s.syncProgress);
  const setPlayingState = useMusicStore((s) => s.setPlayingState);
  const resolveTrackAudioUrl = useMusicStore((s) => s.resolveTrackAudioUrl);
  const persistPlaybackSnapshot = useMusicStore(
    (s) => s.persistPlaybackSnapshot,
  );

  const isPomodoroRunning = usePomodoroStore((s) => s.isRunning);
  const tickPomodoro = usePomodoroStore((s) => s.tick);

  const ytParkingRef = useRef<HTMLDivElement | null>(null);
  const ytWrapperRef = useRef<HTMLDivElement | null>(null);
  const [slotRect, setSlotRect] = useState<SlotRect | null>(null);
  const [isReparented, setIsReparented] = useState(false);

  const isYouTubeTrack = Boolean(
    activeTrack &&
      activeTrack.source_type === 'youtube' &&
      (activeTrack.youtube_id || activeTrack.playlist_id),
  );

  // Mount YouTube player directly inside the cassette window slot (or Island slot) when active,
  // and park inside the hidden audio-keepalive container when navigating away.
  useEffect(() => {
    const targetEl = isYouTubeTrack
      ? ytSlotIslandEl ?? ytSlotStudioEl
      : null;
    const wrapperEl = ytWrapperRef.current;
    const parkingEl = ytParkingRef.current;

    const tryAtomicMove = (dest: HTMLElement | null): boolean => {
      if (!wrapperEl || !dest) return false;
      if (wrapperEl.parentElement === dest) return true;
      const destWithMove = dest as unknown as {
        moveBefore?: (node: Node, child: Node | null) => void;
      };
      if (
        wrapperEl.isConnected &&
        dest.isConnected &&
        typeof destWithMove.moveBefore === 'function'
      ) {
        try {
          destWithMove.moveBefore(wrapperEl, null);
          return wrapperEl.parentElement === dest;
        } catch {
          return false;
        }
      }
      // If the YouTube iframe hasn't been instantiated yet, standard appendChild is safe
      if (!ytPlayerRef.current && dest.isConnected) {
        try {
          dest.appendChild(wrapperEl);
          return wrapperEl.parentElement === dest;
        } catch {
          return false;
        }
      }
      return false;
    };

    if (!targetEl) {
      if (parkingEl) {
        tryAtomicMove(parkingEl);
      }
      setIsReparented(false);
      setSlotRect(null);
      return;
    }

    if (tryAtomicMove(targetEl)) {
      setIsReparented(true);
      setSlotRect(null);
      return () => {
        if (parkingEl && wrapperEl && wrapperEl.parentElement !== parkingEl) {
          tryAtomicMove(parkingEl);
        }
      };
    }

    setIsReparented(false);
    const isIslandTarget = targetEl === ytSlotIslandEl;
    const zIndex = isIslandTarget ? 60 : 8;

    const measure = () => {
      const rect = targetEl.getBoundingClientRect();
      const visibleInStage =
        isIslandTarget ||
        (rect.top >= 64 && rect.bottom <= window.innerHeight + 24);
      if (rect.width >= 180 && rect.height >= 180 && visibleInStage) {
        setSlotRect({
          top: Math.round(rect.top),
          left: Math.round(rect.left),
          width: Math.max(200, Math.round(rect.width)),
          height: Math.max(200, Math.round(rect.height)),
          zIndex,
        });
      } else {
        setSlotRect(null);
      }
    };

    measure();
    let rafId = 0;
    const startTs = performance.now();
    const trackSpring = (now: number) => {
      measure();
      if (now - startTs < 520) {
        rafId = window.requestAnimationFrame(trackSpring);
      }
    };
    rafId = window.requestAnimationFrame(trackSpring);
    const settleTimer = window.setTimeout(measure, 580);

    const ro = new ResizeObserver(measure);
    ro.observe(targetEl);
    window.addEventListener('resize', measure, { passive: true });
    window.addEventListener('scroll', measure, { passive: true, capture: true });
    window.addEventListener('locus-yt-remeasure', measure);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(settleTimer);
      ro.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, { capture: true });
      window.removeEventListener('locus-yt-remeasure', measure);
    };
  }, [isYouTubeTrack, ytSlotIslandEl, ytSlotStudioEl]);

  // 1. Single global 1-second Pomodoro ticker (works across every route including /study)
  useEffect(() => {
    if (!isPomodoroRunning) {
      return;
    }
    tickPomodoro();
    const id = window.setInterval(() => {
      tickPomodoro();
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPomodoroRunning, tickPomodoro]);

  // 2. Register unified imperative MusicEngineHandle
  useEffect(() => {
    registerEngine({
      play: () => {
        const state = useMusicStore.getState();
        const track = state.activeTrackId
          ? state.tracksById[state.activeTrackId]
          : null;
        if (!track) return;

        if (track.ambient_id) {
          audioRef.current?.pause();
          try {
            ytPlayerRef.current?.pauseVideo();
          } catch {
            // ignore
          }
          ambientAudio.playSoundscape(
            track.ambient_id,
            state.volume,
            state.isMuted,
          );
          return;
        }

        ambientAudio.pauseSoundscape();

        if (track.source_type === 'youtube') {
          audioRef.current?.pause();
          if (ytReadyRef.current && ytPlayerRef.current) {
            try {
              ytPlayerRef.current.playVideo();
            } catch {
              // ignore autoplay restriction
            }
          }
        } else if (audioRef.current) {
          try {
            ytPlayerRef.current?.pauseVideo();
          } catch {
            // ignore
          }
          void audioRef.current.play().catch(() => {
            // Browser blocked autoplay until user interacts
          });
        }
      },
      pause: () => {
        ambientAudio.pauseSoundscape();
        audioRef.current?.pause();
        if (ytReadyRef.current && ytPlayerRef.current) {
          try {
            ytPlayerRef.current.pauseVideo();
          } catch {
            // ignore
          }
        }
      },
      seekTo: (seconds) => {
        const state = useMusicStore.getState();
        const track = state.activeTrackId
          ? state.tracksById[state.activeTrackId]
          : null;
        if (!track || track.ambient_id) return;

        if (track.source_type === 'youtube') {
          if (ytReadyRef.current && ytPlayerRef.current) {
            try {
              ytPlayerRef.current.seekTo(seconds, true);
            } catch {
              // ignore
            }
          }
        } else if (audioRef.current) {
          audioRef.current.currentTime = seconds;
        }
      },
      setVolume: (vol) => {
        ambientAudio.setSoundscapeVolume(vol);
        if (audioRef.current) {
          audioRef.current.volume = vol;
        }
        if (ytReadyRef.current && ytPlayerRef.current) {
          try {
            ytPlayerRef.current.setVolume(Math.round(vol * 100));
          } catch {
            // ignore
          }
        }
      },
      setMuted: (muted) => {
        ambientAudio.setSoundscapeMuted(muted);
        if (audioRef.current) {
          audioRef.current.muted = muted;
        }
        if (ytReadyRef.current && ytPlayerRef.current) {
          try {
            if (muted) ytPlayerRef.current.mute();
            else ytPlayerRef.current.unMute();
          } catch {
            // ignore
          }
        }
      },
    });

    return () => {
      registerEngine(null);
    };
  }, [registerEngine]);

  // 3. Synchronize active track source (Web Audio Soundscape, HTML5 <audio>, or compliant 200x200px YouTube IFrame)
  useEffect(() => {
    let cancelled = false;
    const audio = audioRef.current;

    if (!activeTrack) {
      ambientAudio.pauseSoundscape();
      audio?.pause();
      try {
        ytPlayerRef.current?.pauseVideo();
      } catch {
        // ignore
      }
      return;
    }

    // Source 1: Built-In Offline Web Audio Focus Soundscape
    if (activeTrack.ambient_id) {
      audio?.pause();
      try {
        ytPlayerRef.current?.pauseVideo();
      } catch {
        // ignore
      }
      if (isPlaying) {
        ambientAudio.playSoundscape(activeTrack.ambient_id, volume, isMuted);
      } else {
        ambientAudio.pauseSoundscape();
      }
      return;
    }

    ambientAudio.pauseSoundscape();

    // Source 3: Local Dexie Blob or Direct Web Audio Stream
    if (activeTrack.source_type === 'supabase') {
      try {
        ytPlayerRef.current?.pauseVideo();
      } catch {
        // ignore
      }

      if (loadedAudioTrackIdRef.current !== activeTrack.id) {
        loadedAudioTrackIdRef.current = activeTrack.id;
        const savedSec = useMusicStore.getState().currentTime;
        if (savedSec > 0) {
          pendingRestoreSeekRef.current = {
            trackId: activeTrack.id,
            sec: savedSec,
          };
        }
        void resolveTrackAudioUrl(activeTrack).then((url) => {
          if (cancelled || !audio || !url) return;
          audio.src = url;
          audio.volume = useMusicStore.getState().volume;
          audio.muted = useMusicStore.getState().isMuted;
          if (url.startsWith('blob:')) {
            ambientAudio.attachMediaElement(audio);
          }
          if (useMusicStore.getState().isPlaying) {
            void audio.play().catch(() => undefined);
          }
        });
      } else if (audio) {
        audio.volume = volume;
        audio.muted = isMuted;
        if (isPlaying && audio.paused) {
          if (audio.src.startsWith('blob:')) {
            ambientAudio.attachMediaElement(audio);
          }
          void audio.play().catch(() => undefined);
        } else if (!isPlaying && !audio.paused) {
          audio.pause();
        }
      }
      return;
    }

    // Source 2: YouTube / YouTube Music Track or Playlist (compliant >= 200x200px IFrame)
    audio?.pause();
    const targetYtId = activeTrack.youtube_id;
    const targetPlaylistId = activeTrack.playlist_id;
    if (!targetYtId && !targetPlaylistId) {
      return;
    }

    // Lazily boot YouTube IFrame player when user plays or a visible slot is active
    if (!isPlaying && !ytPlayerRef.current && !ytSlotIslandEl && !ytSlotStudioEl) {
      return;
    }

    void loadYouTubeIframeApi().then((YT) => {
      if (cancelled || !YT || !ytHostRef.current) return;

      if (!ytPlayerRef.current) {
        ytPlayerRef.current = new YT.Player(ytHostRef.current, {
          height: '200',
          width: '200',
          videoId: targetYtId ?? undefined,
          playerVars: {
            autoplay: useMusicStore.getState().isPlaying ? 1 : 0,
            controls: 0,
            fs: 0,
            disablekb: 1,
            modestbranding: 1,
            iv_load_policy: 3,
            rel: 0,
            playsinline: 1,
            ...(targetPlaylistId && !targetYtId
              ? { listType: 'playlist', list: targetPlaylistId }
              : {}),
          },
          events: {
            onReady: (ev) => {
              ytReadyRef.current = true;
              loadedYtIdRef.current = targetYtId ?? targetPlaylistId ?? null;
              const st = useMusicStore.getState();
              ev.target.setVolume(Math.round(st.volume * 100));
              if (st.isMuted) ev.target.mute();
              else ev.target.unMute();
              if (st.currentTime > 0 && st.activeTrackId === activeTrack.id) {
                try {
                  ev.target.seekTo(st.currentTime, true);
                } catch {
                  // ignore
                }
              }
              if (st.isPlaying) {
                ev.target.playVideo();
              }
            },
            onStateChange: (ev) => {
              // 0 = ENDED, 1 = PLAYING, 2 = PAUSED
              if (ev.data === 0) {
                const st = useMusicStore.getState();
                if (st.repeatMode === 'one') {
                  ev.target.seekTo(0, true);
                  ev.target.playVideo();
                } else {
                  st.nextTrack();
                }
              } else if (ev.data === 1) {
                setPlayingState(true);
              } else if (ev.data === 2) {
                if (useMusicStore.getState().activeTrackId === activeTrackId) {
                  setPlayingState(false);
                }
              }
            },
          },
        });
        return;
      }

      if (ytReadyRef.current) {
        const key = targetYtId ?? targetPlaylistId ?? null;
        if (key && loadedYtIdRef.current !== key) {
          loadedYtIdRef.current = key;
          const st = useMusicStore.getState();
          try {
            if (targetYtId) {
              if (isPlaying) ytPlayerRef.current.loadVideoById(targetYtId);
              else ytPlayerRef.current.cueVideoById(targetYtId);
              if (st.currentTime > 0 && st.activeTrackId === activeTrack.id) {
                ytPlayerRef.current.seekTo(st.currentTime, true);
              }
            } else if (targetPlaylistId && ytPlayerRef.current.loadPlaylist) {
              ytPlayerRef.current.loadPlaylist({
                listType: 'playlist',
                list: targetPlaylistId,
              });
            }
          } catch {
            // ignore
          }
        } else {
          try {
            if (isPlaying) ytPlayerRef.current.playVideo();
            else ytPlayerRef.current.pauseVideo();
          } catch {
            // ignore
          }
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    activeTrack,
    activeTrackId,
    isPlaying,
    isMuted,
    volume,
    ytSlotIslandEl,
    ytSlotStudioEl,
    resolveTrackAudioUrl,
    setPlayingState,
  ]);

  // 4. Sync volume/mute updates without reloading track
  useEffect(() => {
    ambientAudio.setSoundscapeVolume(volume);
    ambientAudio.setSoundscapeMuted(isMuted);
    if (audioRef.current) {
      audioRef.current.volume = volume;
      audioRef.current.muted = isMuted;
    }
    if (ytReadyRef.current && ytPlayerRef.current) {
      try {
        ytPlayerRef.current.setVolume(Math.round(volume * 100));
        if (isMuted) ytPlayerRef.current.mute();
        else ytPlayerRef.current.unMute();
      } catch {
        // ignore
      }
    }
  }, [volume, isMuted]);

  // 5. Atomic 1-second progress polling (only when playing non-ambient tracks)
  useEffect(() => {
    if (!isPlaying || !activeTrack || activeTrack.ambient_id) {
      return;
    }

    const id = window.setInterval(() => {
      if (activeTrack.source_type === 'youtube') {
        if (ytReadyRef.current && ytPlayerRef.current) {
          try {
            const cur = ytPlayerRef.current.getCurrentTime();
            const dur = ytPlayerRef.current.getDuration();
            const isLiveStream = Number.isFinite(dur) && dur > 86400;
            if (Number.isFinite(cur)) {
              syncProgress(
                isLiveStream ? 0 : cur,
                isLiveStream ? 0 : Number.isFinite(dur) ? dur : 0,
              );
            }
          } catch {
            // ignore
          }
        }
      } else if (audioRef.current) {
        const cur = audioRef.current.currentTime;
        const dur = audioRef.current.duration;
        syncProgress(
          Number.isFinite(cur) ? cur : 0,
          Number.isFinite(dur) ? dur : 0,
        );
      }
    }, 1000);

    return () => window.clearInterval(id);
  }, [isPlaying, activeTrack, syncProgress]);

  // 6. Flush playback snapshot on visibilitychange (hidden) and beforeunload
  useEffect(() => {
    const flushPlayback = () => {
      const st = useMusicStore.getState();
      const track = st.activeTrackId ? st.tracksById[st.activeTrackId] : null;
      if (track && !track.ambient_id) {
        if (track.source_type === 'youtube') {
          if (ytReadyRef.current && ytPlayerRef.current) {
            try {
              const cur = ytPlayerRef.current.getCurrentTime();
              const dur = ytPlayerRef.current.getDuration();
              const isLiveStream = Number.isFinite(dur) && dur > 86400;
              if (Number.isFinite(cur) && !isLiveStream) {
                syncProgress(cur, Number.isFinite(dur) ? dur : 0);
              }
            } catch {
              // ignore
            }
          }
        } else if (audioRef.current) {
          const cur = audioRef.current.currentTime;
          const dur = audioRef.current.duration;
          if (Number.isFinite(cur) && cur >= 0) {
            syncProgress(cur, Number.isFinite(dur) ? dur : 0);
          }
        }
      }
      persistPlaybackSnapshot();
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushPlayback();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', flushPlayback);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', flushPlayback);
    };
  }, [syncProgress, persistPlaybackSnapshot]);

  const isDocked = isReparented || Boolean(slotRect);

  const ytDockedStyle: React.CSSProperties = isReparented
    ? {
        position: 'relative',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        minWidth: 200,
        minHeight: 200,
        zIndex: 1,
        opacity: 1,
        pointerEvents: 'auto',
      }
    : slotRect
      ? {
          position: 'fixed',
          top: slotRect.top,
          left: slotRect.left,
          width: slotRect.width,
          height: slotRect.height,
          zIndex: slotRect.zIndex,
          opacity: 1,
          pointerEvents: 'auto',
        }
      : {
          position: 'fixed',
          bottom: 0,
          right: 0,
          width: 200,
          height: 200,
          zIndex: -10,
          opacity: 0,
          pointerEvents: 'none',
        };

  return (
    <>
      <audio
        ref={audioRef}
        preload="metadata"
        className="hidden"
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          const pending = pendingRestoreSeekRef.current;
          const curTrackId = useMusicStore.getState().activeTrackId;
          if (
            pending &&
            pending.trackId === curTrackId &&
            pending.sec > 0 &&
            Number.isFinite(el.duration) &&
            pending.sec < el.duration
          ) {
            el.currentTime = pending.sec;
            pendingRestoreSeekRef.current = null;
            syncProgress(pending.sec, el.duration);
            return;
          }
          pendingRestoreSeekRef.current = null;
          if (Number.isFinite(el.duration)) {
            syncProgress(el.currentTime, el.duration);
          }
        }}
        onEnded={() => {
          const st = useMusicStore.getState();
          if (st.repeatMode === 'one' && audioRef.current) {
            audioRef.current.currentTime = 0;
            void audioRef.current.play().catch(() => undefined);
          } else {
            st.nextTrack();
          }
        }}
      />

      {/* Hidden audio-keepalive parking host + Compliant >=200x200px Persistent YouTube IFrame Container */}
      <div
        id="locus-global-yt-parking"
        ref={ytParkingRef}
        className="pointer-events-none fixed right-0 bottom-0 -z-10 h-0 w-0 overflow-visible"
      >
        <div
          id="locus-global-yt-wrapper"
          ref={ytWrapperRef}
          data-testid="global-yt-iframe-host"
          data-yt-docked={isDocked ? 'true' : 'false'}
          style={ytDockedStyle}
          className="overflow-hidden rounded-locus-sm border border-[var(--border-subtle)] bg-black/90 shadow-lg [&_iframe]:h-full [&_iframe]:w-full"
        >
          <div id="locus-global-yt-audio" ref={ytHostRef} className="h-full w-full" />
        </div>
      </div>
    </>
  );
}
