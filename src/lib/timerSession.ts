import { POMODORO_MODE_MAP, type PomodoroModeId } from '@/lib/musicUtils';

export interface SessionOutcomeInput {
  mode: PomodoroModeId;
  timeLeftSec: number;
  isNaturalCompletion: boolean;
  overrideDurationSec?: number;
}

export interface SessionOutcome {
  shouldLog: boolean;
  actualElapsedSec: number;
  durationMins: number;
  plannedMins: number;
  completedFully: boolean;
  isBreak: boolean;
  summaryLabel: string;
  shortNotice: string;
}

export const MIN_LOGGABLE_SESSION_SEC = 60;

/**
 * Pure, authoritative calculation for Pomodoro / Focus / Study Mode session logging.
 * Enforces:
 * - Actual elapsed seconds are always measured strictly (never substituted with full planned duration).
 * - Sessions under 60 seconds are discarded cleanly (shouldLog = false).
 * - Early-terminated sessions >= 60s log exact elapsed minutes and completedFully = false.
 */
export function computeSessionOutcome(input: SessionOutcomeInput): SessionOutcome {
  const meta = POMODORO_MODE_MAP[input.mode];
  const isBreak = Boolean(meta.isBreak);
  const isStopwatch = Boolean(meta.isStopwatch);
  const plannedSec = Math.max(
    60,
    Math.round(input.overrideDurationSec ?? meta.durationSec),
  );
  const plannedMins = Math.max(1, Math.round(plannedSec / 60));

  const safeTimeLeft = Math.max(0, Math.round(input.timeLeftSec));
  const actualElapsedSec = isStopwatch
    ? safeTimeLeft
    : input.isNaturalCompletion
      ? plannedSec
      : Math.max(0, Math.min(plannedSec, plannedSec - safeTimeLeft));

  if (isBreak) {
    return {
      shouldLog: false,
      actualElapsedSec,
      durationMins: 0,
      plannedMins,
      completedFully: input.isNaturalCompletion,
      isBreak: true,
      summaryLabel: 'Break completed',
      shortNotice: 'Break finished — ready for your next sprint.',
    };
  }

  if (actualElapsedSec < MIN_LOGGABLE_SESSION_SEC) {
    return {
      shouldLog: false,
      actualElapsedSec,
      durationMins: 0,
      plannedMins,
      completedFully: false,
      isBreak: false,
      summaryLabel: 'Session under 1 min — not logged',
      shortNotice: 'Session under 1 min — not logged',
    };
  }

  const durationMins = Math.max(1, Math.round(actualElapsedSec / 60));
  const completedFully = isStopwatch
    ? true
    : input.isNaturalCompletion || actualElapsedSec >= plannedSec - 2;

  const summaryLabel = completedFully
    ? `${durationMins}m focused`
    : `${durationMins}m of ${plannedMins}m focused — Ended early`;

  return {
    shouldLog: true,
    actualElapsedSec,
    durationMins,
    plannedMins,
    completedFully,
    isBreak: false,
    summaryLabel,
    shortNotice: summaryLabel,
  };
}

export function formatSessionBreakdownLabel(session: {
  mode: string;
  duration_mins: number;
  actual_seconds?: number | null;
  completed_fully?: boolean | null;
  planned_mins?: number | null;
}): string {
  const meta =
    POMODORO_MODE_MAP[session.mode as PomodoroModeId] ??
    POMODORO_MODE_MAP.pomodoro;
  const actualMins =
    typeof session.actual_seconds === 'number' && session.actual_seconds >= 60
      ? Math.max(1, Math.round(session.actual_seconds / 60))
      : Math.max(1, Math.round(session.duration_mins));

  if (session.completed_fully === false && !meta.isStopwatch) {
    const planned =
      typeof session.planned_mins === 'number' && session.planned_mins > 0
        ? session.planned_mins
        : session.mode === 'custom'
          ? null
          : meta.durationMins;
    return planned
      ? `${actualMins}m of ${planned}m focused — Ended early`
      : `${actualMins}m focused — Ended early`;
  }
  return `${actualMins}m focused`;
}
