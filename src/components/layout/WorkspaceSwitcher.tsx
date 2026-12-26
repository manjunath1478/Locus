import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, ChevronDown, Layers, Plus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { FlowButton } from '@/components/ui/FlowButton';
import { cn } from '@/lib/utils';
import { useThemeStore } from '@/stores/useThemeStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { THEME_PACKS } from '@/theme/iconRegistry';
import { SPRING_PILL } from '@/theme/motion';
import { playThemeSfx } from '@/theme/sfx';
import type { ThemeId } from '@/types/database';

const BADGE_COLORS = [
  '#F59E0B',
  '#8B5CF6',
  '#00F0FF',
  '#10B981',
  '#EF4444',
  '#EC4899',
];

export interface WorkspaceSwitcherProps {
  layoutIdPrefix?: string;
  variant?: 'dropdown' | 'ribbon';
  compact?: boolean;
  showCreateButton?: boolean;
  className?: string;
}

export function WorkspaceSwitcher({
  layoutIdPrefix = 'workspace-pill',
  variant = 'dropdown',
  compact = false,
  showCreateButton = true,
  className,
}: WorkspaceSwitcherProps) {
  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const workspaceOrder = useWorkspaceStore((s) => s.workspaceOrder);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const isSwitching = useWorkspaceStore((s) => s.isSwitching);
  const setActiveWorkspace = useWorkspaceStore((s) => s.setActiveWorkspace);
  const createWorkspace = useWorkspaceStore((s) => s.createWorkspace);

  const sfxOn = useThemeStore((s) => s.sfxOn);
  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);

  const [menuOpen, setMenuOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [badgeColor, setBadgeColor] = useState(BADGE_COLORS[0]);
  const [themeOverride, setThemeOverride] = useState<ThemeId | ''>('');
  const [showAdvancedCreate, setShowAdvancedCreate] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const activeWorkspace =
    activeWorkspaceId !== 'all' ? workspaces[activeWorkspaceId] : null;

  const handleSelect = (id: string | 'all') => {
    setActiveWorkspace(id);
    setMenuOpen(false);
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
  };

  const handleCreateSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!newName.trim()) {
      setFormError('Enter a workspace name.');
      return;
    }

    await createWorkspace({
      name: newName.trim(),
      badgeColor,
      themeOverride: themeOverride || null,
    });
    playThemeSfx(effectiveTheme, 'complete', sfxOn);
    setNewName('');
    setThemeOverride('');
    setFormError(null);
    setIsCreateOpen(false);
  };

  return (
    <>
      {variant === 'dropdown' ? (
        <div
          ref={dropdownRef}
          className={cn('relative inline-flex items-center', className)}
        >
          <button
            type="button"
            data-testid="workspace-dropdown-trigger"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-busy={isSwitching}
            aria-label={`Workspace: ${activeWorkspace ? activeWorkspace.name : 'All'}`}
            onClick={() => setMenuOpen((prev) => !prev)}
            className="inline-flex h-7.5 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-pill-active)] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] sm:h-8 sm:max-w-[180px] sm:gap-1.5 sm:px-2.5"
          >
            {activeWorkspace ? (
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: activeWorkspace.badge_color }}
              />
            ) : (
              <Layers
                className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]"
                aria-hidden="true"
              />
            )}
            <span className="max-w-[54px] truncate sm:max-w-[140px]">
              {activeWorkspace ? activeWorkspace.name : 'All'}
            </span>
            <ChevronDown
              className={cn(
                'h-3 w-3 shrink-0 text-[var(--text-muted)] transition-transform duration-150 sm:h-3.5 sm:w-3.5',
                menuOpen && 'rotate-180',
              )}
              aria-hidden="true"
            />
          </button>

          <AnimatePresence>
            {menuOpen ? (
              <motion.div
                role="menu"
                aria-label="Study workspaces"
                data-testid="workspace-dropdown-menu"
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.98 }}
                transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                className="locus-dock-surface locus-overlay-safe absolute top-full left-0 z-50 mt-2 w-60 origin-top-left overflow-hidden rounded-locus-md p-1.5"
              >
                <div className="px-2.5 pt-1.5 pb-1 text-[11px] font-medium text-[var(--text-muted)]">
                  Workspaces
                </div>

                <div className="space-y-0.5">
                  {workspaceOrder.map((id, index) => {
                    const ws = workspaces[id];
                    if (!ws) return null;
                    const isActive = activeWorkspaceId === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isActive}
                        onClick={() => handleSelect(id)}
                        className={cn(
                          'flex w-full items-center justify-between gap-2 rounded-locus-sm px-2.5 py-2 text-left text-xs font-medium transition-colors',
                          isActive
                            ? 'bg-[var(--bg-pill-active)] text-[var(--text-primary)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: ws.badge_color }}
                          />
                          <span className="truncate">{ws.name}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          <kbd className="hidden font-mono text-[10px] text-[var(--text-muted)] sm:inline">
                            ⌥{index + 1}
                          </kbd>
                          {isActive ? (
                            <Check
                              className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                              aria-hidden="true"
                            />
                          ) : null}
                        </span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={activeWorkspaceId === 'all'}
                    onClick={() => handleSelect('all')}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-locus-sm px-2.5 py-2 text-left text-xs font-medium transition-colors',
                      activeWorkspaceId === 'all'
                        ? 'bg-[var(--bg-pill-active)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Layers
                        className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                        aria-hidden="true"
                      />
                      <span>All Workspaces</span>
                    </span>
                    {activeWorkspaceId === 'all' ? (
                      <Check
                        className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                        aria-hidden="true"
                      />
                    ) : null}
                  </button>
                </div>

                {showCreateButton ? (
                  <div className="mt-1.5 border-t border-[var(--border-subtle)] pt-1.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        setIsCreateOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-locus-sm px-2.5 py-2 text-left text-xs font-medium text-[var(--accent-primary)] transition-colors hover:bg-[var(--accent-soft)]"
                    >
                      <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>New Workspace</span>
                    </button>
                  </div>
                ) : null}
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      ) : (
        <div
          role="tablist"
          aria-label="Study workspaces"
          aria-busy={isSwitching}
          className={cn(
            'no-scrollbar inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-1',
            className,
          )}
        >
          {workspaceOrder.map((id, index) => {
            const ws = workspaces[id];
            if (!ws) return null;
            const isActive = activeWorkspaceId === id;

            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={isActive}
                title={`${ws.name} (Alt+${index + 1})`}
                onClick={() => handleSelect(id)}
                className={cn(
                  'relative inline-flex shrink-0 items-center gap-2 rounded-locus-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]',
                  compact ? 'min-h-[34px] px-2.5 text-xs' : 'min-h-[36px] px-3.5 text-xs',
                  isActive
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                )}
              >
                {isActive ? (
                  <motion.span
                    layoutId={layoutIdPrefix}
                    transition={SPRING_PILL}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-locus-sm border border-[var(--border-strong)] bg-[var(--bg-pill-active)] shadow-[var(--glass-rim)]"
                  />
                ) : null}
                <span
                  aria-hidden="true"
                  className="relative z-10 h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: ws.badge_color }}
                />
                <span className="relative z-10">{ws.name}</span>
              </button>
            );
          })}

          <button
            type="button"
            role="tab"
            aria-selected={activeWorkspaceId === 'all'}
            title="All Workspaces"
            onClick={() => handleSelect('all')}
            className={cn(
              'relative inline-flex shrink-0 items-center gap-1.5 rounded-locus-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]',
              compact ? 'min-h-[34px] px-2.5 text-xs' : 'min-h-[36px] px-3 text-xs',
              activeWorkspaceId === 'all'
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            )}
          >
            {activeWorkspaceId === 'all' ? (
              <motion.span
                layoutId={layoutIdPrefix}
                transition={SPRING_PILL}
                aria-hidden="true"
                className="absolute inset-0 rounded-locus-sm border border-[var(--border-strong)] bg-[var(--bg-pill-active)] shadow-[var(--glass-rim)]"
              />
            ) : null}
            <Layers className="relative z-10 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="relative z-10">All</span>
          </button>

          {showCreateButton ? (
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              aria-label="Create new workspace"
              title="New Workspace"
              className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-locus-sm text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-pill-active)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      )}

      <BottomSheet
        open={isCreateOpen}
        onClose={() => {
          setIsCreateOpen(false);
          setFormError(null);
        }}
        title="New Workspace"
        description="Separate long-term projects from exam sprints with an optional theme."
      >
        <form onSubmit={(e) => void handleCreateSubmit(e)} className="space-y-5">
          <div>
            <label
              htmlFor="new-workspace-name"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Workspace name
            </label>
            <input
              id="new-workspace-name"
              type="text"
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
                setFormError(null);
              }}
              placeholder="e.g. GATE 2027, DSA Mastery, Semester 6"
              className="h-11 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
            {formError ? (
              <p role="alert" className="mt-1.5 text-xs text-rose-400">
                {formError}
              </p>
            ) : null}
          </div>

          <div>
            <button
              type="button"
              onClick={() => setShowAdvancedCreate((prev) => !prev)}
              aria-expanded={showAdvancedCreate}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
            >
              <ChevronDown
                className={cn(
                  'h-3.5 w-3.5 transition-transform duration-150',
                  showAdvancedCreate && 'rotate-180',
                )}
                aria-hidden="true"
              />
              <span>Advanced options</span>
            </button>

            {showAdvancedCreate ? (
              <div className="mt-3 space-y-4 border-t border-[var(--border-subtle)] pt-3.5">
                <div>
                  <span className="mb-2 block text-xs font-medium text-[var(--text-secondary)]">
                    Marker color
                  </span>
                  <div className="flex flex-wrap gap-2.5">
                    {BADGE_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Select color ${hex}`}
                        onClick={() => setBadgeColor(hex)}
                        className={cn(
                          'h-9 w-9 rounded-full border-2 transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]',
                          badgeColor === hex
                            ? 'scale-110 border-[var(--text-primary)]'
                            : 'border-transparent',
                        )}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="new-workspace-theme-override"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Optional theme override
                  </label>
                  <select
                    id="new-workspace-theme-override"
                    value={themeOverride}
                    onChange={(e) => setThemeOverride(e.target.value as ThemeId | '')}
                    className="h-11 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  >
                    <option value="">Follow global theme</option>
                    {THEME_PACKS.map((pack) => (
                      <option key={pack.id} value={pack.id}>
                        {pack.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <FlowButton variant="ghost" onClick={() => setIsCreateOpen(false)}>
              Cancel
            </FlowButton>
            <FlowButton type="submit" variant="accent">
              Create Workspace
            </FlowButton>
          </div>
        </form>
      </BottomSheet>
    </>
  );
}
