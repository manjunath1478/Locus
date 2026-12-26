import { useState } from 'react';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { motion } from 'motion/react';
import { prewarmMonaco } from '@/lib/code-studio/prewarm';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { LocusIcon } from '@/components/ui/LocusIcon';
import {
  classifyRouteUniverse,
  UNIVERSE_STORAGE_KEY,
} from '@/features/universe/universeUtils';
import { cn } from '@/lib/utils';
import { useDeskBotStore } from '@/stores/useDeskBotStore';
import { useUniverseStore } from '@/stores/useUniverseStore';
import type { LocusIconName } from '@/theme/iconRegistry';
import { activeNavigationPath } from './navigation';

interface MobileNavEntry {
  to: string;
  label: string;
  icon: LocusIconName;
}

const STUDYVIBE_MOBILE_TABS: readonly MobileNavEntry[] = [
  { to: '/', label: 'Home', icon: 'dashboard' },
  { to: '/tasks', label: 'Tasks', icon: 'tasks' },
  { to: '/focus', label: 'Focus', icon: 'focus' },
  { to: '/library', label: 'Library', icon: 'library' },
];

const BATCHIFY_MOBILE_TABS: readonly MobileNavEntry[] = [
  { to: '/batches', label: 'Batches', icon: 'batches' },
  { to: '/code-studio', label: 'Code', icon: 'code-studio' },
  { to: '/ai-studio', label: 'AI Studio', icon: 'ai' },
  { to: '/library', label: 'Library', icon: 'library' },
];

const STUDYVIBE_MORE_GROUPS: ReadonlyArray<{
  caption: string;
  entries: readonly MobileNavEntry[];
}> = [
  {
    caption: 'Quick Access',
    entries: [
      { to: '/', label: 'Home', icon: 'dashboard' },
      { to: '/planner', label: 'Planner', icon: 'planner' },
      { to: '/habits', label: 'Habits', icon: 'habits' },
      { to: '/focus', label: 'Focus', icon: 'focus' },
      { to: '/sticky-walls', label: 'Sticky Walls', icon: 'sticky-walls' },
    ],
  },
  {
    caption: 'Study',
    entries: [
      { to: '/library', label: 'Library', icon: 'library' },
      { to: '/revision', label: 'Revision', icon: 'revision' },
      { to: '/tasks', label: 'Tasks', icon: 'tasks' },
      { to: '/ai-studio', label: 'AI Studio', icon: 'ai' },
      { to: '/music', label: 'Music', icon: 'music' },
      { to: '/analytics', label: 'Analytics', icon: 'analytics' },
    ],
  },
  {
    caption: 'Tools',
    entries: [
      { to: '/tools?tool=flashcards', label: 'Flashcards', icon: 'flashcards' },
      { to: '/tools?tool=whiteboard', label: 'Whiteboard', icon: 'whiteboard' },
      { to: '/tools?tool=formulas', label: 'Formula Sheets', icon: 'formula-sheets' },
      { to: '/tools?tool=goals', label: 'Goals', icon: 'goals' },
      { to: '/tools?tool=mindmaps', label: 'Mind Maps', icon: 'mind-maps' },
      { to: '/tools?tool=quizzes', label: 'Quiz Builder', icon: 'quiz-builder' },
    ],
  },
];

const BATCHIFY_MORE_GROUPS: ReadonlyArray<{
  caption: string;
  entries: readonly MobileNavEntry[];
}> = [
  {
    caption: 'Batchify',
    entries: [
      { to: '/batches', label: 'All Batches', icon: 'batches' },
      { to: '/code-studio', label: 'Code Studio', icon: 'code-studio' },
      { to: '/ai-studio', label: 'AI Studio', icon: 'ai' },
    ],
  },
  {
    caption: 'Course Tools',
    entries: [
      { to: '/revision', label: 'Revision Queue', icon: 'revision' },
      { to: '/library', label: 'Library', icon: 'library' },
      { to: '/tools?tool=flashcards', label: 'Flashcards', icon: 'flashcards' },
      { to: '/tools?tool=formulas', label: 'Formula Sheets', icon: 'formula-sheets' },
      { to: '/tools?tool=whiteboard', label: 'Whiteboard', icon: 'whiteboard' },
    ],
  },
];

/**
 * iOS 26 Floating Liquid Glass Mobile Bottom Dock (< md only).
 * Features a capped 90% frosted-ceramic light surface, OLED dark optical glass,
 * and a spring-animated `layoutId="ios26-dock-active-pill"` active capsule.
 */
