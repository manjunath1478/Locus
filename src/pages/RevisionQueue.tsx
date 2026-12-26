import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  FileText,
  PlayCircle,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ImportExportActions,
  SmartModuleEmptyState,
} from '@/components/ui/ImportExportActions';
import {
  AppleDisclosure,
  AppleDropdown,
  AppleSegmentedControl,
} from '@/components/ui/apple';
import { AIToolsTriggerButton } from '@/components/ai-drawer';
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';
import { pushSmartToast } from '@/components/ui/SmartToast';
import type { SmartImportCommitPayload } from '@/components/ui/SmartAiImportModal';
import { useStudySidePanelBridge } from '@/features/study-mode/StudySidePanelContext';
import {
  filterRevisionItems,
  parseRevisionDeepLink,
  PRIORITY_META,
  type RevisionRating,
} from '@/lib/commandUtils';
import { cn } from '@/lib/utils';
import { useBatchStore } from '@/stores/useBatchStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { useRetentionStore } from '@/stores/retentionStore';
import { useLumiPresenceStore } from '@/stores/useLumiPresenceStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { playThemeSfx } from '@/theme/sfx';
import type { PriorityLevel, RevisionQueueItem, RevisionSourceType } from '@/types/database';
import { exportJsonBackup } from '@/utils/smartImportParser';

const SOURCE_TABS: ReadonlyArray<{
  id: 'all' | RevisionSourceType;
  label: string;
}> = [
  { id: 'all', label: 'All Sources' },
  { id: 'video_note', label: 'Video Notes' },
  { id: 'pdf_highlight', label: 'PDF Highlights' },
  { id: 'manual', label: 'Manual' },
];

const STATUS_TABS: ReadonlyArray<{
  id: 'active' | 'resolved' | 'all';
  label: string;
}> = [
  { id: 'active', label: 'Active Queue' },
  { id: 'resolved', label: 'Resolved' },
  { id: 'all', label: 'Everything' },
];

function formatReviewDate(iso: string | null): string {
  if (!iso) return 'Due now';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Due now';
  if (dt.getTime() <= Date.now()) return 'Due now';
  return `Next ${dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })}`;
}

