import { memo, useEffect, useState } from 'react';
import {
  BUILTIN_STUDY_WORLDS,
  type StudyWorldId,
} from '@/features/study-mode/studyModeUtils';
import { getStudyBackdrop, type StudyBackdropRecord } from '@/lib/dexie';
import { useThemeStore } from '@/stores/useThemeStore';

export interface StudyBackdropLayerProps {
  backdropMode: StudyWorldId;
  customBackdropId: string | null;
  youtubeLoopId: string | null;
  backdropDim: number;
  backdropBlur: number;
  backdropGrain: number;
}

export const StudyBackdropLayer = memo(function StudyBackdropLayer({
  backdropMode,
  customBackdropId,
  youtubeLoopId,
  backdropDim,
  backdropBlur,
  backdropGrain,
}: StudyBackdropLayerProps) {
  const colorMode = useThemeStore((s) => s.colorMode);
  const isLight = colorMode === 'light';

  const [customRecord, setCustomRecord] = useState<StudyBackdropRecord | null>(null);
  const [customObjectUrl, setCustomObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    if (backdropMode !== 'custom-upload' || !customBackdropId) {
      setCustomRecord(null);
      setCustomObjectUrl(null);
      return;
    }

    void getStudyBackdrop(customBackdropId).then((rec) => {
      if (!active) return;
      if (!rec) {
        setCustomRecord(null);
        setCustomObjectUrl(null);
        return;
      }
      createdUrl = URL.createObjectURL(rec.blob);
      setCustomRecord(rec);
      setCustomObjectUrl(createdUrl);
    });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [backdropMode, customBackdropId]);

  const builtinWorld =
    BUILTIN_STUDY_WORLDS.find((w) => w.id === backdropMode) ??
    BUILTIN_STUDY_WORLDS[0];

  const isPureCanvas =
    backdropMode === 'canvas' ||
    (backdropMode === 'custom-upload' && !customObjectUrl) ||
    (backdropMode === 'youtube-loop' && !youtubeLoopId);

  const blurStyle =
    backdropBlur > 0 ? { filter: `blur(${backdropBlur}px)`, transform: 'scale(1.06)' } : undefined;

  const dimAlpha = Math.max(0, Math.min(0.92, backdropDim / 100));
  const grainAlpha = Math.max(0, Math.min(0.32, (backdropGrain / 100) * 0.4));

  return (
    <div
      data-testid="study-backdrop-layer"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {/* 1. Curated CSS World or Pure Theme Canvas */}
      {backdropMode !== 'custom-upload' && backdropMode !== 'youtube-loop' ? (
        <div
          className="absolute inset-0 transition-opacity duration-500"
          style={{
            background: isLight
              ? builtinWorld.lightBackground
              : builtinWorld.darkBackground,
            ...blurStyle,
          }}
        />
      ) : null}

      {/* 2. Local Device Uploaded Image / GIF / Looping Video */}
      {backdropMode === 'custom-upload' && customObjectUrl && customRecord ? (
        customRecord.mediaType === 'video' ? (
          <video
            key={customObjectUrl}
            src={customObjectUrl}
            autoPlay
            loop
            muted
            playsInline
            style={blurStyle}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <img
            src={customObjectUrl}
            alt=""
            style={blurStyle}
            className="absolute inset-0 h-full w-full object-cover"
          />
        )
      ) : null}

      {/* 3. Muted Looping YouTube Ambient Video */}
      {backdropMode === 'youtube-loop' && youtubeLoopId ? (
        <div
          className="absolute inset-0 overflow-hidden"
          style={blurStyle}
        >
          <iframe
            key={youtubeLoopId}
            title="Ambient study backdrop loop"
            src={`https://www.youtube-nocookie.com/embed/${youtubeLoopId}?autoplay=1&mute=1&loop=1&playlist=${youtubeLoopId}&controls=0&modestbranding=1&rel=0&playsinline=1&iv_load_policy=3`}
            allow="autoplay; encrypted-media"
            tabIndex={-1}
            className="pointer-events-none absolute top-1/2 left-1/2 h-[56.25vw] min-h-full w-[177.78vh] min-w-full -translate-x-1/2 -translate-y-1/2 border-0"
          />
        </div>
      ) : null}

      {/* 4. Contrast-Protecting Dim Scrim */}
      {!isPureCanvas ? (
        <div
          className="absolute inset-0 transition-colors duration-300"
          style={{
            backgroundColor: isLight
              ? `rgba(248, 250, 252, ${Math.max(0.28, dimAlpha * 0.9)})`
              : `rgba(0, 0, 0, ${dimAlpha})`,
          }}
        />
      ) : null}

      {/* 5. Analog Film Grain Layer (normal compositing — zero mix-blend flicker) */}
      {backdropGrain > 0 ? (
        <div
          className="absolute inset-0 [transform:translateZ(0)]"
          style={{
            opacity: grainAlpha * 0.65,
            backgroundImage:
              'radial-gradient(rgba(255,255,255,0.22) 0.5px, transparent 0.5px)',
            backgroundSize: '3px 3px',
          }}
        />
      ) : null}
    </div>
  );
});
