import React, { useEffect, useId, useRef, useState } from 'react';
import { BookOpen, Layers, PlayCircle } from 'lucide-react';
import { SlidingGlassBar } from '@/components/ui/SlidingGlassBar';
import {
  getUniverseScopeLabel,
  normalizeUniverseScope,
  type UniverseScope,
} from '@/features/universe/universeUtils';
import { cn } from '@/lib/utils';

interface UniverseScopeSelectorProps {
  value: UniverseScope;
  onChange: (scope: UniverseScope) => void;
  compact?: boolean;
  label?: string;
}

const SCOPE_OPTIONS: ReadonlyArray<{
  id: UniverseScope;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'studyvibe', label: 'StudyVibe', shortLabel: 'StudyVibe', icon: BookOpen },
  { id: 'batchify', label: 'Batchify', shortLabel: 'Batchify', icon: PlayCircle },
  { id: 'both', label: 'Both', shortLabel: 'Both', icon: Layers },
];

export const UniverseScopeSelector: React.FC<UniverseScopeSelectorProps> = ({
  value,
  onChange,
  compact = false,
  label = 'Visible in',
}) => {
  const uid = useId();
  const normalized = normalizeUniverseScope(value);

  return (
    <div
      className={compact ? 'flex flex-wrap items-center gap-2' : 'space-y-1.5'}
      data-testid="universe-scope-selector"
    >
      {label ? (
        <span className="block text-xs font-medium text-[var(--text-secondary)]">
          {label}
        </span>
      ) : null}
      <SlidingGlassBar
        layoutId={`scope-selector-${uid}`}
        role="radiogroup"
        ariaLabel="Item universe visibility"
        variant={compact ? 'compact' : 'segmented'}
        activeId={normalized}
        onSelect={(id) => onChange(id as UniverseScope)}
        items={SCOPE_OPTIONS.map((opt) => {
          const Icon = opt.icon;
          return {
            id: opt.id,
            label: opt.label,
            shortLabel: opt.shortLabel,
            icon: <Icon className="h-3.5 w-3.5 shrink-0" />,
            testId: `scope-opt-${opt.id}`,
          };
        })}
      />
    </div>
  );
};

interface UniverseScopePillProps {
  scope?: UniverseScope;
  onChange: (nextScope: UniverseScope) => void;
  inline?: boolean;
  className?: string;
}

/**
 * Direct 3-option Sliding Glass Universe Scope Picker (replaces blind click-to-cycle).
 * Users explicitly choose StudyVibe | Batchify | Both — never accidentally vanishing items.
 */
export const UniverseScopePill: React.FC<UniverseScopePillProps> = ({
  scope,
  onChange,
  inline = false,
  className = '',
}) => {
  const uid = useId();
  const normalized = normalizeUniverseScope(scope);
  const label = getUniverseScopeLabel(normalized, true);
  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  if (inline) {
    return (
      <div
        data-testid="item-scope-picker-inline"
        data-scope={normalized}
        className={className}
        onClick={(e) => e.stopPropagation()}
      >
        <SlidingGlassBar
          layoutId={`scope-inline-${uid}`}
          role="radiogroup"
          ariaLabel="Universe visibility"
          variant="compact"
          activeId={normalized}
          onSelect={(id) => onChange(id as UniverseScope)}
          items={SCOPE_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            return {
              id: opt.id,
              label: opt.label,
              shortLabel: opt.shortLabel,
              icon: <Icon className="h-3 w-3 shrink-0" />,
              testId: `scope-pick-${opt.id}`,
            };
          })}
        />
      </div>
    );
  }

  const Icon =
    normalized === 'studyvibe'
      ? BookOpen
      : normalized === 'batchify'
        ? PlayCircle
        : Layers;

  return (
    <div
      ref={rootRef}
      className={cn('relative inline-flex', className)}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        data-testid="item-scope-pill"
        data-scope={normalized}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => {
          if (!open && rootRef.current && typeof window !== 'undefined') {
            const rect = rootRef.current.getBoundingClientRect();
            const spaceBelow = window.innerHeight - rect.bottom;
            setOpenUpward(spaceBelow < 140 && rect.top > spaceBelow);
          }
          setOpen((v) => !v);
        }}
        title={`Visible in: ${label}. Click to choose StudyVibe, Batchify, or Both.`}
        aria-label={`Visible in ${label}. Choose universe visibility`}
        className={cn(
          'inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-md)] border px-2.5 text-[11px] font-semibold whitespace-nowrap transition-colors hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)]',
          normalized === 'batchify'
            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
            : normalized === 'studyvibe'
              ? 'border-[var(--border-subtle)] bg-[var(--bg-glass)] text-[var(--text-primary)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)]',
        )}
      >
        <Icon className="h-3 w-3 shrink-0" />
        <span>{label}</span>
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Choose universe visibility"
          data-testid="item-scope-popover"
          className={cn(
            'liquid-glass absolute right-0 z-[70] rounded-[var(--radius-card)] p-2',
            openUpward ? 'bottom-[calc(100%+6px)]' : 'top-[calc(100%+6px)]',
          )}
        >
          <p className="mb-1.5 px-1 text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
            Show in Universe
          </p>
          <SlidingGlassBar
            layoutId={`scope-popover-${uid}`}
            role="radiogroup"
            ariaLabel="Universe scope"
            variant="compact"
            activeId={normalized}
            onSelect={(id) => {
              const next = id as UniverseScope;
              setOpen(false);
              if (next !== normalized) {
                onChange(next);
              }
            }}
            items={SCOPE_OPTIONS.map((opt) => {
              const OptIcon = opt.icon;
              return {
                id: opt.id,
                label: opt.label,
                shortLabel: opt.shortLabel,
                icon: <OptIcon className="h-3 w-3 shrink-0" />,
                testId: `scope-pick-${opt.id}`,
              };
            })}
          />
        </div>
      ) : null}
    </div>
  );
};
