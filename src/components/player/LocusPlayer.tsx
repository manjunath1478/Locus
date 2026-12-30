import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Container } from '@videojs/react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Ellipsis,
  Flag,
  Loader2,
  Maximize2,
  Minimize2,
  MonitorPlay,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  Settings,
  Share2,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  StickyNote,
  Subtitles,
  Tv2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { type FullscreenPanelId } from '@/components/player/FullscreenSideDrawer';
import { Html5Engine } from '@/components/player/Html5Engine';
import { LocusVideoPlayer, useLocusVideoMedia } from '@/components/player/locusVideoPlayer';
import {
  FullscreenSideDrawerBridge,
  PlayerActiveChapterButton,
  PlayerChaptersPopoverBridge,
  PlayerResumePill,
  PlayerTimecode,
  PlayerTimelineBar,
} from '@/components/player/PlayerTimelineLeafs';
import { YouTubeEngine } from '@/components/player/YouTubeEngine';
import type { EmbeddedVideoTutorFrame } from '@/features/ai-playground/PlaygroundPage';
import { buildLectureShareUrl } from '@/lib/playerReliability';
import {
  computeNormalizedPointOnStage,
  enterLandscapeFullscreen,
  exitLandscapeFullscreen,
  getActiveFullscreenElement,
  hasCoarsePointerDevice,
  isEditableKeyboardTarget,
  isMobileOrTabletViewport,
  resolvePlayerShortcut,
  resolveStageDoubleTapAction,
  unlockScreenOrientation,
} from '@/lib/playerViewport';
import { cn } from '@/lib/utils';
import {
  getAdjacentChapter,
  getCuratedYouTubeChapters,
  loadSavedChapters,
  saveCustomChapters,
  type VideoChapter,
} from '@/lib/videoChapters';
import { buildYouTubeWatchUrl, formatTimestamp, getYouTubeThumbnail } from '@/lib/youtube';
import { usePlayerSettingsStore } from '@/stores/playerSettingsStore';
import { PLAYBACK_SPEEDS, usePlayerStore } from '@/stores/usePlayerStore';
import { useThemeStore } from '@/stores/useThemeStore';
import type { Batch, BatchVideo, VideoNote } from '@/types/database';

type ActivePlayerPopover = 'none' | 'chapters' | 'speed' | 'settings' | 'tools';

export interface LocusPlayerAutoAdvanceTarget {
  kind: 'lecture' | 'course';
  title: string;
  subtitle?: string;
}

export interface LocusPlayerProps {
  lessonReference?:string;
  sourceChapters?:VideoChapter[];
  onChaptersChanged?:()=>void;
  batchId: string;
  batch?: Batch | null;
  video: BatchVideo;
  videos?: BatchVideo[];
  prevVideo?: BatchVideo | null;
  nextVideo: BatchVideo | null;
  resolvedHtml5Url: string | null;
  notes: VideoNote[];
  revisionTimestamps: number[];
  stageRef?: React.RefObject<HTMLDivElement | null>;
  onSaveProgress: (
    sec: number,
    completed?: boolean,
    options?: { silent?: boolean; watchedSeconds?: number; durationSec?: number },
  ) => void;
  onDurationDiscovered?: (durationSec: number) => void;
  autoAdvanceEnabled?: boolean;
  autoAdvanceTarget?: LocusPlayerAutoAdvanceTarget | null;
  onAutoAdvanceNow?: () => void;
  onPinNote: (timestampSec: number) => void;
  onFlagRevision: (timestampSec: number) => void;
  onMarkRevised?: () => void;
  onToggleRevised?: () => void;
  onSelectPrevVideo?: () => void;
  onSelectNextVideo: () => void;
  onSelectVideo?: (video: BatchVideo) => void;
  onToggleVideoComplete?: (batchId: string, videoId: string) => void;
  onAddVideoNote?: (params: {
    timestampSec: number;
    contentMd: string;
    isRevisionFlagged: boolean;
  }) => Promise<void> | void;
  onDeleteVideoNote?: (noteId: string) => void;
  onLinkVideoMaterial?: (materialId: string | null) => void;
  onSnapFrame?: (options?: { inFullscreen?: boolean }) => Promise<string | null> | void;
  onSaveReplyToVideoFolder?: (contentMd: string, titleHint?: string) => Promise<void>;
  incomingTutorFrame?: EmbeddedVideoTutorFrame | null;
  onConsumeIncomingTutorFrame?: () => void;
}

// Key this component by video so an immediate offline error cannot be
// overwritten by the player's video-change effect.
function LecturePoster({ youtubeId, title }: { youtubeId: string; title: string }) {
  const [attempt, setAttempt] = useState(0);
  const url = getYouTubeThumbnail(youtubeId, attempt ? 'hqdefault' : 'maxresdefault');
  if (attempt > 1 || !url) return null;
  return (
    <img
      key={url}
      src={url}
      alt={title}
      onError={() => setAttempt(attempt + 1)}
      onLoad={(event) => {
        if (event.currentTarget.naturalWidth <= 120) setAttempt(attempt + 1);
      }}
      className="pointer-events-none absolute inset-0 h-full w-full bg-black object-contain opacity-85"
    />
  );
}

export function LocusPlayer(props: LocusPlayerProps) {
  return (
    <LocusVideoPlayer>
      <LocusPlayerStage {...props} />
    </LocusVideoPlayer>
  );
}

