import { computeCroppedCaptureRect } from '@/features/video-screenshots/screenshotUtils';

export type CapturePathOutcome =
  | { ok: true; blob: Blob; method: 'direct-video' | 'tab-capture' }
  | { ok: false; reason: 'unsupported' | 'denied' | 'no-stage' | 'failed'; message: string };

let activeTabStream: MediaStream | null = null;
let hiddenCaptureVideo: HTMLVideoElement | null = null;
const streamListeners = new Set<(ready: boolean) => void>();

function notifyStreamListeners(ready: boolean) {
  for (const listener of streamListeners) {
    try {
      listener(ready);
    } catch {
      // ignore listener errors
    }
  }
}

export function subscribeTabCaptureReady(listener: (ready: boolean) => void): () => void {
  streamListeners.add(listener);
  listener(isTabCaptureReady());
  return () => {
    streamListeners.delete(listener);
  };
}

export function isTabCaptureReady(): boolean {
  if (!activeTabStream) return false;
  const tracks = activeTabStream.getVideoTracks();
  return tracks.length > 0 && tracks[0]!.readyState === 'live';
}

export function stopTabCaptureStream(): void {
  if (activeTabStream) {
    for (const track of activeTabStream.getTracks()) {
      try {
        track.stop();
      } catch {
        // ignore
      }
    }
    activeTabStream = null;
  }
  if (hiddenCaptureVideo) {
    hiddenCaptureVideo.srcObject = null;
    hiddenCaptureVideo = null;
  }
  notifyStreamListeners(false);
}

export function supportsDisplayMediaCapture(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices) &&
    typeof navigator.mediaDevices.getDisplayMedia === 'function'
  );
}

async function canvasToWebpBlob(
  canvas: HTMLCanvasElement,
  quality = 0.85,
): Promise<Blob> {
  const tryEncode = (mime: string) =>
    new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), mime, quality);
    });

  const webp = await tryEncode('image/webp');
  if (webp && webp.size > 0) return webp;

  const jpeg = await tryEncode('image/jpeg');
  if (jpeg && jpeg.size > 0) return jpeg;

  throw new Error('Browser canvas could not encode screenshot blob.');
}

async function ensureTabCaptureVideo(): Promise<HTMLVideoElement> {
  if (isTabCaptureReady() && hiddenCaptureVideo && hiddenCaptureVideo.videoWidth > 0) {
    return hiddenCaptureVideo;
  }

  if (!supportsDisplayMediaCapture()) {
    throw new Error('UNSUPPORTED');
  }

  // Request one-time current-tab capture permission and retain stream in memory
  const constraints: DisplayMediaStreamOptions & {
    preferCurrentTab?: boolean;
    selfBrowserSurface?: 'include' | 'exclude';
  } = {
    video: {
      displaySurface: 'browser',
    } as MediaTrackConstraints,
    audio: false,
    preferCurrentTab: true,
    selfBrowserSurface: 'include',
  };

  const stream = await navigator.mediaDevices.getDisplayMedia(constraints);
  const track = stream.getVideoTracks()[0];
  if (!track) {
    throw new Error('No video track granted.');
  }

  activeTabStream = stream;
  track.addEventListener('ended', () => {
    stopTabCaptureStream();
  });

  const videoEl = document.createElement('video');
  videoEl.muted = true;
  videoEl.playsInline = true;
  videoEl.srcObject = stream;

  await new Promise<void>((resolve, reject) => {
    const onLoaded = () => {
      cleanup();
      resolve();
    };
    const onErr = () => {
      cleanup();
      reject(new Error('Capture video stream failed to initialize.'));
    };
    const cleanup = () => {
      videoEl.removeEventListener('loadedmetadata', onLoaded);
      videoEl.removeEventListener('error', onErr);
    };
    videoEl.addEventListener('loadedmetadata', onLoaded);
    videoEl.addEventListener('error', onErr);
  });

  await videoEl.play();
  // Wait 1 animation frame so the compositor paints a fresh non-black frame
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

  hiddenCaptureVideo = videoEl;
  notifyStreamListeners(true);
  return videoEl;
}

/**
 * Path A (Direct HTML5 <video>) & Path B (YouTube <iframe> via persistent tab capture)
 * Always outputs a compressed WebP Blob (~40-90 KB, maxWidth 1600px).
 */
