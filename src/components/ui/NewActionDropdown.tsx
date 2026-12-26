import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface NewActionOption {
  id: string;
  label: string;
  hint?: string;
  icon?: ReactNode;
  testId?: string;
  onSelect: () => void;
}

export interface NewActionDropdownProps {
  label?: string;
  options: readonly NewActionOption[];
  testId?: string;
  className?: string;
}

export function NewActionDropdown({
  label = 'New',
  options,
  testId = 'header-new-dropdown-btn',
  className,
}: NewActionDropdownProps) {
  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const updateDirection = () => {
      const root = rootRef.current;
      if (!root) return;
      const rect = root.getBoundingClientRect();
      const menuHeight = menuRef.current?.scrollHeight || options.length * 48 + 16;
      const spaceBelow = window.innerHeight - rect.bottom;
      setOpenUpward(spaceBelow < menuHeight + 24 && rect.top > spaceBelow);
    };
    updateDirection();
    window.addEventListener('resize', updateDirection);
    window.addEventListener('scroll', updateDirection, true);
    return () => {
      window.removeEventListener('resize', updateDirection);
      window.removeEventListener('scroll', updateDirection, true);
    };
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={cn('relative shrink-0', className)}>
      <button
        type="button"
        data-testid={testId}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((prev) => !prev)}
        className="locus-accent-btn inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-locus-sm px-4 text-xs font-semibold whitespace-nowrap transition active:scale-[0.98]"
      >
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{label}</span>
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 opacity-80 transition-transform duration-150',
            open && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          ref={menuRef}
          role="menu"
          className={cn(
            'liquid-glass absolute right-0 z-50 w-56 max-h-[min(320px,60dvh)] overflow-y-auto rounded-locus-md p-1.5',
            openUpward ? 'bottom-[calc(100%+6px)]' : 'top-[calc(100%+6px)]',
          )}
        >
          <div className="space-y-0.5">
            {options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="menuitem"
                data-testid={opt.testId}
                onClick={() => {
                  setOpen(false);
                  opt.onSelect();
                }}
                className="flex w-full items-center gap-2.5 rounded-locus-sm px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-pill-track)]"
              >
                {opt.icon ? (
                  <span className="shrink-0 text-[var(--accent-primary)]">
                    {opt.icon}
                  </span>
                ) : null}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{opt.label}</span>
                  {opt.hint ? (
                    <span className="block truncate text-[10.5px] text-[var(--text-muted)]">
                      {opt.hint}
                    </span>
                  ) : null}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
