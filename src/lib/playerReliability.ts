export const CLEAN_EMBED_MODE = true;

export const ALLOWED_YOUTUBE_ORIGINS = [
  'https://www.youtube.com',
  'https://www.youtube-nocookie.com',
] as const;

export function isAllowedYouTubeOrigin(origin: string): boolean {
  return (ALLOWED_YOUTUBE_ORIGINS as readonly string[]).includes(origin);
}

export type YouTubePostMessagePayload =
  | {
      type: 'infoDelivery';
      currentTime?: number;
      duration?: number;
      playerState?: number;
      volume?: number;
      muted?: boolean;
      playbackRate?: number;
    }
  | { type: 'onReady' }
  | { type: 'onStateChange'; state: number }
  | { type: 'onError'; code: number };

/**
 * Parses YouTube IFrame API `postMessage` events strictly after validating `event.origin`
 * against `ALLOWED_YOUTUBE_ORIGINS`.
 */
export function parseYouTubePostMessage(event: {
  origin: string;
  data: unknown;
}): YouTubePostMessagePayload | null {
  if (!isAllowedYouTubeOrigin(event.origin)) {
    return null;
  }

  let parsed: Record<string, unknown> | null = null;
  if (typeof event.data === 'string') {
    const trimmed = event.data.trim();
    if (!trimmed.startsWith('{')) return null;
    try {
      const candidate = JSON.parse(trimmed) as unknown;
      if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
        parsed = candidate as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  } else if (
    event.data &&
    typeof event.data === 'object' &&
    !Array.isArray(event.data)
  ) {
    parsed = event.data as Record<string, unknown>;
  }

  if (!parsed) return null;
  const eventName = parsed.event;

  if (eventName === 'onReady') {
    return { type: 'onReady' };
  }

  if (eventName === 'onStateChange' && typeof parsed.info === 'number') {
    return { type: 'onStateChange', state: parsed.info };
  }

  if (eventName === 'onError' && typeof parsed.info === 'number') {
    return { type: 'onError', code: parsed.info };
  }

  if (
    eventName === 'infoDelivery' &&
    parsed.info &&
    typeof parsed.info === 'object' &&
    !Array.isArray(parsed.info)
  ) {
    const info = parsed.info as Record<string, unknown>;
    return {
      type: 'infoDelivery',
      currentTime:
        typeof info.currentTime === 'number' && Number.isFinite(info.currentTime)
          ? info.currentTime
          : undefined,
      duration:
        typeof info.duration === 'number' && Number.isFinite(info.duration)
          ? info.duration
          : undefined,
      playerState:
        typeof info.playerState === 'number' ? info.playerState : undefined,
      volume:
        typeof info.volume === 'number' && Number.isFinite(info.volume)
          ? info.volume
          : undefined,
      muted: typeof info.muted === 'boolean' ? info.muted : undefined,
      playbackRate:
        typeof info.playbackRate === 'number' && Number.isFinite(info.playbackRate)
          ? info.playbackRate
          : undefined,
    };
  }

  return null;
}

/**
 * Serializes a safe YouTube IFrame API `postMessage` command payload.
 */
export function buildYouTubeCommandMessage(
  func: string,
  args: unknown[] = [],
): string {
  return JSON.stringify({
    event: 'command',
    func,
    args,
  });
}

/**
 * Sends an origin-checked command to a YouTube iframe via `postMessage`.
 */
export function postYouTubeIframeCommand(
  iframe: HTMLIFrameElement | null | undefined,
  func: string,
  args: unknown[] = [],
): boolean {
  if (!iframe?.contentWindow) return false;
  let targetOrigin: string = 'https://www.youtube.com';
  try {
    if (iframe.src) {
      const parsed = new URL(iframe.src);
      if (isAllowedYouTubeOrigin(parsed.origin)) {
        targetOrigin = parsed.origin;
      }
    }
  } catch {
    // Default to standard youtube origin
  }
  try {
    iframe.contentWindow.postMessage(
      buildYouTubeCommandMessage(func, args),
      targetOrigin,
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Detects whether a media URL points to an HLS manifest (`.m3u8`).
 */
export function isHlsStreamUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (/^data:application\/(?:vnd\.apple\.mpegurl|x-mpegurl)/i.test(trimmed)) {
    return true;
  }
  const withoutHash = trimmed.split('#')[0] ?? trimmed;
  const withoutQuery = withoutHash.split('?')[0] ?? withoutHash;
  if (/\.m3u8$/i.test(withoutQuery)) {
    return true;
  }
  return /[?&](?:format|type|mime)=[^&#]*(?:m3u8|mpegurl)/i.test(withoutHash);
}

/**
 * Ready-state command queue with key-based coalescing so rapid lecture switching,
 * scrubbing, or speed changes never drop commands or race against adapter hydration.
 */
export interface PlayerCommandQueue {
  readonly isReady: () => boolean;
  readonly size: () => number;
  enqueue: (key: string, command: () => void) => boolean;
  markReady: () => number;
  reset: () => void;
}

const COMMAND_EXECUTION_ORDER: Record<string, number> = {
  volume: 1,
  muted: 2,
  playbackRate: 3,
  quality: 4,
  audio: 5,
  captions: 6,
  seek: 7,
  play: 8,
  pause: 9,
};

export function createPlayerCommandQueue(): PlayerCommandQueue {
  let ready = false;
  const pending = new Map<string, { order: number; run: () => void }>();

  const runSafely = (fn: () => void) => {
    try {
      fn();
    } catch {
      // Guard against adapter teardown races
    }
  };

  return {
    isReady: () => ready,
    size: () => pending.size,
    enqueue: (key, command) => {
      if (ready) {
        runSafely(command);
        return true;
      }
      // If user pauses after queuing play (or vice versa), drop the superseded transport command
      if (key === 'pause') {
        pending.delete('play');
      } else if (key === 'play') {
        pending.delete('pause');
      }
      pending.set(key, {
        order: COMMAND_EXECUTION_ORDER[key] ?? 50,
        run: command,
      });
      return false;
    },
    markReady: () => {
      ready = true;
      const ordered = Array.from(pending.values()).sort(
        (a, b) => a.order - b.order,
      );
      pending.clear();
      for (const item of ordered) {
        runSafely(item.run);
      }
      return ordered.length;
    },
    reset: () => {
      ready = false;
      pending.clear();
    },
  };
}

export interface PlayerQualityOption {
  id: string;
  label: string;
  height?: number;
  bitrate?: number;
}

export interface PlayerAudioTrackOption {
  id: string;
  label: string;
  language?: string;
}

export function formatQualityLevelLabel(
  height?: number,
  bitrate?: number,
  fallbackIndex = 0,
): string {
  if (typeof height === 'number' && Number.isFinite(height) && height > 0) {
    return `${Math.round(height)}p`;
  }
  if (typeof bitrate === 'number' && Number.isFinite(bitrate) && bitrate > 0) {
    const kbps = Math.round(bitrate / 1000);
    return kbps >= 1000 ? `${(kbps / 1000).toFixed(1)} Mbps` : `${kbps} kbps`;
  }
  return `Level ${fallbackIndex + 1}`;
}

export function buildLectureShareUrl(
  origin: string,
  batchId: string,
  videoId: string,
  currentSec = 0,
): string {
  const safeOrigin = origin.replace(/\/+$/, '');
  const sec = Math.max(0, Math.floor(Number.isFinite(currentSec) ? currentSec : 0));
  const query = new URLSearchParams({ v: videoId });
  if (sec > 0) {
    query.set('t', String(sec));
  }
  return `${safeOrigin}/batches/${encodeURIComponent(batchId)}?${query.toString()}`;
}
