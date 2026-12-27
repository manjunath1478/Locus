import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { prewarmMonaco } from '@/lib/code-studio/prewarm';
import { ChevronDown, Plus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { LocusIcon } from '@/components/ui/LocusIcon';
import { computeCourseCompletionStats } from '@/lib/batchifyEngine';
import { toLocalIsoDate } from '@/lib/habitUtils';
import { cn } from '@/lib/utils';
import { useBatchStore } from '@/stores/useBatchStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useUniverseStore } from '@/stores/useUniverseStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import type { LocusIconName } from '@/theme/iconRegistry';
import type { Batch } from '@/types/database';

export interface DesktopSidebarProps {
  collapsed: boolean;
  usesSlideOver: boolean;
  overlayOpen: boolean;
  onCloseOverlay: () => void;
}

interface HoveredTooltip {
  label: string;
  top: number;
}

function TinyCourseRing({ percent }: { percent: number }) {
  const r = 6.5;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <svg viewBox="0 0 18 18" className="h-[18px] w-[18px] shrink-0 -rotate-90" aria-hidden="true">
      <circle
        cx="9"
        cy="9"
        r={r}
        fill="none"
        stroke="var(--border-subtle)"
        strokeWidth="2.2"
      />
      <circle
        cx="9"
        cy="9"
        r={r}
        fill="none"
        stroke="var(--accent-primary)"
        strokeWidth="2.2"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - clamped / 100)}
        strokeLinecap="round"
      />
    </svg>
  );
}

interface TreeBranchItem {
  key: string;
  node: ReactNode;
}

interface TreeBranchProps {
  title: string;
  headerIcon: LocusIconName;
  expanded: boolean;
  onToggle: () => void;
  items: TreeBranchItem[];
}

