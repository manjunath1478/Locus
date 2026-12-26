import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface TelemetryBadgeProps {
  label: string;
  value: string | number;
  icon?: ReactNode;
  accent?: boolean;
  className?: string;
}

/**
 * Fixed-width monospace telemetry readout with tabular numerals.
 * Renders cleanly without heavy pill boxing to preserve visual restraint.
 */
export function TelemetryBadge({
  label,
  value,
  icon,
  accent = false,
  className,
}: TelemetryBadgeProps) {
  return (
    <div
      className={cn(
        'inline-flex items-baseline gap-2 whitespace-nowrap',
        className,
      )}
    >
      {icon ? (
        <span
          aria-hidden="true"
          className="self-center text-[var(--accent-primary)]"
        >
          {icon}
        </span>
      ) : null}
      <span className="text-xs text-[var(--text-muted)]">{label}</span>
      <span
        className={cn(
          'font-mono text-xs font-semibold tabular-nums',
          accent
            ? 'text-[var(--accent-primary)]'
            : 'text-[var(--text-primary)]',
        )}
      >
        {value}
      </span>
    </div>
  );
}
