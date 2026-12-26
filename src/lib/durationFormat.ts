/**
 * Dynamic Hours & Minutes Duration Formatting
 *
 * Enforces one consistent rule across every focus timer, daily goal,
 * heatmap tooltip, analytics metric, and study session readout:
 * - No hours (< 60m): display minutes only -> "45m" (or "0m")
 * - Exact whole hours (rem === 0): display hours only -> "1h", "2h"
 * - Both hours and minutes: display both -> "1h 15m", "2h 30m"
 */

export interface SmartDurationOptions {
  /** Use spaced editorial labels like "1 hr 15 min" instead of "1h 15m". */
  verbose?: boolean;
}

export function formatSmartDuration(
  totalMinutes: number,
  options?: SmartDurationOptions,
): string {
  const safeMinutes =
    Number.isFinite(totalMinutes) && totalMinutes > 0
      ? Math.round(totalMinutes)
      : 0;
  const hours = Math.floor(safeMinutes / 60);
  const minutes = safeMinutes % 60;
  const verbose = Boolean(options?.verbose);

  if (hours === 0) {
    return verbose ? `${minutes} min` : `${minutes}m`;
  }
  if (minutes === 0) {
    return verbose ? `${hours} hr` : `${hours}h`;
  }
  return verbose ? `${hours} hr ${minutes} min` : `${hours}h ${minutes}m`;
}

/**
 * Formats a focus timer / countdown / stopwatch in seconds:
 * - >= 1 hour (3600s): "H:MM:SS" (e.g. "1:30:00", "1:00:00")
 * - < 1 hour: "MM:SS" (e.g. "25:00", "05:09")
 */
export function formatSmartClock(totalSeconds: number): string {
  const safeSeconds =
    Number.isFinite(totalSeconds) && totalSeconds > 0
      ? Math.floor(totalSeconds)
      : 0;
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Converts a duration in seconds into a dynamic hours/minutes label.
 */
export function formatSmartDurationFromSeconds(
  totalSeconds: number,
  options?: SmartDurationOptions,
): string {
  const safeSeconds =
    Number.isFinite(totalSeconds) && totalSeconds > 0 ? totalSeconds : 0;
  return formatSmartDuration(Math.round(safeSeconds / 60), options);
}