function TreeBranch({
  title,
  headerIcon,
  expanded,
  onToggle,
  items,
}: TreeBranchProps) {
  return (
    <div className="mt-2.5" role="group" aria-label={title}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex h-8 w-full items-center justify-between gap-2 rounded-xl px-2.5 text-left text-[11.5px] font-semibold tracking-tight text-[var(--text-secondary)] transition-all duration-150 hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] hover:shadow-sm active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] dark:hover:bg-white/[0.06]"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <LocusIcon name={headerIcon} size={18} muted />
          <span className="truncate">{title}</span>
        </span>
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)] transition-transform duration-150',
            expanded && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>

      <AnimatePresence initial={false}>
        {expanded ? (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{
              type: 'spring',
              stiffness: 340,
              damping: 22,
            }}
            className="overflow-hidden"
          >
            {/* Single continuous 1px trunk aligned beneath the 18px header icon, curving only into the final row */}
            <div className="relative ml-[19px] pt-0.5 pb-1 pl-3.5">
              {items.map((item, idx) => {
                const isLast = idx === items.length - 1;
                return (
                  <div key={item.key} className="relative py-[1px]">
                    {isLast ? (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-0 -left-3.5 h-1/2 w-3 rounded-bl-lg border-b border-l border-black/15 dark:border-white/15"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-0 bottom-0 -left-3.5 border-l border-black/15 dark:border-white/15"
                      />
                    )}
                    {item.node}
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

interface SidebarLinkItem {
  to: string;
  label: string;
  locusIcon: LocusIconName;
  badge?: ReactNode;
}

const STUDY_BRANCH_LINKS: ReadonlyArray<Omit<SidebarLinkItem, 'badge'>> = [
  { to: '/library', label: 'Library', locusIcon: 'library' },
  { to: '/revision', label: 'Revision', locusIcon: 'revision' },
  { to: '/tasks', label: 'Tasks', locusIcon: 'tasks' },
  { to: '/ai-studio', label: 'AI Studio', locusIcon: 'ai' },
  { to: '/music', label: 'Music', locusIcon: 'music' },
  { to: '/analytics', label: 'Analytics', locusIcon: 'analytics' },
];

const TOOLS_BRANCH_LINKS: ReadonlyArray<Omit<SidebarLinkItem, 'badge'>> = [
  { to: '/tools?tool=flashcards', label: 'Flashcards', locusIcon: 'flashcards' },
  { to: '/tools?tool=whiteboard', label: 'Whiteboard', locusIcon: 'whiteboard' },
  { to: '/tools?tool=formulas', label: 'Formula Sheets', locusIcon: 'formula-sheets' },
  { to: '/tools?tool=goals', label: 'Goals', locusIcon: 'goals' },
  { to: '/tools?tool=mindmaps', label: 'Mind Maps', locusIcon: 'mind-maps' },
  { to: '/tools?tool=quizzes', label: 'Quiz Builder', locusIcon: 'quiz-builder' },
];

export function DesktopSidebar({
  collapsed,
  usesSlideOver,
  overlayOpen,
  onCloseOverlay,
}: DesktopSidebarProps) {
  const navigate = useNavigate();
  const location = useRouterState({
    select: (state) => ({
      pathname: state.location.pathname,
      searchStr: state.location.searchStr,
    }),
  });
  const pathname = location.pathname;
  const searchStr = location.searchStr;
  const currentToolParam = useMemo(() => {
    try {
      return new URLSearchParams(searchStr).get('tool');
    } catch {
      return null;
    }
  }, [searchStr]);

  const activeUniverse = useUniverseStore((s) => s.activeUniverse);
  const motionMode = useThemeStore((s) => s.motionMode);

  // StudyVibe live state
  const tasksById = useCommandStore((s) => s.tasksById);
  const taskOrder = useCommandStore((s) => s.taskOrder);
  const pomoIsRunning = usePomodoroStore((s) => s.isRunning);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);

  // Batchify live state
  const batches = useBatchStore((s) => s.batches);
  const batchOrder = useBatchStore((s) => s.batchOrder);
  const videosByBatch = useBatchStore((s) => s.videosByBatch);
  const revisionQueue = useBatchStore((s) => s.revisionQueue);

  // Collapsible tree branch states
  const [studyOpen, setStudyOpen] = useState(true);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [activeCoursesOpen, setActiveCoursesOpen] = useState(true);
  const [courseToolsOpen, setCourseToolsOpen] = useState(true);
  const [showAllCourses, setShowAllCourses] = useState(false);

  // Tooltip state for 68px mini rail (prevents overflow clipping)
  const [tooltip, setTooltip] = useState<HoveredTooltip | null>(null);

  // Auto-close slide-over drawer on Tablet when route/query/universe changes
  useEffect(() => {
    if (usesSlideOver && overlayOpen) {
      onCloseOverlay();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, searchStr, activeUniverse]);

  // Close slide-over overlay on Esc
  useEffect(() => {
    if (!usesSlideOver || !overlayOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseOverlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [usesSlideOver, overlayOpen, onCloseOverlay]);

  // Clear mini-rail tooltip on navigation or mode change
  useEffect(() => {
    setTooltip(null);
  }, [pathname, searchStr, collapsed, usesSlideOver, overlayOpen, activeUniverse]);

  // Compute due-today tasks count (StudyVibe)
  const dueTodayTasksCount = useMemo(() => {
    const todayKey = toLocalIsoDate(new Date());
    let count = 0;
    for (const id of taskOrder) {
      const t = tasksById[id];
      if (!t || t.is_done) continue;
      if (activeWorkspaceId !== 'all' && t.workspace_id !== activeWorkspaceId) {
        continue;
      }
      if (t.due_at && toLocalIsoDate(new Date(t.due_at)) <= todayKey) {
        count += 1;
      }
    }
    return count;
  }, [taskOrder, tasksById, activeWorkspaceId]);

  // Compute due revision cards count
  const dueRevisionCount = useMemo(() => {
    const nowIso = new Date().toISOString();
    let count = 0;
    for (const item of revisionQueue) {
      if (item.is_resolved) continue;
      if (
        activeWorkspaceId !== 'all' &&
        activeUniverse === 'studyvibe' &&
        item.workspace_ids.length > 0 &&
        !item.workspace_ids.includes(activeWorkspaceId)
      ) {
        continue;
      }
      if (!item.next_review_at || item.next_review_at <= nowIso) {
        count += 1;
      }
    }
    return count;
  }, [revisionQueue, activeWorkspaceId, activeUniverse]);

  const orderedBatches = useMemo(
    () =>
      batchOrder
        .map((id) => batches[id])
        .filter((b): b is Batch => Boolean(b)),
    [batchOrder, batches],
  );

  const visibleBatches = showAllCourses
    ? orderedBatches
    : orderedBatches.slice(0, 6);

  const isRouteActive = (to: string): boolean => {
    if (to.startsWith('/tools?tool=')) {
      const targetTool = to.split('=')[1];
      return pathname === '/tools' && currentToolParam === targetTool;
    }
    if (to === '/code-studio') {
      return (
        pathname === '/code-studio' ||
        (pathname.startsWith('/batches/') && pathname.endsWith('/studio'))
      );
    }
    if (to === '/batches') {
      return pathname === '/batches';
    }
    if (to === '/study') {
      return pathname === '/study' || pathname === '/study-mode';
    }
    if (to === '/standby') {
      return pathname === '/standby' || pathname === '/desk-display';
    }
    return pathname === to;
  };

  const handleOpenNewCourse = () => {
    if (usesSlideOver && overlayOpen) onCloseOverlay();

    const triggerModalButton = () => {
      const btn =
        document.querySelector<HTMLButtonElement>('[data-testid="course-studio"]') ??
        document.querySelector<HTMLButtonElement>('[data-testid="open-import-youtube-btn"]');
      if (btn) {
        btn.click();
        return true;
      }
      return false;
    };

    if (pathname === '/batches') {
      if (triggerModalButton()) return;
    }

    void navigate({ to: '/batches' });
    let attempts = 0;
    const poll = () => {
      attempts += 1;
      if (triggerModalButton() || attempts >= 16) return;
      window.setTimeout(poll, 60);
    };
    window.setTimeout(poll, 60);
  };

  const showTooltip = (label: string, target: HTMLElement) => {
    const rect = target.getBoundingClientRect();
    setTooltip({ label, top: rect.top + rect.height / 2 });
  };

  const hideTooltip = () => setTooltip(null);

  const renderExpandedContent = (inOverlay: boolean) => {
    const closeIfOverlay = () => {
      if (inOverlay || (usesSlideOver && overlayOpen)) {
        onCloseOverlay();
      }
    };

    const navLinkClass = (active: boolean) =>
      cn(
        'group flex min-h-[34px] w-full items-center justify-between gap-2 rounded-xl border border-transparent px-2.5 py-1.5 text-[13px] outline-none transition-[background-color,color,transform] duration-150 focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/40',
        active
          ? 'bg-[var(--accent-soft)] font-medium text-[var(--accent-primary)] border-[var(--accent-border)]/50 shadow-[0_2px_10px_color-mix(in_srgb,var(--accent-primary)_14%,transparent)]'
          : 'font-normal text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] active:scale-[0.98]',
      );

    const buildLinkRow = (params: SidebarLinkItem) => {
      const active = isRouteActive(params.to);
      const [basePath, queryPart] = params.to.split('?');
      const toolSearch =
        queryPart && queryPart.startsWith('tool=')
          ? { tool: queryPart.slice(5) }
          : undefined;

      const node = (
        <Link
          key={params.to}
          to={basePath as '/'}
          search={toolSearch as never}
          aria-current={active ? 'page' : undefined}
          data-destination={params.to}
          onClick={(e) => {
            e.currentTarget.blur();
            closeIfOverlay();
          }}
          onMouseEnter={() => {
            if (params.to === '/code-studio') prewarmMonaco();
            if (params.to === '/library') void import('@/pages/Library').catch(() => {});
          }}
          onFocus={() => {
            if (params.to === '/code-studio') prewarmMonaco();
            if (params.to === '/library') void import('@/pages/Library').catch(() => {});
          }}
          className={navLinkClass(active)}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <LocusIcon
              name={params.locusIcon}
              size={18}
              muted={!active}
              className={cn(active && 'text-[var(--accent-primary)]')}
            />
            <span className="truncate">{params.label}</span>
          </span>
          {params.badge}
        </Link>
      );

      return { key: params.to, node };
    };

    const studyBranchItems: TreeBranchItem[] = STUDY_BRANCH_LINKS.map((item) =>
      buildLinkRow({
        ...item,
        badge:
          item.to === '/revision' && dueRevisionCount > 0 ? (
            <span
              data-testid="sidebar-revision-badge"
              className="shrink-0 rounded-full bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums text-[var(--accent-primary)]"
            >
              {dueRevisionCount}
            </span>
          ) : item.to === '/tasks' && dueTodayTasksCount > 0 ? (
            <span
              data-testid="sidebar-tasks-badge"
              className="shrink-0 rounded-full bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums text-[var(--text-secondary)]"
            >
              {dueTodayTasksCount}
            </span>
          ) : null,
      }),
    );

    const toolsBranchItems: TreeBranchItem[] = TOOLS_BRANCH_LINKS.map((item) =>
      buildLinkRow(item),
    );

    const batchCoursesItems: TreeBranchItem[] =
      visibleBatches.length > 0
        ? [
            ...visibleBatches.map((batch) => {
              const vids = videosByBatch[batch.id] ?? [];
              const stats = computeCourseCompletionStats(vids);
              const pct =
                stats.activeCount > 0
                  ? Math.round((stats.completedCount / stats.activeCount) * 100)
                  : 0;
              const isActive =
                pathname === `/batches/${batch.id}` ||
                pathname === `/batches/${batch.id}/roadmap`;
              const hasUnread = pct < 100;

              return {
                key: batch.id,
                node: (
                  <Link
                    to="/batches/$batchId"
                    params={{ batchId: batch.id }}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      closeIfOverlay();
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={navLinkClass(isActive)}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <TinyCourseRing percent={pct} />
                      <span className="truncate">{batch.title}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <span className="font-mono text-[10px] tabular-nums text-[var(--text-secondary)]">
                        {pct}%
                      </span>
                      {hasUnread ? (
                        <span
                          aria-hidden="true"
                          className={cn(
                            'h-1.5 w-1.5 rounded-full',
                            isActive
                              ? 'bg-[var(--accent-primary)]'
                              : 'bg-[var(--accent-primary)]/60',
                          )}
                        />
                      ) : null}
                    </span>
                  </Link>
                ),
              };
            }),
            ...(orderedBatches.length > 6
              ? [
                  {
                    key: 'toggle-more-courses',
                    node: (
                      <button
                        type="button"
                        onClick={() => setShowAllCourses((v) => !v)}
                        className="flex min-h-[30px] w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1 text-left text-[12px] font-medium text-[var(--text-secondary)] transition-all duration-150 hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] active:scale-[0.96]"
                      >
                        <span>
                          {showAllCourses
                            ? 'Show less'
                            : `Show ${orderedBatches.length - 6} more`}
                        </span>
                        <motion.span
                          animate={{ rotate: showAllCourses ? 180 : 0 }}
                          transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                          className="inline-block h-3.5 w-3.5 shrink-0"
                        >
                          <ChevronDown
                            className="transition-transform duration-200"
                            aria-hidden="true"
                          />
                        </motion.span>
                      </button>
                    ),
                  },
                ]
              : []),
          ]
        : [
            {
              key: 'no-courses',
              node: (
                <div className="px-2.5 py-1.5 text-[12px] text-[var(--text-secondary)]">
                  No courses yet
                </div>
              ),
            },
          ];

    const batchToolsItems: TreeBranchItem[] = [
      buildLinkRow({
        to: '/revision',
        label: 'Revision Queue',
        locusIcon: 'revision',
        badge:
          dueRevisionCount > 0 ? (
            <span className="shrink-0 rounded-full bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums text-[var(--accent-primary)]">
              {dueRevisionCount}
            </span>
          ) : null,
      }),
      buildLinkRow({
        to: '/library',
        label: 'Library',
        locusIcon: 'library',
      }),
      buildLinkRow({
        to: '/tools?tool=formulas',
        label: 'Formula Sheets',
        locusIcon: 'formula-sheets',
      }),
      buildLinkRow({
        to: '/tools?tool=flashcards',
        label: 'Flashcards',
        locusIcon: 'flashcards',
      }),
      buildLinkRow({
        to: '/tools?tool=whiteboard',
        label: 'Whiteboard',
        locusIcon: 'whiteboard',
      }),
    ];

    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="relative flex min-h-0 flex-1 flex-col">
          <nav
            aria-label={
              activeUniverse === 'batchify'
                ? 'Batchify navigation'
                : 'StudyVibe navigation'
            }
            className="locus-sidebar-scroll flex-1 overflow-x-hidden overflow-y-auto px-2.5 pt-2.5 pb-4"
          >
            <AnimatePresence mode="wait" initial={false}>
              {activeUniverse === 'studyvibe' ? (
                <motion.div
                  key="studyvibe-tree"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                >
                  {/* 1. Top Root Pills (no tree line) */}
                  <div className="space-y-0.5">
                    {buildLinkRow({
                      to: '/',
                      label: 'Home',
                      locusIcon: 'dashboard',
                    }).node}
                    {buildLinkRow({
                      to: '/planner',
                      label: 'Planner',
                      locusIcon: 'planner',
                    }).node}
                    {buildLinkRow({
                      to: '/habits',
                      label: 'Habits',
                      locusIcon: 'habits',
                    }).node}
                    {buildLinkRow({
                      to: '/focus',
                      label: 'Focus',
                      locusIcon: 'focus',
                      badge: pomoIsRunning ? (
                        <span
                          data-testid="sidebar-focus-live-dot"
                          aria-label="Focus timer running"
                          className={cn(
                            'h-2 w-2 shrink-0 rounded-full bg-[var(--accent-primary)]',
                            motionMode !== 'minimal' && 'animate-pulse',
                          )}
                        />
                      ) : null,
                    }).node}
                    {buildLinkRow({
                      to: '/sticky-walls',
                      label: 'Sticky Walls',
                      locusIcon: 'sticky-walls',
                    }).node}
                  </div>

                  {/* 2. Collapsible Tree Section 1 — Study (expanded by default) */}
                  <TreeBranch
                    title="Study"
                    headerIcon="library"
                    expanded={studyOpen}
                    onToggle={() => setStudyOpen((v) => !v)}
                    items={studyBranchItems}
                  />

                  {/* 3. Collapsible Tree Section 2 — Tools (collapsed by default) */}
                  <TreeBranch
                    title="Tools"
                    headerIcon="tools"
                    expanded={toolsOpen}
                    onToggle={() => setToolsOpen((v) => !v)}
                    items={toolsBranchItems}
                  />
                </motion.div>
              ) : (
                <motion.div
                  key="batchify-tree"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                >
                  {/* 1. Batchify Top Root Pills */}
                  <div className="space-y-0.5">
                    {buildLinkRow({
                      to: '/batches',
                      label: 'All Batches',
                      locusIcon: 'batches',
                    }).node}
                    <button
                      type="button"
                      data-testid="sidebar-new-course-btn"
                      onClick={handleOpenNewCourse}
                      className="flex min-h-[34px] w-full items-center gap-2.5 rounded-xl bg-transparent px-2.5 py-1.5 text-left text-[13px] font-normal text-[var(--text-secondary)] transition-colors hover:bg-black/[0.04] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] dark:hover:bg-white/[0.06]"
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-[18px] w-[18px] shrink-0 items-center justify-center"
                      >
                        <Plus className="h-4 w-4" />
                      </span>
                      <span className="truncate">New Course</span>
                    </button>
                    {buildLinkRow({
                      to: '/code-studio',
                      label: 'Code Studio',
                      locusIcon: 'code-studio',
                    }).node}
                    {buildLinkRow({
                      to: '/ai-studio',
                      label: 'AI Studio',
                      locusIcon: 'ai',
                    }).node}
                  </div>

                  {/* 2. Tree Branch — Active Courses */}
                  <TreeBranch
                    title="Active Courses"
                    headerIcon="batches"
                    expanded={activeCoursesOpen}
                    onToggle={() => setActiveCoursesOpen((v) => !v)}
                    items={batchCoursesItems}
                  />

                  {/* 3. Tree Branch — Course Tools */}
                  <TreeBranch
                    title="Course Tools"
                    headerIcon="tools"
                    expanded={courseToolsOpen}
                    onToggle={() => setCourseToolsOpen((v) => !v)}
                    items={batchToolsItems}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </nav>

          {/* Soft 16px Bottom Fade Mask above Pinned Footer */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-4 bg-gradient-to-t from-[var(--bg-surface)] to-transparent"
          />
        </div>

        {/* Pinned Sidebar Footer */}
        <div className="shrink-0 space-y-0.5 border-t border-[var(--border-subtle)] px-2.5 py-2">
          {buildLinkRow({
            to: '/standby',
            label: 'StandBy',
            locusIcon: 'standby',
          }).node}
          {buildLinkRow({
            to: '/settings',
            label: 'Settings',
            locusIcon: 'settings',
          }).node}
        </div>
      </div>
    );
  };

  const renderMiniRail = () => {
    const railItemClass = (active: boolean) =>
      cn(
        'relative flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-150 focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]',
        active
          ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] shadow-sm'
          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] active:scale-[0.94] dark:hover:bg-white/[0.06]',
      );

    const railLink = (params: SidebarLinkItem & { dot?: boolean }) => {
      const active = isRouteActive(params.to);
      const [basePath, queryPart] = params.to.split('?');
      const toolSearch =
        queryPart && queryPart.startsWith('tool=')
          ? { tool: queryPart.slice(5) }
          : undefined;
      return (
        <Link
          key={params.to}
          to={basePath as '/'}
          search={toolSearch as never}
          aria-label={params.label}
          aria-current={active ? 'page' : undefined}
          data-destination={params.to}
          onClick={() => {
            if (usesSlideOver && overlayOpen) onCloseOverlay();
          }}
          onMouseEnter={(e) => {
            showTooltip(params.label, e.currentTarget);
            if (params.to === '/code-studio') prewarmMonaco();
            if (params.to === '/library') void import('@/pages/Library').catch(() => {});
          }}
          onMouseLeave={hideTooltip}
          onFocus={(e) => {
            showTooltip(params.label, e.currentTarget);
            if (params.to === '/code-studio') prewarmMonaco();
            if (params.to === '/library') void import('@/pages/Library').catch(() => {});
          }}
          onBlur={hideTooltip}
          className={railItemClass(active)}
        >
          <LocusIcon
            name={params.locusIcon}
            size={18}
            muted={!active}
            className={cn(active && 'text-[var(--accent-primary)]')}
          />
          {params.dot ? (
            <span
              aria-hidden="true"
              className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[var(--accent-primary)]"
            />
          ) : null}
        </Link>
      );
    };

    const primaryLinks: Array<SidebarLinkItem & { dot?: boolean }> =
      activeUniverse === 'studyvibe'
        ? [
            { to: '/', label: 'Home', locusIcon: 'dashboard' },
            { to: '/planner', label: 'Planner', locusIcon: 'planner' },
            { to: '/habits', label: 'Habits', locusIcon: 'habits' },
            {
              to: '/focus',
              label: pomoIsRunning ? 'Focus (Live)' : 'Focus',
              locusIcon: 'focus',
              dot: pomoIsRunning,
            },
            {
              to: '/sticky-walls',
              label: 'Sticky Walls',
              locusIcon: 'sticky-walls',
            },
          ]
        : [
            { to: '/batches', label: 'All Batches', locusIcon: 'batches' },
            {
              to: '/code-studio',
              label: 'Code Studio',
              locusIcon: 'code-studio',
            },
            { to: '/ai-studio', label: 'AI Studio', locusIcon: 'ai' },
          ];

    const secondaryLinks: Array<SidebarLinkItem & { dot?: boolean }> =
      activeUniverse === 'studyvibe'
        ? [
            { to: '/library', label: 'Library', locusIcon: 'library' },
            {
              to: '/revision',
              label:
                dueRevisionCount > 0
                  ? `Revision (${dueRevisionCount})`
                  : 'Revision',
              locusIcon: 'revision',
              dot: dueRevisionCount > 0,
            },
            {
              to: '/tasks',
              label:
                dueTodayTasksCount > 0
                  ? `Tasks (${dueTodayTasksCount})`
                  : 'Tasks',
              locusIcon: 'tasks',
              dot: dueTodayTasksCount > 0,
            },
            { to: '/ai-studio', label: 'AI Studio', locusIcon: 'ai' },
            { to: '/music', label: 'Music', locusIcon: 'music' },
            { to: '/analytics', label: 'Analytics', locusIcon: 'analytics' },
          ]
        : [
            {
              to: '/revision',
              label:
                dueRevisionCount > 0
                  ? `Revision Queue (${dueRevisionCount})`
                  : 'Revision Queue',
              locusIcon: 'revision',
              dot: dueRevisionCount > 0,
            },
            { to: '/library', label: 'Library', locusIcon: 'library' },
            {
              to: '/tools?tool=formulas',
              label: 'Formula Sheets',
              locusIcon: 'formula-sheets',
            },
            {
              to: '/tools?tool=flashcards',
              label: 'Flashcards',
              locusIcon: 'flashcards',
            },
            {
              to: '/tools?tool=whiteboard',
              label: 'Whiteboard',
              locusIcon: 'whiteboard',
            },
          ];

    return (
      <div className="flex h-full min-h-0 flex-col items-center">
        <div className="relative flex min-h-0 flex-1 flex-col items-center">
          <nav
            aria-label="Collapsed navigation rail"
            className="locus-sidebar-scroll flex flex-1 flex-col items-center gap-1 overflow-x-hidden overflow-y-auto px-2 pt-2.5 pb-4"
          >
            {primaryLinks.map(railLink)}
            {activeUniverse === 'batchify' ? (
              <button
                type="button"
                aria-label="New Course"
                onClick={handleOpenNewCourse}
                onMouseEnter={(e) => showTooltip('New Course', e.currentTarget)}
                onMouseLeave={hideTooltip}
                onFocus={(e) => showTooltip('New Course', e.currentTarget)}
                onBlur={hideTooltip}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-black/[0.04] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] dark:hover:bg-white/[0.06]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}

            <span
              aria-hidden="true"
              className="my-1.5 h-px w-7 shrink-0 bg-[var(--border-subtle)]"
            />

            {secondaryLinks.map(railLink)}
          </nav>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-4 bg-gradient-to-t from-[var(--bg-surface)] to-transparent"
          />
        </div>

        <div className="flex shrink-0 flex-col items-center gap-1 border-t border-[var(--border-subtle)] px-2 py-2">
          {railLink({
            to: '/standby',
            label: 'StandBy',
            locusIcon: 'standby',
          })}
          {railLink({
            to: '/settings',
            label: 'Settings',
            locusIcon: 'settings',
          })}
        </div>
      </div>
    );
  };

  const isMiniInFlow = usesSlideOver || collapsed;

  return (
    <>
      {/* In-flow Desktop & Tablet Sidebar (>= 768px) */}
      <aside
        data-testid="workspace-sidebar"
        data-collapsed={isMiniInFlow ? 'true' : 'false'}
        data-universe={activeUniverse}
        aria-label="Workspace navigation sidebar"
        className={cn(
          'hidden md:flex shrink-0 flex-col h-[calc(100dvh-48px)] sticky top-12 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 backdrop-blur-xl transition-[width] duration-200 ease-out',
          isMiniInFlow ? 'w-[68px]' : 'w-[244px]',
        )}
      >
        {isMiniInFlow ? renderMiniRail() : renderExpandedContent(false)}
      </aside>

      {/* Slide-Over Sidebar Overlay (Tablet only) */}
      <AnimatePresence>
        {usesSlideOver && overlayOpen ? (
          <>
            <motion.div
              key="sidebar-overlay-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={onCloseOverlay}
              aria-hidden="true"
              className="fixed inset-x-0 top-12 bottom-0 z-40 hidden bg-black/30 md:block"
            />
            <motion.aside
              key="sidebar-overlay-drawer"
              data-testid="workspace-sidebar-overlay"
              aria-label="Expanded navigation overlay"
              initial={{ x: -244, opacity: 0.8 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -244, opacity: 0.8 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="locus-overlay-safe fixed top-12 bottom-0 left-0 z-50 hidden w-[244px] flex-col border-r border-[var(--border-subtle)] shadow-2xl md:flex"
            >
              {renderExpandedContent(true)}
            </motion.aside>
          </>
        ) : null}
      </AnimatePresence>

      {/* Floating Mini-Rail Tooltip (Fixed outside overflow-y-auto so never clipped) */}
      {isMiniInFlow && tooltip ? (
        <motion.div
          role="tooltip"
          style={{ top: tooltip.top }}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: 'spring', stiffness: 420, damping: 20 }}
          className="locus-overlay-safe pointer-events-none fixed left-[72px] z-[60] -translate-y-1/2 rounded-lg bg-[var(--bg-surface)]/92 backdrop-blur-xl border border-[var(--border-subtle)] px-2.5 py-1 text-xs font-medium whitespace-nowrap text-[var(--text-primary)] shadow-xl md:block"
        >
          {tooltip.label}
          <span
            aria-hidden="true"
            className="absolute left-[-5px] top-1/2 -translate-y-1/2 w-3 h-3 rotate-45 bg-[var(--bg-surface)]/92 border border-[var(--border-subtle)] border-t-0 border-l-0"
          />
        </motion.div>
      ) : null}
    </>
  );
}
