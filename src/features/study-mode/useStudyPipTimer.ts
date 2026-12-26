import { useCallback, useEffect, useRef, useState } from 'react';
import { formatStopwatchClock } from '@/features/study-mode/studyModeUtils';
import { formatClockTime, getEffectiveModeMeta } from '@/lib/musicUtils';
import { usePomodoroStore } from '@/stores/usePomodoroStore';

interface DocumentPictureInPictureApi {
  requestWindow: (opts?: { width?: number; height?: number }) => Promise<Window>;
  window?: Window | null;
}

declare global {
  interface Window {
    documentPictureInPicture?: DocumentPictureInPictureApi;
  }
}

export function useStudyPipTimer(intentionTitle: string) {
  const [isPipOpen, setIsPipOpen] = useState(false);
  const [pipUnsupported, setPipUnsupported] = useState(false);

  const docPipWinRef = useRef<Window | null>(null);
  const docPipCleanupRef = useRef<(() => void) | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const intentionRef = useRef(intentionTitle);

  useEffect(() => {
    intentionRef.current = intentionTitle;
  }, [intentionTitle]);

  const timeLeftSec = usePomodoroStore((s) => s.timeLeftSec);
  const mode = usePomodoroStore((s) => s.mode);
  const customDurationMins = usePomodoroStore((s) => s.customDurationMins);
  const isRunning = usePomodoroStore((s) => s.isRunning);

  const meta = getEffectiveModeMeta(mode, customDurationMins);
  const formattedTime = meta.isStopwatch
    ? formatStopwatchClock(timeLeftSec)
    : formatClockTime(timeLeftSec);
  const modeLabel =
    mode === 'custom' ? `Custom ${meta.durationMins}m` : meta.label;

  // Keep Document PiP or Canvas+Video stream fresh on every second tick
  useEffect(() => {
    if (!isPipOpen) return;

    const docWin = docPipWinRef.current;
    if (docWin && !docWin.closed) {
      const timeEl = docWin.document.getElementById('locus-pip-time');
      const modeEl = docWin.document.getElementById('locus-pip-mode');
      const goalEl = docWin.document.getElementById('locus-pip-goal');
      const btnEl = docWin.document.getElementById('locus-pip-toggle');
      if (timeEl) timeEl.textContent = formattedTime;
      if (modeEl) {
        modeEl.textContent = `${modeLabel} · ${isRunning ? 'Running' : 'Paused'}`;
      }
      if (goalEl) goalEl.textContent = intentionRef.current;
      if (btnEl) btnEl.textContent = isRunning ? 'Pause' : 'Resume';
    }

    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#09090B';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = '#A1A1AA';
        ctx.font = '600 18px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          `${modeLabel.toUpperCase()} · ${isRunning ? 'ACTIVE' : 'PAUSED'}`,
          canvas.width / 2,
          56,
        );

        ctx.fillStyle = '#FAFAFA';
        ctx.font = '700 84px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(formattedTime, canvas.width / 2, 152);

        ctx.fillStyle = '#D4D4D8';
        ctx.font = '500 18px system-ui, -apple-system, sans-serif';
        const snippet =
          intentionRef.current.length > 36
            ? `${intentionRef.current.slice(0, 35)}…`
            : intentionRef.current;
        ctx.fillText(snippet, canvas.width / 2, 206);
      }
    }
  }, [isPipOpen, formattedTime, modeLabel, isRunning]);

  const closePip = useCallback(() => {
    docPipCleanupRef.current?.();
    docPipCleanupRef.current = null;
    if (docPipWinRef.current && !docPipWinRef.current.closed) {
      docPipWinRef.current.close();
    }
    docPipWinRef.current = null;
    if (document.pictureInPictureElement) {
      void document.exitPictureInPicture().catch(() => undefined);
    }
    if (videoRef.current) {
      const stream = videoRef.current.srcObject as MediaStream | null;
      stream?.getTracks().forEach((t) => t.stop());
      videoRef.current.srcObject = null;
    }
    setIsPipOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      closePip();
    };
  }, [closePip]);

  const togglePip = useCallback(async () => {
    if (isPipOpen) {
      closePip();
      return;
    }

    const accentColor =
      getComputedStyle(document.documentElement)
        .getPropertyValue('--accent-primary')
        .trim() || '#8B5CF6';

    // Path 1: Modern Document Picture-in-Picture API
    if (
      typeof window !== 'undefined' &&
      window.documentPictureInPicture?.requestWindow
    ) {
      try {
        const pipWin = await window.documentPictureInPicture.requestWindow({
          width: 320,
          height: 200,
        });
        docPipWinRef.current = pipWin;
        pipWin.document.body.style.margin = '0';
        pipWin.document.body.style.background = '#050507';
        pipWin.document.body.style.color = '#FAFAFA';
        pipWin.document.body.style.fontFamily =
          'system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
        pipWin.document.body.style.display = 'flex';
        pipWin.document.body.style.flexDirection = 'column';
        pipWin.document.body.style.alignItems = 'center';
        pipWin.document.body.style.justifyContent = 'center';
        pipWin.document.body.style.height = '100vh';
        pipWin.document.body.style.padding = '16px';
        pipWin.document.body.style.boxSizing = 'border-box';
        pipWin.document.body.style.textAlign = 'center';

        const modeEl = pipWin.document.createElement('div');
        modeEl.id = 'locus-pip-mode';
        modeEl.style.fontSize = '11px';
        modeEl.style.letterSpacing = '0.12em';
        modeEl.style.textTransform = 'uppercase';
        modeEl.style.color = accentColor;
        modeEl.style.fontWeight = '700';
        modeEl.textContent = `${modeLabel} · ${isRunning ? 'Running' : 'Paused'}`;

        const timeEl = pipWin.document.createElement('div');
        timeEl.id = 'locus-pip-time';
        timeEl.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, monospace';
        timeEl.style.fontSize = '48px';
        timeEl.style.fontWeight = '700';
        timeEl.style.margin = '6px 0';
        timeEl.textContent = formattedTime;

        const goalEl = pipWin.document.createElement('div');
        goalEl.id = 'locus-pip-goal';
        goalEl.style.fontSize = '12px';
        goalEl.style.color = '#A1A1AA';
        goalEl.style.maxWidth = '100%';
        goalEl.style.overflow = 'hidden';
        goalEl.style.textOverflow = 'ellipsis';
        goalEl.style.whiteSpace = 'nowrap';
        goalEl.textContent = intentionRef.current;

        const btnEl = pipWin.document.createElement('button');
        btnEl.id = 'locus-pip-toggle';
        btnEl.type = 'button';
        btnEl.textContent = isRunning ? 'Pause' : 'Resume';
        btnEl.style.marginTop = '12px';
        btnEl.style.border = 'none';
        btnEl.style.borderRadius = '999px';
        btnEl.style.padding = '7px 18px';
        btnEl.style.fontSize = '12px';
        btnEl.style.fontWeight = '600';
        btnEl.style.cursor = 'pointer';
        btnEl.style.background = accentColor;
        btnEl.style.color = '#FFFFFF';
        const onToggleClick = () => {
          usePomodoroStore.getState().toggleRun();
        };
        const onPageHide = () => {
          docPipCleanupRef.current = null;
          docPipWinRef.current = null;
          setIsPipOpen(false);
        };
        btnEl.addEventListener('click', onToggleClick);

        pipWin.document.body.append(modeEl, timeEl, goalEl, btnEl);
        pipWin.addEventListener('pagehide', onPageHide, { once: true });
        docPipCleanupRef.current = () => {
          btnEl.removeEventListener('click', onToggleClick);
          pipWin.removeEventListener('pagehide', onPageHide);
        };
        setIsPipOpen(true);
        setPipUnsupported(false);
        return;
      } catch {
        // Fall through to Video PiP fallback
      }
    }

    // Path 2: Canvas + Video PiP fallback
    try {
      const canvas = canvasRef.current ?? document.createElement('canvas');
      canvas.width = 480;
      canvas.height = 260;
      canvasRef.current = canvas;

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#09090B';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      const stream = canvas.captureStream(2);
      const video = videoRef.current ?? document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      videoRef.current = video;

      await video.play();
      if (typeof video.requestPictureInPicture === 'function') {
        await video.requestPictureInPicture();
        video.addEventListener(
          'leavepictureinpicture',
          () => {
            closePip();
          },
          { once: true },
        );
        setIsPipOpen(true);
        setPipUnsupported(false);
        return;
      }
      setPipUnsupported(true);
    } catch {
      setPipUnsupported(true);
    }
  }, [isPipOpen, closePip, formattedTime, modeLabel, isRunning]);

  return {
    isPipOpen,
    pipUnsupported,
    togglePip,
  };
}
