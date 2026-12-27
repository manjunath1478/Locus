import { create } from 'zustand';
import {
  CLEAN_EMBED_MODE,
  type PlayerAudioTrackOption,
  type PlayerQualityOption,
} from '@/lib/playerReliability';
import { usePlayerSettingsStore } from '@/stores/playerSettingsStore';
import { debouncedStorage } from '@/lib/storage/debouncedStorage';
import type { BatchVideo, VideoSourceType } from '@/types/database';

export interface AbLoopState {
  a: number | null;
  b: number | null;
}

export interface PlayerEngineHandle {
  play: () => void;
  pause: () => void;
  seekTo: (seconds: number) => void;
  setPlaybackRate: (rate: number) => void;
  setVolume: (volume: number) => void;
  setMuted: (muted: boolean) => void;
  setCaptions?: (enabled: boolean) => void;
  setQualityLevel?: (qualityId: string) => void;
  setAudioTrack?: (trackId: string) => void;
  getLiveTime?: () => number;
}

const PLAYER_SPEED_STORAGE_KEY = 'locus_player_playback_rate_v1';

function speedKey(batchId?:string){return batchId ? PLAYER_SPEED_STORAGE_KEY+':'+batchId : PLAYER_SPEED_STORAGE_KEY;}

function readStoredPlaybackRate(batchId?: string): number {
  const { defaultSpeed, rememberSpeedPerCourse } = usePlayerSettingsStore.getState();
  const fallback =
    Number.isFinite(defaultSpeed) && defaultSpeed >= 0.5 && defaultSpeed <= 2
      ? defaultSpeed
      : 1;
  if (!rememberSpeedPerCourse) return fallback;
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = debouncedStorage.getItem(speedKey(batchId)) as string | null;
    if (!raw) return fallback;
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 0.5 && parsed <= 2) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return fallback;
}

export const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;

export interface ActiveTrackMeta {
  batchId: string;
  batchTitle: string;
  videoId: string;
  title: string;
  sourceType: VideoSourceType;
  youtubeId: string | null;
  storagePath: string | null;
  localUrl: string | null;
  durationSec: number;
  lastWatchedSec: number;
  linkedMaterialId: string | null;
}

interface PlayerState {
  activeTrack: ActiveTrackMeta | null;
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  hasStarted: boolean;
  isBuffering: boolean;
  playbackRate: number;
  savedRateBeforeHold: number | null;
  volume: number;
  isMuted: boolean;
  captionsEnabled: boolean;
  isTheater: boolean;
  isFullscreen: boolean;
  cleanEmbedMode: boolean;
  abLoop: AbLoopState;
  lastRewind?: {from:number;to:number};
  isMiniPlayer: boolean;
  isPdfSplitOpen: boolean;
  autoPauseWhileTyping: boolean;
  endScreenVisible: boolean;
  pendingSeekSec: number | null;
  embedSwitchGuardUntil: number;
  pomodoroPausedNotice: string | null;
  isAdapterReady: boolean;
  qualityLevels: PlayerQualityOption[];
  selectedQualityId: string;
  audioTracks: PlayerAudioTrackOption[];
  selectedAudioTrackId: string | null;
  engine: PlayerEngineHandle | null;

  loadTrack: (
    meta: ActiveTrackMeta,
    options?: { startSec?: number; autoPlay?: boolean; keepMiniPlayer?: boolean },
  ) => void;
  clearTrack: () => void;
  registerEngine: (handle: PlayerEngineHandle | null) => void;
  syncTime: (currentTime: number, duration?: number) => void;
  setPlayingState: (isPlaying: boolean) => void;
  setBuffering: (isBuffering: boolean) => void;
  setHasStarted: (started: boolean) => void;
  setEndScreenVisible: (visible: boolean) => void;
  clearPendingSeek: () => void;
  setAdapterReady: (ready: boolean) => void;
  setMediaTracks: (tracks: {
    qualityLevels?: PlayerQualityOption[];
    selectedQualityId?: string;
    audioTracks?: PlayerAudioTrackOption[];
    selectedAudioTrackId?: string | null;
  }) => void;
  selectQualityLevel: (qualityId: string) => void;
  selectAudioTrack: (trackId: string) => void;

