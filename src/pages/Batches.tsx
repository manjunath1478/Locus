import {CoursePace} from '@/components/batches/CoursePace';
import {CourseArtwork} from '@/components/batches/CourseArtwork';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Flame,
  Info,
  Code2,
  ListChecks,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Upload,
  X,
  Youtube,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { BatchCard } from '@/components/batches/BatchCard';
import { getBatchMetrics } from '@/components/batches/batchHubMetrics';
import { SmartCurriculumModal } from '@/components/batches/SmartCurriculumModal';
import { UltraProMaxCourseImportModal } from '@/components/batches/UltraProMaxCourseImportModal';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { FlowButton } from '@/components/ui/FlowButton';
import { AppleDisclosure, AppleDropdown } from '@/components/ui/apple';
import {
  HeaderOverflowMenu,
  type HeaderOverflowItem,
} from '@/components/ui/HeaderOverflowMenu';
import { pushSmartToast } from '@/components/ui/SmartToast';
import { useStudySidePanelBridge } from '@/features/study-mode/StudySidePanelContext';
import { exportBatchesJson } from '@/lib/batchExport';
import {
  computeCourseCompletionStats,
  rankCoursesForCatalog,
  type BatchRankingInput,
} from '@/lib/batchifyEngine';
import { cn } from '@/lib/utils';
import { formatTimestamp } from '@/lib/youtube';
import { BUILTIN_DSA_SHEETS } from '@/data/dsaSheetsCatalog';
import { useBatchStore } from '@/stores/useBatchStore';
import { useDsaSheetStore } from '@/stores/useDsaSheetStore';
import { useCountdownStore } from '@/stores/useCountdownStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { EASE_SCREENPLAY } from '@/theme/motion';
import { playThemeSfx } from '@/theme/sfx';
import type { Batch } from '@/types/database';

type BatchStatusFilter = 'all' | 'in-progress' | 'completed';

