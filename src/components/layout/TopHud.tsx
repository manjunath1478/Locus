import { LumiPet } from '@/components/lumi/LumiAvatar';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { Menu, Search } from 'lucide-react';
import { motion } from 'motion/react';
import { TopHudDynamicIslands } from '@/components/layout/TopHudDynamicIslands';
import {
  TopHudControlCenter,
  TopHudLiveClock,
  TopHudStreakRing,
  TopHudSyncPill,
  TopHudUserMenu,
} from '@/components/layout/TopHudPopovers';
import { LocusBrandMark } from '@/components/ui/LocusBrandMark';
import {
  classifyRouteUniverse,
  type UniverseId,
} from '@/features/universe/universeUtils';
import { cn } from '@/lib/utils';
import { useUniverseStore } from '@/stores/useUniverseStore';

export interface TopHudProps {
  onOpenCommandPalette: () => void;
  sidebarOpen?: boolean;
  onToggleSidebar?: () => void;
}

export function TopHud({
  onOpenCommandPalette,
  sidebarOpen = true,
  onToggleSidebar,
}: TopHudProps) {
  const navigate = useNavigate();
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });

  const activeUniverse = useUniverseStore((s) => s.activeUniverse);
  const recordStudyVibeRoute = useUniverseStore((s) => s.recordStudyVibeRoute);

  const [mobileHidden, setMobileHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const lastScrollYRef = useRef(0);

  // Auto-Hide Zen Header on Mobile Scroll (>48px down hides, upward scroll reveals)
  useEffect(() => {
    const handleScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 8);

      const isMobile = window.innerWidth < 768;
      if (!isMobile) {
        setMobileHidden(false);
        lastScrollYRef.current = y;
        return;
      }

      const delta = y - lastScrollYRef.current;
      if (y <= 48) {
        setMobileHidden(false);
      } else if (delta > 6) {
        setMobileHidden(true);
      } else if (delta < -6) {
        setMobileHidden(false);
      }
      lastScrollYRef.current = y;
    };

    const handleResize = () => {
      if (window.innerWidth >= 768) {
        setMobileHidden(false);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  useEffect(() => {
    setMobileHidden(false);
  }, [pathname]);

  const inBatchify = activeUniverse === 'batchify';

  const handleSelectUniverse = (target: UniverseId) => {
    if (target === activeUniverse) return;

    if (target === 'batchify' && classifyRouteUniverse(pathname) === 'studyvibe') {
      recordStudyVibeRoute(pathname);
    }

    useUniverseStore.getState().switchUniverse({
      currentPathname: pathname,
      explicitTarget: target,
      navigateTo: (dest) => {
        void navigate({ to: dest as '/' });
      },
    });
  };

  return (
    <>
      {/* Top-edge tap reveal zone on mobile when Zen Header is auto-hidden */}
      {mobileHidden ? (
        <button
          type="button"
          aria-label="Show navigation bar"
          onClick={() => setMobileHidden(false)}
          className="fixed inset-x-0 top-0 z-40 h-5 bg-transparent md:hidden"
        />
      ) : null}

      <motion.header
        data-testid="top-hud"
        data-radius-exempt="topbar"
        data-mobile-hidden={mobileHidden ? 'true' : 'false'}
        initial={{ y: 0 }}
        animate={{ y: mobileHidden ? -64 : 0 }}
        transition={{
          type: 'spring',
          stiffness: 420,
          damping: mobileHidden ? 28 : 24,
        }}
        className={cn(
          'sticky top-0 z-40 h-12 w-full shrink-0 border-b border-[var(--border-subtle)]',
          scrolled ? 'shadow-sm' : '',
        )}
      >
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-0 -z-10 transition-all duration-300 ease-out',
            scrolled
              ? 'locus-hud-surface backdrop-blur-2xl shadow-sm'
              : 'bg-[color-mix(in_srgb,var(--bg-surface)_88%,transparent)] backdrop-blur-xl',
          )}
        />

        {/* Single-Row 3-Zone Top Bar (48px / h-12 on both mobile & desktop) */}
        <div
          data-testid="top-hud-grid"
          className="flex h-12 w-full items-center justify-between gap-1.5 px-2 sm:gap-2 sm:px-3 md:grid md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:gap-2 lg:gap-3 lg:px-4"
        >
          {/* Left Zone: Sidebar Toggle + Single LOCUS Brand + Universe Segmented Switcher */}
          <div className="flex min-w-0 items-center gap-1.5 justify-self-start sm:gap-2">
            {onToggleSidebar ? (
              <button
                type="button"
                data-testid="tophud-sidebar-toggle"
                onClick={onToggleSidebar}
                aria-expanded={sidebarOpen}
                aria-label={sidebarOpen ? 'Collapse sidebar (Ctrl+B)' : 'Expand sidebar (Ctrl+B)'}
                title={sidebarOpen ? 'Collapse sidebar (Ctrl+B)' : 'Expand sidebar (Ctrl+B)'}
                className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-all duration-150 hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] active:scale-[0.92] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/20 md:inline-flex dark:hover:bg-white/[0.06]"
              >
                <Menu className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}

            <Link
              to={inBatchify ? '/batches' : '/'}
              aria-label="LOCUS Home"
              className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-1 py-0.5 focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]"
            >
              <LocusBrandMark size={22} />
              <span className="hidden font-display text-sm font-semibold tracking-tight text-[var(--text-primary)] lg:inline">
                LOCUS
              </span>
            </Link>

            <span
              aria-hidden="true"
              className="hidden h-3.5 w-px shrink-0 bg-[var(--border-subtle)] lg:block"
            />

            {/* Universe Segmented Switcher (StudyVibe | Batchify) */}
            <div
              role="tablist"
              aria-label="Universe switcher"
              data-testid="universe-switcher-btn"
              data-current-universe={activeUniverse}
              className={cn(
                'inline-flex h-8 shrink-0 items-center rounded-full border p-0.5 transition-all duration-200',
                !inBatchify
                  ? 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80'
                  : 'border-[var(--accent-border)] bg-[var(--accent-soft)]/90 shadow-[0_0_0_1px_color-mix(in_srgb,var(--accent-primary)_35%,transparent)]',
              )}
            >
              <button
                type="button"
                role="tab"
                aria-selected={!inBatchify}
                data-testid="universe-tab-studyvibe"
                onMouseEnter={() => {
                  void import('@/pages/Dashboard').catch(() => {});
                }}
                onFocus={() => {
                  void import('@/pages/Dashboard').catch(() => {});
                }}
                onClick={() => handleSelectUniverse('studyvibe')}
                className={cn(
                  'relative inline-flex h-7 items-center rounded-full px-2 text-[10.5px] whitespace-nowrap transition-all duration-200 focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] lg:px-3 lg:text-[11.5px]',
                  !inBatchify
                    ? 'font-semibold text-[var(--accent-primary)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--accent-primary)_25%,transparent)]'
                    : 'font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-pill-active)]',
                )}
              >
                {!inBatchify ? (
                  <motion.span
                    layoutId="tophud-universe-pill"
                    transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] shadow-sm"
                  />
                ) : null}
                <span className="relative z-10">StudyVibe</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={inBatchify}
                data-testid="universe-tab-batchify"
                onMouseEnter={() => {
                  void import('@/pages/Batches').catch(() => {});
                }}
                onFocus={() => {
                  void import('@/pages/Batches').catch(() => {});
                }}
                onClick={() => handleSelectUniverse('batchify')}
                className={cn(
                  'relative inline-flex h-7 items-center rounded-full px-2 text-[10.5px] whitespace-nowrap transition-all duration-200 focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] lg:px-3 lg:text-[11.5px]',
                  inBatchify
                    ? 'font-semibold text-[var(--accent-primary)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--accent-primary)_25%,transparent)]'
                    : 'font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-pill-active)]',
                )}
              >
                {inBatchify ? (
                  <motion.span
                    layoutId="tophud-universe-pill"
                    transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] shadow-sm"
                  />
                ) : null}
                <span className="relative z-10">Batchify</span>
              </button>
            </div>
          </div>

          {/* Center Zone: Unified Focus Timer + Music Pill (Single-Row on Mobile & Desktop) */}
          <div className="flex min-w-0 items-center justify-center md:justify-self-center">
            <TopHudDynamicIslands />
          </div>

          {/* Right Zone: Lumi -> Search (sm+) -> Date · Time (lg+) -> Sync (sm+) -> Control Center -> Streak -> Avatar */}
          <div className="flex shrink-0 items-center gap-1 justify-self-end sm:gap-2">

            <LumiPet />
            {/* 1. Minimalist macOS Spotlight Icon Button */}
            <button
              type="button"
              data-testid="top-hud-search-btn"
              onClick={onOpenCommandPalette}
              aria-label="Search (⌘K)"
              title="Search (⌘K)"
              className="hidden h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 text-[var(--text-secondary)] transition-all duration-150 hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] active:scale-[0.92] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/20 sm:inline-flex"
            >
              <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>

            {/* 2. Standalone Date & Time Pill */}
            <div className="hidden lg:flex">
              <TopHudLiveClock popoverAlign="right" />
            </div>

            {/* 3. Control Center & Sync Status Pill */}
            <div className="hidden sm:flex">
              <TopHudSyncPill />
            </div>
            <TopHudControlCenter />

            {/* 4. Standalone Streak Pill */}
            <div className="hidden lg:flex">
              <TopHudStreakRing />
            </div>

            {/* 5. Far-Right Profile Avatar (clean circle, zero partial wedge) */}
            <TopHudUserMenu />
          </div>
        </div>
      </motion.header>
    </>
  );
}
