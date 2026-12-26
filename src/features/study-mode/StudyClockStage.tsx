import { useEffect, useRef, useState } from 'react';
import { Check, Pause, Play, RotateCcw } from 'lucide-react';
import {
  clampNumber,
  formatStopwatchClock,
  type ClockStyleId,
} from '@/features/study-mode/studyModeUtils';
import {
  formatClockTime,
  getEffectiveModeMeta,
} from '@/lib/musicUtils';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { playThemeSfx } from '@/theme/sfx';
import { FlowButton } from '@/components/ui/FlowButton';
import { motion } from 'motion/react';

export interface StudyClockStageProps {
  clockStyle: ClockStyleId;
  onFinishSession: () => void;
}

function FlipUnit({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div
        style={{
          width: 'clamp(72px, 16cqw, 114px)',
          height: 'clamp(76px, 17cqw, 120px)',
          fontSize: 'clamp(2.1rem, 7.2cqw, 3.75rem)',
        }}
        className="relative flex items-center justify-center overflow-hidden rounded-locus-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] font-mono font-semibold tracking-tight tabular-nums text-[var(--text-primary)] shadow-inner"
      >
        <span className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-[var(--border-strong)]/70" />
        <span className="relative z-10">{value}</span>
      </div>
      <span className="text-[10px] font-medium tracking-[0.16em] text-[var(--text-muted)] uppercase">
        {label}
      </span>
    </div>
  );
}

