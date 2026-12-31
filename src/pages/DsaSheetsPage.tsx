import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import {
  ArrowLeft,
  Bookmark,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Cloud,
  CloudOff,
  Code2,
  ExternalLink,
  FileText,
  Focus,
  Layers,
  List,
  Play,
  RefreshCw,
  Search,
  Shuffle,
  Trash2,
  Upload,
  Youtube,
} from 'lucide-react';
import { DsaImportExportModal } from '@/components/batches/DsaImportExportModal';
import { DsaPlanlyModal } from '@/components/batches/DsaPlanlyModal';
import { DsaProblemDrawer } from '@/components/batches/DsaProblemDrawer';
import { DsaVideoPlayerModal } from '@/components/batches/DsaVideoPlayerModal';
import { pushSmartToast } from '@/components/ui/SmartToast';
import {
  buildCppStarterTemplate,
  buildLeetCodeUrl,
  buildYouTubeSearchUrl,
  type DsaDifficulty,
  type DsaProblem,
} from '@/data/dsaSheetsCatalog';
import {
  buildSocraticHintPrompt,
  formatDsaProblemNoteMarkdown,
  recommendedZenDurationMins,
  type SocraticHintLevel,
} from '@/lib/dsaPhase2Utils';
import { cn } from '@/lib/utils';
import { useAIDrawerStore } from '@/stores/aiDrawerStore';
import { useCodeStudioStore } from '@/stores/useCodeStudioStore';
import {
  hasNonEmptyNotes,
  useDsaSheetStore,
  type DsaProblemNotes,
} from '@/stores/useDsaSheetStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { useScheduleStore, type CreateScheduleBlockInput } from '@/stores/useScheduleStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { playThemeSfx } from '@/theme/sfx';

type StatusFilter = 'all' | 'pending' | 'solved' | 'revisit' | 'notes';
type DifficultyFilter = 'all' | DsaDifficulty;
type ViewMode = 'grouped' | 'flat';