  // Imperative controls (work from both LocusPlayer and Floating MiniPlayer)
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  seekTo: (seconds: number) => void;
  seekRelative: (deltaSec: number) => void;
  setPlaybackRate: (rate: number) => void;
  stepPlaybackRate: (delta: -1 | 1) => void;
  startTempTwoX: () => void;
  endTempTwoX: () => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  toggleCaptions: () => void;
  setCaptionsEnabled: (enabled: boolean) => void;
  toggleTheater: () => void;
  setFullscreen: (fs: boolean) => void;
  setCleanEmbedMode: (clean: boolean) => void;
  toggleCleanEmbedMode: () => void;

  // A-B Concept Loop
  setLoopA: (sec?: number) => void;
  setLoopB: (sec?: number) => void;
  clearAbLoop: () => void;

  // Layout & Interconnections
  setMiniPlayer: (open: boolean) => void;
  toggleMiniPlayer: () => void;
  setPdfSplitOpen: (open: boolean) => void;
  togglePdfSplitOpen: () => void;
  setAutoPauseWhileTyping: (enabled: boolean) => void;

  // Called by Phase 5's Pomodoro timer when a sprint ends or switches to break
  pauseForPomodoro: (reason?: string) => void;
  clearPomodoroNotice: () => void;
}

export function buildActiveTrackMeta(
  batchId: string,
  batchTitle: string,
  video: BatchVideo,
  localUrl: string | null = null,
): ActiveTrackMeta {
  return {
    batchId,
    batchTitle,
    videoId: video.id,
    title: video.title,
    sourceType: video.source_type,
    youtubeId: video.youtube_id,
    storagePath: video.storage_path,
    localUrl,
    durationSec: video.duration_sec,
    lastWatchedSec: video.last_watched_sec,
    linkedMaterialId: video.linked_material_id,
  };
}