export function StudyClockStage({
  clockStyle,
  onFinishSession,
}: StudyClockStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(720);

  const timeLeftSec = usePomodoroStore((s) => s.timeLeftSec);
  const mode = usePomodoroStore((s) => s.mode);
  const customDurationMins = usePomodoroStore((s) => s.customDurationMins);
  const isRunning = usePomodoroStore((s) => s.isRunning);
  const toggleRun = usePomodoroStore((s) => s.toggleRun);
  const reset = usePomodoroStore((s) => s.reset);

  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const sfxOn = useThemeStore((s) => s.sfxOn);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (typeof width === 'number' && width > 0) {
        setContainerWidth(width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const meta = getEffectiveModeMeta(mode, customDurationMins);
  const isStopwatch = Boolean(meta.isStopwatch);
  const clockString = isStopwatch
    ? formatStopwatchClock(timeLeftSec)
    : formatClockTime(timeLeftSec);

  const progressRatio = isStopwatch
    ? (timeLeftSec % 60) / 60
    : meta.durationSec > 0
      ? Math.max(0, Math.min(1, 1 - timeLeftSec / meta.durationSec))
      : 0;

  const [minsPart, secsPart] = (() => {
    const parts = clockString.split(':');
    if (parts.length === 3) {
      return [`${parts[0]}:${parts[1]}`, parts[2]];
    }
    return [parts[0] ?? '00', parts[1] ?? '00'];
  })();

  const orbitalSize = Math.round(clampNumber(containerWidth * 0.36, 196, 268));
  const orbitalStroke = 6;
  const orbitalRadius = (orbitalSize - orbitalStroke * 4) / 2;
  const orbitalCircumference = 2 * Math.PI * orbitalRadius;
  const orbitalOffset = orbitalCircumference * (1 - progressRatio);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 6 }}
      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      ref={stageRef}
      data-testid="study-clock-stage"
      className="mx-auto flex w-full max-w-2xl flex-col items-center gap-6 [container-type:inline-size]"
    >
      {/* Hero Clock — Zero Card Box, Fluid Container-Relative Scale */}
      <div className="flex min-h-[160px] w-full items-center justify-center py-1">
        {clockStyle === 'minimal-tabular' ? (
          <div
            data-testid="cinematic-chronometer-display"
            style={{ fontSize: 'clamp(3.75rem, 14cqw, 7rem)' }}
            className="font-mono leading-none font-semibold tracking-tight tabular-nums text-[var(--text-primary)] drop-shadow-[0_0_20px_color-mix(in_srgb,var(--text-primary)_15%)]"
          >
            {clockString}
          </div>
        ) : clockStyle === 'editorial-serif' ? (
          <div className="text-center">
            <div
              data-testid="cinematic-chronometer-display"
              style={{ fontSize: 'clamp(3.75rem, 14cqw, 7rem)' }}
              className="font-display leading-none font-medium tracking-tight tabular-nums text-[var(--text-primary)] drop-shadow-[0_0_20px_color-mix(in_srgb,var(--text-primary)_15%)]"
            >
              {clockString}
            </div>
          </div>
        ) : clockStyle === 'mechanical-flip' ? (
          <div
            data-testid="cinematic-chronometer-display"
            className="flex items-start justify-center gap-3 sm:gap-4"
          >
            <FlipUnit
              value={minsPart}
              label={clockString.length > 5 ? 'Hrs : Min' : 'Minutes'}
            />
            <span
              style={{ fontSize: 'clamp(1.75rem, 5cqw, 2.5rem)' }}
              className="mt-5 font-mono font-bold text-[var(--accent-primary)] sm:mt-7 drop-shadow-[0_0_16px_var(--accent-primary)]"
            >
              :
            </span>
            <FlipUnit value={secsPart} label="Seconds" />
          </div>
        ) : (
          /* Orbital Halo Ring — Solid --accent-primary with glow */
          <div
            className="relative flex items-center justify-center"
            style={{ width: orbitalSize, height: orbitalSize }}
          >
            <svg
              width={orbitalSize}
              height={orbitalSize}
              viewBox={`0 0 ${orbitalSize} ${orbitalSize}`}
              className="-rotate-90 overflow-visible"
              aria-hidden="true"
            >
              <circle
                cx={orbitalSize / 2}
                cy={orbitalSize / 2}
                r={orbitalRadius}
                fill="none"
                stroke="color-mix(in_srgb, var(--border-subtle) 40%, transparent)"
                strokeWidth={orbitalStroke}
              />
              <circle
                cx={orbitalSize / 2}
                cy={orbitalSize / 2}
                r={orbitalRadius}
                fill="none"
                stroke="var(--accent-primary)"
                strokeWidth={orbitalStroke}
                strokeLinecap="round"
                strokeDasharray={orbitalCircumference}
                strokeDashoffset={orbitalOffset}
                className="transition-[stroke-dashoffset] duration-300 ease-out drop-shadow-[0_0_20px_color-mix(in_srgb,var(--accent-primary)_60%)]"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <div
                data-testid="cinematic-chronometer-display"
                style={{ fontSize: 'clamp(2.25rem, 7.2cqw, 3.25rem)' }}
                className="font-mono leading-none font-semibold tracking-tight tabular-nums text-[var(--text-primary)] drop-shadow-[0_0_16px_color-mix(in_srgb,var(--text-primary)_15%)]"
              >
                {clockString}
              </div>
              <span className="mt-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                {meta.label}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Transport Row: Solid --accent-primary Start Focus/Pause Pill + Circular Reset + Circular Complete */}
      <div className="flex items-center justify-center gap-3">
        <FlowButton
          variant="accent"
          size="md"
          onClick={() => {
            toggleRun();
            playThemeSfx(effectiveTheme, 'tap', sfxOn);
          }}
          data-testid="study-toggle-run-btn"
          className="min-w-[150px] shadow-[0_0_24px_color-mix(in_srgb,var(--accent-primary)_35%)]"
        >
          {isRunning ? (
            <>
              <Pause className="h-4 w-4" aria-hidden="true" />
              <span>Pause Focus</span>
            </>
          ) : (
            <>
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>
                {(isStopwatch
                  ? timeLeftSec > 0
                  : timeLeftSec > 0 && timeLeftSec < meta.durationSec)
                  ? 'Resume Focus'
                  : 'Start Focus'}
              </span>
            </>
          )}
        </FlowButton>

        <FlowButton
          variant="ghost"
          size="sm"
          onClick={() => {
            reset();
            playThemeSfx(effectiveTheme, 'tap', sfxOn);
          }}
          data-testid="study-reset-btn"
          aria-label="Reset timer"
          title="Reset timer"
          className="h-11 w-11 min-w-[44px]"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
        </FlowButton>

        <FlowButton
          variant="secondary"
          size="sm"
          onClick={onFinishSession}
          data-testid="study-finish-btn"
          aria-label="Complete session"
          title="Complete session"
          className="h-11 w-11 min-w-[44px]"
        >
          <Check className="h-4 w-4" aria-hidden="true" />
        </FlowButton>
      </div>
    </motion.div>
  );
}