export async function captureLectureFrameFromStage(
  playerStageEl: HTMLElement | null,
  maxWidth = 1600,
): Promise<CapturePathOutcome> {
  if (!playerStageEl) {
    return {
      ok: false,
      reason: 'no-stage',
      message: 'Video player stage is not mounted yet.',
    };
  }

  // Path A: Direct HTML5 <video> stream (local / Supabase / direct video)
  const directVideo = playerStageEl.querySelector('video');
  if (
    directVideo &&
    directVideo.readyState >= 2 &&
    directVideo.videoWidth > 0 &&
    directVideo.videoHeight > 0
  ) {
    try {
      let dw = directVideo.videoWidth;
      let dh = directVideo.videoHeight;
      if (dw > maxWidth) {
        const ratio = maxWidth / dw;
        dw = maxWidth;
        dh = Math.max(1, Math.round(dh * ratio));
      }
      const canvas = document.createElement('canvas');
      canvas.width = dw;
      canvas.height = dh;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('2D canvas unavailable');
      ctx.drawImage(directVideo, 0, 0, dw, dh);
      const blob = await canvasToWebpBlob(canvas, 0.85);
      return { ok: true, blob, method: 'direct-video' };
    } catch {
      // Fall through to tab capture if tainted CORS video
    }
  }

  // Path B: YouTube iframe or cross-origin stream via persistent current-tab Screen Capture API
  if (!supportsDisplayMediaCapture()) {
    return {
      ok: false,
      reason: 'unsupported',
      message:
        'Screen capture is unavailable on this browser. Paste or upload a screenshot instead.',
    };
  }

  try {
    const captureVideo = await ensureTabCaptureVideo();
    const rect = playerStageEl.getBoundingClientRect();
    if (rect.width < 16 || rect.height < 16) {
      return {
        ok: false,
        reason: 'no-stage',
        message: 'Video player is currently collapsed or off-screen.',
      };
    }

    const crop = computeCroppedCaptureRect({
      playerRect: {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      },
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      captureVideoWidth: captureVideo.videoWidth,
      captureVideoHeight: captureVideo.videoHeight,
      maxOutputWidth: maxWidth,
    });

    const canvas = document.createElement('canvas');
    canvas.width = crop.dw;
    canvas.height = crop.dh;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable');
    ctx.drawImage(
      captureVideo,
      crop.sx,
      crop.sy,
      crop.sw,
      crop.sh,
      0,
      0,
      crop.dw,
      crop.dh,
    );

    const blob = await canvasToWebpBlob(canvas, 0.85);
    return { ok: true, blob, method: 'tab-capture' };
  } catch (err) {
    const name = err instanceof DOMException ? err.name : '';
    if (name === 'NotAllowedError' || name === 'AbortError') {
      return {
        ok: false,
        reason: 'denied',
        message:
          'Tab capture permission was canceled. You can paste/upload a screenshot or save a timestamp bookmark below.',
      };
    }
    return {
      ok: false,
      reason: 'failed',
      message:
        err instanceof Error
          ? err.message
          : 'Could not capture frame from browser tab.',
    };
  }
}

/**
 * Compresses an uploaded or pasted image File/Blob into a lightweight WebP Blob (maxWidth 1600).
 */
export async function compressImageBlobToWebp(
  fileOrBlob: Blob,
  maxWidth = 1600,
  quality = 0.85,
): Promise<Blob> {
  const url = URL.createObjectURL(fileOrBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode pasted/uploaded image.'));
      el.src = url;
    });

    let dw = img.naturalWidth || img.width;
    let dh = img.naturalHeight || img.height;
    if (dw > maxWidth) {
      const ratio = maxWidth / dw;
      dw = maxWidth;
      dh = Math.max(1, Math.round(dh * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, dw);
    canvas.height = Math.max(1, dh);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await canvasToWebpBlob(canvas, quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Path C Fallback: Generates a crisp local timestamp bookmark slide card (WebP)
 * when mobile or restricted browsers cannot run `getDisplayMedia`.
 */
export async function renderTimestampBookmarkSlide(params: {
  videoTitle: string;
  batchName: string;
  timestampLabel: string;
  caption?: string;
}): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');

  // Rich studio slate card backdrop
  const grad = ctx.createLinearGradient(0, 0, 960, 540);
  grad.addColorStop(0, '#090d16');
  grad.addColorStop(0.55, '#111827');
  grad.addColorStop(1, '#0b1120');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 960, 540);

  // Subtle accent glow
  const glow = ctx.createRadialGradient(800, 100, 10, 800, 100, 320);
  glow.addColorStop(0, 'rgba(139, 92, 246, 0.34)');
  glow.addColorStop(1, 'rgba(139, 92, 246, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 960, 540);

  // Border frame
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, 912, 492);

  // Timestamp pill
  ctx.fillStyle = '#8b5cf6';
  ctx.fillRect(56, 60, 148, 40);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 20px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(params.timestampLabel, 76, 87);

  // Course eyebrow
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 18px Inter, system-ui, sans-serif';
  ctx.fillText((params.batchName || 'BATCHIFY LECTURE').slice(0, 62), 56, 154);

  // Video title
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 34px Inter, system-ui, sans-serif';
  const titleLines = wrapCanvasText(params.videoTitle || 'Lecture Bookmark', 38);
  titleLines.slice(0, 2).forEach((line, i) => {
    ctx.fillText(line, 56, 212 + i * 44);
  });

  // Caption / Note preview
  if (params.caption && params.caption.trim()) {
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '400 22px Inter, system-ui, sans-serif';
    const capLines = wrapCanvasText(params.caption.trim(), 56);
    capLines.slice(0, 3).forEach((line, i) => {
      ctx.fillText(line, 56, 336 + i * 34);
    });
  } else {
    ctx.fillStyle = '#64748b';
    ctx.font = '500 20px Inter, system-ui, sans-serif';
    ctx.fillText('Timestamp bookmark · Click timestamp in Library to jump right back', 56, 354);
  }

  // Footer
  ctx.fillStyle = '#64748b';
  ctx.font = '600 15px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText('LOCUS · LECTURE SNAPSHOT BOOKMARK', 56, 480);

  return canvasToWebpBlob(canvas, 0.85);
}

function wrapCanvasText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length > maxChars && current) {
      lines.push(current.trim());
      current = w;
    } else {
      current = `${current} ${w}`.trim();
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Converts a local Dexie WebP Blob into an ephemeral RAM data URL for
 * 1-click "Ask AI Tutor About This Frame" vision attachments.
 */
export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not convert screenshot blob to data URL.'));
      }
    };
    reader.onerror = () => reject(new Error('FileReader error reading blob.'));
    reader.readAsDataURL(blob);
  });
}