export const usePlayerStore = create<PlayerState>((set, get) => ({
  activeTrack: null,
  currentTime: 0,
  duration: 0,
  isPlaying: false,
  hasStarted: false,
  isBuffering: false,
  playbackRate: readStoredPlaybackRate(),
  savedRateBeforeHold: null,
  volume: 0.9,
  isMuted: false,
  captionsEnabled: false,
  isTheater: false,
  isFullscreen: false,
  cleanEmbedMode: CLEAN_EMBED_MODE,
  abLoop: { a: null, b: null },
  isMiniPlayer: false,
  isPdfSplitOpen: false,
  autoPauseWhileTyping: true,
  endScreenVisible: false,
  pendingSeekSec: null,
  embedSwitchGuardUntil: 0,
  pomodoroPausedNotice: null,
  isAdapterReady: false,
  qualityLevels: [],
  selectedQualityId: 'auto',
  audioTracks: [],
  selectedAudioTrackId: null,
  engine: null,

  loadTrack: (meta, options) => {
    const startSec =
      options?.startSec !== undefined
        ? Math.max(0, options.startSec)
        : Math.max(0, meta.lastWatchedSec);
    const sameVideo =
      get().activeTrack?.videoId === meta.videoId &&
      get().activeTrack?.batchId === meta.batchId;

    if (sameVideo) {
      if (options?.startSec !== undefined) {
        set({
          pendingSeekSec: startSec,
          currentTime: startSec,
          endScreenVisible: false,
        });
        get().engine?.seekTo(startSec);
      }
      return;
    }

    set({
      activeTrack: meta,
      playbackRate: readStoredPlaybackRate(meta.batchId),
      savedRateBeforeHold: null,
      isMiniPlayer: Boolean(options?.keepMiniPlayer && get().isMiniPlayer),
      lastRewind:undefined,
      captionsEnabled: usePlayerSettingsStore.getState().defaultCaptions,
      currentTime: startSec,
      duration: meta.durationSec > 0 ? meta.durationSec : 0,
      isPlaying: Boolean(options?.autoPlay),
      hasStarted: Boolean(options?.autoPlay),
      isBuffering: false,
      cleanEmbedMode: CLEAN_EMBED_MODE,
      abLoop: { a: null, b: null },
      endScreenVisible: false,
      pendingSeekSec: startSec > 0 ? startSec : null,
      pomodoroPausedNotice: null,
      isAdapterReady: false,
      qualityLevels: [],
      selectedQualityId: 'auto',
      audioTracks: [],
      selectedAudioTrackId: null,
    });
  },

  clearTrack: () => {
    get().engine?.pause();
    set({
      activeTrack: null,
      currentTime: 0,
      duration: 0,
      isPlaying: false,
      hasStarted: false,
      isMiniPlayer: false,
      endScreenVisible: false,
      abLoop: { a: null, b: null },
      pendingSeekSec: null,
      isAdapterReady: false,
      qualityLevels: [],
      selectedQualityId: 'auto',
      audioTracks: [],
      selectedAudioTrackId: null,
    });
  },

  registerEngine: (engine) => set({ engine }),

  syncTime: (currentTime, duration) => {
    const nextDuration =
      duration !== undefined && Number.isFinite(duration) && duration > 0
        ? duration
        : get().duration;
    set({ currentTime, duration: nextDuration });
  },

  setPlayingState: (isPlaying) => set({ isPlaying }),
  setBuffering: (isBuffering) => set({ isBuffering }),
  setHasStarted: (hasStarted) => set({ hasStarted }),
  setEndScreenVisible: (endScreenVisible) => set({ endScreenVisible }),
  clearPendingSeek: () => set({ pendingSeekSec: null }),
  setAdapterReady: (isAdapterReady) => set({ isAdapterReady }),
  setMediaTracks: (tracks) =>
    set((s) => ({
      qualityLevels: tracks.qualityLevels ?? s.qualityLevels,
      selectedQualityId: tracks.selectedQualityId ?? s.selectedQualityId,
      audioTracks: tracks.audioTracks ?? s.audioTracks,
      selectedAudioTrackId:
        tracks.selectedAudioTrackId !== undefined
          ? tracks.selectedAudioTrackId
          : s.selectedAudioTrackId,
    })),
  selectQualityLevel: (qualityId) => {
    set({ selectedQualityId: qualityId });
    get().engine?.setQualityLevel?.(qualityId);
  },
  selectAudioTrack: (trackId) => {
    set({ selectedAudioTrackId: trackId });
    get().engine?.setAudioTrack?.(trackId);
  },

  play: () => {
    set({
      hasStarted: true,
      isPlaying: true,
      endScreenVisible: false,
      pomodoroPausedNotice: null,
    });
    get().engine?.play();
  },

  pause: () => {
    const live = get().engine?.getLiveTime?.();
    set({ isPlaying: false, currentTime: live && live > 0 ? live : get().currentTime });
    get().engine?.pause();
  },

  togglePlay: () => {
    const { isPlaying, play, pause } = get();
    if (isPlaying) {
      pause();
    } else {
      play();
    }
  },

  seekTo: (seconds) => {
    const duration = get().duration;
    const clamped =
      duration > 0 ? Math.max(0, Math.min(seconds, duration)) : Math.max(0, seconds);
    const from=get().currentTime;
    set({ currentTime: clamped, endScreenVisible: false, ...(from>clamped?{lastRewind:{from,to:clamped}}:{}) });
    if (get().engine) {
      get().engine?.seekTo(clamped);
    } else {
      set({ pendingSeekSec: clamped });
    }
  },

  seekRelative: (deltaSec) => {
    get().seekTo(get().currentTime + deltaSec);
  },

  setPlaybackRate: (rate) => {
    const clamped = Math.max(0.5, Math.min(2, rate));
    if (typeof window !== 'undefined') {
      debouncedStorage.setItem(speedKey(get().activeTrack?.batchId), String(clamped));
    }
    set({ playbackRate: clamped });
    get().engine?.setPlaybackRate(clamped);
  },

  stepPlaybackRate: (delta) => {
    const current = get().playbackRate;
    const idx = PLAYBACK_SPEEDS.findIndex((s) => s >= current - 0.01);
    const resolvedIdx = idx === -1 ? 1 : idx;
    const nextIdx = Math.max(0, Math.min(PLAYBACK_SPEEDS.length - 1, resolvedIdx + delta));
    get().setPlaybackRate(PLAYBACK_SPEEDS[nextIdx]);
  },

  startTempTwoX: () => {
    const { playbackRate, savedRateBeforeHold } = get();
    if (savedRateBeforeHold !== null) return;
    set({ savedRateBeforeHold: playbackRate, playbackRate: 2 });
    get().engine?.setPlaybackRate(2);
  },

  endTempTwoX: () => {
    const prev = get().savedRateBeforeHold;
    if (prev === null) return;
    set({ savedRateBeforeHold: null, playbackRate: prev });
    get().engine?.setPlaybackRate(prev);
  },

  setVolume: (volume) => {
    const clamped = Math.max(0, Math.min(1, volume));
    const muted = clamped === 0;
    set({ volume: clamped, isMuted: muted });
    get().engine?.setVolume(clamped);
    get().engine?.setMuted(muted);
  },

  toggleMute: () => {
    const nextMuted = !get().isMuted;
    set({ isMuted: nextMuted });
    get().engine?.setMuted(nextMuted);
  },

  toggleCaptions: () => {
    const next = !get().captionsEnabled;
    set({ captionsEnabled: next });
    get().engine?.setCaptions?.(next);
  },

  setCaptionsEnabled: (enabled) => {
    set({ captionsEnabled: enabled });
    get().engine?.setCaptions?.(enabled);
  },

  toggleTheater: () => set((s) => ({ isTheater: !s.isTheater })),
  setFullscreen: (isFullscreen) => set({ isFullscreen }),
  setCleanEmbedMode: (clean) => {
    const state = get();
    if (state.cleanEmbedMode === clean) return;
    const liveSec = Math.max(0, state.engine?.getLiveTime?.() ?? state.currentTime ?? 0);
    set({
      cleanEmbedMode: clean,
      currentTime: liveSec,
      pendingSeekSec: liveSec > 0 ? liveSec : null,
      hasStarted: true,
      endScreenVisible: false,
      embedSwitchGuardUntil: Date.now() + 2600,
    });
  },
  toggleCleanEmbedMode: () => {
    get().setCleanEmbedMode(!get().cleanEmbedMode);
  },

  setLoopA: (sec) => {
    const target = Math.max(0, Math.floor(sec ?? get().currentTime));
    set((s) => {
      const b = s.abLoop.b !== null && s.abLoop.b <= target ? null : s.abLoop.b;
      return { abLoop: { a: target, b } };
    });
  },

  setLoopB: (sec) => {
    const target = Math.max(0, Math.floor(sec ?? get().currentTime));
    set((s) => {
      if (s.abLoop.a === null) {
        return { abLoop: { a: Math.max(0, target - 10), b: target } };
      }
      if (target === s.abLoop.a) return s;
      if (target < s.abLoop.a) {
        return { abLoop: { a: target, b: s.abLoop.a } };
      }
      return { abLoop: { a: s.abLoop.a, b: target } };
    });
  },

  clearAbLoop: () => set({ abLoop: { a: null, b: null } }),

  setMiniPlayer: (isMiniPlayer) => {
    const state = get();
    if (isMiniPlayer && !state.activeTrack) return;
    const live = state.engine?.getLiveTime?.();
    const resumeSec =
      live !== undefined && Number.isFinite(live) && live > 0 ? live : state.currentTime;
    set({
      isMiniPlayer,
      currentTime: resumeSec,
      pendingSeekSec: resumeSec > 0 ? resumeSec : state.pendingSeekSec,
    });
  },
  toggleMiniPlayer: () => get().setMiniPlayer(!get().isMiniPlayer),
  setPdfSplitOpen: (isPdfSplitOpen) => set({ isPdfSplitOpen }),
  togglePdfSplitOpen: () => set((s) => ({ isPdfSplitOpen: !s.isPdfSplitOpen })),
  setAutoPauseWhileTyping: (autoPauseWhileTyping) => set({ autoPauseWhileTyping }),

  pauseForPomodoro: (reason = 'Pomodoro sprint complete — lecture paused for your break.') => {
    get().engine?.pause();
    set({ isPlaying: false, pomodoroPausedNotice: reason });
  },

  clearPomodoroNotice: () => set({ pomodoroPausedNotice: null }),
}));