export default function RevisionQueuePage() {
  const navigate = useNavigate();
  const { isEmbeddedInStudyPanel, openBatchInPanel, openLibraryInPanel, openModule } =
    useStudySidePanelBridge();

  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const workspaceOrder = useWorkspaceStore((s) => s.workspaceOrder);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);

  const revisionQueue = useBatchStore((s) => s.revisionQueue);
  const addManualRevisionItem = useBatchStore((s) => s.addManualRevisionItem);
  const importRevisionItems = useBatchStore((s) => s.importRevisionItems);
  const reviewRevisionItem = useBatchStore((s) => s.reviewRevisionItem);
  const toggleResolveRevisionItem = useBatchStore((s) => s.toggleResolveRevisionItem);
  const updateRevisionPriority = useBatchStore((s) => s.updateRevisionPriority);
  const deleteRevisionItem = useBatchStore((s) => s.deleteRevisionItem);

  const materialsById = useLibraryStore((s) => s.materialsById);
  const materialOrder = useLibraryStore((s) => s.materialOrder);

  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const sfxOn = useThemeStore((s) => s.sfxOn);

  const [sourceFilter, setSourceFilter] = useState<'all' | RevisionSourceType>('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'resolved' | 'all'>('active');
  const [priorityFilter, setPriorityFilter] = useState<'all' | PriorityLevel>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const [composerOpen, setComposerOpen] = useState(false);
  const [showAdvancedComposer, setShowAdvancedComposer] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newExcerpt, setNewExcerpt] = useState('');
  const [newPriority, setNewPriority] = useState<PriorityLevel>('high');
  const [linkedPdfId, setLinkedPdfId] = useState('');
  const [linkedPdfPage, setLinkedPdfPage] = useState('1');
  const [formError, setFormError] = useState<string | null>(null);

  const pdfMaterials = useMemo(
    () =>
      materialOrder
        .map((id) => materialsById[id])
        .filter((m): m is NonNullable<typeof m> => Boolean(m && m.file_type === 'pdf')),
    [materialOrder, materialsById],
  );

  const visibleItems = useMemo(
    () =>
      filterRevisionItems(revisionQueue, {
        activeWorkspaceId,
        sourceFilter,
        statusFilter,
        priorityFilter,
        search: searchQuery,
      }),
    [revisionQueue, activeWorkspaceId, sourceFilter, statusFilter, priorityFilter, searchQuery],
  );

  const queueCounts = useMemo(() => {
    const scoped =
      activeWorkspaceId === 'all'
        ? revisionQueue
        : revisionQueue.filter((item) => item.workspace_ids.includes(activeWorkspaceId));
    const active = scoped.filter((i) => !i.is_resolved).length;
    const resolved = scoped.filter((i) => i.is_resolved).length;
    return { active, resolved, total: scoped.length };
  }, [revisionQueue, activeWorkspaceId]);

  const activeWorkspaceName =
    activeWorkspaceId === 'all'
      ? 'All Workspaces'
      : (workspaces[activeWorkspaceId]?.name ?? 'Active Workspace');

  const { requestDelete, dialogProps } = useDeleteConfirmation();

  const triggerQueueMilestone = () => {
    playThemeSfx(effectiveTheme, 'milestone', sfxOn);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('locus:milestone', {
          detail: {
            kind: 'revision',
            headline: 'Exam Revision Queue Cleared',
            subtitle: 'Every active exam checkpoint is mastered and locked in.',
          },
        }),
      );
    }
  };

  const handleJumpDeepLink = (item: RevisionQueueItem) => {
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
    const target = parseRevisionDeepLink(item.deep_link);
    if (target.kind === 'batch') {
      if (isEmbeddedInStudyPanel) {
        openBatchInPanel({
          batchId: target.batchId,
          videoId: target.videoId,
          timestampSec: target.timeSec,
        });
        return;
      }
      void navigate({
        to: '/batches/$batchId',
        params: { batchId: target.batchId },
        search: {
          v: target.videoId,
          t: target.timeSec,
        },
      });
      return;
    }
    if (target.kind === 'library') {
      if (isEmbeddedInStudyPanel) {
        openLibraryInPanel({
          materialId: target.materialId,
          page: target.page,
        });
        return;
      }
      void navigate({
        to: '/library',
        search: {
          materialId: target.materialId,
          page: target.page,
        },
      });
      return;
    }
    if (isEmbeddedInStudyPanel) {
      if (target.to.startsWith('/batches')) openModule('batchify');
      else if (target.to.startsWith('/library')) openLibraryInPanel({});
      else if (target.to.startsWith('/tools')) openModule('tools');
      else if (target.to.startsWith('/tasks') || target.to.startsWith('/sticky-walls'))
        openModule('tasks');
      else if (target.to.startsWith('/ai-studio')) openModule('ai-studio');
      else if (target.to.startsWith('/music')) openModule('music');
      else if (target.to.startsWith('/analytics')) openModule('analytics');
      return;
    }
    void navigate({ to: target.to });
  };

  const computeMemoryShieldPct = (item: RevisionQueueItem): number => {
    if (item.is_resolved) return 100;
    const base = Math.min(85, item.mastery_level * 17);
    if (!item.next_review_at) return Math.max(20, base);
    const msLeft = Date.parse(item.next_review_at) - Date.now();
    if (msLeft <= 0) return Math.min(42, Math.max(18, base - 25));
    return Math.min(96, Math.max(45, base + 20));
  };

  const handleReview = async (itemId: string, rating: RevisionRating) => {
    const targetItem = revisionQueue.find((r) => r.id === itemId);
    const wasFading = targetItem ? computeMemoryShieldPct(targetItem) < 45 : false;
    const { resolvedAllActive, intervalLabel } = await reviewRevisionItem(itemId, rating);
    if (wasFading && rating !== 'again') {
      useRetentionStore.setState((s) => ({ xpTotal: s.xpTotal + 20 }));
      useLumiPresenceStore.getState().emitLumiEvent('shield_recharge', 1800);
      setFeedbackBanner(`Shield Recharged · 100% (+20 XP) · ${intervalLabel}`);
    } else {
      setFeedbackBanner(intervalLabel);
    }
    if (resolvedAllActive) {
      triggerQueueMilestone();
    } else {
      playThemeSfx(effectiveTheme, rating === 'mastered' ? 'complete' : 'tap', sfxOn);
    }
  };

  const handleToggleResolve = async (itemId: string) => {
    const { isResolved, resolvedAllActive } = await toggleResolveRevisionItem(itemId);
    if (resolvedAllActive) {
      triggerQueueMilestone();
    } else {
      playThemeSfx(effectiveTheme, isResolved ? 'complete' : 'tap', sfxOn);
    }
  };

  const handleCreateManual = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) {
      setFormError('Enter a concept title to add to the Exam Revision Queue.');
      return;
    }
    setFormError(null);
    const wsId =
      activeWorkspaceId !== 'all' ? activeWorkspaceId : (workspaceOrder[0] ?? 'ws-exam');
    const parsedPage = Math.max(1, Math.floor(Number(linkedPdfPage) || 1));
    const deepLink = linkedPdfId
      ? `/library?materialId=${encodeURIComponent(linkedPdfId)}&page=${parsedPage}`
      : '/library';

    await addManualRevisionItem({
      title: trimmed,
      excerpt: newExcerpt.trim() || undefined,
      deepLink,
      sourceType: linkedPdfId ? 'pdf_highlight' : 'manual',
      workspaceIds: [wsId],
      priority: newPriority,
    });

    setNewTitle('');
    setNewExcerpt('');
    setLinkedPdfId('');
    setLinkedPdfPage('1');
    setComposerOpen(false);
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
  };

  const handleCommitImport = async ({
    data: parsed,
    selectedIndices,
    targetWorkspaceId,
    mode,
  }: SmartImportCommitPayload) => {
    if (parsed.moduleId !== 'revision') return;
    const picked = selectedIndices
      .map((i) => parsed.items[i])
      .filter((it): it is NonNullable<typeof it> => Boolean(it));
    if (picked.length === 0) return;
    await importRevisionItems(targetWorkspaceId, picked, mode);
  };

  const handleExport = () => {
    const scoped =
      activeWorkspaceId === 'all'
        ? revisionQueue
        : revisionQueue.filter((item) => item.workspace_ids.includes(activeWorkspaceId));
    return exportJsonBackup('revision', activeWorkspaceName, {
      checkpoints: scoped.map((item) => ({
        title: item.title,
        excerpt: item.excerpt ?? '',
        priority: item.priority,
        sourceType: item.source_type,
        deepLink: item.deep_link,
      })),
    });
  };

  return (
    <div
      className={cn(
        'mx-auto w-full',
        isEmbeddedInStudyPanel ? 'px-3.5 pt-4 pb-8' : 'workspace-page',
      )}
    >
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
            <span>Exam Revision Queue</span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-[var(--text-primary)]">
              {activeWorkspaceName}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{queueCounts.active} active</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{queueCounts.resolved} mastered</span>
          </div>
          <h1 className="font-display mt-1.5 text-3xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-4xl">
            Revision Queue
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <AIToolsTriggerButton
            toolId="feynman-concept-check"
            testId="revision-ai-tools-btn"
          />
          <ImportExportActions
            moduleId="revision"
            open={importOpen}
            onOpenChange={setImportOpen}
            onCommitImport={handleCommitImport}
            onExport={handleExport}
          />
          <button
            type="button"
            aria-expanded={composerOpen}
            onClick={() => setComposerOpen((prev) => !prev)}
            className="locus-accent-btn inline-flex h-10 sm:h-9 items-center gap-2 rounded-locus-sm px-4 text-xs font-semibold whitespace-nowrap transition active:scale-[0.98]"
          >
            {composerOpen ? (
              <>
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Close Form</span>
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add Checkpoint</span>
              </>
            )}
          </button>
        </div>
      </header>

      {feedbackBanner ? (
        <div
          role="status"
          className="mt-4 flex items-center justify-between gap-3 rounded-locus-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-2.5 text-xs text-[var(--text-primary)]"
        >
          <span>Spaced repetition updated: {feedbackBanner}</span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            aria-label="Dismiss schedule update"
            className="grid size-9 shrink-0 place-items-center rounded-locus-sm text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Manual Checkpoint Composer */}
      {composerOpen ? (
        <section
          aria-label="Add revision checkpoint"
          className="mt-5 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 p-5 sm:p-6"
        >
          <form
            onSubmit={(e) => void handleCreateManual(e)}
            noValidate
            className={cn(
              'grid grid-cols-1 gap-4',
              !isEmbeddedInStudyPanel && 'md:grid-cols-12',
            )}
          >
            <div className="md:col-span-5">
              <label
                htmlFor="rev-title-input"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Concept / Formula Title
              </label>
              <input
                id="rev-title-input"
                type="text"
                value={newTitle}
                onChange={(e) => {
                  setNewTitle(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="e.g., Gram-Schmidt Orthonormalization"
                className="mt-1.5 min-h-[42px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
              {formError ? (
                <p
                  role="alert"
                  className="mt-1.5 text-xs font-medium text-rose-600 [[data-mode=extra-dark]_&]:text-rose-400"
                >
                  {formError}
                </p>
              ) : null}
            </div>

            <div className="md:col-span-3">
              <span className="block text-xs font-medium text-[var(--text-secondary)]">
                Priority
              </span>
              <div className="mt-1.5">
                <AppleDropdown<PriorityLevel>
                  size="md"
                  fullWidth
                  ariaLabel="Revision checkpoint priority"
                  value={newPriority}
                  onChange={setNewPriority}
                  options={[
                    { value: 'critical', label: 'Critical' },
                    { value: 'high', label: 'High' },
                    { value: 'medium', label: 'Medium' },
                    { value: 'low', label: 'Low' },
                  ]}
                />
              </div>
            </div>

            <div className="md:col-span-4">
              <label
                htmlFor="rev-excerpt-input"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Key Excerpt / Recall Prompt
              </label>
              <input
                id="rev-excerpt-input"
                type="text"
                value={newExcerpt}
                onChange={(e) => setNewExcerpt(e.target.value)}
                placeholder="What must you recall under exam pressure?"
                className="mt-1.5 min-h-[42px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <div className="md:col-span-12">
              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <AppleDisclosure
                    variant="row"
                    title="Advanced options"
                    subtitle="Link Library PDF & page deep-link"
                    open={showAdvancedComposer}
                    onOpenChange={setShowAdvancedComposer}
                  >
                    <div
                      className={cn(
                        'grid grid-cols-1 gap-4 pt-2',
                        !isEmbeddedInStudyPanel && 'md:grid-cols-12',
                      )}
                    >
                      <div className="md:col-span-9">
                        <span className="block text-xs font-medium text-[var(--text-secondary)]">
                          Link PDF Deep-Link (Optional)
                        </span>
                        <div className="mt-1.5">
                          <AppleDropdown<string>
                            size="md"
                            fullWidth
                            ariaLabel="Linked Library PDF"
                            value={linkedPdfId}
                            onChange={setLinkedPdfId}
                            options={[
                              { value: '', label: 'General Library link' },
                              ...pdfMaterials.map((pdf) => ({
                                value: pdf.id,
                                label: pdf.title,
                              })),
                            ]}
                          />
                        </div>
                      </div>

                      <div className="md:col-span-3">
                        <label
                          htmlFor="rev-page-input"
                          className="block text-xs font-medium text-[var(--text-secondary)]"
                        >
                          Page
                        </label>
                        <input
                          id="rev-page-input"
                          type="number"
                          min={1}
                          value={linkedPdfPage}
                          onChange={(e) => setLinkedPdfPage(e.target.value)}
                          disabled={!linkedPdfId}
                          className="mt-1.5 min-h-[42px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 text-center font-mono text-xs tabular-nums text-[var(--text-primary)] disabled:opacity-50"
                        />
                      </div>
                    </div>
                  </AppleDisclosure>
                </div>

                <button
                  type="submit"
                  className="locus-accent-btn inline-flex min-h-[44px] md:min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-locus-sm px-5 text-xs font-semibold whitespace-nowrap transition active:scale-[0.98]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Queue Checkpoint</span>
                </button>
              </div>
            </div>
          </form>
        </section>
      ) : null}

      {/* Flat Hairline Filter Toolbar with AppleSegmentedControl + Collapsible Source/Priority Filter Disclosure */}
      <div
        className={cn(
          'mt-6 flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-4',
          !isEmbeddedInStudyPanel && 'lg:flex-row lg:items-center lg:justify-between',
        )}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <AppleSegmentedControl<'active' | 'resolved' | 'all'>
            layoutId="revision-status-tabs"
            size="sm"
            ariaLabel="Filter revision queue by status"
            value={statusFilter}
            onChange={(id) => setStatusFilter(id)}
            items={STATUS_TABS}
          />

          <AppleDisclosure
            variant="pill"
            title="Filters"
            badge={
              sourceFilter !== 'all' || priorityFilter !== 'all'
                ? 'Active'
                : undefined
            }
          >
            <div className="flex flex-wrap items-center gap-2">
              <AppleSegmentedControl<'all' | RevisionSourceType>
                layoutId="revision-source-tabs"
                size="sm"
                ariaLabel="Filter revision queue by source"
                value={sourceFilter}
                onChange={(id) => setSourceFilter(id)}
                items={SOURCE_TABS}
              />
              <AppleDropdown<'all' | PriorityLevel>
                size="sm"
                ariaLabel="Filter by priority"
                value={priorityFilter}
                onChange={setPriorityFilter}
                options={[
                  { value: 'all', label: 'All Priorities' },
                  { value: 'critical', label: 'Critical' },
                  { value: 'high', label: 'High' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'low', label: 'Low' },
                ]}
              />
            </div>
          </AppleDisclosure>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 sm:w-52 sm:flex-none">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <label htmlFor="rev-search-input" className="sr-only">
              Search revision items
            </label>
            <input
              id="rev-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search checkpoints..."
              className="h-10 sm:h-9 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] pr-7 pl-9 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear revision search"
                className="absolute top-1/2 right-2 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-locus-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                ×
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Continuous Spatial Review Stream */}
      <div data-testid="revision-queue-list" className="mt-6">
        {queueCounts.total === 0 ? (
          <div className="py-6">
            <SmartModuleEmptyState
              title={`No revision checkpoints in ${activeWorkspaceName} yet`}
              description="Add a spaced-recall checkpoint manually or import a high-yield exam revision queue with AI."
              manualLabel="Create Manually"
              onCreateManual={() => setComposerOpen(true)}
              onOpenAiImport={() => setImportOpen(true)}
            />
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="py-6">
            <SmartModuleEmptyState
              title="No matching checkpoints in this view"
              description="Flag a lecture timestamp, highlight a PDF page, or quickly add or import checkpoints below."
              manualLabel="Create Manually"
              onCreateManual={() => setComposerOpen(true)}
              onOpenAiImport={() => setImportOpen(true)}
            />
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)] border-b border-[var(--border-subtle)]">
            <AnimatePresence initial={false}>
            {visibleItems.map((item) => {
              const deepLinkTarget = parseRevisionDeepLink(item.deep_link);
              const meta = PRIORITY_META[item.priority];
              const SourceIcon =
                item.source_type === 'video_note'
                  ? PlayCircle
                  : item.source_type === 'pdf_highlight'
                    ? BookOpen
                    : FileText;
              const sourceLabel =
                item.source_type === 'video_note'
                  ? 'Video Note'
                  : item.source_type === 'pdf_highlight'
                    ? 'PDF Highlight'
                    : 'Manual Checkpoint';

              return (
                <motion.article
                  key={item.id}
                  layout="position"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16 }}
                  data-testid={`revision-card-${item.id}`}
                  className={cn(
                    'flex flex-col gap-3 py-5 transition hover:bg-[var(--bg-surface)]/35 sm:px-2 lg:flex-row lg:items-center lg:justify-between lg:gap-6',
                    item.is_resolved && 'opacity-70',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    {/* Quiet Metadata Line */}
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
                        <SourceIcon
                          className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                          aria-hidden="true"
                        />
                        {sourceLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => {
                          void updateRevisionPriority(item.id, meta.next);
                          playThemeSfx(effectiveTheme, 'tap', sfxOn);
                        }}
                        aria-label={`Change priority for '${item.title}', currently ${meta.label}`}
                        className="inline-flex items-center gap-1.5 font-medium underline-offset-2 hover:underline"
                        style={{ color: meta.color }}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: meta.color }}
                          aria-hidden="true"
                        />
                        {meta.label}
                      </button>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatReviewDate(item.next_review_at)}
                      </span>
                    </div>

                    {/* Title & Excerpt */}
                    <h2
                      className={cn(
                        'font-display mt-1.5 text-lg leading-snug font-semibold',
                        item.is_resolved
                          ? 'text-[var(--text-muted)] line-through'
                          : 'text-[var(--text-primary)]',
                      )}
                    >
                      {item.title}
                    </h2>

                    {item.excerpt ? (
                      <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)]">
                        {item.excerpt}
                      </p>
                    ) : null}

                    {/* Compact Memory-Shield Retention Strength (0..100%) & Mastery Progress */}
                    {(() => {
                      const shieldPct = computeMemoryShieldPct(item);
                      const shieldLabel =
                        shieldPct >= 80 ? 'Solid' : shieldPct >= 45 ? 'Steady' : 'Fading';
                      return (
                        <div className="mt-2.5 flex max-w-md items-center gap-2.5">
                          <span
                            data-testid={`revision-shield-${item.id}`}
                            className={cn(
                              'rounded-full px-2 py-0.5 text-[10px] font-semibold',
                              shieldPct >= 80
                                ? 'bg-emerald-500/12 text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-300'
                                : shieldPct >= 45
                                  ? 'bg-amber-500/12 text-amber-700 [[data-mode=extra-dark]_&]:text-amber-300'
                                  : 'bg-rose-500/12 text-rose-700 [[data-mode=extra-dark]_&]:text-rose-300',
                            )}
                          >
                            {shieldLabel} · {shieldPct}%
                          </span>
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--border-subtle)]">
                            <div
                              className={cn(
                                'h-full rounded-full transition-all duration-300',
                                shieldPct >= 80
                                  ? 'bg-emerald-500'
                                  : shieldPct >= 45
                                    ? 'bg-amber-500'
                                    : 'bg-rose-500',
                              )}
                              style={{ width: `${shieldPct}%` }}
                            />
                          </div>
                          <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--text-secondary)]">
                            {item.mastery_level}/5
                          </span>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Inline Action Controls: Deep-Link Jump + Spaced Repetition Ratings + Delete */}
                  <div className="flex shrink-0 flex-wrap items-center gap-2 lg:flex-col lg:items-end">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(item.source_type !== 'manual' ||
                        deepLinkTarget.kind === 'batch' ||
                        (deepLinkTarget.kind === 'library' &&
                          materialsById[deepLinkTarget.materialId])) && (
                        <button
                          type="button"
                          onClick={() => handleJumpDeepLink(item)}
                          data-testid={`revision-jump-${item.id}`}
                          className="locus-accent-btn inline-flex h-9 items-center gap-1 rounded-locus-sm px-3 text-xs font-semibold whitespace-nowrap transition active:scale-[0.98]"
                        >
                          <span>{deepLinkTarget.ctaLabel}</span>
                          <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          requestDelete({
                            title: 'Delete checkpoint?',
                            description: `Remove "${item.title}" from your revision queue?`,
                            confirmLabel: 'Delete Checkpoint',
                            onConfirm: () => {
                              void deleteRevisionItem(item.id);
                              playThemeSfx(effectiveTheme, 'tap', sfxOn);
                              pushSmartToast(`Removed "${item.title}"`, 'info', {
                                actionLabel: 'Undo',
                                onAction: () => {
                                  void addManualRevisionItem({
                                    title: item.title,
                                    excerpt: item.excerpt ?? undefined,
                                    deepLink: item.deep_link,
                                    sourceType: item.source_type,
                                    workspaceIds: item.workspace_ids,
                                    priority: item.priority,
                                  });
                                },
                              });
                            },
                          })
                        }
                        aria-label={`Delete checkpoint '${item.title}'`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-locus-sm text-[var(--text-muted)] transition hover:bg-rose-500/15 hover:text-rose-600 [[data-mode=extra-dark]_&]:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {!item.is_resolved ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleReview(item.id, 'again')}
                            className="h-9 rounded-locus-sm border border-[var(--border-subtle)] bg-transparent px-3 text-xs font-medium text-[var(--text-secondary)] transition hover:border-rose-500/50 hover:text-rose-600 [[data-mode=extra-dark]_&]:hover:text-rose-300"
                          >
                            Again
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleReview(item.id, 'good')}
                            className="h-9 rounded-locus-sm border border-[var(--border-subtle)] bg-transparent px-3 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-border)]"
                          >
                            Good +1
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleReview(item.id, 'mastered')}
                            className="inline-flex h-9 items-center gap-1 rounded-locus-sm border border-emerald-500/35 bg-emerald-500/10 px-3 text-xs font-medium text-emerald-700 transition hover:bg-emerald-500/18 [[data-mode=extra-dark]_&]:text-emerald-300"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Mastered</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleToggleResolve(item.id)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-transparent px-3 text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Re-open</span>
                        </button>
                      )}
                    </div>
                  </div>
                </motion.article>
              );
            })}
            </AnimatePresence>
          </div>
        )}
      </div>
      <ConfirmDeleteDialog {...dialogProps} />
    </div>
  );
}