export function MobileBottomNav() {
  const [moreOpen, setMoreOpen] = useState(false);
  const navigate = useNavigate();
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const searchStr = useRouterState({
    select: (state) => state.location.searchStr ?? '',
  });
  const activeUniverse = useUniverseStore((s) => s.activeUniverse);
  const active = activeNavigationPath(pathname);

  const currentToolParam = searchStr
    ? new URLSearchParams(searchStr).get('tool')
    : null;

  const isSelected = (to: string): boolean => {
    if (to.startsWith('/tools?tool=')) {
      return pathname === '/tools' && currentToolParam === to.split('=')[1];
    }
    return active === to;
  };

  const primaryTabs =
    activeUniverse === 'batchify' ? BATCHIFY_MOBILE_TABS : STUDYVIBE_MOBILE_TABS;
  const moreGroups =
    activeUniverse === 'batchify' ? BATCHIFY_MORE_GROUPS : STUDYVIBE_MORE_GROUPS;

  const handleOpenDestination = (to: string) => {
    const cleanPath = to.split('?')[0] || '/';
    const routeClass = classifyRouteUniverse(cleanPath);
    if (
      (routeClass === 'batchify' && activeUniverse !== 'batchify') ||
      (routeClass === 'studyvibe' && activeUniverse !== 'studyvibe')
    ) {
      try {
        window.localStorage.setItem(UNIVERSE_STORAGE_KEY, routeClass);
      } catch {
        // ignore storage errors
      }
      useUniverseStore.setState({
        activeUniverse: routeClass,
        transitioningTo: null,
      });
    }
    void navigate({ to: to as never });
    setMoreOpen(false);
  };

  const isPrimarySelected = primaryTabs.some((t) => isSelected(t.to));
  const moreActive = !isPrimarySelected || moreOpen;

  return (
    <>
      <nav
        className={cn(
          'workspace-mobile-nav md:hidden',
          'fixed bottom-[max(12px,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-40',
          'grid w-[min(94vw,420px)] grid-cols-5 items-center gap-0.5 rounded-full p-1.5',
          'bg-[rgba(253,252,248,0.92)] backdrop-blur-xl backdrop-saturate-[130%]',
          'border border-[rgba(28,25,23,0.10)]',
          'shadow-[inset_0_1px_0_rgba(255,255,255,0.92),0_14px_36px_rgba(28,25,23,0.14)]',
          'dark:bg-[rgba(18,18,22,0.78)] dark:backdrop-blur-2xl dark:backdrop-saturate-[190%]',
          'dark:border-white/[0.14]',
          'dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.24),0_18px_42px_rgba(0,0,0,0.65)]',
        )}
        data-testid="mobile-bottom-nav"
        aria-label="Main navigation"
      >
        {primaryTabs.map((item) => {
          const selected = !moreOpen && isSelected(item.to);
          return (
            <Link
              key={item.to}
              to={item.to as never}
              className={cn(
                'relative flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1.5 text-center transition-transform duration-150 active:scale-95',
                'outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
                selected
                  ? 'z-10 font-semibold text-[var(--accent-primary)]'
                  : 'text-[#57534E] hover:text-[#1C1917] dark:text-[#A1A1AA] dark:hover:text-[#F5F5F7]',
              )}
              data-selected={selected}
              onClick={() => setMoreOpen(false)}
              onMouseEnter={() => {
                if (item.to === '/code-studio') prewarmMonaco();
                if (item.to === '/library') void import('@/pages/Library').catch(() => {});
              }}
              onFocus={() => {
                if (item.to === '/code-studio') prewarmMonaco();
                if (item.to === '/library') void import('@/pages/Library').catch(() => {});
              }}
            >
              {selected ? (
                <motion.span
                  layoutId="ios26-dock-active-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                  aria-hidden="true"
                  className={cn(
                    'absolute inset-0 rounded-full',
                    'bg-[var(--accent-soft)] border border-[var(--accent-border)]',
                    'shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]',
                  )}
                />
              ) : null}
              <span className="relative z-10 flex flex-col items-center justify-center gap-0.5 pointer-events-none">
                <LocusIcon name={item.icon} size={19} muted={!selected} />
                <span className="max-w-full truncate text-[10.5px] leading-none font-medium">
                  {item.label}
                </span>
              </span>
            </Link>
          );
        })}

        <button
          type="button"
          className={cn(
            'relative flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1.5 text-center transition-transform duration-150 active:scale-95',
            'outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
            moreActive
              ? 'z-10 font-semibold text-[var(--accent-primary)]'
              : 'text-[#57534E] hover:text-[#1C1917] dark:text-[#A1A1AA] dark:hover:text-[#F5F5F7]',
          )}
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          data-selected={moreActive}
          onClick={() => setMoreOpen(true)}
        >
          {moreActive ? (
            <motion.span
              layoutId="ios26-dock-active-pill"
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              aria-hidden="true"
              className={cn(
                'absolute inset-0 rounded-full',
                'bg-[var(--accent-soft)] border border-[var(--accent-border)]',
                'shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]',
              )}
            />
          ) : null}
          <span className="relative z-10 flex flex-col items-center justify-center gap-0.5 pointer-events-none">
            <LocusIcon name="tools" size={19} muted={!moreActive} />
            <span className="max-w-full truncate text-[10.5px] leading-none font-medium">
              More
            </span>
          </span>
        </button>
      </nav>

      <BottomSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="More"
      >
        <nav className="space-y-4 pb-2" aria-label="All destinations">
          {moreGroups.map((group) => (
            <div key={group.caption} role="group" aria-label={group.caption}>
              <div className="mb-1.5 px-1 text-[11px] font-medium tracking-wider text-[var(--text-muted)]">
                {group.caption}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {group.entries.map((entry) => {
                  const selected = isSelected(entry.to);
                  return (
                    <button
                      key={entry.to}
                      type="button"
                      onClick={() => handleOpenDestination(entry.to)}
                      onMouseEnter={() => {
                        if (entry.to === '/code-studio') prewarmMonaco();
                        if (entry.to === '/library') void import('@/pages/Library').catch(() => {});
                      }}
                      onFocus={() => {
                        if (entry.to === '/code-studio') prewarmMonaco();
                        if (entry.to === '/library') void import('@/pages/Library').catch(() => {});
                      }}
                      data-selected={selected}
                      className={cn(
                        'flex min-h-[44px] items-center gap-2.5 rounded-locus-sm border px-3 py-2 text-left text-xs font-medium transition-all duration-150 outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
                        selected
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--accent-primary)_35%,transparent)] active:scale-[0.96]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 text-[var(--text-secondary)] hover:bg-[var(--bg-pill-active)] hover:text-[var(--text-primary)] active:scale-[0.96]',
                      )}
                    >
                      <LocusIcon name={entry.icon} size={18} muted={!selected} />
                      <span className="truncate">{entry.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div role="group" aria-label="System">
            <div className="mb-1.5 px-1 text-[11px] font-medium tracking-wider text-[var(--text-muted)]">
              System
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => handleOpenDestination('/standby')}
                data-selected={isSelected('/standby')}
                className={cn(
                  'flex min-h-[44px] items-center gap-2.5 rounded-locus-sm border px-3 py-2 text-left text-xs font-medium transition-all duration-150 outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
                  isSelected('/standby')
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--accent-primary)_35%,transparent)] active:scale-[0.96]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 text-[var(--text-secondary)] hover:bg-[var(--bg-pill-active)] hover:text-[var(--text-primary)] active:scale-[0.96]',
                )}
              >
                <LocusIcon
                  name="standby"
                  size={18}
                  muted={!isSelected('/standby')}
                />
                <span className="truncate">StandBy</span>
              </button>

              <button
                type="button"
                aria-label="Open LUMI Companion"
                onClick={() => {
                  setMoreOpen(false);
                  useDeskBotStore.getState().setModalOpen(true);
                }}
                className="flex min-h-[44px] items-center gap-2.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-3 py-2 text-left text-xs font-medium text-[var(--text-secondary)] transition-all duration-150 hover:bg-[var(--bg-pill-active)] hover:text-[var(--text-primary)] active:scale-[0.96] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
              >
                <LocusIcon name="lumi" size={18} />
                <span className="truncate">LUMI Companion</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenDestination('/settings')}
                data-selected={isSelected('/settings')}
                className={cn(
                  'col-span-2 flex min-h-[44px] items-center gap-2.5 rounded-locus-sm border px-3 py-2 text-left text-xs font-medium transition-all duration-150 outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
                  isSelected('/settings')
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--accent-primary)_35%,transparent)] active:scale-[0.96]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 text-[var(--text-secondary)] hover:bg-[var(--bg-pill-active)] hover:text-[var(--text-primary)] active:scale-[0.96]',
                )}
              >
                <LocusIcon
                  name="settings"
                  size={18}
                  muted={!isSelected('/settings')}
                />
                <span className="truncate">Settings</span>
              </button>
            </div>
          </div>
        </nav>
      </BottomSheet>
    </>
  );
}