export default function BatchesPage() {
  const navigate = useNavigate();
  const { isEmbeddedInStudyPanel, openBatchInPanel } = useStudySidePanelBridge();

  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const workspaceOrder = useWorkspaceStore((s) => s.workspaceOrder);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);

  const batches = useBatchStore((s) => s.batches);
  const batchOrder = useBatchStore((s) => s.batchOrder);
  const videosByBatch = useBatchStore((s) => s.videosByBatch);
  const revisionQueue = useBatchStore((s) => s.revisionQueue);
  const upNextBatchIds = useBatchStore((s) => s.upNextBatchIds);
  const autoAdvanceUpNext = useBatchStore((s) => s.autoAdvanceUpNext);
  const isBatchesLoading = useBatchStore((s) => s.isLoading);
  const isBatchesLoaded = useBatchStore((s) => s.isLoaded);
  const syncState = useBatchStore((s) => s.syncState);
  const syncError = useBatchStore((s) => s.syncError);
  const migrationPending = useBatchStore((s) => s.migrationPending);
  const pendingSyncCount = useBatchStore((s) => s.pendingSyncCount);

  const importYouTubeBatch = useBatchStore((s) => s.importYouTubeBatch);
  const uploadLocalLecture = useBatchStore((s) => s.uploadLocalLecture);
  const pinBatchToWorkspace = useBatchStore((s) => s.pinBatchToWorkspace);
  const setAutoAdvanceUpNext = useBatchStore((s) => s.setAutoAdvanceUpNext);
  const retryPendingSync = useBatchStore((s) => s.retryPendingSync);
  const dismissSyncError = useBatchStore((s) => s.dismissSyncError);

  const countdowns = useCountdownStore((s) => s.items);
  const dsaProgressByProblemId = useDsaSheetStore((s) => s.progressByProblemId);
  const dsaA2zSheet = BUILTIN_DSA_SHEETS[0];
  const dsaSolvedCount = useMemo(
    () => dsaA2zSheet.problemIds.filter((id) => dsaProgressByProblemId[id]?.solved).length,
    [dsaA2zSheet.problemIds, dsaProgressByProblemId],
  );

  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const sfxOn = useThemeStore((s) => s.sfxOn);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<BatchStatusFilter>('all');
  const [showOtherWorkspaces, setShowOtherWorkspaces] = useState(false);
  const [aiImportOpen, setAiImportOpen] = useState(false);
  const [curriculumBatchId, setCurriculumBatchId] = useState<string | null>(null);

  useEffect(() => {
    const openFromLumi = (e: Event) => {
      const detail = (e as CustomEvent<{ topic?: string }>).detail;
      if (detail?.topic) {
        try {
          sessionStorage.setItem('locus_pending_course_topic', detail.topic);
        } catch {
          // ignore storage quota errors
        }
      }
      setCurriculumBatchId('new');
    };
    window.addEventListener('locus-open-course-studio', openFromLumi);
    try {
      if (sessionStorage.getItem('locus_pending_course_topic')) {
        setCurriculumBatchId('new');
      }
    } catch {
      // ignore
    }
    return () => window.removeEventListener('locus-open-course-studio', openFromLumi);
  }, []);

  // Import YouTube modal state
  const [importOpen, setImportOpen] = useState(false);
  const [importAdvancedOpen, setImportAdvancedOpen] = useState(false);
  const [ytUrl, setYtUrl] = useState('');
  const [importWorkspaces, setImportWorkspaces] = useState<string[]>([]);
  const [importLoading, setImportLoading] = useState(false);
  const [importProgressCount, setImportProgressCount] = useState<number>(0);
  const [importError, setImportError] = useState<string | null>(null);

  // Upload MP4 modal state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadAdvancedOpen, setUploadAdvancedOpen] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadTargetBatchId, setUploadTargetBatchId] = useState<string>('new');
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeWorkspace =
    activeWorkspaceId === 'all' ? null : (workspaces[activeWorkspaceId] ?? null);

  const orderedBatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return batchOrder
      .map((id) => batches[id])
      .filter((b): b is Batch => Boolean(b))
      .filter((b) => {
        if (!q) return true;
        return (
          b.title.toLowerCase().includes(q) ||
          (b.channel_title ?? '').toLowerCase().includes(q) ||
          (b.objective ?? '').toLowerCase().includes(q)
        );
      });
  }, [batchOrder, batches, searchQuery]);

  const { activeBatches, otherBatches } = useMemo(() => {
    if (activeWorkspaceId === 'all') {
      return { activeBatches: orderedBatches, otherBatches: [] as Batch[] };
    }
    const matching: Batch[] = [];
    const others: Batch[] = [];
    for (const batch of orderedBatches) {
      if (batch.workspace_ids.includes(activeWorkspaceId)) {
        matching.push(batch);
      } else {
        others.push(batch);
      }
    }
    return { activeBatches: matching, otherBatches: others };
  }, [orderedBatches, activeWorkspaceId]);

  // Nearest exam days per workspace from Countdown store
  const examDaysByWorkspace = useMemo(() => {
    const map: Record<string, number> = {};
    const nowMs = Date.now();
    for (const cd of countdowns) {
      if (!cd.workspace_id) continue;
      const days = Math.max(0, Math.ceil((Date.parse(cd.target_date) - nowMs) / 86_400_000));
      const existing = map[cd.workspace_id];
      if (existing === undefined || days < existing) {
        map[cd.workspace_id] = days;
      }
    }
    return map;
  }, [countdowns]);

  // Weighted smart course ranking (0.30 Cont + 0.25 Rev + 0.20 Exam + 0.15 Weak + 0.10 Pin)
  const rankedCatalog = useMemo(() => {
    const nowIso = new Date().toISOString();
    const rankingInputs: BatchRankingInput[] = activeBatches.map((batch) => {
      const vids = videosByBatch[batch.id] ?? [];
      const stats = computeCourseCompletionStats(vids);
      const inProgressCount = vids.filter(
        (v) => !v.skipped && !v.is_completed && v.last_watched_sec > 0,
      ).length;
      const watchedFraction =
        stats.totalDurationSec > 0
          ? Math.max(0, Math.min(1, 1 - stats.remainingDurationSec / stats.totalDurationSec))
          : stats.activeCount > 0
            ? stats.completedCount / stats.activeCount
            : 0;

      const batchPrefix = `/batches/${batch.id}`;
      const dueRevisionCount = revisionQueue.filter(
        (r) =>
          !r.is_resolved &&
          r.deep_link.startsWith(batchPrefix) &&
          (!r.next_review_at || r.next_review_at <= nowIso),
      ).length;

      const weakFlagCount =
        vids.filter((v) => v.tag === 'exam-high-yield').length +
        revisionQueue.filter((r) => !r.is_resolved && r.deep_link.startsWith(batchPrefix))
          .length;

      let minExamDays: number | null = null;
      for (const wsId of batch.workspace_ids) {
        const d = examDaysByWorkspace[wsId];
        if (d !== undefined && (minExamDays === null || d < minExamDays)) {
          minExamDays = d;
        }
      }

      return {
        id: batch.id,
        title: batch.title,
        updatedAt: batch.updated_at,
        lastAccessedAt: batch.last_accessed_at,
        inProgressCount,
        watchedFraction,
        activeCount: stats.activeCount,
        completedCount: stats.completedCount,
        dueRevisionCount,
        examDaysRemaining: minExamDays,
        targetDateIso: batch.target_date ?? null,
        weakFlagCount,
        isPinnedToWorkspace:
          activeWorkspaceId !== 'all' && batch.workspace_ids.includes(activeWorkspaceId),
        isInUpNextQueue: upNextBatchIds.includes(batch.id),
      };
    });

    return rankCoursesForCatalog(rankingInputs, upNextBatchIds);
  }, [
    activeBatches,
    videosByBatch,
    revisionQueue,
    examDaysByWorkspace,
    activeWorkspaceId,
    upNextBatchIds,
  ]);

  const heroBatch = useMemo(() => {
    if (!rankedCatalog.heroBatchId) return null;
    const b = batches[rankedCatalog.heroBatchId];
    if (!b) return null;
    const vids = videosByBatch[b.id] ?? [];
    const metrics = getBatchMetrics(b, vids);
    if (metrics.total > 0 && metrics.completed >= metrics.total) return null;
    const activeModuleTitle =
      b.modules && metrics.resumeVideo
        ? (b.modules.find((m) => m.videoIds.includes(metrics.resumeVideo!.id))?.title ?? null)
        : null;
    return {
      batch: b,
      videos: vids,
      video: metrics.resumeVideo,
      activeModuleTitle,
      completed: metrics.completed,
      total: metrics.total,
      remainingSec: metrics.remainingSec,
      remainingLabel: metrics.remainingLabel,
      progressPct: metrics.progressPct,
    };
  }, [rankedCatalog.heroBatchId, batches, videosByBatch]);

  const showHero = Boolean(heroBatch && !searchQuery.trim() && statusFilter !== 'completed');

  const filteredCatalogIds = useMemo(() => {
    if (statusFilter === 'completed') return rankedCatalog.completedIds;
    if (statusFilter === 'in-progress') {
      return rankedCatalog.catalogIds.filter((id) => {
        if (showHero && id === rankedCatalog.heroBatchId) return false;
        const b = batches[id];
        if (!b) return false;
        const m = getBatchMetrics(b, videosByBatch[id] ?? []);
        return m.total === 0 || m.completed < m.total;
      });
    }
    return showHero ? rankedCatalog.catalogIds : activeBatches.map((b) => b.id);
  }, [statusFilter, rankedCatalog, showHero, batches, videosByBatch, activeBatches]);

  const upNextRowIds = useMemo(() => {
    if (!showHero) return [] as string[];
    return rankedCatalog.upNextQueueIds.filter((id) => id !== rankedCatalog.heroBatchId);
  }, [showHero, rankedCatalog.upNextQueueIds, rankedCatalog.heroBatchId]);

  const examSprintRowIds = useMemo(() => {
    if (!showHero) return [] as string[];
    const upNextSet = new Set(upNextRowIds);
    return rankedCatalog.examSprintIds.filter(
      (id) => id !== rankedCatalog.heroBatchId && !upNextSet.has(id),
    );
  }, [showHero, rankedCatalog.examSprintIds, rankedCatalog.heroBatchId, upNextRowIds]);

  const remainingActiveIds = useMemo(() => {
    if (!showHero) return filteredCatalogIds;
    const shown = new Set([...upNextRowIds, ...examSprintRowIds]);
    return filteredCatalogIds.filter((id) => !shown.has(id));
  }, [showHero, filteredCatalogIds, upNextRowIds, examSprintRowIds]);

  const openImportModal = () => {
    setImportError(null);
    setImportAdvancedOpen(false);
    setYtUrl('');
    setImportWorkspaces(
      activeWorkspaceId !== 'all' ? [activeWorkspaceId] : workspaceOrder.slice(0, 1),
    );
    setImportOpen(true);
  };

  const openUploadModal = () => {
    setUploadError(null);
    setUploadAdvancedOpen(false);
    setUploadFile(null);
    setUploadTitle('');
    setUploadTargetBatchId('new');
    setUploadOpen(true);
  };

  const handlePlayDirect = (batch: Batch) => {
    const { resumeVideo } = getBatchMetrics(batch, videosByBatch[batch.id] ?? []);
    handleOpenBatch(batch, resumeVideo?.id ?? '__play__');
  };

  const handleOpenBatch = (batch: Batch, videoId?: string) => {
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
    if (isEmbeddedInStudyPanel) {
      openBatchInPanel({
        batchId: batch.id,
        videoId: videoId === '__play__' ? undefined : videoId,
      });
      return;
    }
    if (!videoId) {
      void navigate({ to: '/batches/$batchId/overview', params: { batchId: batch.id } });
      return;
    }
    void navigate({
      to: '/batches/$batchId',
      params: { batchId: batch.id },
      search: videoId === '__play__' ? {} : { v: videoId },
    });
  };

  const handlePinToCurrent = async (batchId: string) => {
    if (activeWorkspaceId === 'all') return;
    await pinBatchToWorkspace(batchId, activeWorkspaceId);
    playThemeSfx(effectiveTheme, 'complete', sfxOn);
  };

  const toggleImportWorkspace = (wsId: string) => {
    setImportWorkspaces((prev) =>
      prev.includes(wsId) ? prev.filter((id) => id !== wsId) : [...prev, wsId],
    );
  };

  const playlistAbort = useRef<AbortController | null>(null);
  useEffect(() => () => playlistAbort.current?.abort(), []);

  const handleImportSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!ytUrl.trim()) {
      setImportError('Paste a public YouTube playlist or video URL.');
      return;
    }

    setImportLoading(true);
    setImportProgressCount(0);
    setImportError(null);
    const targetWs =
      importWorkspaces.length > 0
        ? importWorkspaces
        : activeWorkspaceId !== 'all'
          ? [activeWorkspaceId]
          : workspaceOrder.slice(0, 1);

    playlistAbort.current?.abort();
    const controller = new AbortController();
    playlistAbort.current = controller;
    const res = await importYouTubeBatch(ytUrl.trim(), targetWs, ({ fetchedCount }) => {
      if (!controller.signal.aborted) setImportProgressCount(fetchedCount);
    }, controller.signal);
    if (controller.signal.aborted) return;
    setImportLoading(false);

    if (res.error || !res.batch) {
      setImportError(res.error ?? 'Failed to import YouTube playlist.');
      return;
    }

    if (res.isPartial || res.warning) {
      pushSmartToast(
        res.warning ??
          `Imported ${res.importedCount ?? 0} lectures so far. Use "Load More Lectures" inside the course to resume.`,
        'info',
      );
    }

    playThemeSfx(effectiveTheme, 'complete', sfxOn);
    setImportOpen(false);
    if (isEmbeddedInStudyPanel) {
      openBatchInPanel({ batchId: res.batch.id });
      return;
    }
    void navigate({
      to: '/batches/$batchId',
      params: { batchId: res.batch.id },
      search: {},
    });
  };

  const handleUploadSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!uploadFile) {
      setUploadError('Select an .mp4 or .webm lecture video file first.');
      return;
    }

    setUploadLoading(true);
    setUploadError(null);

    const targetWs =
      activeWorkspaceId !== 'all' ? [activeWorkspaceId] : workspaceOrder.slice(0, 1);

    const res = await uploadLocalLecture(
      uploadFile,
      uploadTitle,
      targetWs,
      uploadTargetBatchId === 'new' ? null : uploadTargetBatchId,
    );
    setUploadLoading(false);

    if (res.error || !res.batch || !res.video) {
      setUploadError(res.error ?? 'Lecture upload failed.');
      return;
    }

    if (res.warning) {
      pushSmartToast(res.warning, 'info');
    }

    playThemeSfx(effectiveTheme, 'complete', sfxOn);
    setUploadOpen(false);
    if (isEmbeddedInStudyPanel) {
      openBatchInPanel({ batchId: res.batch.id, videoId: res.video.id });
      return;
    }
    void navigate({
      to: '/batches/$batchId',
      params: { batchId: res.batch.id },
      search: { v: res.video.id },
    });
  };

  const exportEntries = useMemo(
    () =>
      activeBatches.map((batch) => ({
        batch,
        videos: videosByBatch[batch.id] ?? [],
      })),
    [activeBatches, videosByBatch],
  );

  const overflowItems: HeaderOverflowItem[] = [
    {
      id: 'import-youtube',
      label: 'Import YouTube Playlist',
      icon: <Youtube className="h-3.5 w-3.5" aria-hidden="true" />,
      testId: 'open-import-youtube-btn',
      onSelect: openImportModal,
    },
    {
      id: 'upload-lecture',
      label: 'Upload Video Lecture',
      icon: <Upload className="h-3.5 w-3.5" aria-hidden="true" />,
      testId: 'open-upload-lecture-btn',
      onSelect: openUploadModal,
    },
    {
      id: 'ai-import-batches',
      label: 'AI Syllabus Import',
      icon: <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />,
      testId: 'open-ai-import-batches-btn',
      onSelect: () => setAiImportOpen(true),
    },
    {
      id: 'toggle-auto-advance',
      label: autoAdvanceUpNext ? 'Auto-Advance Queue: ON' : 'Auto-Advance Queue: OFF',
      icon: <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />,
      active: autoAdvanceUpNext,
      onSelect: () => setAutoAdvanceUpNext(!autoAdvanceUpNext),
    },
    {
      id: 'export-batches-json',
      label: 'Export Courses (.json)',
      icon: <Download className="h-3.5 w-3.5" aria-hidden="true" />,
      dividerBefore: true,
      onSelect: () =>
        exportBatchesJson(activeWorkspace?.name ?? 'all-workspaces', exportEntries),
    },
  ];

  const curriculumTargetBatch = curriculumBatchId ? (batches[curriculumBatchId] ?? null) : null;

  return (
    <div
      className={cn(
        'mx-auto w-full',
        isEmbeddedInStudyPanel ? 'px-3.5 pt-4 pb-10' : 'workspace-page',
      )}
    >
      {/* Explicit Sync / Migration Attention Banner (B-02, B-04 — hidden when healthy) */}
      {syncState === 'error' || syncState === 'offline' || migrationPending ? (
        <div
          role="status"
          data-testid="batch-sync-status-banner"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-locus-md border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-[var(--text-primary)]"
        >
          <div className="flex min-w-0 items-center gap-2">
            <AlertTriangle
              className="h-4 w-4 shrink-0 text-amber-600 [[data-mode=extra-dark]_&]:text-amber-300"
              aria-hidden="true"
            />
            <span className="truncate">
              {migrationPending
                ? 'Extended course fields (modules, recall, skip states) are stored locally until migration 005 is applied in Supabase.'
                : syncError ||
                  `Cloud sync paused (${pendingSyncCount} pending ${pendingSyncCount === 1 ? 'change' : 'changes'}). Saved safely on this device.`}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {pendingSyncCount > 0 || syncState === 'error' || syncState === 'offline' ? (
              <button
                type="button"
                data-testid="batch-sync-retry-btn"
                onClick={() => void retryPendingSync()}
                className="inline-flex h-7 items-center gap-1 rounded-locus-sm border border-amber-500/40 bg-[var(--bg-surface)] px-2.5 text-[11px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>Retry Sync</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={dismissSyncError}
              aria-label="Dismiss sync notice"
              className="flex h-7 w-7 items-center justify-center rounded-locus-sm text-[var(--text-muted)] transition hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Minimalist Top Header Bar */}
      <header
        className={cn(
          'mb-6 flex flex-col justify-between gap-3 border-b border-[var(--border-subtle)] pb-4',
          !isEmbeddedInStudyPanel && 'gap-4 lg:flex-row lg:items-center',
        )}
      >
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            Courses
          </h1>

          <div
            role="tablist"
            aria-label="Filter courses by completion status"
            className="inline-flex h-10 sm:h-9 items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-0.5"
          >
            {[
              { id: 'all' as const, label: 'All' },
              { id: 'in-progress' as const, label: 'Active' },
              { id: 'completed' as const, label: 'Completed' },
            ].map((pill) => {
              const active = statusFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`batch-filter-${pill.id}`}
                  onClick={() => setStatusFilter(pill.id)}
                  className={cn(
                    'min-h-[30px] h-full rounded-locus-xs px-3 text-xs font-medium whitespace-nowrap transition-colors',
                    active
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Search + Overflow + Single Primary + New Course */}
        <div className="flex items-center gap-2">
          <div
            className={cn(
              'relative flex-1',
              !isEmbeddedInStudyPanel && 'sm:w-56 sm:flex-initial',
            )}
          >
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search courses..."
              aria-label="Filter study batches"
              className="h-10 sm:h-9 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] pr-7 pl-9 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear course search"
                className="absolute top-1/2 right-2 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-locus-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                ×
              </button>
            ) : null}
          </div>

          <HeaderOverflowMenu
            items={overflowItems}
            label="Course Hub options"
            testId="batches-overflow-btn"
          />

          <button
            type="button"
            onClick={() => setCurriculumBatchId('new')}
            data-testid="course-studio"
            className="locus-accent-btn inline-flex h-10 sm:h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-semibold whitespace-nowrap shadow-sm transition hover:brightness-105 active:scale-[0.97]"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Create Course</span>
          </button>
        </div>
      </header>

      {/* Dedicated Striver's A2Z DSA Sheet Entry Card */}
      <section
        aria-label="Striver's A2Z DSA Sheet"
        data-testid="batches-striver-sheet-card"
        className="mb-6"
      >
        <Link
          to="/batches/sheets"
          search={{}}
          className="apple-grouped-surface group flex flex-col justify-between gap-3 rounded-locus-lg border border-[var(--border-subtle)] px-4 py-3.5 transition hover:border-[var(--accent-primary)]/50 sm:flex-row sm:items-center sm:px-5"
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-locus-md bg-[var(--accent-soft)] text-[var(--accent-primary)]">
              <Code2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-sm font-semibold text-[var(--text-primary)] sm:text-base">
                  Striver&apos;s A2Z DSA Sheet
                </h2>
                <span className="inline-flex items-center rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-primary)]">
                  20 Modules · Blind 75 · LeetCode
                </span>
              </div>
              <p className="truncate text-xs text-[var(--text-secondary)]">
                Brute → Better → Optimal notes, LocusPlayer tutorials, Code Studio &amp; Revision Queue sync.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
            <span className="font-mono text-xs font-semibold tabular-nums text-[var(--text-muted)]">
              {dsaSolvedCount}/{dsaA2zSheet.problemIds.length} solved
            </span>
            <span className="inline-flex h-8 items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)] transition group-hover:border-[var(--accent-primary)] group-hover:text-[var(--accent-primary)]">
              Open Sheet →
            </span>
          </div>
        </Link>
      </section>

      {/* Cinematic Hero Spotlight (Continue Watching) */}
      {showHero && heroBatch ? (
        <section
          aria-label="Continue watching"
          data-testid="batchify-continue-hero"
          className="mb-8"
        >
          <div className="apple-grouped-surface group relative overflow-hidden rounded-locus-lg border border-[var(--border-subtle)]">
            <div className="flex flex-col lg:flex-row lg:items-stretch">
              <div className="relative aspect-video w-full shrink-0 overflow-hidden bg-black lg:w-[46%]">
                <CourseArtwork title={heroBatch.batch.title} url={heroBatch.batch.thumbnail_url} />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent lg:bg-gradient-to-r lg:from-transparent lg:via-black/25 lg:to-black/75" />
                <span className="pointer-events-none absolute top-3.5 left-3.5 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-3 py-1 font-mono text-[10.5px] font-semibold tracking-wider text-white uppercase backdrop-blur-md">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]" />
                  <span>Up Next{heroBatch.video?.duration_sec ? ' · '+Math.max(1,Math.ceil((heroBatch.video.duration_sec-heroBatch.video.last_watched_sec)/60))+' Min' : ''}</span>
                </span>
              </div>

              <div className="flex min-w-0 flex-1 flex-col justify-between gap-4 p-5 sm:p-6">
                <div className="min-w-0 space-y-2">
                  {heroBatch.activeModuleTitle ? (
                    <span className="inline-flex items-center rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)]">
                      {heroBatch.activeModuleTitle}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => handleOpenBatch(heroBatch.batch)}
                    className="block w-full text-left"
                  >
                    <h2 className="line-clamp-2 font-display text-xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-2xl">
                      {heroBatch.batch.title}
                    </h2>
                  </button>
                  <p className="line-clamp-1 text-xs text-[var(--text-secondary)] sm:text-sm">
                    {heroBatch.video
                      ? `${heroBatch.video.title}${heroBatch.video.last_watched_sec > 0 ? ` · ${formatTimestamp(heroBatch.video.last_watched_sec)}` : ''}`
                      : `${heroBatch.completed}/${heroBatch.total} lectures completed`}
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-pill-track)]">
                      <div
                        style={{
                          width: `${heroBatch.progressPct}%`,
                          backgroundColor: 'var(--accent-primary)',
                        }}
                        className="h-full rounded-full transition-all duration-300"
                      />
                    </div>
                    <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                      <span>
                        {heroBatch.completed}/{heroBatch.total} lessons · {heroBatch.progressPct}%
                      </span>
                      <span>{heroBatch.remainingLabel}</span>
                    </div>
                  </div>

                  <CoursePace batch={heroBatch.batch} videos={heroBatch.videos}/>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      data-testid="batchify-hero-continue-btn"
                      onClick={() =>
                        handleOpenBatch(heroBatch.batch, heroBatch.video?.id ?? '__play__')
                      }
                      className="locus-accent-btn inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs font-semibold whitespace-nowrap transition active:scale-[0.98]"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      <span>Resume</span>
                    </button>
                    <button
                      type="button"
                      data-testid="batchify-hero-details-btn"
                      onClick={() => handleOpenBatch(heroBatch.batch)}
                      className="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-5 text-xs font-semibold whitespace-nowrap text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
                    >
                      <Info className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                      <span>Course Details</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* Netflix Rows: Up Next, Exam Sprint, Active Courses & Completed */}
      <section aria-label="Active workspace cohorts" className="mt-2 space-y-8">
        {isBatchesLoading && !isBatchesLoaded && activeBatches.length === 0 ? (
          <div
            aria-label="Loading courses"
            className={cn(
              'grid grid-cols-1 gap-5',
              !isEmbeddedInStudyPanel && 'md:grid-cols-2 xl:grid-cols-3',
            )}
          >
            {[0, 1, 2].map((slot) => (
              <div
                key={slot}
                className="overflow-hidden rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              >
                <div className="locus-skeleton aspect-video w-full" />
              </div>
            ))}
          </div>
        ) : showHero && (upNextRowIds.length > 0 || examSprintRowIds.length > 0 || remainingActiveIds.length > 0) ? (
          <>
            {upNextRowIds.length > 0 ? (
              <div className="space-y-3">
                <h2 className="text-xs font-semibold tracking-tight text-[var(--text-secondary)]">
                  Up Next ({upNextRowIds.length})
                </h2>
                <div
                  className={cn(
                    'grid grid-cols-1 gap-5',
                    !isEmbeddedInStudyPanel && 'md:grid-cols-2 xl:grid-cols-3',
                  )}
                >
                  {upNextRowIds.map((id) => {
                    const batch = batches[id];
                    if (!batch) return null;
                    return (
                      <BatchCard
                        key={`upnext-${batch.id}`}
                        batch={batch}
                        videos={videosByBatch[batch.id] ?? []}
                        onOpen={handleOpenBatch}
                        onPlayDirect={handlePlayDirect}
                      />
                    );
                  })}
                </div>
              </div>
            ) : null}

            {examSprintRowIds.length > 0 ? (
              <div className="space-y-3">
                <div className="flex items-center gap-1.5">
                  <Flame className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                  <h2 className="text-xs font-semibold tracking-tight text-[var(--text-secondary)]">
                    Exam Sprint ({examSprintRowIds.length})
                  </h2>
                </div>
                <div
                  className={cn(
                    'grid grid-cols-1 gap-5',
                    !isEmbeddedInStudyPanel && 'md:grid-cols-2 xl:grid-cols-3',
                  )}
                >
                  {examSprintRowIds.map((id) => {
                    const batch = batches[id];
                    if (!batch) return null;
                    return (
                      <BatchCard
                        key={`sprint-${batch.id}`}
                        batch={batch}
                        videos={videosByBatch[batch.id] ?? []}
                        onOpen={handleOpenBatch}
                        onPlayDirect={handlePlayDirect}
                      />
                    );
                  })}
                </div>
              </div>
            ) : null}

            {remainingActiveIds.length > 0 ? (
              <div className="space-y-3">
                <h2 className="text-xs font-semibold tracking-tight text-[var(--text-secondary)]">
                  Active Courses ({remainingActiveIds.length})
                </h2>
                <div
                  className={cn(
                    'grid grid-cols-1 gap-5',
                    !isEmbeddedInStudyPanel && 'md:grid-cols-2 xl:grid-cols-3',
                  )}
                >
                  {remainingActiveIds.map((id) => {
                    const batch = batches[id];
                    if (!batch) return null;
                    return (
                      <BatchCard
                        key={batch.id}
                        batch={batch}
                        videos={videosByBatch[batch.id] ?? []}
                        onOpen={handleOpenBatch}
                        onPlayDirect={handlePlayDirect}
                        enableSharedLayout
                      />
                    );
                  })}
                </div>
              </div>
            ) : null}
          </>
        ) : filteredCatalogIds.length > 0 ? (
          <div
            className={cn(
              'grid grid-cols-1 gap-5',
              !isEmbeddedInStudyPanel && 'md:grid-cols-2 xl:grid-cols-3',
            )}
          >
            {filteredCatalogIds.map((id) => {
              const batch = batches[id];
              if (!batch) return null;
              return (
                <BatchCard
                  key={batch.id}
                  batch={batch}
                  videos={videosByBatch[batch.id] ?? []}
                  onOpen={handleOpenBatch}
                  onPlayDirect={handlePlayDirect}
                  enableSharedLayout
                />
              );
            })}
          </div>
        ) : showHero ? null : searchQuery.trim() ? (
          <div
            role="status"
            className="apple-grouped-surface mx-auto my-8 flex max-w-md flex-col items-center rounded-locus-md border border-[var(--border-subtle)] px-6 py-10 text-center"
          >
            <p className="text-sm font-medium text-[var(--text-primary)]">
              No courses match &ldquo;{searchQuery.trim()}&rdquo;
            </p>
            <button
              type="button"
              className="locus-accent-btn mt-4 inline-flex h-9 items-center rounded-locus-sm px-4 text-xs font-semibold"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
              }}
            >
              Reset all filters
            </button>
          </div>
        ) : statusFilter !== 'all' ? (
          <div className="apple-grouped-surface mx-auto my-8 flex max-w-md flex-col items-center rounded-locus-md border border-[var(--border-subtle)] px-6 py-10 text-center">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              No {statusFilter === 'completed' ? 'completed' : 'active'} courses yet
            </p>
            <button
              type="button"
              className="locus-accent-btn mt-4 inline-flex h-9 items-center rounded-locus-sm px-4 text-xs font-semibold"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
              }}
            >
              Clear filters · View All Courses
            </button>
          </div>
        ) : (
          <div className="apple-grouped-surface mx-auto my-8 flex max-w-lg flex-col items-center rounded-locus-md border border-[var(--border-subtle)] px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-locus-sm bg-[var(--bg-pill-track)] text-[var(--accent-primary)]">
              <Youtube className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="mt-4 font-display text-lg font-semibold text-[var(--text-primary)]">
              No courses in {activeWorkspace?.name ?? 'this workspace'} yet
            </h2>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[var(--text-muted)]">
              Paste any YouTube study playlist for an instant distraction-free player, or build a custom syllabus.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={openImportModal}
                className="locus-accent-btn inline-flex h-9 items-center gap-1.5 rounded-locus-sm px-4 text-xs font-semibold"
              >
                <Youtube className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Import YouTube Playlist</span>
              </button>
              <button
                type="button"
                onClick={() => setCurriculumBatchId('new')}
                className="inline-flex h-9 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-4 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Create Course</span>
              </button>
              <Link
                to="/focus"
                className="inline-flex h-9 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                <span>Open Focus Sanctuary</span>
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* Dedicated Completed Courses Shelf */}
      {!searchQuery.trim() &&
      statusFilter === 'all' &&
      rankedCatalog.completedIds.length > 0 ? (
        <section aria-label="Completed courses" className="mt-8">
          <div className="mb-3 flex items-center gap-2">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
            <h2 className="text-xs font-semibold text-[var(--text-secondary)]">
              Completed ({rankedCatalog.completedIds.length})
            </h2>
          </div>
          <div
            className={cn(
              'grid grid-cols-1 gap-5',
              !isEmbeddedInStudyPanel && 'sm:grid-cols-2 lg:grid-cols-3',
            )}
          >
            {rankedCatalog.completedIds.map((id) => {
              const batch = batches[id];
              if (!batch) return null;
              return (
                <BatchCard
                  key={`completed-${batch.id}`}
                  batch={batch}
                  videos={videosByBatch[batch.id] ?? []}
                  onOpen={handleOpenBatch}
                  onPlayDirect={handlePlayDirect}
                />
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Expandable "Show Other Workspaces' Batches" Curtain with 1-Tap Pin */}
      {activeWorkspaceId !== 'all' && otherBatches.length > 0 ? (
        <section
          aria-label="Other workspaces batches"
          className="mt-9 border-t border-[var(--border-subtle)] pt-6"
        >
          <button
            type="button"
            data-testid="toggle-other-workspace-batches"
            aria-expanded={showOtherWorkspaces}
            onClick={() => setShowOtherWorkspaces((prev) => !prev)}
            className="inline-flex min-h-[42px] items-center gap-2.5 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]"
          >
            <span>Show Other Workspaces&apos; Batches (+{otherBatches.length})</span>
            {showOtherWorkspaces ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <AnimatePresence initial={false}>
            {showOtherWorkspaces ? (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.28, ease: EASE_SCREENPLAY }}
                className="overflow-hidden"
              >
                <div
                  className={cn(
                    'mt-5 grid grid-cols-1 gap-4',
                    !isEmbeddedInStudyPanel && 'gap-5 resource-grid',
                  )}
                >
                  {otherBatches.map((batch) => (
                    <BatchCard
                      key={batch.id}
                      batch={batch}
                      videos={videosByBatch[batch.id] ?? []}
                      isOtherWorkspace
                      activeWorkspaceName={activeWorkspace?.name}
                      onOpen={handleOpenBatch}
                      onPinToCurrent={(id) => void handlePinToCurrent(id)}
                    />
                  ))}
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </section>
      ) : null}

      {/* Modal 1: Import YouTube Playlist / Single Video */}
      <BottomSheet
        open={importOpen}
        onClose={() => !importLoading && setImportOpen(false)}
        title="Import YouTube Course"
        description="Paste any public YouTube playlist or single lecture link."
      >
        <button
          className="study-chip mb-4"
          onClick={() => {
            setImportOpen(false);
            setCurriculumBatchId('new');
          }}
        >
          AI Course Studio · Mix videos, PDFs & topics
        </button>
        <form onSubmit={(e) => void handleImportSubmit(e)} className="space-y-5">
          <div>
            <label
              htmlFor="yt-import-url"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              YouTube Playlist or Video URL / ID
            </label>
            <input
              id="yt-import-url"
              type="text"
              value={ytUrl}
              onChange={(e) => {
                setYtUrl(e.target.value);
                setImportError(null);
              }}
              placeholder="https://www.youtube.com/playlist?list=PL... or watch?v=..."
              className="h-11 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div>
            <button
              type="button"
              onClick={() => setImportAdvancedOpen((prev) => !prev)}
              aria-expanded={importAdvancedOpen}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
            >
              <ChevronDown
                className={cn(
                  'h-3.5 w-3.5 transition-transform duration-150',
                  importAdvancedOpen && 'rotate-180',
                )}
                aria-hidden="true"
              />
              <span>Advanced options (Workspaces)</span>
            </button>

            {importAdvancedOpen ? (
              <div className="mt-3 border-t border-[var(--border-subtle)] pt-3">
                <span className="mb-2 block text-xs font-medium text-[var(--text-secondary)]">
                  Pin to Workspaces
                </span>
                <div className="flex flex-wrap gap-2">
                  {workspaceOrder.map((wsId) => {
                    const ws = workspaces[wsId];
                    if (!ws) return null;
                    const selected = importWorkspaces.includes(wsId);
                    return (
                      <button
                        key={wsId}
                        type="button"
                        onClick={() => toggleImportWorkspace(wsId)}
                        className={cn(
                          'inline-flex min-h-[36px] items-center gap-2 rounded-locus-sm border px-3 text-xs font-medium transition',
                          selected
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                        )}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: ws.badge_color }}
                          aria-hidden="true"
                        />
                        <span>{ws.name}</span>
                        {selected ? (
                          <CheckCircle2
                            className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                            aria-hidden="true"
                          />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>

          {importError ? (
            <div
              role="alert"
              className="rounded-locus-sm border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-rose-700 [[data-mode=extra-dark]_&]:text-rose-300"
            >
              {importError}
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-3 pt-1">
            <FlowButton
              variant="ghost"
              onClick={() => setImportOpen(false)}
              disabled={importLoading}
            >
              Cancel
            </FlowButton>
            <FlowButton
              type="submit"
              variant="accent"
              disabled={importLoading}
              leadingIcon={
                importLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Youtube className="h-4 w-4" aria-hidden="true" />
                )
              }
            >
              {importLoading
                ? importProgressCount > 0
                  ? `Fetching… (${importProgressCount} loaded)`
                  : 'Extracting...'
                : 'Import Cohort'}
            </FlowButton>
          </div>
        </form>
      </BottomSheet>

      {/* Modal 2: Upload Personal Lecture */}
      <BottomSheet
        open={uploadOpen}
        onClose={() => !uploadLoading && setUploadOpen(false)}
        title="Upload Personal Lecture"
        description="Upload a private .mp4 or .webm lecture video (up to 50 MB)."
      >
        <form onSubmit={(e) => void handleUploadSubmit(e)} className="space-y-5">
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              onChange={(e) => {
                const picked = e.target.files?.[0] ?? null;
                setUploadFile(picked);
                setUploadError(null);
                if (picked && !uploadTitle.trim()) {
                  setUploadTitle(picked.name.replace(/\.[^/.]+$/, ''));
                }
              }}
              className="sr-only"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full flex-col items-center justify-center gap-2 rounded-locus-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-6 text-center transition hover:border-[var(--accent-primary)]"
            >
              <Upload className="h-6 w-6 text-[var(--accent-primary)]" aria-hidden="true" />
              {uploadFile ? (
                <>
                  <span className="max-w-full truncate text-sm font-medium text-[var(--text-primary)]">
                    {uploadFile.name}
                  </span>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    {(uploadFile.size / (1024 * 1024)).toFixed(2)} MB · Click to replace
                  </span>
                </>
              ) : (
                <>
                  <span className="text-sm font-medium text-[var(--text-primary)]">
                    Choose an .mp4 or .webm lecture file
                  </span>
                  <span className="text-xs text-[var(--text-muted)]">
                    Max 50 MB per lecture · Plays inside the unified LOCUS player
                  </span>
                </>
              )}
            </button>
          </div>

          <div>
            <label
              htmlFor="upload-lecture-title"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Lecture Title
            </label>
            <input
              id="upload-lecture-title"
              type="text"
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
              placeholder="e.g. Unit 4 — Dynamic Programming Recurrences"
              className="h-11 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div>
            <AppleDisclosure
              variant="row"
              title="Advanced options"
              subtitle="Choose destination course or start fresh"
              open={uploadAdvancedOpen}
              onOpenChange={setUploadAdvancedOpen}
            >
              <div className="pt-2">
                <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  Destination Course
                </span>
                <AppleDropdown<string>
                  size="md"
                  fullWidth
                  ariaLabel="Destination Course"
                  value={uploadTargetBatchId}
                  onChange={setUploadTargetBatchId}
                  options={[
                    { value: 'new', label: 'Create a new lecture course' },
                    ...orderedBatches.map((b) => ({
                      value: b.id,
                      label: `Append to: ${b.title}`,
                    })),
                  ]}
                />
              </div>
            </AppleDisclosure>
          </div>

          {uploadError ? (
            <div
              role="alert"
              className="rounded-locus-sm border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 [[data-mode=extra-dark]_&]:text-rose-300"
            >
              {uploadError}
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-3 pt-1">
            <FlowButton
              variant="ghost"
              onClick={() => setUploadOpen(false)}
              disabled={uploadLoading}
            >
              Cancel
            </FlowButton>
            <FlowButton
              type="submit"
              variant="accent"
              disabled={uploadLoading}
              leadingIcon={
                uploadLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="h-4 w-4" aria-hidden="true" />
                )
              }
            >
              {uploadLoading ? 'Uploading...' : 'Upload & Open'}
            </FlowButton>
          </div>
        </form>
      </BottomSheet>

      <UltraProMaxCourseImportModal
        open={aiImportOpen}
        onClose={() => setAiImportOpen(false)}
        onImported={(batchId) => {
          if (isEmbeddedInStudyPanel) {
            openBatchInPanel({ batchId });
            return;
          }
          void navigate({ to: '/batches/$batchId', params: { batchId } });
        }}
      />

      <SmartCurriculumModal
        open={Boolean(curriculumTargetBatch) || curriculumBatchId === 'new'}
        onClose={() => setCurriculumBatchId(null)}
        onManualImport={() => {
          setCurriculumBatchId(null);
          setAiImportOpen(true);
        }}
        batch={curriculumTargetBatch}
        videos={curriculumTargetBatch ? (videosByBatch[curriculumTargetBatch.id] ?? []) : []}
      />
    </div>
  );
}