function LocusPlayerStage({
  sourceChapters, lessonReference, onChaptersChanged,
  batch = null,
  video,
  videos = [],
  prevVideo = null,
  nextVideo,
  resolvedHtml5Url,
  notes,
  revisionTimestamps,
  stageRef,
  onSaveProgress,
  onDurationDiscovered,
  autoAdvanceEnabled = false,
  autoAdvanceTarget = null,
  onAutoAdvanceNow,
  onPinNote,
  onFlagRevision,
  onMarkRevised,
  onToggleRevised,
  onSelectPrevVideo,
  onSelectNextVideo,
  onSelectVideo,
  onToggleVideoComplete,
  onAddVideoNote,
  onDeleteVideoNote,
  onLinkVideoMaterial,
  onSnapFrame,
  onSaveReplyToVideoFolder,
  incomingTutorFrame,
  onConsumeIncomingTutorFrame,
}: LocusPlayerProps) {
  // Bind Video.js 10 media hook inside provider container
  useLocusVideoMedia();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoStageRef = useRef<HTMLDivElement | null>(null);
  const assignVideoStageRef = useCallback(
    (node: HTMLDivElement | null) => {
      videoStageRef.current = node;
      if (stageRef) {
        (stageRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
      }
    },
    [stageRef],
  );
  const hideBarTimerRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' | 'center' }>({
    time: 0,
    side: 'center',
  });
  const pointerDownRef = useRef<{ x: number; y: number; time: number } | null>(null);

  const duration = usePlayerStore((s) => s.duration);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const hasStarted = usePlayerStore((s) => s.hasStarted);
  const isBuffering = usePlayerStore((s) => s.isBuffering);
  const playbackRate = usePlayerStore((s) => s.playbackRate);
  const savedRateBeforeHold = usePlayerStore((s) => s.savedRateBeforeHold);
  const volume = usePlayerStore((s) => s.volume);
  const isMuted = usePlayerStore((s) => s.isMuted);
  const captionsEnabled = usePlayerStore((s) => s.captionsEnabled);
  const isTheater = usePlayerStore((s) => s.isTheater);
  const isFullscreen = usePlayerStore((s) => s.isFullscreen);
  const cleanEmbedMode = usePlayerStore((s) => s.cleanEmbedMode);
  const abLoop = usePlayerStore((s) => s.abLoop);
  const isPdfSplitOpen = usePlayerStore((s) => s.isPdfSplitOpen);
  const endScreenVisible = usePlayerStore((s) => s.endScreenVisible);
  const pomodoroPausedNotice = usePlayerStore((s) => s.pomodoroPausedNotice);
  const qualityLevels = usePlayerStore((s) => s.qualityLevels);
  const selectedQualityId = usePlayerStore((s) => s.selectedQualityId);
  const audioTracks = usePlayerStore((s) => s.audioTracks);
  const selectedAudioTrackId = usePlayerStore((s) => s.selectedAudioTrackId);

  const play = usePlayerStore((s) => s.play);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const seekTo = usePlayerStore((s) => s.seekTo);
  const seekRelative = usePlayerStore((s) => s.seekRelative);
  const setPlaybackRate = usePlayerStore((s) => s.setPlaybackRate);
  const stepPlaybackRate = usePlayerStore((s) => s.stepPlaybackRate);
  const startTempTwoX = usePlayerStore((s) => s.startTempTwoX);
  const endTempTwoX = usePlayerStore((s) => s.endTempTwoX);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const toggleMute = usePlayerStore((s) => s.toggleMute);
  const toggleCaptions = usePlayerStore((s) => s.toggleCaptions);
  const toggleTheater = usePlayerStore((s) => s.toggleTheater);
  const setFullscreen = usePlayerStore((s) => s.setFullscreen);
  const toggleCleanEmbedMode = usePlayerStore((s) => s.toggleCleanEmbedMode);
  const selectQualityLevel = usePlayerStore((s) => s.selectQualityLevel);
  const selectAudioTrack = usePlayerStore((s) => s.selectAudioTrack);
  const setLoopA = usePlayerStore((s) => s.setLoopA);
  const setLoopB = usePlayerStore((s) => s.setLoopB);
  const clearAbLoop = usePlayerStore((s) => s.clearAbLoop);
  const isMiniPlayer = usePlayerStore((s) => s.isMiniPlayer);
  const setMiniPlayer = usePlayerStore((s) => s.setMiniPlayer);
  const toggleMiniPlayer = usePlayerStore((s) => s.toggleMiniPlayer);
  const togglePdfSplitOpen = usePlayerStore((s) => s.togglePdfSplitOpen);
  const clearPomodoroNotice = usePlayerStore((s) => s.clearPomodoroNotice);
  const setCleanEmbedMode = usePlayerStore((s) => s.setCleanEmbedMode);
  const dataSaverMode = usePlayerSettingsStore((s) => s.dataSaverMode);
  const batterySaverMode = useThemeStore((s) => s.batterySaverMode);
  const [qualityUnlockSecondsLeft, setQualityUnlockSecondsLeft] = useState<number | null>(null);


  const [controlsVisible, setControlsVisible] = useState(true);
  const [activePopover, setActivePopover] = useState<ActivePlayerPopover>('none');
  const [pausedPillFaded, setPausedPillFaded] = useState(false);
  const [pausedPillHidden, setPausedPillHidden] = useState(false);
  const [resumeDismissed, setResumeDismissed] = useState(false);
  const [volumeHoverOpen, setVolumeHoverOpen] = useState(false);
  const [customChaptersVersion, setCustomChaptersVersion] = useState(0);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [landscapeFallbackActive, setLandscapeFallbackActive] = useState(false);
  const [activeFsPanel, setActiveFsPanel] = useState<FullscreenPanelId | null>(null);
  const [noteFocusRequestKey, setNoteFocusRequestKey] = useState(0);
  const [isSidebarFocused, setIsSidebarFocused] = useState(false);
  const [snappingInFs, setSnappingInFs] = useState(false);
  const [fsToast, setFsToast] = useState<string | null>(null);
  const fsToastTimerRef = useRef<number | null>(null);
  const rippleTimerRef = useRef<number | null>(null);
  const centerTapTimerRef = useRef<number | null>(null);
  const singleTapTimerRef = useRef<number | null>(null);
  const volumeHudTimerRef = useRef<number | null>(null);
  const isEnteringFallbackRef = useRef(false);
  const landscapeFallbackRef = useRef(false);
  const isSidebarFocusedRef = useRef(false);
  const isScrubbingRef = useRef(false);
  const activePopoverRef = useRef<ActivePlayerPopover>('none');

  landscapeFallbackRef.current = landscapeFallbackActive;
  isSidebarFocusedRef.current = isSidebarFocused;
  isScrubbingRef.current = isScrubbing;
  activePopoverRef.current = activePopover;

  const [rippleFeedback, setRippleFeedback] = useState<{
    side: 'left' | 'right';
    label: string;
    key: number;
  } | null>(null);
  const [centerTapFeedback, setCenterTapFeedback] = useState<{
    action: 'play' | 'pause';
    key: number;
  } | null>(null);
  const [volumeHud, setVolumeHud] = useState<{
    label: string;
    muted: boolean;
    key: number;
  } | null>(null);
  const [flagFeedback, setFlagFeedback] = useState(false);
  const [endRevisedDone, setEndRevisedDone] = useState(false);

  const [autoAdvanceSecondsLeft, setAutoAdvanceSecondsLeft] = useState<number | null>(null);
  const [autoAdvanceCancelled, setAutoAdvanceCancelled] = useState(false);
  const onAutoAdvanceNowRef = useRef(onAutoAdvanceNow);
  onAutoAdvanceNowRef.current = onAutoAdvanceNow;

  useEffect(() => {

    setActivePopover('none');
    setPausedPillHidden(false);
    setResumeDismissed(false);
    setEndRevisedDone(false);
    setAutoAdvanceCancelled(false);
    setAutoAdvanceSecondsLeft(null);
  }, [video.id, video.youtube_id]);

  // Fade center pause pill to subtle opacity after 2s of pause so paused frame stays unobstructed
  useEffect(() => {
    if (!hasStarted || isPlaying) {
      setPausedPillFaded(false);
      setPausedPillHidden(false);
      return;
    }
    setPausedPillFaded(false);
    const id = window.setTimeout(() => {
      setPausedPillFaded(true);
    }, 2000);
    return () => window.clearTimeout(id);
  }, [hasStarted, isPlaying]);

  // Dismiss any open player popover on Escape or outside pointer-down
  useEffect(() => {
    if (activePopover === 'none') return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target?.closest('[data-player-popover-anchor="true"]') ||
        target?.closest('[data-player-popover-surface="true"]')
      ) {
        return;
      }
      setActivePopover('none');
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActivePopover('none');
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activePopover]);

  // 5-second Auto-Advance countdown with explicit Cancel and cross-course support (B-05)
  useEffect(() => {
    if (!endScreenVisible) {
      setAutoAdvanceCancelled(false);
      setAutoAdvanceSecondsLeft(null);
      return;
    }
    if (!autoAdvanceEnabled || !autoAdvanceTarget || autoAdvanceCancelled) {
      setAutoAdvanceSecondsLeft(null);
      return;
    }
    let remaining = 5;
    setAutoAdvanceSecondsLeft(remaining);
    const intervalId = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        window.clearInterval(intervalId);
        setAutoAdvanceSecondsLeft(null);
        onAutoAdvanceNowRef.current?.();
      } else {
        setAutoAdvanceSecondsLeft(remaining);
      }
    }, 1000);
    return () => {
      window.clearInterval(intervalId);
    };
  }, [endScreenVisible, autoAdvanceEnabled, autoAdvanceTarget, autoAdvanceCancelled, video.id]);

  const showPlayerToast = useCallback((message: string) => {
    setFsToast(message);
    if (fsToastTimerRef.current !== null) {
      window.clearTimeout(fsToastTimerRef.current);
    }
    fsToastTimerRef.current = window.setTimeout(() => {
      setFsToast(null);
    }, 2200);
  }, []);

  const flashRippleFeedback = useCallback((side: 'left' | 'right', label: string) => {
    setRippleFeedback({ side, label, key: Date.now() });
    if (rippleTimerRef.current !== null) {
      window.clearTimeout(rippleTimerRef.current);
    }
    rippleTimerRef.current = window.setTimeout(() => {
      setRippleFeedback(null);
    }, 650);
  }, []);

  const flashCenterPulse = useCallback((action: 'play' | 'pause') => {
    setCenterTapFeedback({ action, key: Date.now() });
    if (centerTapTimerRef.current !== null) {
      window.clearTimeout(centerTapTimerRef.current);
    }
    centerTapTimerRef.current = window.setTimeout(() => {
      setCenterTapFeedback(null);
    }, 650);
  }, []);

  const flashVolumeHud = useCallback((label: string, muted: boolean) => {
    setVolumeHud({ label, muted, key: Date.now() });
    if (volumeHudTimerRef.current !== null) {
      window.clearTimeout(volumeHudTimerRef.current);
    }
    volumeHudTimerRef.current = window.setTimeout(() => {
      setVolumeHud(null);
    }, 950);
  }, []);

  useEffect(() => {
    return () => {
      if (fsToastTimerRef.current !== null) {
        window.clearTimeout(fsToastTimerRef.current);
      }
      if (rippleTimerRef.current !== null) {
        window.clearTimeout(rippleTimerRef.current);
      }
      if (centerTapTimerRef.current !== null) {
        window.clearTimeout(centerTapTimerRef.current);
      }
      if (singleTapTimerRef.current !== null) {
        window.clearTimeout(singleTapTimerRef.current);
      }
      if (volumeHudTimerRef.current !== null) {
        window.clearTimeout(volumeHudTimerRef.current);
      }
    };
  }, []);

  const isYouTubeSource = video.source_type === 'youtube' && Boolean(video.youtube_id);
  const isNativeYouTube = isYouTubeSource && !cleanEmbedMode;

  const effectiveDuration = duration > 0 ? duration : video.duration_sec;

  const chapterStorageKey = video.youtube_id || video.id;
  const { chapters, hasCustomChapters } = useMemo(() => {
    void customChaptersVersion;
    const saved = loadSavedChapters(chapterStorageKey, effectiveDuration);
    if (saved && saved.length > 0) {
      return { chapters: saved, hasCustomChapters: true };
    }
    return {
      chapters: sourceChapters?.length ? sourceChapters : getCuratedYouTubeChapters(video.youtube_id, effectiveDuration),
      hasCustomChapters: false,
    };
  }, [chapterStorageKey, video.youtube_id, effectiveDuration, customChaptersVersion,sourceChapters]);

  const handleJumpToChapter = useCallback(
    (chapter: VideoChapter) => {
      seekTo(chapter.startSec);
      if (!usePlayerStore.getState().hasStarted) {
        play();
      }
      showPlayerToast(`${formatTimestamp(chapter.startSec)} · ${chapter.title}`);
    },
    [seekTo, play, showPlayerToast],
  );

  const handleStepChapter = useCallback(
    (direction: -1 | 1) => {
      const target = getAdjacentChapter(
        chapters,
        usePlayerStore.getState().currentTime,
        direction,
      );
      if (target) {
        handleJumpToChapter(target);
      }
    },
    [chapters, handleJumpToChapter],
  );

  const handleSaveChapters = useCallback(
    (nextChapters: VideoChapter[]) => {
      saveCustomChapters(chapterStorageKey, nextChapters);
      setCustomChaptersVersion((v) => v + 1);
      onChaptersChanged?.();
      showPlayerToast(`Saved ${nextChapters.length} chapters`);
    },
    [chapterStorageKey, showPlayerToast,onChaptersChanged],
  );

  const handleResetChapters = useCallback(() => {
    saveCustomChapters(chapterStorageKey, []);
    setCustomChaptersVersion((v) => v + 1);
      onChaptersChanged?.();
    showPlayerToast('Reset chapters');
  }, [chapterStorageKey, showPlayerToast,onChaptersChanged]);

  const resolvedPrevVideo = useMemo(() => {
    if (prevVideo) return prevVideo;
    if (!videos.length) return null;
    const idx = videos.findIndex((item) => item.id === video.id);
    return idx > 0 ? videos[idx - 1]! : null;
  }, [prevVideo, videos, video.id]);

  const handleSelectPrev = useCallback(() => {
    if (!resolvedPrevVideo) return;
    if (onSelectPrevVideo) {
      onSelectPrevVideo();
    } else if (onSelectVideo) {
      onSelectVideo(resolvedPrevVideo);
    }
  }, [resolvedPrevVideo, onSelectPrevVideo, onSelectVideo]);

  const handleShareLecture = useCallback(async () => {
    if (typeof window === 'undefined') return;
    const liveSec = Math.floor(
      usePlayerStore.getState().engine?.getLiveTime?.() ??
        usePlayerStore.getState().currentTime ??
        0,
    );
    const shareUrl = buildLectureShareUrl(
      window.location.origin,
      batch?.id ?? video.batch_id,
      video.id,
      liveSec,
    );
    const title = batch?.title ? `${video.title} · ${batch.title}` : video.title;

    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({
          title,
          text: `Resume "${video.title}" at ${formatTimestamp(liveSec)}`,
          url: shareUrl,
        });
        showPlayerToast('Shared lecture link');
        return;
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return;
      }
    }

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(shareUrl);
        showPlayerToast(`Copied link at ${formatTimestamp(liveSec)}`);
      } else {
        showPlayerToast('Could not copy link');
      }
    } catch {
      showPlayerToast('Could not copy link');
    }
  }, [
    batch?.id,
    batch?.title,
    video.batch_id,
    video.id,
    video.title,
    showPlayerToast,


  ]);

  const handleTogglePlayerMode = useCallback(() => {
    const switchingToNative = usePlayerStore.getState().cleanEmbedMode;
    setActivePopover('none');
    if (singleTapTimerRef.current !== null) {
      window.clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = null;
    }
    toggleCleanEmbedMode();
    setQualityUnlockSecondsLeft(null);
    showPlayerToast(
      switchingToNative
        ? 'YouTube Quality Gear unlocked — click Lock LOCUS Player when done'
        : 'LOCUS clean click-shield locked',
    );
  }, [toggleCleanEmbedMode, showPlayerToast]);

  useEffect(() => {
    setEndRevisedDone(Boolean(video.is_completed));
  }, [video.id, video.is_completed]);

  const scheduleControlsHide = useCallback(() => {
    setControlsVisible(true);
    if (hideBarTimerRef.current !== null) {
      window.clearTimeout(hideBarTimerRef.current);
      hideBarTimerRef.current = null;
    }
    if (
      isSidebarFocusedRef.current ||
      isScrubbingRef.current ||
      activePopoverRef.current !== 'none'
    ) {
      return;
    }
    hideBarTimerRef.current = window.setTimeout(() => {
      if (
        usePlayerStore.getState().isPlaying &&
        !isSidebarFocusedRef.current &&
        !isScrubbingRef.current &&
        activePopoverRef.current === 'none'
      ) {
        setControlsVisible(false);
        setActivePopover('none');
      }
    }, 2500);
  }, []);

  useEffect(() => {
    if (!isPlaying || isSidebarFocused) {
      setControlsVisible(true);
      if (hideBarTimerRef.current !== null) {
        window.clearTimeout(hideBarTimerRef.current);
        hideBarTimerRef.current = null;
      }
    } else {
      scheduleControlsHide();
    }
    return () => {
      if (hideBarTimerRef.current !== null) {
        window.clearTimeout(hideBarTimerRef.current);
      }
    };
  }, [isPlaying, isSidebarFocused, scheduleControlsHide]);

  // Body scroll lock + root chrome-hiding attribute while CSS rotated landscape fallback is open
  useEffect(() => {
    if (!landscapeFallbackActive) {
      document.documentElement.removeAttribute('data-player-rotated-fs');
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.setAttribute('data-player-rotated-fs', 'true');
    return () => {
      document.body.style.overflow = prevOverflow;
      document.documentElement.removeAttribute('data-player-rotated-fs');
    };
  }, [landscapeFallbackActive]);

  // Auto-landscape fullscreen + iOS portrait fallback (race-condition free)
  const pushedFsHistoryRef = useRef(false);

  // Only treat fullscreen as player fullscreen when the fullscreen element is THIS player
  // (not document.documentElement from Control Center's app-wide Fullscreen Mode).
  const isPlayerElementFullscreen = useCallback(() => {
    const activeEl = getActiveFullscreenElement();
    const container = containerRef.current;
    if (!activeEl || !container) return false;
    return activeEl === container || container.contains(activeEl);
  }, []);

  const handleExitFullscreen = useCallback(async () => {
    landscapeFallbackRef.current = false;
    setLandscapeFallbackActive(false);
    setActiveFsPanel(null);
    setIsSidebarFocused(false);
    setFullscreen(false);
    if (pushedFsHistoryRef.current) {
      pushedFsHistoryRef.current = false;
      try {
        const curState = window.history.state as Record<string, unknown> | null;
        if (curState && curState.locusPlayerFs) {
          const { locusPlayerFs: _removed, ...rest } = curState;
          window.history.replaceState(rest, '', window.location.href);
        }
      } catch {
        // Ignore history restriction
      }
    }
    if (isPlayerElementFullscreen()) {
      await exitLandscapeFullscreen();
    }
  }, [isPlayerElementFullscreen, setFullscreen]);

  const handleToggleFullscreen = useCallback(async () => {
    const el = containerRef.current;
    if (!el) return;

    const currentlyFullscreen =
      landscapeFallbackRef.current || isPlayerElementFullscreen();

    if (currentlyFullscreen) {
      await handleExitFullscreen();
      return;
    }

    const mobileOrTablet = isMobileOrTabletViewport(
      window.innerWidth,
      hasCoarsePointerDevice(),
    );
    const videoEl = el.querySelector('video');
    isEnteringFallbackRef.current = true;
    try {
      const outcome = await enterLandscapeFullscreen({
        container: el,
        videoElement: videoEl,
        isMobileOrTablet: mobileOrTablet,
        onBeforeFallbackExitNative: () => {
          landscapeFallbackRef.current = true;
        },
      });

      if (outcome.mode === 'rotated-fallback') {
        landscapeFallbackRef.current = true;
        setLandscapeFallbackActive(true);
        setFullscreen(true);
        scheduleControlsHide();
        if (!pushedFsHistoryRef.current) {
          try {
            window.history.pushState(
              { ...(window.history.state ?? {}), locusPlayerFs: true },
              '',
              window.location.href,
            );
            pushedFsHistoryRef.current = true;
          } catch {
            // Ignore
          }
        }
      } else if (outcome.entered) {
        landscapeFallbackRef.current = false;
        setLandscapeFallbackActive(false);
        setFullscreen(true);
        scheduleControlsHide();
        if (!pushedFsHistoryRef.current) {
          try {
            window.history.pushState(
              { ...(window.history.state ?? {}), locusPlayerFs: true },
              '',
              window.location.href,
            );
            pushedFsHistoryRef.current = true;
          } catch {
            // Ignore
          }
        }
      }
    } finally {
      window.setTimeout(() => {
        isEnteringFallbackRef.current = false;
      }, 120);
    }
  }, [handleExitFullscreen, isPlayerElementFullscreen, scheduleControlsHide, setFullscreen]);

  useEffect(() => {
    const onFsChange = () => {
      if (isEnteringFallbackRef.current) {
        return;
      }
      const activeEl = getActiveFullscreenElement();
      if (!isPlayerElementFullscreen()) {
        if (!activeEl) {
          unlockScreenOrientation();
        }
        if (!landscapeFallbackRef.current) {
          pushedFsHistoryRef.current = false;
          setFullscreen(false);
          setActiveFsPanel(null);
          setIsSidebarFocused(false);
        }
      } else {
        setFullscreen(true);
      }
    };
    const onPopState = () => {
      if (
        landscapeFallbackRef.current ||
        usePlayerStore.getState().isFullscreen ||
        isPlayerElementFullscreen()
      ) {
        pushedFsHistoryRef.current = false;
        void handleExitFullscreen();
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    window.addEventListener('popstate', onPopState);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
      window.removeEventListener('popstate', onPopState);
    };
  }, [handleExitFullscreen, isPlayerElementFullscreen, setFullscreen]);

  const isInFullscreenMode = isFullscreen || landscapeFallbackActive;

  const handleToggleCaptions = useCallback(() => {
    if (!usePlayerStore.getState().engine?.setCaptions) {
      showPlayerToast('No captions');
      return;
    }
    const nextEnabled = !usePlayerStore.getState().captionsEnabled;
    toggleCaptions();
    showPlayerToast(nextEnabled ? 'Checking captions…' : 'Captions Off');
    scheduleControlsHide();
  }, [toggleCaptions, showPlayerToast, scheduleControlsHide]);

  const handleFullscreenSnapFrame = useCallback(async () => {
    if (!onSnapFrame || snappingInFs) return;
    setSnappingInFs(true);
    try {
      const toastMsg = await onSnapFrame({ inFullscreen: true });
      if (toastMsg) {
        showPlayerToast(toastMsg);
      }
    } finally {
      setSnappingInFs(false);
    }
  }, [onSnapFrame, snappingInFs, showPlayerToast]);

  // Keyboard shortcuts (Space/K, J/L, Left/Right, </>, A/B & [/]/\, N, R, P, I, T, F, C, M, Hold Shift+Space 2x, Escape)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (document.querySelector('[aria-modal="true"]')) return;
      const isTyping =
        isEditableKeyboardTarget(event.target) ||
        isEditableKeyboardTarget(document.activeElement);

      if (isTyping) {
        if (event.key === 'Escape' && document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        return;
      }

      if (
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        event.key.toLowerCase() === 'h'
      ) {
        if (usePlayerStore.getState().hasStarted && !usePlayerStore.getState().isPlaying) {
          event.preventDefault();
          setPausedPillHidden((prev) => !prev);
          return;
        }
      }

      const action = resolvePlayerShortcut(
        {
          key: event.key,
          shiftKey: event.shiftKey,
          metaKey: event.metaKey,
          ctrlKey: event.ctrlKey,
          altKey: event.altKey,
        },
        false,
      );

      if (!action) return;

      if (action.type === 'escapeFullscreen') {
        if (
          landscapeFallbackRef.current ||
          usePlayerStore.getState().isFullscreen ||
          Boolean(getActiveFullscreenElement())
        ) {
          event.preventDefault();
          if (activeFsPanel !== null) {
            setActiveFsPanel(null);
          } else {
            void handleExitFullscreen();
          }
        }
        return;
      }

      event.preventDefault();

      switch (action.type) {
        case 'startTwoX':
          startTempTwoX();
          break;
        case 'togglePlay': {
          const wasPlaying = usePlayerStore.getState().isPlaying;
          togglePlay();
          flashCenterPulse(wasPlaying ? 'pause' : 'play');
          scheduleControlsHide();
          break;
        }
        case 'seekRelative':
          seekRelative(action.deltaSec);
          flashRippleFeedback(
            action.deltaSec < 0 ? 'left' : 'right',
            action.deltaSec > 0 ? `+${action.deltaSec}s` : `${action.deltaSec}s`,
          );
          scheduleControlsHide();
          break;
        case 'seekPercent': {
          const s = usePlayerStore.getState();
          const dur = s.duration > 0 ? s.duration : video.duration_sec;
          if (dur > 0) {
            const targetSec = Math.floor((action.percent / 100) * dur);
            seekTo(targetSec);
            showPlayerToast(`Jump to ${action.percent}% · ${formatTimestamp(targetSec)}`);
            scheduleControlsHide();
          }
          break;
        }
        case 'adjustVolume': {
          const s = usePlayerStore.getState();
          const baseVol = s.isMuted && action.delta > 0 ? 0 : s.volume;
          const nextVol =
            Math.round(Math.max(0, Math.min(1, baseVol + action.delta)) * 100) / 100;
          setVolume(nextVol);
          const pct = Math.round(nextVol * 100);
          flashVolumeHud(pct === 0 ? 'Muted' : `Volume ${pct}%`, pct === 0);
          scheduleControlsHide();
          break;
        }
        case 'stepSpeed': {
          stepPlaybackRate(action.delta);
          const nextRate = usePlayerStore.getState().playbackRate;
          showPlayerToast(`Speed ${nextRate}×`);
          scheduleControlsHide();
          break;
        }
        case 'pinNote':
          if (isInFullscreenMode) {
            setActiveFsPanel('notes');
            setNoteFocusRequestKey((k) => k + 1);
          } else {
            onPinNote(usePlayerStore.getState().currentTime);
          }
          break;
        case 'flagRevision':
          onFlagRevision(usePlayerStore.getState().currentTime);
          setFlagFeedback(true);
          window.setTimeout(() => setFlagFeedback(false), 1600);
          break;
        case 'setLoopA':
          setLoopA();
          scheduleControlsHide();
          break;
        case 'setLoopB':
          setLoopB();
          scheduleControlsHide();
          break;
        case 'clearAbLoop':
          clearAbLoop();
          scheduleControlsHide();
          break;
        case 'togglePdfSplit':
          if (isInFullscreenMode) {
            setActiveFsPanel((prev) => (prev === 'pdf' ? null : 'pdf'));
          } else {
            togglePdfSplitOpen();
          }
          break;
        case 'toggleMiniPlayer':
          toggleMiniPlayer();
          break;
        case 'toggleTheater':
          toggleTheater();
          break;
        case 'toggleFullscreen':
          void handleToggleFullscreen();
          break;
        case 'toggleCaptions':
          handleToggleCaptions();
          break;
        case 'toggleMute': {
          toggleMute();
          const s = usePlayerStore.getState();
          const pct = Math.round(s.volume * 100);
          flashVolumeHud(
            s.isMuted || pct === 0 ? 'Muted' : `Volume ${pct}%`,
            s.isMuted || pct === 0,
          );
          scheduleControlsHide();
          break;
        }
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (
        isEditableKeyboardTarget(event.target) ||
        isEditableKeyboardTarget(document.activeElement)
      ) {
        return;
      }
      if (event.key === ' ' || event.key === 'Shift') {
        endTempTwoX();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [
    activeFsPanel,
    clearAbLoop,

    endTempTwoX,
    flashCenterPulse,
    flashRippleFeedback,
    flashVolumeHud,
    handleExitFullscreen,
    handleToggleCaptions,
    handleToggleFullscreen,
    isInFullscreenMode,
    onFlagRevision,
    onPinNote,
    scheduleControlsHide,
    seekRelative,
    seekTo,
    setLoopA,
    setLoopB,
    setVolume,

    showPlayerToast,
    startTempTwoX,
    stepPlaybackRate,
    toggleMiniPlayer,
    toggleMute,
    togglePdfSplitOpen,
    togglePlay,
    toggleTheater,
    video.duration_sec,
  ]);

  // Pointer gestures on the video stage: press-and-hold 2x, double-tap +/-10s, swipe-down PiP
  const handleStagePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    pointerDownRef.current = { x: e.clientX, y: e.clientY, time: Date.now() };
    if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = window.setTimeout(() => {
      startTempTwoX();
    }, 320);
  };

  const handleStagePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    const wasTwoX = usePlayerStore.getState().savedRateBeforeHold !== null;
    if (wasTwoX) {
      endTempTwoX();
      pointerDownRef.current = null;
      return;
    }

    const start = pointerDownRef.current;
    pointerDownRef.current = null;
    if (!start) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const endPt = computeNormalizedPointOnStage({
      clientX: e.clientX,
      clientY: e.clientY,
      rect,
      isRotatedLandscape: landscapeFallbackActive,
    });

    const isCoarseTouch = e.pointerType === 'touch' || hasCoarsePointerDevice();
    const now = Date.now();
    const tapAction = resolveStageDoubleTapAction({
      pctX: endPt.pctX,
      nowMs: now,
      lastTap: lastTapRef.current,
      thresholdMs: 320,
    });

    if (tapAction.type === 'seekRelative' && isCoarseTouch) {
      if (singleTapTimerRef.current !== null) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      seekRelative(tapAction.deltaSec);
      setRippleFeedback({
        side: tapAction.side,
        label: tapAction.deltaSec > 0 ? '+10s' : '-10s',
        key: now,
      });
      if (rippleTimerRef.current !== null) {
        window.clearTimeout(rippleTimerRef.current);
      }
      rippleTimerRef.current = window.setTimeout(() => setRippleFeedback(null), 650);
      lastTapRef.current = { time: 0, side: 'center' };
      scheduleControlsHide();
      return;
    }

    if (tapAction.type === 'togglePlay' || (!isCoarseTouch && tapAction.type === 'seekRelative')) {
      if (singleTapTimerRef.current !== null) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = { time: 0, side: 'center' };
      if (!isCoarseTouch) {
        // Double-click on desktop click-shield toggles Fullscreen without stealing focus
        void handleToggleFullscreen();
        return;
      }
      const wasPlaying = usePlayerStore.getState().isPlaying;
      togglePlay();
      setCenterTapFeedback({
        action: wasPlaying ? 'pause' : 'play',
        key: now,
      });
      if (centerTapTimerRef.current !== null) {
        window.clearTimeout(centerTapTimerRef.current);
      }
      centerTapTimerRef.current = window.setTimeout(() => setCenterTapFeedback(null), 650);
      scheduleControlsHide();
      return;
    }

    lastTapRef.current = { time: now, side: tapAction.side };
    // Debounce single-click cleanly against double-click Fullscreen / mobile +/-10s double-tap
    if (singleTapTimerRef.current !== null) {
      window.clearTimeout(singleTapTimerRef.current);
    }
    singleTapTimerRef.current = window.setTimeout(() => {
      singleTapTimerRef.current = null;
      if (!usePlayerStore.getState().cleanEmbedMode) return;
      if (document.activeElement instanceof HTMLElement && !isEditableKeyboardTarget(document.activeElement)) {
        document.activeElement.blur();
      }
      if (isInFullscreenMode && isCoarseTouch) {
        if (controlsVisible && usePlayerStore.getState().isPlaying) {
          setControlsVisible(false);
          setActivePopover('none');
        } else {
          scheduleControlsHide();
        }
      } else {
        const wasPlaying = usePlayerStore.getState().isPlaying;
        togglePlay();
        flashCenterPulse(wasPlaying ? 'pause' : 'play');
        scheduleControlsHide();
      }
    }, 220);
  };

  const handleStagePointerCancel = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    endTempTwoX();
    pointerDownRef.current = null;
  };


  const openPopover = (target: ActivePlayerPopover) => {
    activePopoverRef.current = activePopoverRef.current === target ? 'none' : target;
    setActivePopover(activePopoverRef.current);
    scheduleControlsHide();
  };

  const handleSeekAndDismissResume = useCallback(
    (sec: number) => {
      setResumeDismissed(true);
      seekTo(sec);
    },
    [seekTo],
  );

  const customControlsBar = (
    <div
      data-testid="player-controls-bar"
      data-study-controls={Boolean(sourceChapters)}
      data-docked={isInFullscreenMode ? 'overlay' : 'below'}
      data-player-popover-anchor="true"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className={cn(
        'locus-cq-player-bar z-20 transition-opacity duration-200',
        isInFullscreenMode
          ? 'absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/92 via-black/68 to-transparent px-3 pt-6 pb-2 sm:px-4 sm:pt-8 sm:pb-2.5'
          : 'relative rounded-b-locus-md [.lesson-cinema_&]:rounded-none border-t border-white/10 bg-[#0b0d12] px-3 pt-1 pb-1.5 sm:px-4',
        isInFullscreenMode && !controlsVisible && hasStarted
          ? 'pointer-events-none opacity-0 has-[:focus-visible]:pointer-events-auto has-[:focus-visible]:opacity-100'
          : 'opacity-100',
      )}
    >
      {/* Memoized Timeline Scrub Bar (Isolated from parent LocusPlayer re-renders) */}
      <PlayerTimelineBar
        fallbackDuration={video.duration_sec}
        chapters={chapters}
        notes={notes}
        revisionTimestamps={revisionTimestamps}
        landscapeFallbackActive={landscapeFallbackActive}
        onSeekTo={handleSeekAndDismissResume}
        onScrubbingChange={setIsScrubbing}
        onInteraction={scheduleControlsHide}
      />

      {/* Responsive Bar: Full Study Bar on Desktop (>=768px), Compact Bar + ... on Mobile (<768px) */}
      <div className="flex flex-wrap items-center justify-between gap-1 text-white sm:gap-1.5">
        {/* Left Cluster: Prev, Play/Pause, Next, Skip -10s/+10s, Volume, Timecode, Chapters */}
        <div className="flex max-w-full flex-wrap items-center gap-0.5 sm:gap-1">
          <button
            type="button"
            data-testid="control-bar-prev-btn"
            disabled={!resolvedPrevVideo}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setActivePopover('none');
              handleSelectPrev();
            }}
            title={
              resolvedPrevVideo ? `Previous: ${resolvedPrevVideo.title}` : 'No previous lecture'
            }
            aria-label="Previous lecture"
            className="cq-player-desktop h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm text-white/85 transition hover:bg-white/15 hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            data-testid="control-bar-play-btn"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setResumeDismissed(true);
              togglePlay();
              scheduleControlsHide();
            }}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-locus-sm text-white transition hover:bg-white/15 active:scale-95 sm:h-8 sm:w-8 sm:min-h-0 sm:min-w-0"
          >
            {isPlaying ? (
              <Pause className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            data-testid="control-bar-next-btn"
            disabled={!nextVideo}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              if (!nextVideo) return;
              setActivePopover('none');
              onSelectNextVideo();
            }}
            title={nextVideo ? `Next: ${nextVideo.title}` : 'No next lecture'}
            aria-label="Next lecture"
            className="cq-player-desktop h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm text-white/85 transition hover:bg-white/15 hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {/* Skip -10s / +10s */}
          <div className="flex shrink-0 items-center">
            <button
              type="button"
              data-testid="control-bar-skip-back-btn"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setResumeDismissed(true);
                seekRelative(-10);
                flashRippleFeedback('left', '-10s');
                scheduleControlsHide();
              }}
              title="Back 10s (J)"
              aria-label="Skip back 10 seconds"
              className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-locus-sm text-white/85 transition hover:bg-white/15 hover:text-white active:scale-95 sm:h-8 sm:w-8 sm:min-h-0 sm:min-w-0"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="control-bar-skip-fwd-btn"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setResumeDismissed(true);
                seekRelative(10);
                flashRippleFeedback('right', '+10s');
                scheduleControlsHide();
              }}
              title="Forward 10s (L)"
              aria-label="Skip forward 10 seconds"
              className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-locus-sm text-white/85 transition hover:bg-white/15 hover:text-white active:scale-95 sm:h-8 sm:w-8 sm:min-h-0 sm:min-w-0"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* Volume (Mute toggle + hover/tap slider on desktop) */}
          <div
            onMouseEnter={() => setVolumeHoverOpen(true)}
            onMouseLeave={() => setVolumeHoverOpen(false)}
            className="cq-player-desktop shrink-0 items-center gap-1"
          >
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                toggleMute();
              }}
              aria-label={isMuted ? 'Unmute (M)' : 'Mute (M)'}
              className="flex h-8 w-8 items-center justify-center rounded-locus-sm text-white/85 transition hover:bg-white/15 hover:text-white active:scale-95"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <div
              className={cn(
                'overflow-hidden transition-[width,opacity] duration-150',
                volumeHoverOpen ? 'w-14 opacity-100' : 'cq-player-vol-slider',
              )}
            >
              <input
                type="range"
                aria-label="Volume"
                min={0}
                max={100}
                value={isMuted ? 0 : Math.round(volume * 100)}
                onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) => setVolume(Number(e.target.value) / 100)}
                style={{ accentColor: 'var(--accent-primary)' }}
                className="h-1 w-14 cursor-pointer"
              />
            </div>
          </div>

          <PlayerTimecode fallbackDuration={video.duration_sec} />

          <PlayerActiveChapterButton
            chapters={chapters}
            chaptersMenuOpen={activePopover === 'chapters'}
            onToggle={() => openPopover('chapters')}
            className="cq-player-desktop-inline hidden"
          />
        </div>

        {/* Right Cluster: Note, Flag, Speed, CC, PiP, Theater, Settings (Desktop) | ... Study Tools (Mobile) | Fullscreen */}
        <div className="ml-auto flex max-w-full flex-wrap items-center gap-0.5 sm:gap-1">
          {/* Desktop Direct: Add Timestamp Note (N) */}
          <button
            type="button"
            data-testid="player-note-btn"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setActivePopover('none');
              if (isInFullscreenMode) {
                setActiveFsPanel('notes');
                setNoteFocusRequestKey((k) => k + 1);
              } else {
                onPinNote(usePlayerStore.getState().currentTime);
              }
            }}
            title="Add Timestamp Note (N)"
            aria-label="Add Timestamp Note"
            className="cq-player-desktop h-8 items-center gap-1 rounded-locus-sm px-2 text-[11px] font-medium text-white/85 transition hover:bg-white/15 hover:text-white active:scale-95"
          >
            <StickyNote
              className="h-3.5 w-3.5 text-[var(--accent-primary)]"
              aria-hidden="true"
            />
            <span className="cq-player-wide-label">Note</span>
          </button>

          {/* Desktop Direct: Flag Doubt (R) */}
          <button
            type="button"
            data-testid="player-flag-btn"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setActivePopover('none');
              onFlagRevision(usePlayerStore.getState().currentTime);
              setFlagFeedback(true);
              showPlayerToast('Flagged to Exam Revision Queue');
              window.setTimeout(() => setFlagFeedback(false), 1600);
            }}
            title="Flag Doubt for Revision (R)"
            aria-label="Flag Doubt"
            className="cq-player-desktop h-8 items-center gap-1 rounded-locus-sm px-2 text-[11px] font-medium text-white/85 transition hover:bg-white/15 hover:text-white active:scale-95"
          >
            <Flag className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            <span className="cq-player-wide-label">Flag</span>
          </button>

          {/* Speed Popover (Both Mobile & Desktop) */}
          <div className="relative">
            <button
              type="button"
              data-testid="speed-menu-trigger"
              aria-expanded={activePopover === 'speed'}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                openPopover('speed');
              }}
              aria-label="Playback speed"
              title="Playback Speed (< / >)"
              className={cn(
                'flex min-h-[44px] min-w-[44px] items-center justify-center rounded-locus-sm px-2 font-mono text-[11px] font-semibold transition active:scale-95 sm:h-8 sm:min-h-0 sm:min-w-0',
                activePopover === 'speed'
                  ? 'bg-white/20 text-white'
                  : 'text-white/95 hover:bg-white/15',
              )}
            >
              {playbackRate}×
            </button>
            {activePopover === 'speed' ? (
              <div
                data-testid="speed-menu-popover"
                data-player-popover-surface="true"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="locus-overlay-safe absolute right-0 bottom-11 z-50 flex min-w-[84px] flex-col gap-0.5 rounded-locus-sm bg-black/95 p-1.5 shadow-2xl"
              >
                {PLAYBACK_SPEEDS.map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPlaybackRate(rate);
                      setActivePopover('none');
                      showPlayerToast(`Speed ${rate}×`);
                    }}
                    className={cn(
                      'rounded-locus-sm px-2.5 py-1 text-left font-mono text-xs transition',
                      playbackRate === rate
                        ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-primary)]'
                        : 'text-white/85 hover:bg-white/15',
                    )}
                  >
                    {rate}×
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {/* Desktop Direct: CC Toggle */}
          <button
            type="button"
            data-testid="player-captions-btn"
            aria-pressed={captionsEnabled}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              handleToggleCaptions();
            }}
            title={captionsEnabled ? 'Turn Captions Off (C)' : 'Turn Captions On (C)'}
            aria-label={captionsEnabled ? 'Disable captions' : 'Enable captions'}
            className={cn(
              'cq-player-desktop-inline hidden h-8 items-center justify-center gap-1 rounded-locus-sm px-2 font-mono text-[11px] font-semibold transition active:scale-95',
              captionsEnabled
                ? 'bg-white/20 text-[var(--accent-primary)]'
                : 'text-white/85 hover:bg-white/15 hover:text-white',
            )}
          >
            <Subtitles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="cq-player-wide-label">CC</span>
          </button>

          {/* Desktop Direct: Theater Mode */}
          <button
            type="button"
            data-testid="player-theater-btn"
            aria-pressed={isTheater}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setActivePopover('none');
              const nextTheater = !usePlayerStore.getState().isTheater;
              toggleTheater();
              showPlayerToast(nextTheater ? 'Theater Mode enabled' : 'Default view restored');
            }}
            title="Theater Mode (T)"
            aria-label="Toggle Theater Mode"
            className={cn(
              'cq-player-desktop h-8 w-8 items-center justify-center rounded-locus-sm transition active:scale-95',
              isTheater
                ? 'bg-white/20 text-[var(--accent-primary)]'
                : 'text-white/85 hover:bg-white/15 hover:text-white',
            )}
          >
            <MonitorPlay className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {/* Desktop Direct: Floating Mini Window Player */}
          <button
            type="button"
            data-testid="player-miniplayer-btn"
            aria-pressed={isMiniPlayer}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setActivePopover('none');
              const nextMini = !usePlayerStore.getState().isMiniPlayer;
              toggleMiniPlayer();
              showPlayerToast(nextMini ? 'Opened in Mini Window' : 'Returned to Full Player');
            }}
            title="Mini Window Player (I)"
            aria-label={isMiniPlayer ? 'Return to Full Player' : 'Open Mini Window Player'}
            className={cn(
              'cq-player-desktop h-8 w-8 items-center justify-center rounded-locus-sm transition active:scale-95',
              isMiniPlayer
                ? 'bg-white/20 text-[var(--accent-primary)]'
                : 'text-white/85 hover:bg-white/15 hover:text-white',
            )}
          >
            <PictureInPicture2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {/* Shared Popover Anchor Container for Desktop Settings (⚙) & Mobile Study Tools (⋯) */}
          <div data-player-popover-anchor="true" className="relative">
            {/* Desktop Settings Trigger */}
            <button
              type="button"
              data-testid="player-settings-btn"
              aria-expanded={activePopover === 'settings'}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                openPopover('settings');
              }}
              title="Settings (A-B Loop, PDF Peek, Quality & Player Mode)"
              aria-label="Player settings"
              className={cn(
                'cq-player-desktop h-8 w-8 items-center justify-center rounded-locus-sm transition active:scale-95',
                activePopover === 'settings'
                  ? 'bg-white/20 text-white'
                  : 'text-white/85 hover:bg-white/15 hover:text-white',
              )}
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            {/* Compact Container Study Tools Trigger */}
            <button
              type="button"
              data-testid="player-tools-btn"
              aria-expanded={activePopover === 'tools' || activePopover === 'settings'}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                openPopover('tools');
              }}
              title="Study Tools & Player Options"
              aria-label="Study tools"
              className={cn(
                'cq-player-compact-tools min-h-[44px] min-w-[44px] items-center justify-center rounded-locus-sm transition active:scale-95 sm:h-8 sm:w-8 sm:min-h-0 sm:min-w-0',
                activePopover === 'tools' || activePopover === 'settings'
                  ? 'bg-white/20 text-white'
                  : 'text-white/85 hover:bg-white/15 hover:text-white',
              )}
            >
              <Ellipsis className="h-4 w-4" aria-hidden="true" />
            </button>

            {/* Mobile Study Tools Popover */}
            {activePopover === 'tools' ? (
              <div
                data-testid="player-tools-popover"
                data-player-popover-surface="true"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="locus-overlay-safe absolute right-0 bottom-11 z-50 w-[min(260px,calc(100vw-24px))] rounded-locus-md bg-[#0c0e14]/96 p-2 text-xs text-white shadow-2xl"
              >
                <div className="space-y-0.5">
                  <button
                    type="button"
                    data-testid="mobile-player-note-btn"
                    onClick={() => {
                      setActivePopover('none');
                      if (isInFullscreenMode) {
                        setActiveFsPanel('notes');
                        setNoteFocusRequestKey((k) => k + 1);
                      } else {
                        onPinNote(usePlayerStore.getState().currentTime);
                      }
                    }}
                    className="flex w-full items-center justify-between rounded-locus-sm px-2.5 py-2 text-left text-white/90 transition hover:bg-white/12"
                  >
                    <span className="inline-flex items-center gap-2">
                      <StickyNote
                        className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                        aria-hidden="true"
                      />
                      <span>Add Timestamp Note</span>
                    </span>
                    <kbd className="font-mono text-[10px] text-white/50">N</kbd>
                  </button>

                  <button
                    type="button"
                    data-testid="mobile-player-flag-btn"
                    onClick={() => {
                      setActivePopover('none');
                      onFlagRevision(usePlayerStore.getState().currentTime);
                      setFlagFeedback(true);
                      showPlayerToast('Flagged to Exam Revision Queue');
                      window.setTimeout(() => setFlagFeedback(false), 1600);
                    }}
                    className="flex w-full items-center justify-between rounded-locus-sm px-2.5 py-2 text-left text-white/90 transition hover:bg-white/12"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Flag className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                      <span>Flag Doubt</span>
                    </span>
                    <kbd className="font-mono text-[10px] text-white/50">R</kbd>
                  </button>

                  <button
                    type="button"
                    data-testid="mobile-player-share-btn"
                    onClick={() => {
                      setActivePopover('none');
                      void handleShareLecture();
                    }}
                    className="flex min-h-[44px] w-full items-center justify-between rounded-locus-sm px-2.5 py-2 text-left text-white/90 transition hover:bg-white/12 sm:min-h-0"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Share2 className="h-3.5 w-3.5 text-white/75" aria-hidden="true" />
                      <span>Share Timestamp</span>
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="mobile-player-mini-btn"
                    onClick={() => {
                      setActivePopover('none');
                      toggleMiniPlayer();
                    }}
                    className="flex min-h-[44px] w-full items-center justify-between rounded-locus-sm px-2.5 py-2 text-left text-white/90 transition hover:bg-white/12 sm:min-h-0"
                  >
                    <span className="inline-flex items-center gap-2">
                      <PictureInPicture2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                      <span>{isMiniPlayer ? 'Dock to Full Player' : 'Mini Window Player'}</span>
                    </span>
                    <kbd className="font-mono text-[10px] text-white/50">I</kbd>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActivePopover('none');
                      handleToggleCaptions();
                    }}
                    className="flex min-h-[44px] w-full items-center justify-between rounded-locus-sm px-2.5 py-2 text-left text-white/90 transition hover:bg-white/12 sm:min-h-0"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Subtitles className="h-3.5 w-3.5 text-white/75" aria-hidden="true" />
                      <span>Captions (CC)</span>
                    </span>
                    <span className="text-[10px] text-white/50">
                      {captionsEnabled ? 'On' : 'Off'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (abLoop.a === null) setLoopA();
                      else if (abLoop.b === null) setLoopB();
                      else clearAbLoop();
                    }}
                    className="flex w-full items-center justify-between rounded-locus-sm px-2.5 py-2 text-left text-white/90 transition hover:bg-white/12"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Repeat
                        className={cn(
                          'h-3.5 w-3.5',
                          abLoop.a !== null ? 'text-[var(--accent-primary)]' : 'text-white/75',
                        )}
                        aria-hidden="true"
                      />
                      <span>
                        {abLoop.a === null
                          ? 'A-B Concept Loop'
                          : abLoop.b === null
                            ? 'Set Loop B'
                            : 'Clear A-B Loop'}
                      </span>
                    </span>
                    <kbd className="font-mono text-[10px] text-white/50">A/B</kbd>
                  </button>
                </div>

                {/* Prev / Next Lecture */}
                <div className="my-1.5 grid grid-cols-2 gap-1 border-t border-white/10 pt-1.5">
                  <button
                    type="button"
                    disabled={!resolvedPrevVideo}
                    onClick={() => {
                      setActivePopover('none');
                      handleSelectPrev();
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-locus-sm px-2 py-1.5 text-[11px] font-medium text-white/90 transition hover:bg-white/12 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Prev</span>
                  </button>
                  <button
                    type="button"
                    disabled={!nextVideo}
                    onClick={() => {
                      if (!nextVideo) return;
                      setActivePopover('none');
                      onSelectNextVideo();
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-locus-sm px-2 py-1.5 text-[11px] font-medium text-white/90 transition hover:bg-white/12 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <span>Next</span>
                    <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                {/* Layout & Mode Tools */}
                <div className="space-y-0.5 border-t border-white/10 pt-1.5">
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActivePopover('chapters');
                    }}
                    className="flex w-full items-center justify-between rounded-locus-sm px-2.5 py-1.5 text-left text-white/90 transition hover:bg-white/12"
                  >
                    <span>Chapters</span>
                    <span className="text-[10px] text-white/50">
                      {chapters.length > 0 ? chapters.length : 'Add'} ›
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActivePopover('none');
                      togglePdfSplitOpen();
                    }}
                    className="flex w-full items-center justify-between rounded-locus-sm px-2.5 py-1.5 text-left text-white/90 transition hover:bg-white/12"
                  >
                    <span className="inline-flex items-center gap-2">
                      <BookOpen className="h-3.5 w-3.5 text-white/75" aria-hidden="true" />
                      <span>PDF Peek</span>
                    </span>
                    <span className="text-[10px] text-white/50">
                      {isPdfSplitOpen ? 'On' : 'P'}
                    </span>
                  </button>

                  {qualityLevels.length > 0 || audioTracks.length > 1 || isYouTubeSource ? (
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActivePopover('settings');
                      }}
                      className="flex w-full items-center justify-between rounded-locus-sm px-2.5 py-1.5 text-left text-white/90 transition hover:bg-white/12"
                    >
                      <span className="inline-flex items-center gap-2">
                        <SlidersHorizontal
                          className="h-3.5 w-3.5 text-white/75"
                          aria-hidden="true"
                        />
                        <span>Quality &amp; Player Mode</span>
                      </span>
                      <span className="text-[10px] text-white/50">›</span>
                    </button>
                  ) : null}

                  {isYouTubeSource && video.youtube_id ? (
                    <a
                      href={buildYouTubeWatchUrl(video.youtube_id)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setActivePopover('none')}
                      className="flex w-full items-center justify-between rounded-locus-sm px-2.5 py-1.5 text-left text-white/90 transition hover:bg-white/12"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Tv2 className="h-3.5 w-3.5 text-white/75" aria-hidden="true" />
                        <span>Open on YouTube</span>
                      </span>
                      <span className="text-[10px] text-white/50">↗</span>
                    </a>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* Unified Settings Popover (Desktop ⚙ directly + Mobile Quality submenu) */}
            {activePopover === 'settings' ? (
              <div
                data-testid="player-settings-popover"
                data-player-popover-surface="true"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="locus-overlay-safe !absolute max-h-[min(50vh,220px)] overflow-y-auto right-0 bottom-11 z-50 flex min-w-[228px] flex-col gap-1.5 rounded-locus-md bg-[#0c0e14]/96 p-2.5 text-xs text-white shadow-2xl"
              >
                <div className="flex flex-col gap-0.5">
                  <span className="px-2 py-0.5 text-[10px] font-semibold tracking-wider text-white/55 uppercase">
                    Study Controls
                  </span>
                  <button
                    type="button"
                    data-testid="settings-ab-loop-btn"
                    onClick={() => {
                      if (abLoop.a === null) {
                        setLoopA();
                        showPlayerToast('Loop A set — tap again for B');
                      } else if (abLoop.b === null) {
                        setLoopB();
                        showPlayerToast('A-B Loop active');
                      } else {
                        clearAbLoop();
                        showPlayerToast('A-B Loop cleared');
                      }
                    }}
                    className="flex items-center justify-between rounded-locus-sm px-2 py-1.5 text-left text-white/90 transition hover:bg-white/12"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Repeat
                        className={cn(
                          'h-3.5 w-3.5',
                          abLoop.a !== null ? 'text-[var(--accent-primary)]' : 'text-white/75',
                        )}
                        aria-hidden="true"
                      />
                      <span>
                        {abLoop.a === null
                          ? 'A-B Loop'
                          : abLoop.b === null
                            ? `Loop A ${formatTimestamp(abLoop.a)} → Set B`
                            : 'Clear A-B Loop'}
                      </span>
                    </span>
                    <kbd className="font-mono text-[10px] text-white/50">A/B</kbd>
                  </button>

                  <button
                    type="button"
                    data-testid="settings-pdf-peek-btn"
                    onClick={() => {
                      const nextPdf = !usePlayerStore.getState().isPdfSplitOpen;
                      togglePdfSplitOpen();
                      setActivePopover('none');
                      showPlayerToast(nextPdf ? 'PDF Peek opened' : 'PDF Peek closed');
                    }}
                    className="flex items-center justify-between rounded-locus-sm px-2 py-1.5 text-left text-white/90 transition hover:bg-white/12"
                  >
                    <span className="inline-flex items-center gap-2">
                      <BookOpen className="h-3.5 w-3.5 text-white/75" aria-hidden="true" />
                      <span>PDF Peek</span>
                    </span>
                    <span className="text-[10px] text-white/50">
                      {isPdfSplitOpen ? 'On' : 'P'}
                    </span>
                  </button>
                </div>

                {qualityLevels.length > 0 ? (
                  <div className="flex flex-col gap-0.5 border-t border-white/10 pt-2">
                    <span className="px-2 py-0.5 text-[10px] font-semibold tracking-wider text-white/55 uppercase">
                      Quality
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        selectQualityLevel('auto');
                        setActivePopover('none');
                        showPlayerToast('Quality set to Auto');
                      }}
                      className={cn(
                        'flex items-center justify-between rounded-locus-sm px-2 py-1 text-left transition',
                        selectedQualityId === 'auto'
                          ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-primary)]'
                          : 'text-white/85 hover:bg-white/12',
                      )}
                    >
                      <span>Auto</span>
                      {selectedQualityId === 'auto' ? (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : null}
                    </button>
                    {qualityLevels.map((lvl) => (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() => {
                          selectQualityLevel(lvl.id);
                          setActivePopover('none');
                          showPlayerToast(`Quality set to ${lvl.label}`);
                        }}
                        className={cn(
                          'flex items-center justify-between rounded-locus-sm px-2 py-1 text-left font-mono transition',
                          selectedQualityId === lvl.id
                            ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-primary)]'
                            : 'text-white/85 hover:bg-white/12',
                        )}
                      >
                        <span>{lvl.label}</span>
                        {selectedQualityId === lvl.id ? (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : null}
                      </button>
                    ))}
                  </div>
                ) : null}

                {audioTracks.length > 1 ? (
                  <div className="flex flex-col gap-0.5 border-t border-white/10 pt-2">
                    <span className="px-2 py-0.5 text-[10px] font-semibold tracking-wider text-white/55 uppercase">
                      Audio Track
                    </span>
                    {audioTracks.map((tr) => (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() => {
                          selectAudioTrack(tr.id);
                          setActivePopover('none');
                          showPlayerToast(`Audio: ${tr.label}`);
                        }}
                        className={cn(
                          'flex items-center justify-between rounded-locus-sm px-2 py-1 text-left transition',
                          selectedAudioTrackId === tr.id
                            ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-primary)]'
                            : 'text-white/85 hover:bg-white/12',
                        )}
                      >
                        <span className="truncate">{tr.label}</span>
                        {selectedAudioTrackId === tr.id ? (
                          <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        ) : null}
                      </button>
                    ))}
                  </div>
                ) : null}

                {isYouTubeSource ? (
                  <div className="flex flex-col gap-0.5 border-t border-white/10 pt-2">
                    <button
                      type="button"
                      data-testid="player-mode-toggle"
                      aria-pressed={!cleanEmbedMode}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleTogglePlayerMode();
                      }}
                      className="flex items-center gap-2 rounded-locus-sm px-2 py-1.5 text-left text-white/90 transition hover:bg-white/12"
                    >
                      <Tv2
                        className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]"
                        aria-hidden="true"
                      />
                      <span className="whitespace-nowrap">
                        {cleanEmbedMode ? 'Unlock YT Quality Gear' : 'Lock LOCUS Player'}
                      </span>
                    </button>

                    {video.youtube_id ? (
                      <a
                        data-testid="youtube-attribution-link"
                        href={buildYouTubeWatchUrl(video.youtube_id)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setActivePopover('none')}
                        className="flex items-center justify-between rounded-locus-sm px-2 py-1.5 text-left text-white/90 transition hover:bg-white/12"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Tv2 className="h-3.5 w-3.5 text-white/75" aria-hidden="true" />
                          <span>Open on YouTube</span>
                        </span>
                        <span className="text-[10px] text-white/50">↗</span>
                      </a>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          <button
            type="button"
            data-testid="player-fullscreen-btn"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              void handleToggleFullscreen();
            }}
            title="Fullscreen (F)"
            aria-label="Toggle fullscreen"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-locus-sm text-white/95 transition hover:bg-white/15 active:scale-95 sm:h-8 sm:w-8 sm:min-h-0 sm:min-w-0"
          >
            {isFullscreen || landscapeFallbackActive ? (
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Chapters Popover (works in both inline and fullscreen modes) */}
      {activePopover === 'chapters' ? (
        <PlayerChaptersPopoverBridge
          chapters={chapters}
          duration={effectiveDuration}
          hasCustomChapters={hasCustomChapters}
          onJumpToChapter={handleJumpToChapter}
          onStepChapter={handleStepChapter}
          onSaveChapters={handleSaveChapters}
          onResetChapters={handleResetChapters}
          onClose={() => setActivePopover('none')}
        />
      ) : null}
    </div>
  );

  return (
    <div
      data-testid="locus-player-viewport"
      data-landscape-fallback={landscapeFallbackActive ? 'true' : 'false'}
      className={
        landscapeFallbackActive
          ? 'fixed inset-0 z-[99999] flex items-center justify-center bg-black'
          : 'relative w-full shrink-0'
      }
    >
      <Container
        ref={containerRef}
        data-testid="locus-player"
        data-clean-embed={cleanEmbedMode ? 'true' : 'false'}
        aria-label={`Lecture player: ${video.title}`}
        onMouseMove={scheduleControlsHide}
        onMouseLeave={() => {
          if (isPlaying && !isScrubbing && !isSidebarFocused && activePopover === 'none') {
            setControlsVisible(false);
            setActivePopover('none');
          }
        }}
        style={
          landscapeFallbackActive
            ? {
                width: '100dvh',
                height: '100dvw',
                transform: 'rotate(90deg)',
                transformOrigin: 'center center',
                paddingTop: 'env(safe-area-inset-right, 0px)',
                paddingRight: 'env(safe-area-inset-bottom, 0px)',
                paddingBottom: 'env(safe-area-inset-left, 0px)',
                paddingLeft: 'env(safe-area-inset-top, 0px)',
              }
            : undefined
        }
        className={cn(
          'group relative flex bg-black select-none focus:outline-none',
          landscapeFallbackActive
            ? 'h-[100dvh] shrink-0 flex-row overflow-hidden rounded-none border-0'
            : isFullscreen
              ? 'h-[100dvh] w-full flex-row overflow-hidden rounded-none border-0'
              : 'w-full shrink-0 flex-col overflow-visible rounded-none border-y sm:rounded-locus-md sm:border border-[var(--border-subtle)] shadow-[var(--shadow-card)]',
        )}
      >
        {/* Left/Primary Video Stage — width-driven 16:9 fit with subtle Ambient Blur backdrop for vertical/4:3 videos */}
        <div
          ref={assignVideoStageRef}
          data-testid="locus-video-stage"
          className={cn(
            'relative overflow-hidden bg-black',
            isInFullscreenMode
              ? 'h-full min-w-0 flex-1'
              : isTheater
                ? 'aspect-video w-full shrink-0 rounded-none max-h-[42dvh] lg:max-h-[72vh] lg:max-w-[calc(72vh*16/9)] mx-auto'
                : dataSaverMode
                  ? 'aspect-video w-full shrink-0 rounded-none max-h-[34dvh] lg:max-h-[48vh] lg:max-w-[calc(48vh*16/9)] mx-auto'
                  : 'aspect-video w-full shrink-0 rounded-none max-h-[42dvh] lg:max-h-[68vh] lg:max-w-[calc(68vh*16/9)] mx-auto',
          )}
        >
          {/* Subtle Ambient Blur backdrop for vertical/4:3 videos — disabled in Battery Saver / Cool Mode */}
          {!isMiniPlayer && !batterySaverMode && (video.youtube_id || batch?.thumbnail_url) ? (
            <img
              src={
                video.youtube_id
                  ? getYouTubeThumbnail(video.youtube_id, 'hqdefault')
                  : (batch?.thumbnail_url ?? '')
              }
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="pointer-events-none hidden sm:block absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-2xl saturate-125"
            />
          ) : null}

          {/* Strict Click-to-Load & Single-Engine Guard: hand off media engine cleanly when Mini Window is active */}
          {isMiniPlayer ? (
            <div
              data-testid="player-mini-handoff-placeholder"
              className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-b from-[#0d1018] to-black px-4 text-center"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-[var(--accent-primary)] ring-1 ring-white/15 backdrop-blur-md">
                <PictureInPicture2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-white">Playing in Mini Window</p>
                <p className="text-xs text-white/60">
                  Switch freely between StudyVibe, Notes, PDFs, or any page while watching.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMiniPlayer(false)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-white/15 px-4 py-1.5 text-xs font-semibold text-white ring-1 ring-white/20 transition hover:bg-white/25 active:scale-95"
              >
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Dock Back to Full Player</span>
              </button>
            </div>
          ) : video.source_type === 'youtube' && video.youtube_id ? (
            hasStarted || isNativeYouTube ? (
              <YouTubeEngine key={video.id}
                youtubeId={video.youtube_id}
                initialWatchedSec={video.watched_seconds ?? 0}
                onDurationDiscovered={onDurationDiscovered}
                onSaveProgress={onSaveProgress}
              />
            ) : null
          ) : resolvedHtml5Url ? (
            <Html5Engine key={video.id}
              src={resolvedHtml5Url}
              initialWatchedSec={video.watched_seconds ?? 0}
              onDurationDiscovered={onDurationDiscovered}
              onSaveProgress={onSaveProgress}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-black text-xs text-slate-400">
              Preparing local lecture stream...
            </div>
          )}

          {/* Gesture Capture Surface (Double-Tap Left/Right +/-10s, Single-Tap Play/Pause, Hold 2x) */}
          {hasStarted && !endScreenVisible && !isNativeYouTube ? (
            <div
              data-testid="player-gesture-surface"
              aria-label="Video playback surface"
              onPointerDown={handleStagePointerDown}
              onPointerUp={handleStagePointerUp}
              onPointerCancel={handleStagePointerCancel}
              className="absolute inset-0 z-10 cursor-default touch-manipulation"
            />
          ) : null}

          {/* Mobile YouTube-Style Center Overlay (-10s | Play/Pause | +10s, auto-hides after 3s) */}
          {hasStarted &&
          isPlaying &&
          controlsVisible &&
          !endScreenVisible &&
          !isNativeYouTube ? (
            <div
              data-testid="mobile-stage-transport-overlay"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="pointer-events-none absolute inset-x-0 top-1/2 z-20 flex -translate-y-1/2 items-center justify-center gap-6 md:hidden"
            >
              <button
                type="button"
                aria-label="Rewind 10 seconds"
                onClick={(e) => {
                  e.stopPropagation();
                  seekRelative(-10);
                  flashRippleFeedback('left', '-10s');
                  scheduleControlsHide();
                }}
                className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-md active:scale-90"
              >
                <RotateCcw className="h-5 w-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={isPlaying ? 'Pause' : 'Play'}
                onClick={(e) => {
                  e.stopPropagation();
                  togglePlay();
                  scheduleControlsHide();
                }}
                className="pointer-events-auto flex h-14 w-14 items-center justify-center rounded-full bg-black/75 text-white ring-1 ring-white/25 backdrop-blur-md active:scale-90"
              >
                <Pause className="h-6 w-6 fill-current" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Forward 10 seconds"
                onClick={(e) => {
                  e.stopPropagation();
                  seekRelative(10);
                  flashRippleFeedback('right', '+10s');
                  scheduleControlsHide();
                }}
                className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-md active:scale-90"
              >
                <RotateCw className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          ) : null}

          {/* Clean Translucent Pause Veil (masks YouTube pause clutter cleanly) */}
          {hasStarted &&
          !isPlaying &&
          !isBuffering &&
          !endScreenVisible &&
          !isNativeYouTube &&
          !pausedPillHidden ? (
            <div
              data-testid="player-paused-overlay"
              onClick={() => play()}
              className="absolute inset-0 z-[15] flex cursor-pointer flex-col items-center justify-center gap-3 bg-black/45 backdrop-blur-[2px] transition-opacity duration-200"
            >
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  data-testid="paused-resume-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    play();
                  }}
                  aria-label="Resume lecture (Press H to hide)"
                  title="Resume lecture (Space / K, or H to hide veil)"
                  className={cn(
                    'pointer-events-auto inline-flex h-12 items-center gap-2 rounded-full bg-black/80 px-5 text-xs font-semibold text-white ring-1 ring-white/25 shadow-lg backdrop-blur-md transition-all duration-300 hover:scale-105 hover:bg-black/95 active:scale-95',
                    pausedPillFaded ? 'opacity-75' : 'opacity-100',
                  )}
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>Resume</span>
                </button>
                <button
                  type="button"
                  data-testid="paused-add-note-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPinNote(usePlayerStore.getState().currentTime);
                  }}
                  className="pointer-events-auto inline-flex h-12 items-center gap-1.5 rounded-full border border-white/25 bg-black/75 px-4 text-xs font-semibold text-white shadow-lg backdrop-blur-md transition hover:bg-white/20 active:scale-95"
                >
                  <StickyNote className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                  <span>+ Note @ {formatTimestamp(Math.floor(usePlayerStore.getState().currentTime))}</span>
                </button>
              </div>
              <span className="rounded-full bg-black/55 px-2.5 py-0.5 text-[11px] font-medium text-white/80">
                Click or press Space to resume
              </span>
            </div>
          ) : null}

          {/* Buffering Spinner (Plyr-minimal) */}
          {hasStarted && isBuffering && !endScreenVisible && !isNativeYouTube ? (
            <div
              aria-label="Buffering"
              className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-black/70 text-white backdrop-blur-md">
                <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
              </div>
            </div>
          ) : null}

          {/* Strict Click-to-Load Static Thumbnail Facade (Play-Button-Only Start) */}
          {!hasStarted && !isNativeYouTube ? (
            <div
              data-testid="player-thumbnail-facade"
              className="course-art absolute inset-0 z-[18] flex flex-col items-center justify-center bg-black"
            >
              {video.source_type === 'youtube' && video.youtube_id && (
                <LecturePoster key={video.youtube_id} youtubeId={video.youtube_id} title={video.title} />
              )}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-black/30" />

              <div className="relative z-10 flex flex-col items-center gap-3 px-4 text-center">
                <button
                  type="button"
                  data-testid="facade-play-btn"
                  onClick={() => {
                    setResumeDismissed(true);
                    play();
                  }}
                  aria-label="Play lecture"
                  className="locus-accent-btn flex h-16 w-16 items-center justify-center rounded-full shadow-2xl transition-transform hover:scale-105 active:scale-95 sm:h-[72px] sm:w-[72px]"
                >
                  <Play
                    className="ml-0.5 h-6 w-6 fill-current sm:ml-1 sm:h-7 sm:w-7"
                    aria-hidden="true"
                  />
                </button>
              </div>

              <div className="relative z-30 mt-5 px-4 sm:absolute sm:inset-x-0 sm:bottom-20 sm:mt-0 sm:flex sm:justify-center">
                <PlayerResumePill
                  dismissed={resumeDismissed}
                  onResume={(sec) => {
                    setResumeDismissed(true);
                    seekTo(sec);
                    play();
                  }}
                  onRestart={() => {
                    setResumeDismissed(true);
                    seekTo(0);
                    play();
                  }}
                />
              </div>
            </div>
          ) : null}

          {/* Compliant End-Card Overlay (Auto-Advance Countdown / Cross-Course / Mark Revised / Replay) */}
          {endScreenVisible ? (
            <div
              data-testid="locus-end-overlay"
              className="absolute inset-0 z-30 flex flex-col items-center justify-center overflow-y-auto bg-black/88 px-3 pt-3 pb-12 text-center backdrop-blur-xl sm:p-6 sm:pb-14"
            >
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-emerald-300 uppercase sm:text-[11px]">
                {autoAdvanceTarget?.kind === 'course'
                  ? '✦ Course Complete · Mastery Unlocked'
                  : '✦ Lecture Complete · +30 XP · Curiosity & Mastery ↑'}
              </span>
              <h3 className="mt-1.5 line-clamp-2 max-w-lg font-display text-sm leading-snug font-semibold text-white sm:mt-2 sm:text-2xl">
                {autoAdvanceTarget
                  ? `Up Next: ${autoAdvanceTarget.title}`
                  : nextVideo
                    ? `Up Next: ${nextVideo.title}`
                    : video.title}
              </h3>
              {autoAdvanceTarget?.subtitle ? (
                <p className="mt-0.5 line-clamp-1 max-w-md text-[11px] text-white/75 sm:mt-1 sm:text-xs">
                  {autoAdvanceTarget.subtitle}
                </p>
              ) : null}
              {autoAdvanceSecondsLeft !== null ? (
                <p
                  data-testid="auto-advance-countdown"
                  className="mt-1 font-mono text-[11px] font-medium text-white/85 tabular-nums sm:mt-2 sm:text-xs"
                >
                  Starting in {autoAdvanceSecondsLeft}s…
                </p>
              ) : null}
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5 sm:mt-5 sm:gap-3">
                {autoAdvanceTarget && onAutoAdvanceNow ? (
                  <>
                    <button
                      type="button"
                      data-testid="end-card-play-next-btn"
                      onClick={() => {
                        setAutoAdvanceSecondsLeft(null);
                        onAutoAdvanceNow();
                      }}
                      className="locus-accent-btn inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs font-semibold sm:px-5 sm:text-sm"
                    >
                      <SkipForward className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {autoAdvanceTarget.kind === 'course'
                          ? autoAdvanceSecondsLeft !== null
                            ? 'Start Next Course Now'
                            : 'Continue to Next Course'
                          : autoAdvanceSecondsLeft !== null
                            ? 'Play Now'
                            : 'Continue to Next Lecture'}
                      </span>
                    </button>
                    {autoAdvanceSecondsLeft !== null ? (
                      <button
                        type="button"
                        data-testid="end-card-cancel-autoadvance-btn"
                        onClick={() => {
                          setAutoAdvanceCancelled(true);
                          setAutoAdvanceSecondsLeft(null);
                        }}
                        className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 text-xs font-medium text-white transition hover:bg-white/20 sm:text-sm"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                        <span>Cancel</span>
                      </button>
                    ) : null}
                  </>
                ) : nextVideo ? (
                  <button
                    type="button"
                    data-testid="end-card-play-next-btn"
                    onClick={onSelectNextVideo}
                    className="locus-accent-btn inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs font-semibold sm:text-sm"
                  >
                    <SkipForward className="h-4 w-4" aria-hidden="true" />
                    <span>Play Next Lecture</span>
                  </button>
                ) : null}
                {onMarkRevised ? (
                  <button
                    type="button"
                    data-testid="end-card-mark-revised-btn"
                    onClick={() => {
                      setAutoAdvanceCancelled(true);
                      setAutoAdvanceSecondsLeft(null);
                      onMarkRevised();
                      setEndRevisedDone(true);
                    }}
                    className={cn(
                      'inline-flex h-10 items-center gap-2 rounded-full border px-4 text-xs font-semibold transition sm:text-sm',
                      endRevisedDone
                        ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                        : 'border-white/20 bg-white/10 text-white hover:bg-white/20',
                    )}
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>{endRevisedDone ? 'Revised' : 'Mark Revised'}</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setAutoAdvanceCancelled(true);
                    setAutoAdvanceSecondsLeft(null);
                    seekTo(0);
                    play();
                  }}
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 text-xs font-medium text-white transition hover:bg-white/20 sm:text-sm"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Replay</span>
                </button>
              </div>
            </div>
          ) : null}

          {/* Temporary 2x Speed Hold Badge */}
          {savedRateBeforeHold !== null ? (
            <div className="pointer-events-none absolute top-4 left-1/2 z-30 -translate-x-1/2 rounded-locus-sm border border-white/20 bg-black/80 px-3 py-1 font-mono text-xs font-semibold text-white backdrop-blur-md">
              2.0× Speed Hold
            </div>
          ) : null}

          {/* Double-Tap Center Play/Pause Ripple Feedback */}
          {centerTapFeedback ? (
            <div
              key={centerTapFeedback.key}
              data-testid="center-tap-feedback"
              className="pointer-events-none absolute top-1/2 left-1/2 z-30 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/80 text-white shadow-xl backdrop-blur-md"
            >
              {centerTapFeedback.action === 'pause' ? (
                <Pause className="h-7 w-7 fill-current" aria-hidden="true" />
              ) : (
                <Play className="ml-0.5 h-7 w-7 fill-current" aria-hidden="true" />
              )}
            </div>
          ) : null}

          {/* Double-Tap / Keyboard Seek Ripple Feedback */}
          {rippleFeedback ? (
            <div
              key={rippleFeedback.key}
              data-testid="seek-ripple-feedback"
              className={cn(
                'pointer-events-none absolute top-1/2 z-30 -translate-y-1/2 rounded-full border border-white/20 bg-black/80 px-4 py-2 font-mono text-sm font-semibold text-white backdrop-blur-md transition-opacity duration-150',
                rippleFeedback.side === 'left' ? 'left-6 sm:left-10' : 'right-6 sm:right-10',
              )}
            >
              {rippleFeedback.label}
            </div>
          ) : null}

          {/* Transient Volume / Mute HUD Pill (ArrowUp / ArrowDown / M) */}
          {volumeHud ? (
            <div
              key={volumeHud.key}
              data-testid="player-volume-hud"
              className="pointer-events-none absolute top-14 left-1/2 z-30 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/20 bg-black/85 px-3.5 py-1.5 font-mono text-xs font-semibold text-white shadow-lg backdrop-blur-md"
            >
              {volumeHud.muted ? (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{volumeHud.label}</span>
            </div>
          ) : null}

          {/* Pomodoro Auto-Pause Notice */}
          {pomodoroPausedNotice ? (
            <div className="absolute top-3 right-3 left-3 z-30 flex items-center justify-between gap-3 rounded-locus-sm border border-[var(--accent-border)] bg-black/85 px-3.5 py-2 text-xs text-white backdrop-blur-xl">
              <span>{pomodoroPausedNotice}</span>
              <button
                type="button"
                onClick={clearPomodoroNotice}
                className="rounded-locus-sm bg-white/15 px-2.5 py-1 font-medium hover:bg-white/25"
              >
                Dismiss
              </button>
            </div>
          ) : null}

          {/* Subtle In-Player Toast (Snap Frame / Quality Toggle / Revised — visible inside native fullscreen) */}
          {fsToast ? (
            <div
              role="status"
              data-testid="player-inline-toast"
              className="pointer-events-none absolute top-14 left-1/2 z-30 max-w-[90%] -translate-x-1/2 truncate rounded-locus-sm border border-white/20 bg-black/85 px-3.5 py-1.5 text-xs font-medium text-white shadow-lg backdrop-blur-xl"
            >
              {fsToast}
            </div>
          ) : null}

          {/* Top Overlay: Lecture Title, Unboxed Batch/Subject Metadata, Share Button, A-B Loop & Fullscreen Actions (auto-hides during playback in fullscreen; always click-safe on inline stage) */}
          <div
            data-testid="player-top-overlay"
            className={cn(
              'pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-3 bg-gradient-to-b from-black/82 via-black/42 to-transparent px-3 pt-3 pb-7 transition-opacity duration-200 sm:px-4',
              controlsVisible || !isInFullscreenMode || !hasStarted
                ? 'opacity-100'
                : 'opacity-0 has-[:focus-visible]:opacity-100',
            )}
          >
            <div className="pointer-events-none min-w-0 flex-1">
              {!isNativeYouTube ? (
                <div
                  className={cn(
                    'flex min-w-0 flex-col gap-0.5 transition-opacity duration-200',
                    controlsVisible || !hasStarted ? 'opacity-100' : 'opacity-0',
                  )}
                >
                  <p className="truncate text-xs font-semibold text-white sm:text-sm">
                    {video.title}
                  </p>
                  {batch?.title || batch?.channel_title ? (
                    <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-white/75">
                      {batch?.title ? <span className="truncate">{batch.title}</span> : null}
                      {batch?.title && batch?.channel_title ? (
                        <span aria-hidden="true" className="text-white/45">
                          ·
                        </span>
                      ) : null}
                      {batch?.channel_title ? (
                        <span className="truncate">{batch.channel_title}</span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="mt-1.5 flex flex-wrap items-center gap-2 empty:mt-0">
                {abLoop.a !== null ? (
                  <div
                    data-testid="ab-loop-pill"
                    className="pointer-events-auto inline-flex items-center gap-1.5 rounded-locus-sm border border-[var(--accent-border)] bg-black/80 px-2.5 py-1 font-mono text-[11px] text-white backdrop-blur-md"
                  >
                    <Repeat
                      className="h-3 w-3 text-[var(--accent-primary)]"
                      aria-hidden="true"
                    />
                    <span>
                      A {formatTimestamp(abLoop.a)}
                      {abLoop.b !== null ? ` → B ${formatTimestamp(abLoop.b)}` : ' → …'}
                    </span>
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        clearAbLoop();
                      }}
                      aria-label="Clear A-B loop"
                      className="ml-1 text-white/70 hover:text-white"
                    >
                      ×
                    </button>
                  </div>
                ) : null}

                {flagFeedback ? (
                  <div className="inline-flex items-center gap-1.5 rounded-locus-sm border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-medium text-emerald-100 backdrop-blur-md">
                    <Check className="h-3 w-3" aria-hidden="true" />
                    <span>Flagged to Exam Revision Queue</span>
                  </div>
                ) : null}
              </div>
            </div>

            <div
              className={cn(
                'pointer-events-none flex shrink-0 items-center gap-1.5',
                isInFullscreenMode && isNativeYouTube
                  ? 'absolute top-2.5 left-1/2 z-30 -translate-x-1/2'
                  : '',
                !controlsVisible && isInFullscreenMode && hasStarted
                  ? 'has-[:focus-visible]:[&>button]:pointer-events-auto [&>button]:pointer-events-none'
                  : '[&>button]:pointer-events-auto',
              )}
            >
              {!isNativeYouTube ? (
                <>
                  <button
                    type="button"
                    data-testid="mobile-player-cc-btn"
                    aria-pressed={captionsEnabled}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleCaptions();
                    }}
                    aria-label={captionsEnabled ? 'Disable captions' : 'Enable captions'}
                    className={cn(
                      'relative z-20 inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-locus-sm border px-2 font-mono text-[11px] font-semibold backdrop-blur-md transition sm:h-8 sm:min-h-0 sm:min-w-0 md:hidden',
                      captionsEnabled
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'border-white/15 bg-black/65 text-white/95',
                    )}
                  >
                    <Subtitles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>CC</span>
                  </button>
                  <button
                    type="button"
                    data-testid="mobile-player-settings-btn"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      openPopover('settings');
                    }}
                    aria-label="Player quality and settings"
                    className="relative z-20 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-locus-sm border border-white/15 bg-black/65 text-white/95 backdrop-blur-md transition sm:h-8 sm:w-8 sm:min-h-0 sm:min-w-0 md:hidden"
                  >
                    <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </>
              ) : null}
              {isInFullscreenMode ? (
                <>
                  <button
                    type="button"
                    data-testid="fs-top-notes-btn"
                    aria-pressed={activeFsPanel === 'notes'}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (activeFsPanel === 'notes') {
                        setActiveFsPanel(null);
                      } else {
                        setActiveFsPanel('notes');
                        setNoteFocusRequestKey((k) => k + 1);
                      }
                      scheduleControlsHide();
                    }}
                    className={cn(
                      'relative z-20 inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-locus-sm border px-2.5 text-xs font-semibold backdrop-blur-md transition sm:h-8 sm:min-h-0 sm:min-w-0',
                      activeFsPanel === 'notes'
                        ? 'border-transparent bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                        : 'border-white/20 bg-black/75 text-white hover:bg-white/20',
                    )}
                  >
                    <StickyNote className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Notes</span>
                    {notes.length > 0 ? (
                      <span className="font-mono text-[10px] opacity-80 tabular-nums">
                        {notes.length}
                      </span>
                    ) : null}
                  </button>

                  <button
                    type="button"
                    data-testid="fs-action-revised"
                    aria-pressed={Boolean(video.is_completed)}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      const nextState = !video.is_completed;
                      if (onToggleRevised) {
                        onToggleRevised();
                      } else if (onMarkRevised) {
                        onMarkRevised();
                      }
                      showPlayerToast(
                        nextState ? 'Lecture marked Revised' : 'Removed Revised status',
                      );
                    }}
                    className={cn(
                      'relative z-20 inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-locus-sm border px-2.5 text-xs font-semibold backdrop-blur-md transition sm:h-8 sm:min-h-0 sm:min-w-0',
                      video.is_completed
                        ? 'border-emerald-400/50 bg-emerald-500/25 text-emerald-100 hover:bg-emerald-500/35'
                        : 'border-white/20 bg-black/75 text-white hover:bg-white/20',
                    )}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{video.is_completed ? 'Revised ✓' : 'Revised'}</span>
                  </button>
                </>
              ) : null}

              {isInFullscreenMode ? (
                <button
                  type="button"
                  data-testid="exit-fullscreen-btn"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleExitFullscreen();
                  }}
                  aria-label="Exit fullscreen"
                  className="relative z-30 inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-locus-sm border border-white/40 bg-black/85 px-3 text-xs font-semibold text-white shadow-lg backdrop-blur-md transition hover:bg-black/95 sm:h-8 sm:min-h-0 sm:min-w-0 sm:px-2.5"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Exit</span>
                </button>
              ) : null}
            </div>
          </div>

          {/* Fullscreen: pin custom LOCUS control bar along the bottom edge (hidden in native YouTube mode so YT's own bar is unobstructed) */}
          {isInFullscreenMode && !isNativeYouTube ? customControlsBar : null}
        </div>

        {/* Non-fullscreen: dock custom LOCUS control bar OR sleek Native YouTube Switch-Back bar directly below the video stage */}
        {!isInFullscreenMode ? (
          isNativeYouTube ? (
            <div
              data-testid="native-youtube-bar"
              className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#0b0d12] px-3.5 py-2 text-xs text-white/90"
            >
              <div className="flex items-center gap-2 text-white/75">
                <Tv2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                <span>YouTube Native Player active</span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onPinNote(usePlayerStore.getState().currentTime)}
                  className="inline-flex h-7 items-center gap-1 rounded-locus-sm border border-white/12 bg-white/6 px-2.5 text-[11px] font-medium text-white/90 transition hover:bg-white/15"
                >
                  <StickyNote className="h-3 w-3" aria-hidden="true" />
                  <span>Pin Note</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onFlagRevision(usePlayerStore.getState().currentTime);
                    setFlagFeedback(true);
                    window.setTimeout(() => setFlagFeedback(false), 1600);
                  }}
                  className="inline-flex h-7 items-center gap-1 rounded-locus-sm border border-white/12 bg-white/6 px-2.5 text-[11px] font-medium text-white/90 transition hover:bg-white/15"
                >
                  <Flag className="h-3 w-3" aria-hidden="true" />
                  <span>Flag</span>
                </button>
                <button
                  type="button"
                  data-testid="relock-locus-player-btn"
                  onClick={() => {
                    setQualityUnlockSecondsLeft(null);
                    setCleanEmbedMode(true);
                    showPlayerToast('LOCUS clean click-shield locked');
                  }}
                  className="locus-accent-btn inline-flex h-7 items-center gap-1.5 rounded-locus-sm px-3 text-[11px] font-semibold whitespace-nowrap transition hover:brightness-110"
                >
                  <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
                  <span>
                    Lock LOCUS Player
                    {qualityUnlockSecondsLeft !== null ? ` (${qualityUnlockSecondsLeft}s)` : ''}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            customControlsBar
          )
        ) : null}

        {/* Right Flex Column: In-Fullscreen Study Sidebar (mounted inside fullscreen container) */}
        {isInFullscreenMode && activeFsPanel !== null ? (
          <FullscreenSideDrawerBridge
            lessonReference={lessonReference}
            onExitFullscreen={handleExitFullscreen}
            activePanel={activeFsPanel}
            onChangePanel={setActiveFsPanel}
            onClose={() => {
              setActiveFsPanel(null);
              setIsSidebarFocused(false);
            }}
            isRotatedLandscape={landscapeFallbackActive}
            batch={batch}
            video={video}
            videos={videos}
            notes={notes}
            noteFocusRequestKey={noteFocusRequestKey}
            onSeekTo={seekTo}
            onSelectVideo={onSelectVideo}
            onToggleVideoComplete={onToggleVideoComplete}
            onAddNote={onAddVideoNote}
            onDeleteNote={onDeleteVideoNote}
            onLinkMaterial={onLinkVideoMaterial}
            onSaveReplyToVideoFolder={onSaveReplyToVideoFolder}
            onSnapFrame={onSnapFrame ? handleFullscreenSnapFrame : undefined}
            snappingInFs={snappingInFs}
            incomingTutorFrame={incomingTutorFrame}
            onConsumeIncomingTutorFrame={onConsumeIncomingTutorFrame}
            onFocusWithinChange={setIsSidebarFocused}
          />
        ) : null}
      </Container>
    </div>
  );
}