export default function DsaSheetsPage() {
  const navigate = useNavigate();
  const searchParams = useSearch({ from: '/batches/sheets' });

  const activeSheetId = useDsaSheetStore((s) => s.activeSheetId);
  const progressByProblemId = useDsaSheetStore((s) => s.progressByProblemId);
  const customSheets = useDsaSheetStore((s) => s.customSheets);
  const customProblemsById = useDsaSheetStore((s) => s.customProblemsById);
  const syncStatus = useDsaSheetStore((s) => s.syncStatus);
  const hydrated = useDsaSheetStore((s) => s.hydrated);
  const hydrate = useDsaSheetStore((s) => s.hydrate);
  const setActiveSheetId = useDsaSheetStore((s) => s.setActiveSheetId);
  const toggleSolved = useDsaSheetStore((s) => s.toggleSolved);
  const toggleRevisit = useDsaSheetStore((s) => s.toggleRevisit);
  const incrementRevisionCount = useDsaSheetStore((s) => s.incrementRevisionCount);
  const updateNotes = useDsaSheetStore((s) => s.updateNotes);
  const importCustomSheet = useDsaSheetStore((s) => s.importCustomSheet);
  const deleteCustomSheet = useDsaSheetStore((s) => s.deleteCustomSheet);
  const syncToCloudNow = useDsaSheetStore((s) => s.syncToCloudNow);
  const getAllSheets = useDsaSheetStore((s) => s.getAllSheets);
  const getProblemById = useDsaSheetStore((s) => s.getProblemById);

  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const sfxOn = useThemeStore((s) => s.sfxOn);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const workspaceOrder = useWorkspaceStore((s) => s.workspaceOrder);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyFilter>('all');
  const [patternFilter, setPatternFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('grouped');
  const [collapsedModules, setCollapsedModules] = useState<Record<string, boolean>>({});
  const [activeProblemId, setActiveProblemId] = useState<string | null>(null);
  const [videoProblem, setVideoProblem] = useState<DsaProblem | null>(null);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [planlyOpen, setPlanlyOpen] = useState(false);

  useEffect(() => {
    if (!hydrated) {
      void hydrate();
    }
  }, [hydrated, hydrate]);

  const allSheets = useMemo(() => getAllSheets(), [getAllSheets, customSheets]);

  useEffect(() => {
    if (searchParams.sheet && allSheets.some((s) => s.id === searchParams.sheet)) {
      setActiveSheetId(searchParams.sheet);
    }
  }, [searchParams.sheet, allSheets, setActiveSheetId]);

  useEffect(() => {
    if (searchParams.problem) {
      setActiveProblemId(searchParams.problem);
    }
  }, [searchParams.problem]);

  const activeSheet = useMemo(
    () => allSheets.find((s) => s.id === activeSheetId) ?? allSheets[0],
    [allSheets, activeSheetId],
  );

  const activeProblems = useMemo<DsaProblem[]>(() => {
    return activeSheet.problemIds
      .map((id) => getProblemById(id))
      .filter((p): p is DsaProblem => Boolean(p));
  }, [activeSheet, getProblemById, customProblemsById]);

  const availablePatterns = useMemo(() => {
    const set = new Set<string>();
    for (const p of activeProblems) {
      if (p.pattern) set.add(p.pattern);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [activeProblems]);

  const stats = useMemo(() => {
    let solved = 0;
    let revisit = 0;
    let easySolved = 0;
    let easyTotal = 0;
    let medSolved = 0;
    let medTotal = 0;
    let hardSolved = 0;
    let hardTotal = 0;

    for (const p of activeProblems) {
      const prog = progressByProblemId[p.id];
      const isSolved = Boolean(prog?.solved);
      if (isSolved) solved += 1;
      if (prog?.revisit) revisit += 1;
      if (p.difficulty === 'Easy') {
        easyTotal += 1;
        if (isSolved) easySolved += 1;
      } else if (p.difficulty === 'Medium') {
        medTotal += 1;
        if (isSolved) medSolved += 1;
      } else {
        hardTotal += 1;
        if (isSolved) hardSolved += 1;
      }
    }
    const total = activeProblems.length;
    const pct = total > 0 ? Math.round((solved / total) * 100) : 0;
    return {
      solved,
      total,
      pct,
      revisit,
      easySolved,
      easyTotal,
      medSolved,
      medTotal,
      hardSolved,
      hardTotal,
    };
  }, [activeProblems, progressByProblemId]);

  const filteredProblems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeProblems.filter((p) => {
      const prog = progressByProblemId[p.id];
      if (statusFilter === 'pending' && prog?.solved) return false;
      if (statusFilter === 'solved' && !prog?.solved) return false;
      if (statusFilter === 'revisit' && !prog?.revisit) return false;
      if (statusFilter === 'notes' && !hasNonEmptyNotes(prog?.notes)) return false;
      if (difficultyFilter !== 'all' && p.difficulty !== difficultyFilter) return false;
      if (patternFilter !== 'all' && p.pattern !== patternFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.pattern.toLowerCase().includes(q) ||
        (p.companies ?? []).some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [activeProblems, progressByProblemId, statusFilter, difficultyFilter, patternFilter, query]);

  const groupedModules = useMemo(() => {
    const byMod = new Map<string, DsaProblem[]>();
    for (const p of filteredProblems) {
      const list = byMod.get(p.moduleId);
      if (list) list.push(p);
      else byMod.set(p.moduleId, [p]);
    }
    return activeSheet.modules
      .map((mod) => ({
        module: mod,
        problems: byMod.get(mod.id) ?? [],
      }))
      .filter((g) => g.problems.length > 0);
  }, [activeSheet.modules, filteredProblems]);

  const unsolvedProblems = useMemo(
    () => activeProblems.filter((p) => !progressByProblemId[p.id]?.solved),
    [activeProblems, progressByProblemId],
  );

  const nextUnsolved = unsolvedProblems[0] ?? null;

  const activeProblem = activeProblemId ? (getProblemById(activeProblemId) ?? null) : null;

  const handleToggleSolved = (problemId: string) => {
    const wasSolved = Boolean(progressByProblemId[problemId]?.solved);
    toggleSolved(problemId);
    if (!wasSolved) {
      playThemeSfx(effectiveTheme, 'complete', sfxOn);
    }
  };

  const handleToggleRevisit = async (problem: DsaProblem) => {
    const isNowRevisit = await toggleRevisit(problem);
    if (isNowRevisit) {
      pushSmartToast(`Added "${problem.title}" to Revision Queue`, 'success');
    } else {
      pushSmartToast(`Removed revisit flag from "${problem.title}"`, 'info');
    }
  };

  const handlePickRandomUnsolved = () => {
    const pool = filteredProblems.filter((p) => !progressByProblemId[p.id]?.solved);
    const candidates = pool.length > 0 ? pool : unsolvedProblems;
    if (candidates.length === 0) {
      pushSmartToast('Every problem in this sheet is already solved!', 'success');
      return;
    }
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    setActiveProblemId(picked.id);
  };

  const handleOpenCodeStudio = (problem: DsaProblem) => {
    useCodeStudioStore.getState().openSnippet({
      language: 'cpp',
      title: problem.title,
      code: buildCppStarterTemplate(problem),
    });
    void navigate({ to: '/code-studio', search: {} });
  };

  const handleZenSolve = (problem: DsaProblem) => {
    useCodeStudioStore.getState().openSnippet({
      language: 'cpp',
      title: problem.title,
      code: buildCppStarterTemplate(problem),
    });
    void navigate({
      to: '/study-mode',
      search: {
        intention: `DSA: ${problem.title} (${problem.pattern})`,
        duration: recommendedZenDurationMins(problem.difficulty),
      },
    });
  };

  const handleSaveToLibrary = async (
    problem: DsaProblem,
    notes: DsaProblemNotes,
    revisionCount: number,
  ) => {
    const targetWs =
      activeWorkspaceId !== 'all'
        ? [activeWorkspaceId]
        : workspaceOrder.slice(0, 1);
    const contentMd = formatDsaProblemNoteMarkdown(problem, notes, revisionCount);
    await useLibraryStore.getState().createMarkdownNote({
      title: `DSA: ${problem.title}`,
      folderId: null,
      workspaceIds: targetWs,
      contentMd,
      openImmediately: false,
    });
    playThemeSfx(effectiveTheme, 'complete', sfxOn);
    pushSmartToast(`Saved "DSA: ${problem.title}" to Library Notes`, 'success');
  };

  const handleRequestAiHint = (
    problem: DsaProblem,
    level: SocraticHintLevel,
    notes: DsaProblemNotes,
  ) => {
    const { initialPrompt, contextSnapshot } = buildSocraticHintPrompt(problem, level, notes);
    useAIDrawerStore.getState().openAIDrawer({
      toolId: 'code-explainer-debugger',
      initialPrompt,
      contextSnapshot,
      autoRun: true,
    });
  };

  const handleConfirmPlanlySync = (
    blocks: CreateScheduleBlockInput[],
    estimatedIso: string | null,
  ) => {
    const summary = useScheduleStore
      .getState()
      .upsertBatchGeneratedBlocks(`dsa-sheet:${activeSheet.id}`, blocks);
    playThemeSfx(effectiveTheme, 'complete', sfxOn);
    pushSmartToast(
      `Synced ${summary.added + summary.updated} DSA sessions to Planner${estimatedIso ? ` · Est. finish ${estimatedIso}` : ''}`,
      'success',
    );
  };

  const toggleModuleCollapsed = (moduleId: string) => {
    setCollapsedModules((prev) => ({ ...prev, [moduleId]: !prev[moduleId] }));
  };

  const expandAll = () => setCollapsedModules({});
  const collapseAll = () => {
    const next: Record<string, boolean> = {};
    for (const m of activeSheet.modules) next[m.id] = true;
    setCollapsedModules(next);
  };

  const renderProblemRow = (problem: DsaProblem) => {
    const prog = progressByProblemId[problem.id];
    const solved = Boolean(prog?.solved);
    const revisit = Boolean(prog?.revisit);
    const revCount = prog?.revisionCount ?? 0;
    const hasNotes = hasNonEmptyNotes(prog?.notes);

    return (
      <div
        key={problem.id}
        data-testid={`dsa-problem-row-${problem.id}`}
        className={cn(
          'flex flex-col gap-2.5 border-t border-[var(--border-subtle)] px-4 py-3 transition-colors first:border-t-0 hover:bg-[var(--bg-elevated)]/45 sm:flex-row sm:items-center sm:justify-between',
          solved && 'bg-emerald-500/[0.03]',
        )}
      >
        <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
          <button
            type="button"
            onClick={() => handleToggleSolved(problem.id)}
            aria-label={solved ? `Mark ${problem.title} unsolved` : `Mark ${problem.title} solved`}
            data-testid={`dsa-solve-btn-${problem.id}`}
            className={cn(
              'mt-0.5 shrink-0 transition sm:mt-0',
              solved
                ? 'text-emerald-500 hover:text-emerald-600'
                : 'text-[var(--text-muted)] hover:text-[var(--accent-primary)]',
            )}
          >
            {solved ? (
              <CheckCircle2 className="h-4.5 w-4.5" aria-hidden="true" />
            ) : (
              <Circle className="h-4.5 w-4.5" aria-hidden="true" />
            )}
          </button>

          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setActiveProblemId(problem.id)}
              className="group flex flex-wrap items-center gap-2 text-left"
            >
              <span
                className={cn(
                  'text-xs font-medium transition group-hover:text-[var(--accent-primary)] sm:text-[13px]',
                  solved
                    ? 'text-[var(--text-muted)] line-through decoration-[var(--border-subtle)]'
                    : 'text-[var(--text-primary)]',
                )}
              >
                {problem.title}
              </span>
              {hasNotes ? (
                <span
                  title="Has Brute/Better/Optimal notes"
                  className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]"
                />
              ) : null}
            </button>

            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span
                className={cn(
                  'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold',
                  problem.difficulty === 'Easy' &&
                    'bg-emerald-500/15 text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-300',
                  problem.difficulty === 'Medium' &&
                    'bg-amber-500/15 text-amber-600 [[data-mode=extra-dark]_&]:text-amber-300',
                  problem.difficulty === 'Hard' &&
                    'bg-rose-500/15 text-rose-600 [[data-mode=extra-dark]_&]:text-rose-300',
                )}
              >
                {problem.difficulty}
              </span>
              <span className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
                {problem.pattern}
              </span>
              {revCount > 0 ? (
                <span className="inline-flex items-center rounded-full bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-primary)]">
                  Rev {revCount}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {/* Resource & Workflow Actions */}
        <div className="flex flex-wrap items-center gap-1.5 pl-7 sm:shrink-0 sm:pl-0">
          {problem.youtubeId ? (
            <button
              type="button"
              onClick={() => setVideoProblem(problem)}
              title="Watch tutorial in LOCUS Player"
              className="inline-flex h-7 items-center gap-1 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11px] font-semibold text-rose-600 transition hover:border-rose-500/40 [[data-mode=extra-dark]_&]:text-rose-300"
            >
              <Youtube className="h-3.5 w-3.5" aria-hidden="true" />
              <span>YT</span>
            </button>
          ) : (
            <a
              href={problem.youtubeUrl || buildYouTubeSearchUrl(problem.title)}
              target="_blank"
              rel="noopener noreferrer"
              title="Search Striver tutorial on YouTube"
              className="inline-flex h-7 items-center gap-1 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11px] font-medium text-[var(--text-muted)] transition hover:border-rose-500/40 hover:text-rose-500"
            >
              <Youtube className="h-3.5 w-3.5" aria-hidden="true" />
              <span>YT</span>
            </a>
          )}

          {problem.leetcodeSlug ? (
            <a
              href={buildLeetCodeUrl(problem.leetcodeSlug)}
              target="_blank"
              rel="noopener noreferrer"
              title="Solve on LeetCode"
              className="inline-flex h-7 items-center gap-1 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]"
            >
              <span>LC</span>
              <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
            </a>
          ) : null}

          {problem.gfgUrl ? (
            <a
              href={problem.gfgUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Practice on GeeksforGeeks"
              className="inline-flex h-7 items-center gap-1 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11px] font-semibold text-emerald-600 transition hover:border-emerald-500/40 [[data-mode=extra-dark]_&]:text-emerald-300"
            >
              <span>GFG</span>
              <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
            </a>
          ) : null}

          <button
            type="button"
            onClick={() => handleOpenCodeStudio(problem)}
            title="Open C++ scratchpad in Code Studio"
            className="inline-flex h-7 items-center gap-1 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11px] font-semibold text-[var(--accent-primary)] transition hover:border-[var(--accent-primary)]"
          >
            <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setActiveProblemId(problem.id)}
            title="Open Brute / Better / Optimal notes"
            className={cn(
              'inline-flex h-7 items-center gap-1 rounded-locus-xs border px-2 text-[11px] font-medium transition',
              hasNotes
                ? 'border-[var(--accent-primary)]/40 bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent-primary)]',
            )}
          >
            <FileText className="h-3 w-3" aria-hidden="true" />
            <span className="hidden sm:inline">Notes</span>
          </button>

          <button
            type="button"
            onClick={() => void handleToggleRevisit(problem)}
            title={revisit ? 'Flagged for revision' : 'Flag for Revision Queue'}
            aria-label={revisit ? `Remove revisit for ${problem.title}` : `Flag ${problem.title} for revision`}
            data-testid={`dsa-revisit-btn-${problem.id}`}
            className={cn(
              'inline-flex h-7 w-7 items-center justify-center rounded-locus-xs border transition',
              revisit
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-600 [[data-mode=extra-dark]_&]:text-amber-300'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-amber-500',
            )}
          >
            <Bookmark className={cn('h-3.5 w-3.5', revisit && 'fill-current')} aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="workspace-page mx-auto w-full pb-24 sm:pb-12">
      {/* Top Navigation & Header */}
      <header className="mb-6 flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5">
          <Link
            to="/batches"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Courses</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-3xl">
              {activeSheet.title}
            </h1>
            <span className="inline-flex items-center rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)]">
              {activeSheet.badge}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">{activeSheet.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void syncToCloudNow()}
            title="Zero-migration Supabase cloud sync"
            className="inline-flex h-9 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)]"
          >
            {syncStatus === 'offline' ? (
              <CloudOff className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
            ) : syncStatus === 'syncing' ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin text-[var(--accent-primary)]" aria-hidden="true" />
            ) : (
              <Cloud className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
            )}
            <span>
              {syncStatus === 'syncing'
                ? 'Syncing…'
                : syncStatus === 'synced'
                  ? 'Synced'
                  : syncStatus === 'offline'
                    ? 'Offline'
                    : 'Sync'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setPlanlyOpen(true)}
            data-testid="dsa-open-planly-btn"
            className="inline-flex h-9 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]"
          >
            <Calendar className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>Sync Pace</span>
          </button>

          <button
            type="button"
            onClick={() => setImportExportOpen(true)}
            data-testid="dsa-open-import-export-btn"
            className="inline-flex h-9 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Import / Export</span>
          </button>
        </div>
      </header>

      {/* Multi-Sheet Switcher */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {allSheets.map((sheet) => {
          const isActive = sheet.id === activeSheet.id;
          return (
            <div key={sheet.id} className="inline-flex items-center">
              <button
                type="button"
                onClick={() => {
                  setActiveSheetId(sheet.id);
                  setPatternFilter('all');
                }}
                data-testid={`dsa-sheet-tab-${sheet.id}`}
                className={cn(
                  'inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition',
                  isActive
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                <span>{sheet.shortTitle}</span>
                <span className="font-mono text-[10.5px] opacity-75">
                  ({sheet.problemIds.length})
                </span>
              </button>
              {sheet.isCustom ? (
                <button
                  type="button"
                  onClick={() => {
                    deleteCustomSheet(sheet.id);
                    pushSmartToast(`Deleted custom sheet "${sheet.title}"`, 'info');
                  }}
                  aria-label={`Delete custom sheet ${sheet.title}`}
                  className="ml-1 inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* Progress Overview Card */}
      <section
        aria-label="Sheet progress summary"
        className="apple-grouped-surface mb-6 rounded-locus-lg border border-[var(--border-subtle)] p-4 sm:p-5"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                  {stats.pct}%
                </span>
                <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                  {stats.solved} / {stats.total} solved
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums">
                <span className="text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-300">
                  Easy {stats.easySolved}/{stats.easyTotal}
                </span>
                <span className="text-amber-600 [[data-mode=extra-dark]_&]:text-amber-300">
                  Med {stats.medSolved}/{stats.medTotal}
                </span>
                <span className="text-rose-600 [[data-mode=extra-dark]_&]:text-rose-300">
                  Hard {stats.hardSolved}/{stats.hardTotal}
                </span>
                <span className="text-[var(--text-muted)]">Revisit {stats.revisit}</span>
              </div>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-pill-track)]">
              <div
                style={{
                  width: `${stats.pct}%`,
                  backgroundColor: 'var(--accent-primary)',
                }}
                className="h-full rounded-full transition-all duration-300"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {nextUnsolved ? (
              <>
                <button
                  type="button"
                  onClick={() => setActiveProblemId(nextUnsolved.id)}
                  data-testid="dsa-continue-next-btn"
                  className="locus-accent-btn inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition active:scale-[0.98]"
                >
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span>Continue Next</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleZenSolve(nextUnsolved)}
                  data-testid="dsa-zen-next-btn"
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]"
                >
                  <Focus className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                  <span>Zen Solve</span>
                </button>
              </>
            ) : null}

            <button
              type="button"
              onClick={handlePickRandomUnsolved}
              data-testid="dsa-random-pick-btn"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]"
            >
              <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Pick Random</span>
            </button>
          </div>
        </div>
      </section>

      {/* Filters & View Toolbar */}
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-56">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search problem, pattern, company..."
              aria-label="Search DSA problems"
              className="h-9 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] pr-3 pl-9 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div
            role="tablist"
            aria-label="Filter by status"
            className="inline-flex h-9 items-center gap-0.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-0.5"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'pending', label: 'Pending' },
                { id: 'solved', label: 'Solved' },
                { id: 'revisit', label: 'Revisit' },
                { id: 'notes', label: 'Notes' },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                role="tab"
                aria-selected={statusFilter === pill.id}
                onClick={() => setStatusFilter(pill.id)}
                className={cn(
                  'h-full rounded-locus-xs px-2.5 text-[11px] font-semibold transition',
                  statusFilter === pill.id
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                )}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value as DifficultyFilter)}
            aria-label="Filter by difficulty"
            className="h-9 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          >
            <option value="all">All Difficulties</option>
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>

          <select
            value={patternFilter}
            onChange={(e) => setPatternFilter(e.target.value)}
            aria-label="Filter by DSA pattern"
            className="h-9 max-w-[180px] rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          >
            <option value="all">All Patterns</option>
            {availablePatterns.map((pat) => (
              <option key={pat} value={pat}>
                {pat}
              </option>
            ))}
          </select>

          <div className="inline-flex h-9 items-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('grouped')}
              title="Grouped by module"
              className={cn(
                'inline-flex h-full items-center gap-1 rounded-locus-xs px-2 text-[11px] font-medium',
                viewMode === 'grouped'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)]',
              )}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Modules</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('flat')}
              title="Flat list"
              className={cn(
                'inline-flex h-full items-center gap-1 rounded-locus-xs px-2 text-[11px] font-medium',
                viewMode === 'flat'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)]',
              )}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Flat</span>
            </button>
          </div>

          {viewMode === 'grouped' ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={expandAll}
                className="h-9 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Expand
              </button>
              <button
                type="button"
                onClick={collapseAll}
                className="h-9 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Collapse
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Problem List */}
      {filteredProblems.length === 0 ? (
        <div className="apple-grouped-surface rounded-locus-lg border border-[var(--border-subtle)] p-10 text-center">
          <p className="text-sm font-medium text-[var(--text-primary)]">
            No problems match your current filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setStatusFilter('all');
              setDifficultyFilter('all');
              setPatternFilter('all');
            }}
            className="mt-3 rounded-full border border-[var(--border-subtle)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-primary)] hover:border-[var(--accent-primary)]"
          >
            Reset Filters
          </button>
        </div>
      ) : viewMode === 'flat' ? (
        <div className="apple-grouped-surface overflow-hidden rounded-locus-lg border border-[var(--border-subtle)]">
          {filteredProblems.map((p) => renderProblemRow(p))}
        </div>
      ) : (
        <div className="space-y-3">
          {groupedModules.map(({ module, problems }) => {
            const isCollapsed = Boolean(collapsedModules[module.id]);
            const modSolved = problems.filter((p) => progressByProblemId[p.id]?.solved).length;
            const modPct = problems.length > 0 ? Math.round((modSolved / problems.length) * 100) : 0;

            return (
              <section
                key={module.id}
                data-testid={`dsa-module-${module.id}`}
                className="apple-grouped-surface overflow-hidden rounded-locus-lg border border-[var(--border-subtle)]"
              >
                <button
                  type="button"
                  onClick={() => toggleModuleCollapsed(module.id)}
                  aria-expanded={!isCollapsed}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[var(--bg-elevated)]/40"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {isCollapsed ? (
                      <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                    )}
                    <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-locus-xs bg-[var(--accent-soft)] px-1.5 font-mono text-[11px] font-bold text-[var(--accent-primary)]">
                      {String(module.stepNumber).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <h2 className="truncate font-display text-sm font-semibold text-[var(--text-primary)]">
                        {module.title}
                      </h2>
                      <p className="hidden truncate text-[11px] text-[var(--text-muted)] sm:block">
                        {module.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <div className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-[var(--bg-pill-track)] sm:block">
                      <div
                        style={{
                          width: `${modPct}%`,
                          backgroundColor: 'var(--accent-primary)',
                        }}
                        className="h-full rounded-full transition-all"
                      />
                    </div>
                    <span className="font-mono text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
                      {modSolved}/{problems.length}
                    </span>
                  </div>
                </button>

                {!isCollapsed ? (
                  <div className="border-t border-[var(--border-subtle)]">
                    {problems.map((p) => renderProblemRow(p))}
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      )}

      {/* Drawers & Modals */}
      <DsaProblemDrawer
        problem={activeProblem}
        progress={activeProblem ? progressByProblemId[activeProblem.id] : undefined}
        onClose={() => setActiveProblemId(null)}
        onToggleSolved={handleToggleSolved}
        onToggleRevisit={(p) => void handleToggleRevisit(p)}
        onIncrementRevision={incrementRevisionCount}
        onSaveNotes={updateNotes}
        onOpenVideo={(p) => setVideoProblem(p)}
        onOpenCodeStudio={handleOpenCodeStudio}
        onZenSolve={handleZenSolve}
        onSaveToLibrary={(p, n, rev) => void handleSaveToLibrary(p, n, rev)}
        onRequestAiHint={handleRequestAiHint}
      />

      <DsaVideoPlayerModal
        problem={videoProblem}
        onClose={() => setVideoProblem(null)}
      />

      <DsaPlanlyModal
        open={planlyOpen}
        activeSheet={activeSheet}
        unsolvedProblems={unsolvedProblems}
        workspaceId={activeWorkspaceId !== 'all' ? activeWorkspaceId : (workspaceOrder[0] ?? null)}
        onClose={() => setPlanlyOpen(false)}
        onConfirmSync={handleConfirmPlanlySync}
      />

      <DsaImportExportModal
        open={importExportOpen}
        activeSheet={activeSheet}
        activeProblems={activeProblems}
        progressByProblemId={progressByProblemId}
        onClose={() => setImportExportOpen(false)}
        onImportSheet={(sheet, problems) => {
          importCustomSheet(sheet, problems);
          pushSmartToast(`Imported "${sheet.title}" (${problems.length} problems)`, 'success');
        }}
      />
    </div>
  );
}
