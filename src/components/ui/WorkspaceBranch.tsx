import { Children, useState, type ReactNode } from 'react';
import { ChevronDown, Folder } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

/**
 * Shared row styling matching `DesktopSidebar.tsx` leaf & navigation rows.
 */
export function treeBranchItemClass(active = false, extraClass?: string): string {
  return cn(
    'group flex min-h-[34px] w-full items-center justify-between gap-2 rounded-locus-sm px-2.5 py-1.5 text-[13px] transition-colors focus:outline-none',
    active
      ? 'bg-[var(--accent-soft)] font-medium text-[var(--accent-primary)]'
      : 'font-normal text-[var(--text-secondary)] hover:bg-black/[0.04] hover:text-[var(--text-primary)] [[data-mode=extra-dark]_&]:hover:bg-white/[0.06]',
    extraClass,
  );
}

/**
 * Shared collapsible tree branch matching `DesktopSidebar.tsx`'s exact
 * vertical trunk, final curved connector, chevron rotation, rounded hover rows,
 * and active accent highlight across True Light & #000000 OLED Dark.
 */
export function WorkspaceBranch({
  title,
  children,
  icon = <Folder size={18} strokeWidth={1.75} />,
  rightSlot,
  initiallyOpen = true,
  expanded: controlledExpanded,
  onToggle,
  className,
}: {
  title: string;
  children: ReactNode;
  icon?: ReactNode;
  rightSlot?: ReactNode;
  initiallyOpen?: boolean;
  expanded?: boolean;
  onToggle?: () => void;
  className?: string;
}) {
  const [internalOpen, setInternalOpen] = useState(initiallyOpen);
  const open = controlledExpanded !== undefined ? controlledExpanded : internalOpen;
  const reduced = useReducedMotion();

  const childArray = Children.toArray(children).filter((c) => c != null);

  const handleToggle = () => {
    if (onToggle) onToggle();
    else setInternalOpen((v) => !v);
  };

  return (
    <div role="group" aria-label={title} className={cn('workspace-branch', className)}>
      <div className="flex items-center gap-1">
        <button
          data-branch-toggle=""
          type="button"
          onClick={handleToggle}
          aria-expanded={open}
          title={title}
          className="flex min-w-0 flex-1 h-8 min-h-[32px] w-full items-center justify-between gap-2 rounded-locus-sm px-2.5 text-left text-[11.5px] font-semibold tracking-tight text-[var(--text-secondary)] transition-colors hover:bg-black/[0.04] hover:text-[var(--text-primary)] focus:outline-none [[data-mode=extra-dark]_&]:hover:bg-white/[0.06]"
        >
          <span className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="inline-flex shrink-0 items-center text-[var(--text-secondary)]">
              {icon}
            </span>
            <span className="truncate">{title}</span>
          </span>

          <ChevronDown
            size={14}
            aria-hidden="true"
            className={cn(
              'h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)] transition-transform duration-200',
              open && 'rotate-180',
            )}
          />
        </button>
        {rightSlot}
      </div>
      <AnimatePresence initial={false}>
        {open && childArray.length > 0 ? (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            {/* Only the final row receives an elbow, as in DesktopSidebar. */}
            <div className="relative ml-[19px] pt-0.5 pb-1 pl-3.5">
              {childArray.map((child, idx) => {
                const isLast = idx === childArray.length - 1;
                return (
                  <div key={idx} className="tree-branch-node relative py-[1px]">
                    {isLast ? (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-0 -left-3.5 h-1/2 w-3 rounded-bl-locus-sm border-b border-l border-black/15 [[data-mode=extra-dark]_&]:border-white/15 [.tree-branch-node:has(>.workspace-branch)>&]:h-[16px]"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-0 bottom-0 -left-3.5 border-l border-black/15 [[data-mode=extra-dark]_&]:border-white/15"
                      />
                    )}
                    {child}
                  </div>
                );
              })}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
