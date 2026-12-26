import { cn } from '@/lib/utils';

export interface LocusBrandMarkProps {
  size?: number;
  className?: string;
  /** Use dark editorial surface token on dark-only cinema screens (Landing/Auth) */
  forceDark?: boolean;
  'data-testid'?: string;
}

/**
 * Minimal architectural SVG brand mark for LOCUS (Linear / Notion / Arc / Apple style).
 * A continuous geometric orbital infinity loop uniting study notes (left loop)
 * and active lecture/focus spark (right loop) in a crisp 32x32 vector mark.
 */
export function LocusBrandMark({
  size = 24,
  className,
  forceDark = false,
  'data-testid': testId = 'locus-brand-mark',
}: LocusBrandMarkProps) {
  return (
    <span
      data-testid={testId}
      style={{ width: size, height: size }}
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden select-none',
        size >= 48 ? 'rounded-locus-md' : size >= 36 ? 'rounded-locus-sm' : 'rounded-locus-xs',
        forceDark
          ? 'border border-white/15 bg-[#0D0E12] text-[#F7F4EE] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
          : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]',
        className,
      )}
    >
      <svg
        viewBox="0 0 32 32"
        width="100%"
        height="100%"
        fill="none"
        aria-hidden="true"
      >
        {/* Subtle inner architectural rim */}
        <rect
          x="2.25"
          y="2.25"
          width="27.5"
          height="27.5"
          rx="7"
          stroke="currentColor"
          strokeOpacity="0.08"
          strokeWidth="1"
        />

        {/* Continuous Orbital Focus / Infinity Loop */}
        <path
          d="M16 16C13.3 12.1 10.6 10.5 8.1 10.5C5.3 10.5 3.5 12.8 3.5 16C3.5 19.2 5.3 21.5 8.1 21.5C10.6 21.5 13.3 19.9 16 16ZM16 16C18.7 12.1 21.4 10.5 23.9 10.5C26.7 10.5 28.5 12.8 28.5 16C28.5 19.2 26.7 21.5 23.9 21.5C21.4 21.5 18.7 19.9 16 16Z"
          stroke="currentColor"
          strokeWidth="2.15"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Left Loop Focal Glyph: Minimal Open Note / Page Lines */}
        <path
          d="M6.8 14.7H9.6M6.8 17.3H8.9"
          stroke={forceDark ? '#E7D8BE' : 'var(--accent-primary)'}
          strokeWidth="1.65"
          strokeLinecap="round"
        />

        {/* Right Loop Focal Glyph: Precision Play / Focus Vector */}
        <path
          d="M22.6 14.1L25.6 16L22.6 17.9V14.1Z"
          fill={forceDark ? '#E7D8BE' : 'var(--accent-primary)'}
        />

        {/* Center Equilibrium Nexus Dot */}
        <circle
          cx="16"
          cy="16"
          r="1.45"
          fill={forceDark ? '#E7D8BE' : 'var(--accent-primary)'}
        />
      </svg>
    </span>
  );
}

export default LocusBrandMark;
