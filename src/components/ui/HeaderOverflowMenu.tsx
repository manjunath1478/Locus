import { createPortal } from 'react-dom';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { AppleButton } from '@/components/ui/apple';
import { cn } from '@/lib/utils';

export interface HeaderOverflowItem {
  id: string;
  label: string;
  icon?: ReactNode;
  badge?: string | number;
  active?: boolean;
  danger?: boolean;
  disabled?: boolean;
  dividerBefore?: boolean;
  testId?: string;
  onSelect: () => void;
}

export interface HeaderOverflowMenuProps {
  items: readonly HeaderOverflowItem[];
  label?: string;
  testId?: string;
  align?: 'left' | 'right';
  className?: string;
  headerSlot?: ReactNode;
}

export function HeaderOverflowMenu({
  items,
  label = 'More actions',
  testId = 'header-overflow-btn',
  align = 'right',
  className,
  headerSlot,
}: HeaderOverflowMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [position, setPosition] = useState({ left: 0, top: 0, maxHeight: 320 });
  const isSingleActionOnly = items.length === 1 && !headerSlot;

  useLayoutEffect(() => {
    if (!open || isSingleActionOnly) return;
    const place = () => {
      const button = triggerRef.current;
      const menu = menuRef.current;
      if (!button || !menu) return;
      const rect = button.getBoundingClientRect();
      const edge = 8;
      const menuHeight = menu.scrollHeight;
      const below = window.innerHeight - rect.bottom - edge - 6;
      const above = rect.top - edge - 6;
      const upwards = (window.innerHeight - rect.bottom) < (menuHeight + 24) && above > below;
      const maxHeight = Math.max(44, upwards ? above : below);
      const top = upwards ? Math.max(edge, rect.top - 6 - Math.min(maxHeight, menuHeight)) : rect.bottom + 6;
      const left = align === 'right' ? rect.right - menu.offsetWidth : rect.left;
      setPosition({ top, left: Math.max(edge, Math.min(innerWidth - menu.offsetWidth - edge, left)), maxHeight });
    };
    place();
    menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')?.focus({ preventScroll: true });
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, align, isSingleActionOnly]);

  useEffect(() => {
    if (!open || isSingleActionOnly) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target instanceof Element && target.closest('dialog, [role="dialog"]')) {
        return;
      }
      if (rootRef.current && !rootRef.current.contains(target) && !menuRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Tab') {
        if (event.key === 'Escape') event.preventDefault();
        triggerRef.current?.focus({ preventScroll: true });
        setOpen(false);
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const menuItems = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? []);
        const index = menuItems.findIndex(item => item === document.activeElement);
        menuItems[(index + (event.key === 'ArrowDown' ? 1 : -1) + menuItems.length) % menuItems.length]?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, isSingleActionOnly]);

  if (items.length === 0 && !headerSlot) {
    return null;
  }

  // Strict No Single-Option "..." Rule: render single action directly as a clean AppleButton
  if (isSingleActionOnly) {
    const single = items[0];
    return (
      <AppleButton
        variant={single.danger ? 'destructive' : single.active ? 'primary' : 'tonal'}
        size="sm"
        disabled={single.disabled}
        data-testid={single.testId ?? testId}
        leftIcon={single.icon}
        onClick={single.onSelect}
        className={cn('whitespace-nowrap', className)}
      >
        <span>{single.label}</span>
      </AppleButton>
    );
  }

  return (
    <div ref={rootRef} className={cn('relative shrink-0', className)}>
      <button
        type="button"
        ref={triggerRef}
        data-testid={testId}
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          'inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-locus-sm border transition outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
          open
            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
        )}
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
      </button>

      {open ? createPortal(
        <div
          ref={menuRef}
          style={position}
          role="menu"
          aria-label={label}
          className="locus-overlay-safe fixed z-[85] w-56 max-w-[calc(100vw-16px)] overflow-y-auto rounded-locus-md border border-[var(--border-strong)] p-1.5 shadow-xl"
        >
          {headerSlot ? (
            <div className="mb-1 border-b border-[var(--border-subtle)] px-2.5 pb-2 pt-1">
              {headerSlot}
            </div>
          ) : null}

          <div className="space-y-0.5">
            {items.map((item) => (
              <div key={item.id}>
                {item.dividerBefore ? (
                  <div className="my-1 h-px bg-[var(--border-subtle)]" />
                ) : null}
                <button
                  type="button"
                  role="menuitem"
                  data-testid={item.testId}
                  disabled={item.disabled}
                  onClick={() => {
                    if (item.disabled) return;
                    setOpen(false);
                    triggerRef.current?.focus({ preventScroll: true });
                    item.onSelect();
                  }}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-locus-sm px-2.5 py-2 text-left text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-45',
                    item.danger
                      ? 'text-rose-600 hover:bg-rose-500/12 [[data-mode=extra-dark]_&]:text-rose-400'
                      : item.active
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'text-[var(--text-primary)] hover:bg-[var(--bg-pill-track)]',
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    {item.icon ? (
                      <span className="shrink-0 opacity-85">{item.icon}</span>
                    ) : null}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined ? (
                    <span className="shrink-0 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              </div>
            ))}
          </div>
        </div>, document.body
      ) : null}
    </div>
  );
}
