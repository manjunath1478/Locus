import {Revisit} from '@/components/power/PowerLayer'
import {pulse,entry,once} from '@/lib/studyPulse'
import {rememberCode} from '@/lib/lumi/contextSnapshot'
import {takeSnippet} from '@/lib/lumi/codeBridge'
import { subscribeLumiBridge } from '@/lib/lumi/lumiDomBridge';
import { useAuthStore } from '@/stores/useAuthStore';
import { StudioFileTree } from './StudioFileTree';
import { HybridCodeEditor, useDesktop, type EditorMode } from './HybridCodeEditor';
import { StudioTestRunner } from './StudioTestRunner';
import { CodeStudioCopilotPanel } from './CodeStudioCopilotPanel';
import { offlineDb } from '@/lib/dexie';
import { recordResult, type Challenge } from '@/lib/local-ai/studyKitGenerator';
import { useRetentionStore } from '@/stores/retentionStore';
import { useLumiPresenceStore } from '@/stores/useLumiPresenceStore';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  AlertTriangle,
  ArrowLeft,
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  Code2,
  Command,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FileCode2,
  FilePlus2,
  Flag,
  FolderTree,
  GitBranch,
  History,
  Keyboard,
  Loader2,
  Maximize2,
  Minimize2,
  NotebookPen,
  Pencil,
  Play,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Square,
  Terminal as TerminalIcon,
  Trash2,
  X,
} from 'lucide-react';
import {
  UNIFIED_CODE_LANGUAGES,
  getUnifiedLanguageMeta,
  inferUnifiedLanguageFromPath,
  normalizeUnifiedLanguage,
  type UnifiedLanguageId,
} from '@/lib/code-studio/engineRouter';
import {
  executeWithWorkerCompiler,
  stopWorkerCompiler,
} from '@/lib/code-studio/workerCompiler';
import { prepareRoute } from '@/lib/lumi/navigation';
import {
  loadLessonCodeAlongSnapshot,
  saveLessonCodeAlongSnapshot,
  useCodeStudioStore,
} from '@/stores/useCodeStudioStore';

const LazyLiveCodesRunner = lazy(
  () => import('@/components/code-studio/LiveCodesRunner'),
);
import { type MonacoRevealTarget } from '@/components/code-studio/MonacoCodeEditor';
import { StudioGitPanel } from '@/components/code-studio/StudioGitPanel';
import {
  StudioCommandOverlay,
  StudioShortcutsModal,
  type StudioPaletteCommand,
} from '@/components/code-studio/StudioOverlays';
import { StudioRuntimesPanel } from '@/components/code-studio/StudioRuntimesPanel';
import { StudioSearchPanel } from '@/components/code-studio/StudioSearchPanel';
import { StudioTerminalDock } from '@/components/code-studio/StudioTerminal';
import { HeaderOverflowMenu, type HeaderOverflowItem } from '@/components/ui/HeaderOverflowMenu';
import { pushSmartToast } from '@/components/ui/SmartToast';
import {
  formatBytesReadable,
  sharedClangToolchainController,
  type ClangToolchainSnapshot,
} from '@/lib/codeLabClangWasm';
import {
  getCodeLabLanguageMeta,
  type CodeLabLanguage,
  type RuntimeDiagnostic,
} from '@/lib/codeLabEngine';
import {
  createRuntimeAdapter,
  type RuntimeAdapter,
  type SqlTable,
  type RuntimeStatus,
} from '@/lib/codeLabRuntime';
import {
  commitAllWorkspaceChanges,
  ensureAndInspectGitRepo,
  switchOrCreateGitBranch,
} from '@/lib/codeStudioGit';
import { formatChordForDisplay, matchesShortcutChord } from '@/lib/codeStudioShortcuts';
import { executeStudioTerminalCommand } from '@/lib/codeStudioTerminal';
import {
  appendTerminalLines,
  clearTerminalSession,
  closeEditorGroup,
  closeTabInGroup,
  closeTerminalSession,
  createDefaultLayoutState,
  createDefaultTerminalDockState,
  createTerminalSession,
  getActiveGroup,
  moveOrReorderTab,
  openFileInGroup,
  recordTerminalHistory,
  renameFileInLayout,
  splitEditorGroup,
  type EditorSplitDirection,
  type StudioBottomTab,
  type StudioSidebarTab,
} from '@/lib/codeStudioWorkbench';
import {
  buildWorkspaceZipBlob,
  createWorkspaceFile,
  deleteWorkspaceFile,
  inferLanguageFromPath,
  listSortedWorkspacePaths,
  mapToMonacoLanguage,
  normalizeStudioPath,
  persistCodeStudioWorkspace,
  renameWorkspaceFile,
  updateWorkspaceFileContent,
  type CodeStudioFile,
  type CodeStudioWorkspace,
} from '@/lib/codeStudioWorkspace';
import {
  listCodeLabSnapshots,
  saveCodeLabSnapshot,
  type CodeLabSnapshotRecord,
} from '@/lib/dexie';
import { cn } from '@/lib/utils';
import { formatTimestamp } from '@/lib/youtube';
import { useBatchStore } from '@/stores/useBatchStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

export type CodeStudioMode = 'integrated' | 'focus' | 'standalone';

const TAB_DRAG_MIME = 'application/x-locus-studio-tab';

export interface BatchCodeStudioProps {
  batchId: string;
  courseTitle: string;
  workspaceIds?: string[];
  videoId?: string;
  launchChallenge?: boolean;
  videoTitle?: string;
  currentTimeSec?: number;
  mode: CodeStudioMode;
  onEnterFocus?: () => void;
  onExitFocus?: () => void;
  onOpenStandalone?: () => void;
  onBackToCourse?: () => void;
}

interface TabDragPayload {
  fromGroupId: string | null;
  filePath: string;
}

export function BatchCodeStudio({
  batchId,
  courseTitle,
  workspaceIds = [],
  videoId,
  launchChallenge,
  videoTitle,
  currentTimeSec = 0,
  mode,
  onEnterFocus,
  onExitFocus,
  onOpenStandalone,
  onBackToCourse,
}: BatchCodeStudioProps) {
  const isCompact = mode === 'integrated';
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const addVideoNote = useBatchStore((s) => s.addVideoNote);
  const flagToRevisionQueue = useBatchStore((s) => s.flagToRevisionQueue);

  // Shared cross-mode store: preserves editor groups, layout, tabs & terminals across Integrated/Focus/Standalone
  const workspace = useCodeStudioStore((s) => s.workspacesByBatch[batchId] ?? null);
  const storedLayout = useCodeStudioStore((s) => s.layoutsByBatch[batchId] ?? null);
  const storedTerminalDock = useCodeStudioStore((s) => s.terminalsByBatch[batchId] ?? null);
  const shortcuts = useCodeStudioStore((s) => s.shortcuts);
  const ensureBatchLoaded = useCodeStudioStore((s) => s.ensureBatchLoaded);
  const setWorkspaceForBatch = useCodeStudioStore((s) => s.setWorkspaceForBatch);
  const updateLayoutForBatch = useCodeStudioStore((s) => s.updateLayoutForBatch);
  const updateTerminalDockForBatch = useCodeStudioStore((s) => s.updateTerminalDockForBatch);
  const setShortcutBinding = useCodeStudioStore((s) => s.setShortcutBinding);
  const resetAllShortcuts = useCodeStudioStore((s) => s.resetAllShortcuts);

  const layout = useMemo(() => {
    if (storedLayout) return storedLayout;
    return createDefaultLayoutState(
      workspace?.openTabs ?? [],
      workspace?.activeFilePath ?? null,
      !isCompact,
    );
  }, [storedLayout, workspace?.openTabs, workspace?.activeFilePath, isCompact]);

  const terminalDock = useMemo(
    () => storedTerminalDock ?? createDefaultTerminalDockState(),
    [storedTerminalDock],
  );

  const [creatingFile, setCreatingFile] = useState(false);
  const [newFilePath, setNewFilePath] = useState('');
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const [overlayMode, setOverlayMode] = useState<
    'none' | 'palette' | 'quick-open' | 'shortcuts'
  >('none');
  const [dragOverGroupId, setDragOverGroupId] = useState<string | null>(null);
  const [dragOverTabKey, setDragOverTabKey] = useState<string | null>(null);

  const navigate = useNavigate();
  const [liveCodesRunSeq, setLiveCodesRunSeq] = useState(0);
  const pendingSnippet = useCodeStudioStore((s) => s.pendingSnippet);
  const [runtimeStatus, setRuntimeStatus] = useState<RuntimeStatus>('idle');
  const [runtimeNote, setRuntimeNote] = useState<string | null>(null);
  const desktop = useDesktop();
  const [engine, setEngine] = useState<EditorMode>('Auto');
  const [mobileTab, setMobileTab] = useState('Code');
  const [showTests, setShowTests] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [tables, setTables] = useState<SqlTable[]>([]);
  const [stdout, setStdout] = useState('');
  const [stderr, setStderr] = useState('');
  const [victoryBanner, setVictoryBanner] = useState<{ label: string; xp: number; streak: number } | null>(null);
  const [compilerDiagnostics, setCompilerDiagnostics] = useState<RuntimeDiagnostic[]>([]);
  const [workerDiagnosticsByPath, setWorkerDiagnosticsByPath] = useState<
    Record<string, RuntimeDiagnostic[]>
  >({});
  const [outputTruncated, setOutputTruncated] = useState(false);
  const [htmlPreviewDoc, setHtmlPreviewDoc] = useState<string | null>(null);
  const [clangSnap, setClangSnap] = useState<ClangToolchainSnapshot>(() =>
    sharedClangToolchainController.getSnapshot(),
  );

  const [gitBranch, setGitBranch] = useState('main');
  const [snapshots, setSnapshots] = useState<CodeLabSnapshotRecord[]>([]);
  const [cursorPos, setCursorPos] = useState<{ line: number; column: number }>({
    line: 1,
    column: 1,
  });
  const [revealTargetsByGroup, setRevealTargetsByGroup] = useState<
    Record<string, MonacoRevealTarget>
  >({});
  const [formatSeqByGroup, setFormatSeqByGroup] = useState<Record<string, number>>({});
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [storageError, setStorageError] = useState<string | null>(null);
  const [streamEvent, setStreamEvent] = useState<{
    id: number;
    text: string;
    isError?: boolean;
  } | null>(null);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const adaptersRef = useRef<Partial<Record<CodeLabLanguage, RuntimeAdapter>>>({});
  const saveTimerRef = useRef<number | null>(null);
  const workspaceRef = useRef<CodeStudioWorkspace | null>(null);
  const layoutRef = useRef(layout);
  const streamSeqRef = useRef(0);
  const revealSeqRef = useRef(0);
  const lastCodingActivityAtRef = useRef<number>(0);

  workspaceRef.current = workspace;
  layoutRef.current = layout;

  const markCodingActivity = useCallback(() => {
    lastCodingActivityAtRef.current = Date.now();
  }, []);

  // Load workspace, layout, and terminal sessions from shared store / Dexie
  useEffect(() => {
    void ensureBatchLoaded(batchId, courseTitle, !isCompact);
  }, [batchId, courseTitle, ensureBatchLoaded, isCompact]);

  // Subscribe to Clang WASM toolchain status (inspects cache only — zero silent downloads!)
  useEffect(() => {
    const unsub = sharedClangToolchainController.subscribe(setClangSnap);
    void sharedClangToolchainController.refreshCacheStatus();
    return unsub;
  }, []);

  // Genuine active coding practice tracker (strictly separated from video watch time)
  useEffect(() => {
    const INTERVAL_SEC = 15;
    const ACTIVE_WINDOW_MS = 35_000;
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (
        lastCodingActivityAtRef.current > 0 &&
        Date.now() - lastCodingActivityAtRef.current <= ACTIVE_WINDOW_MS
      ) {
        useBatchStore.getState().recordCodingPracticeSeconds(batchId, INTERVAL_SEC);
      }
    }, INTERVAL_SEC * 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, [batchId]);

  const activeGroup = useMemo(() => getActiveGroup(layout), [layout]);

  const activeFile: CodeStudioFile | null = useMemo(() => {
    if (!workspace) return null;
    const groupFilePath = activeGroup.activeFilePath;
    if (groupFilePath && workspace.files[groupFilePath]) {
      return workspace.files[groupFilePath]!;
    }
    return (
      workspace.files[workspace.activeFilePath] ?? Object.values(workspace.files)[0] ?? null
    );
  }, [workspace, activeGroup.activeFilePath]);

  const activeMeta = useMemo(
    () => getCodeLabLanguageMeta(activeFile?.language ?? 'javascript'),
    [activeFile?.language],
  );
  const activeUnifiedLang: UnifiedLanguageId = useMemo(
    () =>
      activeFile
        ? inferUnifiedLanguageFromPath(activeFile.path)
        : 'javascript',
    [activeFile],
  );
  const activeUnifiedMeta = useMemo(
    () => getUnifiedLanguageMeta(activeUnifiedLang),
    [activeUnifiedLang],
  );
  const isLiveCodesEngine = activeUnifiedMeta.engine === 'livecodes-sandbox';

  useEffect(() => setCompilerDiagnostics([]), [batchId, activeFile?.path, activeFile?.content]);
  const [syntax, setSyntax] = useState<RuntimeDiagnostic[]>([]);
  useEffect(() => {
    setSyntax([]);
    if (activeFile?.language !== 'python' || runtimeStatus === 'running') return;
    let current = true;
    const timer = setTimeout(async () => {
      const items = await adaptersRef.current.python?.checkPythonSyntax?.(activeFile.content);
      if (current && items) setSyntax(items);
    }, 500);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [batchId, activeFile?.content, activeFile?.path, activeFile?.language, runtimeStatus]);
  const inlineDiagnostics = useMemo(
    () => (activeFile?.language === 'python' ? syntax : compilerDiagnostics),
    [activeFile?.language, syntax, compilerDiagnostics],
  );

  // Merge compiler diagnostics + live Monaco worker diagnostics for the Problems tab
  const combinedProblems = useMemo(() => {
    const list: Array<RuntimeDiagnostic & { path: string; source: string }> = [];
    if (activeFile) {
      for (const d of inlineDiagnostics) {
        list.push({ ...d, path: activeFile.path, source: 'compiler' });
      }
    }
    for (const [path, diags] of Object.entries(workerDiagnosticsByPath)) {
      if (!workspace?.files[path]) continue;
      for (const d of diags) {
        list.push({ ...d, path, source: 'monaco' });
      }
    }
    return list;
  }, [activeFile, inlineDiagnostics, workerDiagnosticsByPath, workspace?.files]);

  const snapshotScopeId = activeFile
    ? `studio:${batchId}:${activeFile.path}`
    : `studio:${batchId}`;

  const isRunning =
    runtimeStatus === 'running' ||
    runtimeStatus === 'initializing' ||
    clangSnap.status === 'downloading' ||
    clangSnap.status === 'verifying' ||
    clangSnap.status === 'compiling' ||
    clangSnap.status === 'running';

  // Load snapshots for active file
  useEffect(() => {
    let cancelled = false;
    void listCodeLabSnapshots(snapshotScopeId).then((snaps) => {
      if (!cancelled) setSnapshots(snaps);
    });
    return () => {
      cancelled = true;
    };
  }, [snapshotScopeId]);

  // Dispose runtime workers & timers on unmount
  useEffect(() => {
    const adapters = adaptersRef.current;
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      for (const adapter of Object.values(adapters)) {
        adapter?.dispose();
      }
    };
  }, []);

  const persistDebounced = useCallback((nextWorkspace: CodeStudioWorkspace) => {
    setSaveState('saving');
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      void persistCodeStudioWorkspace(nextWorkspace).then((res) => {
        if (!res.ok) {
          setStorageError(res.message);
        } else {
          setStorageError(null);
        }
        setSaveState('saved');
      });
    }, 300);
  }, []);

  const persistImmediately = useCallback(async (nextWorkspace: CodeStudioWorkspace) => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    setSaveState('saving');
    const res = await persistCodeStudioWorkspace(nextWorkspace);
    if (!res.ok) {
      setStorageError(res.message);
    } else {
      setStorageError(null);
    }
    setSaveState('saved');
  }, []);

  const updateWorkspace = useCallback(
    (updater: (prev: CodeStudioWorkspace) => CodeStudioWorkspace, immediate = false) => {
      const current =
        useCodeStudioStore.getState().workspacesByBatch[batchId] ?? workspaceRef.current;
      if (!current) return;
      const next = updater(current);
      workspaceRef.current = next;
      setWorkspaceForBatch(batchId, next);
      if (immediate) {
        void persistImmediately(next);
      } else {
        persistDebounced(next);
      }
    },
    [batchId, persistDebounced, persistImmediately, setWorkspaceForBatch],
  );

  const updateLayout = useCallback(
    (updater: (prev: typeof layout) => typeof layout) => {
      updateLayoutForBatch(batchId, updater);
    },
    [batchId, updateLayoutForBatch],
  );

  const collapsedFor = useRef('');
  useEffect(() => {
    if (!isCompact || !workspace || collapsedFor.current === batchId) return;
    collapsedFor.current = batchId;
    if (window.innerWidth < 1200) updateLayout((prev) => ({ ...prev, sidebarOpen: false }));
  }, [batchId, workspace, isCompact, updateLayout]);
  const getAdapter = useCallback((lang: CodeLabLanguage): RuntimeAdapter => {
    const existing = adaptersRef.current[lang];
    if (existing) return existing;
    const created = createRuntimeAdapter(lang);
    adaptersRef.current[lang] = created;
    return created;
  }, []);

  const stopActiveRun = useCallback(() => {
    sharedClangToolchainController.cancelDownload();
    stopWorkerCompiler();
    for (const adapter of Object.values(adaptersRef.current)) {
      adapter?.terminate();
    }
    setRuntimeStatus((prev) => (prev === 'running' || prev === 'initializing' ? 'idle' : prev));
  }, []);

  const emitToTerminal = useCallback(
    (text: string, isError = false) => {
      if (!text.trim()) return;
      streamSeqRef.current += 1;
      setStreamEvent({ id: streamSeqRef.current, text, isError });
      const activeTermId =
        useCodeStudioStore.getState().terminalsByBatch[batchId]?.activeSessionId ??
        terminalDock.activeSessionId;
      updateTerminalDockForBatch(batchId, (prev) =>
        appendTerminalLines(prev, activeTermId, text.split('\n')),
      );
    },
    [batchId, terminalDock.activeSessionId, updateTerminalDockForBatch],
  );

  const handleExplicitDownloadClang = useCallback(async () => {
    try {
      await sharedClangToolchainController.downloadToolchain();
      pushSmartToast('Clang WASM toolchain cached locally', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!/cancel|abort/i.test(msg)) {
        pushSmartToast(`Clang WASM download failed: ${msg}`, 'info');
      }
    }
  }, []);

  const handleRunFile = useCallback(
    async (explicitPath?: string) => {
      const ws = workspaceRef.current;
      if (!ws) return;
      const currentGroup = getActiveGroup(layoutRef.current);
      const targetPath = explicitPath ?? currentGroup.activeFilePath ?? ws.activeFilePath;
      const file = ws.files[targetPath];
      if (!file) return;
      if (file.language === 'plaintext') {
        pushSmartToast('Plain text is for notes. Select a code file to run.', 'info');
        return;
      }

      const fileUnifiedLang = inferUnifiedLanguageFromPath(file.path);
      const unifiedMeta = getUnifiedLanguageMeta(fileUnifiedLang);
      markCodingActivity();
      stopWorkerCompiler();
      useLumiPresenceStore.getState().emitLumiEvent('code_running');
      setVictoryBanner(null);

      setHtmlPreviewDoc(null);
      setMobileTab('Output');
      setShowTests(false);
      setTables([]);
      setStdout('');
      setStderr('');
      setCompilerDiagnostics([]);
      setOutputTruncated(false);
      setRuntimeNote(null);

      updateLayout((prev) => ({ ...prev, bottomPanelOpen: true }));

      const result = await executeWithWorkerCompiler({
        language: fileUnifiedLang,
        code: file.content,
        stdin: ws.stdin,
        onStatus: (status, note) => {
          setRuntimeStatus(status);
          if (note) setRuntimeNote(note);
        },
      });

      void pulse.events.add(entry(result.ok ? 'pass' : 'run', file.path, undefined, batchId));
      if (result.ok) void once('first-code', 'First successful run');
      setTables(result.tables ?? []);
      setStdout(result.stdout);
      setStderr(result.stderr);
      if (
        workspaceRef.current?.files[file.path]?.content === file.content &&
        getActiveGroup(layoutRef.current).activeFilePath === file.path
      ) {
        setCompilerDiagnostics(result.diagnostics);
      }
      setOutputTruncated(Boolean(result.truncated));

      if (result.experimentalNotice && !result.ok) {
        updateLayout((prev) => ({
          ...prev,
          bottomPanelOpen: true,
          bottomTab: 'output',
        }));
        setRuntimeNote(unifiedMeta.label + ' worker setup note');
        emitToTerminal(
          [result.stderr, result.experimentalNotice].filter(Boolean).join('\n'),
          true,
        );
        return;
      }

      if (result.diagnostics.some((d) => d.severity === 'error')) {
        useLumiPresenceStore.getState().emitLumiEvent('code_error', 1500);
        updateLayout((prev) => ({
          ...prev,
          bottomPanelOpen: true,
          bottomTab: 'problems',
        }));
        setRuntimeNote(
          `${result.diagnostics.length} compiler diagnostic${result.diagnostics.length === 1 ? '' : 's'}`,
        );
        emitToTerminal(result.stderr || 'Compilation failed.', true);
        return;
      }

      if (
        fileUnifiedLang === 'sql' ||
        layoutRef.current.bottomTab === 'preview' ||
        layoutRef.current.bottomTab === 'stdin'
      ) {
        updateLayout((prev) => ({ ...prev, bottomTab: 'output' }));
      }

      if (result.stdout) emitToTerminal(result.stdout, false);
      if (result.stderr) emitToTerminal(result.stderr, true);

      if (result.timedOut) {
        setRuntimeNote(`Timed out (${result.durationMs}ms)`);
        useLumiPresenceStore.getState().emitLumiEvent('code_error', 1500);
      } else if (result.terminated) {
        setRuntimeNote('Stopped by user');
      } else if (result.ok && !result.stderr) {
        setRuntimeNote(`${unifiedMeta.label} finished in ${result.durationMs}ms`);
        useRetentionStore.setState((s) => ({ xpTotal: s.xpTotal + 10 }));
        const todayStr = new Date().toISOString().slice(0, 10);
        let nextStreak = 1;
        if (typeof window !== 'undefined') {
          const prevDay = window.localStorage.getItem('locus:coding_streak_day');
          const prevCount = Number(window.localStorage.getItem('locus:coding_streak_count') || '0');
          nextStreak = prevDay === todayStr ? Math.max(1, prevCount) : prevCount + 1;
          window.localStorage.setItem('locus:coding_streak_day', todayStr);
          window.localStorage.setItem('locus:coding_streak_count', String(nextStreak));
        }
        setVictoryBanner({ label: `CLEAN RUN · ${result.durationMs}ms`, xp: 10, streak: nextStreak });
        useLumiPresenceStore.getState().emitLumiEvent('code_passed', 2000);
      } else if (result.stderr) {
        useLumiPresenceStore.getState().emitLumiEvent('code_error', 1500);
      }
    },
    [emitToTerminal, getAdapter, markCodingActivity, updateLayout],
  );

  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [testing, setTesting] = useState(false);
  const challengePath = 'src/challenge-' + videoId + '.py';
  const ready = !!workspace;
  useEffect(() => {
    let alive = true;
    setChallenge(null);
    if (launchChallenge && videoId && ready)
      void offlineDb.lessonStudyKits
        .get(batchId + ':' + videoId)
        .then((row) => {
          const code: Challenge | null = row ? JSON.parse(row.codeChallengeJson) : null;
          if (!alive || !code || !workspaceRef.current) return;
          setChallenge(code);
          const created = createWorkspaceFile(
            workspaceRef.current,
            challengePath,
            '# ' + code.prompt.replace(/\n/g, ' ') + '\n' + code.starter,
          );
          setWorkspaceForBatch(batchId, created.workspace);
          void persistImmediately(created.workspace);
          updateLayout((prev) => openFileInGroup(prev, prev.activeGroupId, created.path));
        })
        .catch(() => {});
    return () => {
      alive = false;
    };
  }, [batchId, videoId, ready, challengePath, launchChallenge]);
  async function runCases() {
    const file = workspaceRef.current?.files[challengePath];
    if (!file || !challenge || testing) return;
    setTesting(true);
    updateLayout((prev) => ({
      ...prev,
      bottomPanelOpen: true,
      bottomTab: 'output',
    }));
    setStderr('');
    setTables([]);
    setMobileTab('Output');
    setShowTests(false);
    setStdout('Running tests…');
    const adapter = getAdapter(file.language);
    try {
      let passed = true;
      const report: string[] = [];
      for (const test of challenge.tests) {
        const result = await adapter.execute(
          { code: file.content, stdin: test.stdin, allowRuntimeDownload: true },
          () => {},
        );
        const ok = result.ok && result.stdout.trim() === test.expectedOutput.trim();
        passed = passed && ok;
        report.push(
          [
            ok ? 'PASS' : 'FAIL',
            'input ' + test.stdin,
            'expected ' + test.expectedOutput,
            'received ' + (result.stderr || result.stdout),
          ].join(' · '),
        );
      }
      setStdout(report.join('\n'));
      const totalTests = challenge.tests.length;
      if (passed && totalTests > 0) {
        useRetentionStore.setState((s) => ({ xpTotal: s.xpTotal + 25 }));
        const todayStr = new Date().toISOString().slice(0, 10);
        let nextStreak = 1;
        if (typeof window !== 'undefined') {
          const prevDay = window.localStorage.getItem('locus:coding_streak_day');
          const prevCount = Number(window.localStorage.getItem('locus:coding_streak_count') || '0');
          nextStreak = prevDay === todayStr ? Math.max(1, prevCount) : prevCount + 1;
          window.localStorage.setItem('locus:coding_streak_day', todayStr);
          window.localStorage.setItem('locus:coding_streak_count', String(nextStreak));
        }
        setVictoryBanner({ label: `ALL TESTS PASSED · ${totalTests}/${totalTests}`, xp: 25, streak: nextStreak });
        useLumiPresenceStore.getState().emitLumiEvent('code_passed', 2000);
      } else {
        useLumiPresenceStore.getState().emitLumiEvent('code_error', 1500);
      }
      const video = useBatchStore
        .getState()
        .videosByBatch[batchId]?.find((v) => v.id === videoId);
      if (video) await recordResult(video, { codeTestsPassed: passed });
    } catch (e) {
      setStderr(String(e));
    } finally {
      setTesting(false);
    }
  }
  const handleSelectFile = useCallback(
    (path: string, options?: { groupId?: string; line?: number | null; column?: number }) => {
      const ws = workspaceRef.current;
      if (!ws || !ws.files[path]) return;
      const targetGroupId = options?.groupId ?? layoutRef.current.activeGroupId;

      updateLayout((prev) => openFileInGroup(prev, targetGroupId, path));
      updateWorkspace((prev) => {
        const openTabs = prev.openTabs.includes(path)
          ? prev.openTabs
          : [...prev.openTabs, path];
        return { ...prev, activeFilePath: path, openTabs };
      });

      if (options?.line && options.line > 0) {
        revealSeqRef.current += 1;
        setRevealTargetsByGroup((prev) => ({
          ...prev,
          [targetGroupId]: {
            line: options.line!,
            column: options.column ?? 1,
            seq: revealSeqRef.current,
          },
        }));
      }
    },
    [updateLayout, updateWorkspace],
  );

  const handleCreateFile = useCallback(
    (rawPath: string) => {
      const trimmed = rawPath.trim();
      if (!trimmed) return;
      const ws = workspaceRef.current;
      if (!ws) return;
      const { workspace: nextWs, path } = createWorkspaceFile(ws, trimmed);
      setWorkspaceForBatch(batchId, nextWs);
      void persistImmediately(nextWs);
      updateLayout((prev) => openFileInGroup(prev, prev.activeGroupId, path));
      setNewFilePath('');
      setCreatingFile(false);
    },
    [batchId, persistImmediately, setWorkspaceForBatch, updateLayout],
  );

  useEffect(()=>{
    function run(e:Event){
      if(e.defaultPrevented || !workspace)return
      e.preventDefault()
      void handleRunFile()
    }
    window.addEventListener('lumi-run',run)
    return ()=>window.removeEventListener('lumi-run',run)
  },[workspace,handleRunFile])
  useEffect(()=>{
    if(!workspace||!sessionStorage.getItem('lumi-cpp'))return
    sessionStorage.removeItem('lumi-cpp')
    const path=Object.keys(workspace.files).find(p=>p.endsWith('.cpp'))
    if(path)handleSelectFile(path)
    else handleCreateFile('main.cpp')
  },[workspace,handleSelectFile,handleCreateFile])

  useEffect(() => {
    const loadLang = (language: string) => {
      if (!workspace) return false;
      const meta = getUnifiedLanguageMeta(language);
      const existing = Object.keys(workspace.files).find(
        (p) => inferUnifiedLanguageFromPath(p) === meta.id || p.toLowerCase().endsWith('.' + meta.extension),
      );
      if (existing) {
        handleSelectFile(existing);
      } else {
        const created = createWorkspaceFile(workspace, meta.defaultFilename, meta.starterCode);
        setWorkspaceForBatch(batchId, created.workspace);
        void persistImmediately(created.workspace);
        updateLayout((prev) => openFileInGroup(prev, prev.activeGroupId, created.path));
      }
      return true;
    };
    const unsubs = [
      subscribeLumiBridge('code:run', () => {
        if (!workspace) return false;
        if (isLiveCodesEngine) {
          setLiveCodesRunSeq((n) => n + 1);
        } else {
          void handleRunFile();
        }
        return true;
      }),
      subscribeLumiBridge('code:loadLanguage', ({ language }) => loadLang(language)),
      subscribeLumiBridge('code:loadStarter', ({ language }) => loadLang(language || 'python')),
      subscribeLumiBridge('code:switchMode', ({ mode }) => {
        setEngine(mode === 'codemirror' ? 'Lightweight' : mode === 'monaco' ? 'Monaco' : 'Auto');
        return true;
      }),
    ];
    return () => unsubs.forEach((fn) => fn());
  }, [workspace, isLiveCodesEngine, batchId, persistImmediately, setWorkspaceForBatch, updateLayout, handleRunFile, handleSelectFile]);

  useEffect(() => {
    if (activeFile) {
      rememberCode(
        activeFile.path,
        activeFile.content,
        streamEvent?.isError ? streamEvent.text : JSON.stringify(inlineDiagnostics),
        useAuthStore.getState().user?.id ?? 'local-user',
      );
    }
  }, [activeFile, inlineDiagnostics, streamEvent]);

  // Consume codeStudioStore.openSnippet / codeBridge handoffs cleanly
  useEffect(() => {
    if (!workspace) return;
    if (
      location.pathname !== '/code-studio' &&
      location.pathname !== '/code' &&
      !pendingSnippet
    ) {
      return;
    }
    const storeSnippet = useCodeStudioStore.getState().consumePendingSnippet();
    const legacySnippet = takeSnippet();
    const snippetReq = storeSnippet
      ? (() => {
          const meta = getUnifiedLanguageMeta(storeSnippet.language);
          const slug = storeSnippet.title
            ? storeSnippet.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
            : 'snippet';
          return {
            path: `${slug || 'snippet'}-${Date.now().toString(36).slice(-4)}.${meta.extension}`,
            code: storeSnippet.code,
            meta,
            autoRun: storeSnippet.autoRun ?? false,
          };
        })()
      : legacySnippet
        ? {
            path: legacySnippet.path,
            code: legacySnippet.code,
            meta: getUnifiedLanguageMeta(inferUnifiedLanguageFromPath(legacySnippet.path)),
            autoRun: false,
          }
        : null;

    if (!snippetReq) return;
    const created = createWorkspaceFile(workspace, snippetReq.path, snippetReq.code);
    workspaceRef.current = created.workspace;
    setWorkspaceForBatch(batchId, created.workspace);
    updateLayout((prev) => openFileInGroup(prev, prev.activeGroupId, created.path));
    void persistImmediately(created.workspace);
    setStderr('');
    setStdout('');
    setCompilerDiagnostics([]);
    if (snippetReq.autoRun && snippetReq.meta.engine === 'worker-compiler') {
      void handleRunFile(created.path);
    }
  }, [workspace, pendingSnippet, batchId, handleRunFile, setWorkspaceForBatch, updateLayout, persistImmediately]);

  // Per-lesson Code Along Dexie persistence keyed cleanly by videoId (lessonId)
  const restoredLessonRef = useRef<string | null>(null);
  useEffect(() => {
    if (!workspace || !videoId) return;
    if (restoredLessonRef.current === videoId) return;
    restoredLessonRef.current = videoId;
    void loadLessonCodeAlongSnapshot(videoId).then((saved) => {
      if (!saved || !workspaceRef.current) return;
      const meta = getUnifiedLanguageMeta(saved.language);
      const targetPath = saved.filename || `lesson-${videoId.slice(0, 8)}.${meta.extension}`;
      const existing = workspaceRef.current.files[targetPath];
      const nextWs = existing
        ? updateWorkspaceFileContent(workspaceRef.current, targetPath, saved.code)
        : createWorkspaceFile(workspaceRef.current, targetPath, saved.code).workspace;
      workspaceRef.current = nextWs;
      setWorkspaceForBatch(batchId, nextWs);
      updateLayout((prev) => openFileInGroup(prev, prev.activeGroupId, targetPath));
    });
  }, [workspace, videoId, batchId, setWorkspaceForBatch, updateLayout]);

  useEffect(() => {
    if (!videoId || !activeFile) return;
    const timer = window.setTimeout(() => {
      void saveLessonCodeAlongSnapshot(videoId, {
        language: activeUnifiedLang,
        code: activeFile.content,
        filename: activeFile.path,
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [videoId, activeFile, activeUnifiedLang]);

  const handleSelectUnifiedLanguage = useCallback(
    (rawLang: string) => {
      const meta = getUnifiedLanguageMeta(normalizeUnifiedLanguage(rawLang));
      const ws = workspaceRef.current;
      if (!ws) return;
      setStderr('');
      setStdout('');
      setCompilerDiagnostics([]);
      const existing = Object.keys(ws.files).find(
        (p) => inferUnifiedLanguageFromPath(p) === meta.id || p.toLowerCase().endsWith('.' + meta.extension),
      );
      if (existing) {
        handleSelectFile(existing);
      } else {
        const created = createWorkspaceFile(ws, meta.defaultFilename, meta.starterCode);
        workspaceRef.current = created.workspace;
        setWorkspaceForBatch(batchId, created.workspace);
        updateLayout((prev) => openFileInGroup(prev, prev.activeGroupId, created.path));
        void persistImmediately(created.workspace);
      }
    },
    [batchId, handleSelectFile, persistImmediately, setWorkspaceForBatch, updateLayout],
  );

  const handleResetActiveCode = useCallback(() => {
    if (!activeFile) return;
    setStderr('');
    setStdout('');
    setCompilerDiagnostics([]);
    updateWorkspace((prev) =>
      updateWorkspaceFileContent(prev, activeFile.path, activeUnifiedMeta.starterCode),
    );
    pushSmartToast(`Reset ${activeFile.path} to starter code`, 'info');
  }, [activeFile, activeUnifiedMeta.starterCode, updateWorkspace]);

  const handleCopyActiveCode = useCallback(async () => {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(activeFile.content);
      pushSmartToast('Copied code', 'success');
    } catch {
      pushSmartToast('Clipboard unavailable', 'info');
    }
  }, [activeFile]);

  const handleSaveActiveCode = useCallback(() => {
    if (!workspaceRef.current) return;
    void persistImmediately(workspaceRef.current);
    if (videoId && activeFile) {
      void saveLessonCodeAlongSnapshot(videoId, {
        language: activeUnifiedLang,
        code: activeFile.content,
        filename: activeFile.path,
      });
    }
    pushSmartToast('Saved offline', 'success');
  }, [activeFile, activeUnifiedLang, persistImmediately, videoId]);

  const hasExecutionError = useMemo(
    () =>
      Boolean(stderr.trim()) ||
      combinedProblems.some((diag) => diag.severity === 'error'),
    [stderr, combinedProblems],
  );

  const handleAskAiToDebug = useCallback(() => {
    if (!activeFile) return;
    const errorLines = [
      stderr.trim(),
      ...combinedProblems
        .filter((d) => d.severity === 'error')
        .map((d) => `${d.path}:${d.line}:${d.column}: ${d.message}`),
    ]
      .filter(Boolean)
      .join('\n');

    useCodeStudioStore.getState().setDebugHandoff({
      language: activeUnifiedMeta.label,
      code: activeFile.content,
      error: errorLines || 'Execution failed.',
      filePath: activeFile.path,
    });
    prepareRoute('/ai-studio');
    void navigate({ to: '/ai-studio' });
  }, [activeFile, activeUnifiedMeta.label, combinedProblems, navigate, stderr]);
  useEffect(()=>{
    if(!workspace)return
    const path=new URLSearchParams(location.hash.slice(1)).get('file')
    if(path&&workspace.files[path]){
     history.replaceState(history.state,'',location.pathname+location.search)
     handleSelectFile(path)
    }
  },[workspace,handleSelectFile])
  const handleRenameFile = useCallback(
    (oldPath: string, nextPathRaw: string) => {
      const trimmed = nextPathRaw.trim();
      setRenamingPath(null);
      setRenameDraft('');
      if (!trimmed || trimmed === oldPath) return;
      const ws = workspaceRef.current;
      if (!ws) return;
      const renamed = renameWorkspaceFile(ws, oldPath, trimmed);
      if (renamed === ws) {
        const destination = normalizeStudioPath(trimmed);
        if (destination !== oldPath && ws.files[destination]) {
          pushSmartToast(`A file named ${destination} already exists.`, 'info');
        }
        return;
      }
      const newPath = Object.keys(renamed.files).find((k) => !ws.files[k]);
      setWorkspaceForBatch(batchId, renamed);
      void persistImmediately(renamed);
      if (newPath) {
        updateLayout((prev) => renameFileInLayout(prev, oldPath, newPath));
      }
    },
    [batchId, persistImmediately, setWorkspaceForBatch, updateLayout],
  );

  const handleCloseTabInGroup = useCallback(
    (groupId: string, path: string) => {
      updateLayout((prev) => closeTabInGroup(prev, groupId, path));
    },
    [updateLayout],
  );

  const handleDeleteFile = useCallback(
    (path: string) => {
      const removedFile = workspace?.files[path];
      updateWorkspace((prev) => deleteWorkspaceFile(prev, path), true);
      if (removedFile) {
        pushSmartToast(`Deleted ${path}`, 'info', {
          actionLabel: 'Undo',
          onAction: () => {
            updateWorkspace(
              (prev) => ({
                ...prev,
                files: { ...prev.files, [path]: removedFile },
                activeFilePath: path,
              }),
              true,
            );
          },
        });
      }
    },
    [updateWorkspace, workspace?.files],
  );

  const handleSplitGroup = useCallback(
    (direction: EditorSplitDirection, sourceGroupId?: string, targetPath?: string) => {
      updateLayout((prev) => splitEditorGroup(prev, direction, sourceGroupId, targetPath));
    },
    [updateLayout],
  );

  const handleCloseGroup = useCallback(
    (groupId: string) => {
      updateLayout((prev) => closeEditorGroup(prev, groupId));
    },
    [updateLayout],
  );

  const handleFormatActiveEditor = useCallback(() => {
    const groupId = layoutRef.current.activeGroupId;
    setFormatSeqByGroup((prev) => ({
      ...prev,
      [groupId]: (prev[groupId] ?? 0) + 1,
    }));
  }, []);

  const handleCreateTerminalSession = useCallback(() => {
    updateLayout((prev) => ({
      ...prev,
      bottomPanelOpen: true,
      bottomTab: 'terminal',
    }));
    updateTerminalDockForBatch(batchId, (prev) => createTerminalSession(prev));
  }, [batchId, updateLayout, updateTerminalDockForBatch]);

  const handleSaveSnapshot = useCallback(async () => {
    if (!activeFile) return;
    const snap: CodeLabSnapshotRecord = {
      id: `snap-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      fileId: snapshotScopeId,
      label: `${activeFile.path} · ${new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })}`,
      language: activeFile.language,
      code: activeFile.content,
      createdAt: Date.now(),
    };
    await saveCodeLabSnapshot(snap);
    const updated = await listCodeLabSnapshots(snapshotScopeId);
    setSnapshots(updated);
    pushSmartToast(`Saved snapshot for ${activeFile.path}`, 'success');
  }, [activeFile, snapshotScopeId]);

  const handleExportZip = useCallback(async () => {
    const ws = workspaceRef.current;
    if (!ws) return;
    const blob = await buildWorkspaceZipBlob(ws);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    const slug = (courseTitle || 'course')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    anchor.download = `${slug || 'locus'}-code-studio.zip`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    pushSmartToast('Exported workspace ZIP locally', 'success');
  }, [courseTitle]);

  const resolvedWorkspaceIds = useMemo(() => {
    if (workspaceIds.length > 0) return workspaceIds;
    return activeWorkspaceId !== 'all' ? [activeWorkspaceId] : [];
  }, [workspaceIds, activeWorkspaceId]);

  const handleSaveSnippetToNotes = useCallback(async () => {
    if (!activeFile || !videoId) {
      pushSmartToast('Select a lecture to link this snippet to notes.', 'info');
      return;
    }
    const stampedSec = Math.max(0, Math.floor(currentTimeSec));
    const fenceLang = mapToMonacoLanguage(activeFile.language, activeFile.path);
    const snippet = activeFile.content.trim().slice(0, 2200);
    const md = `[${formatTimestamp(stampedSec)}] **Code Studio · \`${activeFile.path}\`**\n\n\`\`\`${fenceLang}\n${snippet}\n\`\`\``;
    await addVideoNote({
      batchId,
      videoId,
      workspaceIds: resolvedWorkspaceIds,
      timestampSec: stampedSec,
      contentMd: md,
      isRevisionFlagged: false,
    });
    pushSmartToast(`Saved ${activeFile.path} to lecture notes`, 'success');
  }, [activeFile, addVideoNote, batchId, currentTimeSec, resolvedWorkspaceIds, videoId]);

  const handleFlagSnippetForRevision = useCallback(async () => {
    if (!activeFile || !videoId) {
      pushSmartToast('Select a lecture to flag this code for revision.', 'info');
      return;
    }
    const stampedSec = Math.max(0, Math.floor(currentTimeSec));
    const preview = activeFile.content.split('\n').slice(0, 6).join(' ').trim().slice(0, 180);
    await flagToRevisionQueue({
      batchId,
      videoId,
      videoTitle: videoTitle || courseTitle,
      workspaceIds: resolvedWorkspaceIds,
      timestampSec: stampedSec,
      excerpt: `Code Studio (${activeFile.path}): ${preview}`,
      priority: 'high',
    });
    pushSmartToast(`Flagged ${activeFile.path} to Revision Queue`, 'success');
  }, [
    activeFile,
    batchId,
    courseTitle,
    currentTimeSec,
    flagToRevisionQueue,
    resolvedWorkspaceIds,
    videoId,
    videoTitle,
  ]);

  const handleGitUpdated = useCallback(
    (
      nextGitEntries: Record<string, string>,
      branch: string,
      checkedOutFiles?: Record<string, string>,
    ) => {
      setGitBranch(branch);
      updateWorkspace((prev) => {
        let nextFiles = prev.files;
        let nextActive = prev.activeFilePath;
        let nextTabs = prev.openTabs;
        if (checkedOutFiles && Object.keys(checkedOutFiles).length > 0) {
          const rebuilt: Record<string, CodeStudioFile> = {};
          const now = Date.now();
          for (const [path, content] of Object.entries(checkedOutFiles)) {
            rebuilt[path] = {
              path,
              language: inferLanguageFromPath(path),
              content,
              updatedAt: now,
            };
          }
          nextFiles = rebuilt;
          if (!rebuilt[nextActive]) {
            nextActive = Object.keys(rebuilt)[0] ?? '';
          }
          nextTabs = nextTabs.filter((t) => Boolean(rebuilt[t]));
          if (nextTabs.length === 0 && nextActive) nextTabs = [nextActive];
        }
        return {
          ...prev,
          files: nextFiles,
          activeFilePath: nextActive,
          openTabs: nextTabs,
          gitEntries: nextGitEntries,
          updatedAt: Date.now(),
        };
      }, true);
    },
    [updateWorkspace],
  );

  const handleTerminalCommand = useCallback(
    async (rawCmd: string) => {
      const ws = workspaceRef.current;
      if (!ws) return { lines: ['Workspace loading...'] };
      markCodingActivity();

      return executeStudioTerminalCommand(rawCmd, {
        workspace: ws,
        onCreateFile: (path) => handleCreateFile(path),
        onDeleteFile: (path) => handleDeleteFile(path),
        onSelectFile: (path) => handleSelectFile(path),
        onRunFile: async (path) => {
          await handleRunFile(path);
        },
        onGitStatus: async () => {
          const summary = await ensureAndInspectGitRepo(ws.files, ws.gitEntries);
          handleGitUpdated(summary.gitEntries, summary.branch);
          if (summary.changes.length === 0) {
            return `On branch ${summary.branch}\nnothing to commit, working tree clean`;
          }
          return [
            `On branch ${summary.branch}`,
            ...summary.changes.map((c) => `  ${c.status.padEnd(10)} ${c.path}`),
          ].join('\n');
        },
        onGitLog: async () => {
          const summary = await ensureAndInspectGitRepo(ws.files, ws.gitEntries);
          handleGitUpdated(summary.gitEntries, summary.branch);
          if (summary.commits.length === 0) return 'No commits yet.';
          return summary.commits.map((c) => `${c.shortOid} ${c.message}`).join('\n');
        },
        onGitCommit: async (message) => {
          const { summary, oid } = await commitAllWorkspaceChanges(
            ws.files,
            ws.gitEntries,
            message,
          );
          handleGitUpdated(summary.gitEntries, summary.branch);
          return `[${summary.branch} ${oid.slice(0, 7)}] ${message}`;
        },
        onGitBranch: async (branchName) => {
          if (!branchName) {
            const summary = await ensureAndInspectGitRepo(ws.files, ws.gitEntries);
            handleGitUpdated(summary.gitEntries, summary.branch);
            return summary.branches
              .map((b) => (b === summary.branch ? `* ${b}` : `  ${b}`))
              .join('\n');
          }
          const { summary, checkedOutFiles } = await switchOrCreateGitBranch(
            ws.files,
            ws.gitEntries,
            branchName,
            true,
          );
          handleGitUpdated(summary.gitEntries, summary.branch, checkedOutFiles);
          return `Switched to a new branch '${summary.branch}'`;
        },
      });
    },
    [
      handleCreateFile,
      handleDeleteFile,
      handleGitUpdated,
      handleRunFile,
      handleSelectFile,
      markCodingActivity,
    ],
  );

  // Scoped, configurable, conflict-safe workbench keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (overlayMode !== 'none') return;

      // In integrated mode inside BatchPlayer, only activate shortcuts when focus is inside Code Studio
      if (mode === 'integrated') {
        const root = rootRef.current;
        const target = event.target as Node | null;
        if (!root || !target || !root.contains(target)) {
          return;
        }
      }

      if (event.key === 'F1' || matchesShortcutChord(event, shortcuts['command-palette'])) {
        event.preventDefault();
        event.stopPropagation();
        setOverlayMode('palette');
        return;
      }

      if (matchesShortcutChord(event, shortcuts['quick-open'])) {
        event.preventDefault();
        event.stopPropagation();
        setOverlayMode('quick-open');
        return;
      }

      if (matchesShortcutChord(event, shortcuts['search-files'])) {
        event.preventDefault();
        event.stopPropagation();
        updateLayout((prev) => ({
          ...prev,
          sidebarOpen: true,
          sidebarTab: 'search',
        }));
        return;
      }

      if (matchesShortcutChord(event, shortcuts['split-vertical'])) {
        event.preventDefault();
        event.stopPropagation();
        handleSplitGroup('vertical');
        return;
      }

      if (matchesShortcutChord(event, shortcuts['split-horizontal'])) {
        event.preventDefault();
        event.stopPropagation();
        handleSplitGroup('horizontal');
        return;
      }

      if (matchesShortcutChord(event, shortcuts['toggle-sidebar'])) {
        event.preventDefault();
        event.stopPropagation();
        updateLayout((prev) => ({ ...prev, sidebarOpen: !prev.sidebarOpen }));
        return;
      }

      if (matchesShortcutChord(event, shortcuts['toggle-bottom-panel'])) {
        event.preventDefault();
        event.stopPropagation();
        updateLayout((prev) => ({
          ...prev,
          bottomPanelOpen: !prev.bottomPanelOpen,
        }));
        return;
      }

      if (matchesShortcutChord(event, shortcuts['format-document'])) {
        event.preventDefault();
        event.stopPropagation();
        handleFormatActiveEditor();
        return;
      }

      if (matchesShortcutChord(event, shortcuts['new-terminal'])) {
        event.preventDefault();
        event.stopPropagation();
        handleCreateTerminalSession();
        return;
      }

      if (matchesShortcutChord(event, shortcuts['run-code'])) {
        event.preventDefault();
        event.stopPropagation();
        void handleRunFile();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleCreateTerminalSession,
    handleFormatActiveEditor,
    handleRunFile,
    handleSplitGroup,
    mode,
    overlayMode,
    shortcuts,
    updateLayout,
  ]);

  // Drag & Drop handlers for independent editor groups & draggable tabs
  const parseDragPayload = (event: DragEvent): TabDragPayload | null => {
    try {
      const raw = event.dataTransfer.getData(TAB_DRAG_MIME);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<TabDragPayload>;
      if (typeof parsed.filePath !== 'string' || !parsed.filePath) return null;
      return {
        fromGroupId: typeof parsed.fromGroupId === 'string' ? parsed.fromGroupId : null,
        filePath: parsed.filePath,
      };
    } catch {
      return null;
    }
  };

  const handleTabDragStart = (
    event: DragEvent,
    fromGroupId: string | null,
    filePath: string,
  ) => {
    const payload: TabDragPayload = { fromGroupId, filePath };
    event.dataTransfer.setData(TAB_DRAG_MIME, JSON.stringify(payload));
    event.dataTransfer.effectAllowed = 'move';
  };

  const handleDropOnGroup = (event: DragEvent, targetGroupId: string, targetIndex?: number) => {
    event.preventDefault();
    event.stopPropagation();
    setDragOverGroupId(null);
    setDragOverTabKey(null);
    const payload = parseDragPayload(event);
    if (!payload) return;
    if (payload.fromGroupId) {
      updateLayout((prev) =>
        moveOrReorderTab(
          prev,
          payload.fromGroupId!,
          targetGroupId,
          payload.filePath,
          targetIndex,
        ),
      );
    } else {
      handleSelectFile(payload.filePath, { groupId: targetGroupId });
    }
  };

  const paletteCommands: StudioPaletteCommand[] = useMemo(
    () => [
      {
        id: 'run-active',
        category: 'Run',
        label: 'Run Active File',
        shortcutId: 'run-code',
        keywords: 'execute compile worker',
        run: () => void handleRunFile(),
      },
      {
        id: 'stop-run',
        category: 'Run',
        label: 'Stop Active Execution',
        keywords: 'terminate cancel kill worker',
        run: stopActiveRun,
      },
      {
        id: 'quick-open',
        category: 'File',
        label: 'Quick Open Workspace File',
        shortcutId: 'quick-open',
        keywords: 'goto file jump line',
        run: () => setOverlayMode('quick-open'),
      },
      {
        id: 'new-file',
        category: 'File',
        label: 'New File in Workspace',
        keywords: 'create touch',
        run: () => {
          updateLayout((prev) => ({
            ...prev,
            sidebarOpen: true,
            sidebarTab: 'explorer',
          }));
          setCreatingFile(true);
        },
      },
      {
        id: 'search-files',
        category: 'Search',
        label: 'Search Across Workspace Files',
        shortcutId: 'search-files',
        keywords: 'grep find regex',
        run: () =>
          updateLayout((prev) => ({
            ...prev,
            sidebarOpen: true,
            sidebarTab: 'search',
          })),
      },
      {
        id: 'split-vertical',
        category: 'Editor',
        label: 'Split Editor Vertically (Side-by-Side)',
        shortcutId: 'split-vertical',
        keywords: 'pane group columns',
        run: () => handleSplitGroup('vertical'),
      },
      {
        id: 'split-horizontal',
        category: 'Editor',
        label: 'Split Editor Horizontally (Top / Bottom)',
        shortcutId: 'split-horizontal',
        keywords: 'pane group rows',
        run: () => handleSplitGroup('horizontal'),
      },
      {
        id: 'toggle-word-wrap',
        category: 'Editor',
        label: layout.editorPrefs.wordWrap ? 'Disable Word Wrap' : 'Enable Word Wrap',
        run: () =>
          updateLayout((prev) => ({
            ...prev,
            editorPrefs: {
              ...prev.editorPrefs,
              wordWrap: !prev.editorPrefs.wordWrap,
            },
          })),
      },
      {
        id: 'toggle-minimap',
        category: 'Editor',
        label: layout.editorPrefs.minimap ? 'Hide Minimap' : 'Show Minimap',
        run: () =>
          updateLayout((prev) => ({
            ...prev,
            editorPrefs: {
              ...prev.editorPrefs,
              minimap: !prev.editorPrefs.minimap,
            },
          })),
      },
      {
        id: 'format-doc',
        category: 'Editor',
        label: 'Format Active Editor Document',
        shortcutId: 'format-document',
        run: handleFormatActiveEditor,
      },
      {
        id: 'toggle-sidebar',
        category: 'View',
        label: layout.sidebarOpen ? 'Hide Sidebar' : 'Show Sidebar',
        shortcutId: 'toggle-sidebar',
        run: () => updateLayout((prev) => ({ ...prev, sidebarOpen: !prev.sidebarOpen })),
      },
      {
        id: 'toggle-bottom',
        category: 'View',
        label: layout.bottomPanelOpen ? 'Hide Bottom Panel' : 'Show Bottom Panel',
        shortcutId: 'toggle-bottom-panel',
        run: () =>
          updateLayout((prev) => ({
            ...prev,
            bottomPanelOpen: !prev.bottomPanelOpen,
          })),
      },
      {
        id: 'new-terminal',
        category: 'Terminal',
        label: 'Create New Terminal Session',
        shortcutId: 'new-terminal',
        run: handleCreateTerminalSession,
      },
      {
        id: 'open-git',
        category: 'Git',
        label: 'Open Source Control (Local Git)',
        run: () =>
          updateLayout((prev) => ({
            ...prev,
            sidebarOpen: true,
            sidebarTab: 'git',
          })),
      },
      {
        id: 'open-runtimes',
        category: 'Runtime',
        label: 'Open Runtimes & Clang WASM Manager',
        keywords: 'c cpp wasm download cache verify',
        run: () =>
          updateLayout((prev) => ({
            ...prev,
            sidebarOpen: true,
            sidebarTab: 'runtimes',
          })),
      },
      {
        id: 'download-clang',
        category: 'Runtime',
        label: 'Download C/C++ Clang WASM Toolchain (Experimental)',
        keywords: 'clang llvm c cpp wasm',
        run: () => {
          updateLayout((prev) => ({
            ...prev,
            sidebarOpen: true,
            sidebarTab: 'runtimes',
          }));
          void handleExplicitDownloadClang();
        },
      },
      {
        id: 'save-snapshot',
        category: 'Workspace',
        label: 'Capture File Snapshot',
        run: () => void handleSaveSnapshot(),
      },
      {
        id: 'export-zip',
        category: 'Workspace',
        label: 'Export Workspace as ZIP',
        run: () => void handleExportZip(),
      },
      {
        id: 'configure-shortcuts',
        category: 'Preferences',
        label: 'Configure Keyboard Shortcuts',
        keywords: 'keybindings hotkeys conflict',
        run: () => setOverlayMode('shortcuts'),
      },
    ],
    [
      handleCreateTerminalSession,
      handleExplicitDownloadClang,
      handleExportZip,
      handleFormatActiveEditor,
      handleRunFile,
      handleSaveSnapshot,
      handleSplitGroup,
      layout.bottomPanelOpen,
      layout.editorPrefs.minimap,
      layout.editorPrefs.wordWrap,
      layout.sidebarOpen,
      stopActiveRun,
      updateLayout,
    ],
  );

  const sortedPaths = useMemo(
    () => (workspace ? listSortedWorkspacePaths(workspace) : []),
    [workspace],
  );

  if (!workspace || !activeFile) {
    return (
      <div className="flex h-[320px] items-center justify-center text-xs text-[var(--text-muted)]">
        Loading Code Studio workspace...
      </div>
    );
  }

  const languagePicker = (
    <select
      aria-label="Language"
      data-testid="unified-language-picker"
      value={activeUnifiedLang}
      onChange={(e) => handleSelectUnifiedLanguage(e.target.value)}
      className="h-7 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs font-medium text-[var(--text-primary)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
    >
      <optgroup label="DSA & Systems">
        {UNIFIED_CODE_LANGUAGES.filter((l) => l.group === 'DSA & Systems').map((l) => (
          <option key={l.id} value={l.id}>
            {l.label}
          </option>
        ))}
      </optgroup>
      <optgroup label="Web & Extended">
        {UNIFIED_CODE_LANGUAGES.filter((l) => l.group === 'Web & Extended').map((l) => (
          <option key={l.id} value={l.id}>
            {l.label}
          </option>
        ))}
      </optgroup>
    </select>
  );
  const engineToggle = null;
  const runner = (
    <StudioTestRunner
      key={batchId}
      scope={batchId}
      file={activeFile}
      disabled={testing || isRunning}
    />
  );
  const resultTables = tables.map(({ columns, values }, i) => (
    <div key={i} className="mb-3 max-w-full overflow-auto">
      <table className="w-full whitespace-nowrap text-left text-xs">
        <thead className="bg-[var(--bg-elevated)] text-[var(--accent-primary)]">
          <tr>
            {columns.map((c, j) => (
              <th className="px-3 py-2" key={j}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {values.map((row, j) => (
            <tr key={j} className="border-b border-[var(--border-subtle)]">
              {row.map((cell, k) => (
                <td key={k} className="px-3 py-1.5">
                  {String(cell ?? 'NULL')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ));
  const activeGroupIndex = Math.max(
    0,
    layout.groups.findIndex((g) => g.id === activeGroup.id),
  );

  return (
    <div
      ref={rootRef} data-zen="code" data-course={batchId}
      tabIndex={-1}
      data-testid={`batch-code-studio-${mode}`}
      className={cn(
        'flex flex-col overflow-hidden bg-[var(--bg-surface)] text-[var(--text-primary)] focus:outline-none',
        mode === 'integrated'
          ? 'min-h-[520px]'
          : mode === 'focus'
            ? 'h-full w-full rounded-locus-md border border-[var(--border-subtle)]'
            : 'studio-workbench rounded-locus-sm border border-[var(--border-subtle)]',
      )}
    >
      {/* Storage Safety Warning Banner (hidden when healthy) */}
      {storageError ? (
        <div
          role="alert"
          data-testid="studio-storage-error-banner"
          className="flex items-center justify-between gap-2 border-b border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 [[data-mode=extra-dark]_&]:text-rose-200"
        >
          <div className="flex min-w-0 items-center gap-2">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{storageError}</span>
          </div>
          <button
            type="button"
            onClick={() => setStorageError(null)}
            aria-label="Dismiss storage alert"
            className="rounded p-0.5 hover:bg-rose-500/20"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {!desktop ? (
        <div
          className="flex min-h-0 min-w-0 flex-1 flex-col text-xs"
          onKeyDown={(e) => e.stopPropagation()}
        >
          <nav className="sticky top-0 z-20 bg-[var(--bg-surface)] grid shrink-0 grid-cols-4 border-t border-[var(--border-subtle)] p-1">
            {['Code', 'Tests', 'Output', 'Files'].map((tab) => (
              <button
                type="button"
                aria-pressed={mobileTab === tab}
                className="h-10 rounded-locus-sm font-medium aria-pressed:bg-[var(--bg-elevated)] aria-pressed:text-[var(--accent-primary)]"
                key={tab}
                onClick={() => setMobileTab(tab)}
              >
                {tab}
              </button>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-1 border-b border-[var(--border-subtle)] p-1.5">
            {languagePicker}
            <Revisit course={batchId} path={activeFile.path} />
            <button
              type="button"
              data-testid="mobile-code-run-btn"
              className="locus-accent-btn h-9 shrink-0 rounded-locus-xs px-2.5 font-semibold"
              onClick={() => {
                if (isLiveCodesEngine) {
                  setStderr('');
                  setLiveCodesRunSeq((n) => n + 1);
                } else if (isRunning) {
                  stopActiveRun();
                } else {
                  void handleRunFile();
                }
              }}
            >
              {isRunning ? 'Stop' : '▶ Run'}
            </button>
            {activeUnifiedMeta.supportsTests && (
              <button
                type="button"
                className="h-9 shrink-0 rounded-locus-xs bg-[var(--bg-elevated)] px-2"
                onClick={() => setMobileTab('Tests')}
              >
                ✓ Test
              </button>
            )}
          </div>
          <div className={cn('min-h-0 flex-1', mobileTab !== 'Code' && 'hidden')}>
            {isLiveCodesEngine ? (
              <Suspense
                fallback={
                  <div className="flex h-full min-h-[280px] items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                    <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
                    <span>Loading live preview…</span>
                  </div>
                }
              >
                <LazyLiveCodesRunner
                  language={activeUnifiedLang}
                  code={activeFile.content}
                  runTriggerSeq={liveCodesRunSeq}
                  onCodeChange={(nextContent) => {
                    markCodingActivity();
                    updateWorkspace((prev) =>
                      updateWorkspaceFileContent(prev, activeFile.path, nextContent),
                    );
                  }}
                  onRuntimeError={(errText) => setStderr(errText)}
                />
              </Suspense>
            ) : (
              <HybridCodeEditor
                mode={engine}
                workspaceScope={batchId}
                value={activeFile.content}
                path={activeFile.path}
                language={mapToMonacoLanguage(activeFile.language, activeFile.path)}
                diagnostics={inlineDiagnostics}
                formatSeq={formatSeqByGroup[activeGroup.id] ?? 0}
                onChange={(text) => {
                  markCodingActivity();
                  updateWorkspace((prev) =>
                    updateWorkspaceFileContent(prev, activeFile.path, text),
                  );
                }}
                onRun={() => {
                  if (!isRunning) void handleRunFile();
                }}
                onSave={() => void persistImmediately(workspace)}
              />
            )}
          </div>
          <div className={cn('min-h-0 flex-1', mobileTab !== 'Tests' && 'hidden')}>
            {challenge && (
              <button className="study-chip" disabled={testing} onClick={() => void runCases()}>
                Run lesson tests
              </button>
            )}
            {runner}
          </div>
          {mobileTab === 'Output' && (
            <div
              data-testid="code-lab-output"
              className="min-h-0 flex-1 overflow-auto p-3 font-mono"
            >
              <p className="mb-2 text-[var(--text-muted)]">
                {runtimeNote || 'Run the active file to see output.'}
              </p>
              {tables.length ? (
                resultTables
              ) : (
                <pre className="whitespace-pre-wrap break-all">{stdout}</pre>
              )}
              <pre className="whitespace-pre-wrap break-all text-rose-500">{stderr}</pre>
              {hasExecutionError && (
                <button
                  type="button"
                  onClick={handleAskAiToDebug}
                  className="my-2 inline-flex h-7 items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 text-[11px] font-semibold text-[var(--accent-primary)]"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ask AI to Debug</span>
                </button>
              )}
              {outputTruncated && <p>Output truncated</p>}
              {activeFile.language === 'html-css' && htmlPreviewDoc && (
                <iframe
                  title="Preview"
                  sandbox="allow-scripts"
                  className="h-64 w-full"
                  srcDoc={htmlPreviewDoc}
                />
              )}
              <label>
                Standard input
                <textarea
                  className="mt-1 block w-full rounded bg-[var(--bg-input)] p-2"
                  value={workspace.stdin}
                  onChange={(e) =>
                    updateWorkspace((prev) => ({
                      ...prev,
                      stdin: e.target.value,
                    }))
                  }
                />
              </label>
            </div>
          )}
          {mobileTab === 'Files' && (
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {engineToggle}<Revisit course={batchId} path={activeFile.path}/>
                <button onClick={handleFormatActiveEditor}>Format</button>
                {onBackToCourse && <button onClick={onBackToCourse}>Course</button>}
                {onExitFocus && mode === 'focus' && (
                  <button onClick={onExitFocus}>Exit Focus</button>
                )}
              </div>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (newFilePath.trim()) {
                    handleCreateFile(newFilePath);
                    setMobileTab('Code');
                  }
                }}
              >
                <input
                  aria-label="New file name"
                  className="min-w-0 flex-1 rounded bg-[var(--bg-input)] p-2"
                  placeholder="e.g. students.sql"
                  value={newFilePath}
                  onChange={(e) => setNewFilePath(e.target.value)}
                />
                <button>+ New file</button>
              </form>
              <StudioFileTree paths={sortedPaths} active={activeFile.path}>{(path, name) => (
                <div
                  key={path}
                  className="flex min-w-0 flex-1 items-center gap-1"
                >
                  <button
                    title={path} aria-label={path} className="min-w-0 flex-1 truncate py-2 text-left"
                    onClick={() => {
                      handleSelectFile(path);
                      setMobileTab('Code');
                    }}
                  >
                    {name}
                  </button>
                  <button aria-label={'Delete ' + path} onClick={() => handleDeleteFile(path)}>
                    Delete
                  </button>
                </div>
              )}</StudioFileTree>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Top Workbench Header Bar */}
          <div className="studio-controls locus-cq-studio-bar flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              {mode === 'standalone' && onBackToCourse ? (
                <button
                  type="button"
                  data-testid="studio-back-to-course-btn"
                  onClick={onBackToCourse}
                  className="inline-flex h-7 items-center gap-1 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11px] font-medium text-[var(--text-secondary)] whitespace-nowrap shrink-0 transition hover:text-[var(--text-primary)]"
                >
                  <ArrowLeft className="h-3 w-3" aria-hidden="true" />
                  <span>Course</span>
                </button>
              ) : null}

              <button
                type="button"
                data-testid="studio-toggle-sidebar-btn"
                onClick={() =>
                  updateLayout((prev) => ({
                    ...prev,
                    sidebarOpen: !prev.sidebarOpen || prev.sidebarTab !== 'explorer',
                    sidebarTab: 'explorer',
                  }))
                }
                title={`Toggle Sidebar (${formatChordForDisplay(shortcuts['toggle-sidebar'])})`}
                className={cn(
                  'inline-flex h-7 items-center gap-1 rounded-locus-xs border px-2 text-[11px] font-medium whitespace-nowrap shrink-0 transition',
                  layout.sidebarOpen
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                <FolderTree className="h-3 w-3" aria-hidden="true" />
                <span>Explorer</span>
              </button>

              <button
                type="button"
                data-testid="studio-open-quick-open-btn"
                onClick={() => setOverlayMode('quick-open')}
                title={`Quick Open (${formatChordForDisplay(shortcuts['quick-open'])})`}
                className="inline-flex h-7 items-center gap-1.5 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 font-mono text-[11px] text-[var(--text-secondary)] whitespace-nowrap shrink-0 transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                <Search className="h-3 w-3 text-[var(--text-muted)]" aria-hidden="true" />
                <span className="max-w-[140px] truncate">{activeFile.path}</span>
                <kbd className="hidden rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1 text-[9px] text-[var(--text-muted)] md:inline">
                  {formatChordForDisplay(shortcuts['quick-open'])}
                </kbd>
              </button>

              <button
                type="button"
                data-testid="studio-open-palette-btn"
                onClick={() => setOverlayMode('palette')}
                title={`Command Palette (${formatChordForDisplay(shortcuts['command-palette'])})`}
                aria-label="Open Command Palette"
                className="inline-flex h-7 items-center gap-1 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11px] font-medium text-[var(--text-secondary)] whitespace-nowrap shrink-0 transition hover:text-[var(--text-primary)]"
              >
                <Command className="h-3 w-3" aria-hidden="true" />
                <span className="cq-studio-label">Commands</span>
              </button>

              {mode !== 'integrated' ? (
                <div className="cq-studio-meta ml-1 min-w-0 items-center gap-1.5">
                  <Code2
                    className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]"
                    aria-hidden="true"
                  />
                  <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                    {courseTitle}
                  </span>
                  {videoTitle ? (
                    <span className="truncate text-xs text-[var(--text-muted)]">
                      · {videoTitle}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <HeaderOverflowMenu
                label="Workbench actions"
                testId="studio-commands-overflow"
                items={(
                  [
                    {
                      id: 'format',
                      label: 'Format Active File',
                      icon: <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />,
                      onSelect: handleFormatActiveEditor,
                    },
                    ...(videoId
                      ? [
                          {
                            id: 'save-note',
                            label: 'Save Snippet to Notes',
                            icon: <NotebookPen className="h-3.5 w-3.5" aria-hidden="true" />,
                            testId: 'studio-save-to-notes-btn',
                            onSelect: () => void handleSaveSnippetToNotes(),
                          },
                          {
                            id: 'flag-revision',
                            label: 'Flag to Revision Queue',
                            icon: <Flag className="h-3.5 w-3.5" aria-hidden="true" />,
                            testId: 'studio-flag-revision-btn',
                            onSelect: () => void handleFlagSnippetForRevision(),
                          },
                        ]
                      : []),
                    {
                      id: 'snapshot',
                      label: 'Save Local Snapshot',
                      icon: <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />,
                      testId: 'studio-snapshot-btn',
                      onSelect: () => void handleSaveSnapshot(),
                    },
                    {
                      id: 'export-zip',
                      label: 'Export Workspace ZIP',
                      icon: <Download className="h-3.5 w-3.5" aria-hidden="true" />,
                      testId: 'studio-export-zip-btn',
                      dividerBefore: true,
                      onSelect: () => void handleExportZip(),
                    },
                  ] satisfies HeaderOverflowItem[]
                )}
              />

              {/* Mode Switches: AI Copilot, Focus & Standalone */}
              <button
                type="button"
                data-testid="studio-copilot-toggle-btn"
                aria-pressed={copilotOpen}
                onClick={() => setCopilotOpen((prev) => !prev)}
                className={cn(
                  'inline-flex h-7 items-center gap-1 rounded-locus-xs border px-2 text-[11px] font-medium whitespace-nowrap shrink-0 transition',
                  copilotOpen
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                <span>AI Copilot</span>
              </button>
              {mode === 'integrated' && onEnterFocus ? (
                <button
                  type="button"
                  data-testid="studio-enter-focus-btn"
                  onClick={onEnterFocus}
                  title="Expand to Focus Split Studio (preserves editor groups & state)"
                  className="inline-flex h-7 items-center gap-1 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11px] font-medium text-[var(--text-secondary)] whitespace-nowrap shrink-0 transition hover:text-[var(--text-primary)]"
                >
                  <Maximize2 className="h-3 w-3" aria-hidden="true" />
                  <span className="cq-studio-label">Focus</span>
                </button>
              ) : null}

              {mode === 'focus' && onExitFocus ? (
                <button
                  type="button"
                  data-testid="studio-exit-focus-btn"
                  onClick={onExitFocus}
                  className="inline-flex h-7 items-center gap-1 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] whitespace-nowrap shrink-0 transition hover:text-[var(--text-primary)]"
                >
                  <Minimize2 className="h-3 w-3" aria-hidden="true" />
                  <span>Exit Focus</span>
                </button>
              ) : null}

              {mode !== 'standalone' && onOpenStandalone ? (
                <button
                  type="button"
                  data-testid="studio-open-standalone-btn"
                  onClick={onOpenStandalone}
                  title="Launch Standalone Code Studio (preserves editor groups & state)"
                  className="inline-flex h-7 items-center gap-1 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11px] font-medium text-[var(--text-secondary)] whitespace-nowrap shrink-0 transition hover:border-[var(--accent-border)] hover:text-[var(--accent-primary)]"
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  <span className="cq-studio-label">Studio</span>
                </button>
              ) : null}

              {languagePicker}

              <button
                type="button"
                data-testid="studio-copy-code-btn"
                onClick={() => void handleCopyActiveCode()}
                title="Copy code"
                className="inline-flex h-7 items-center gap-1 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11px] font-medium text-[var(--text-secondary)] whitespace-nowrap shrink-0 transition hover:text-[var(--text-primary)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
              >
                <Copy className="h-3 w-3" aria-hidden="true" />
                <span className="cq-studio-label">Copy</span>
              </button>

              <button
                type="button"
                data-testid="studio-reset-code-btn"
                onClick={handleResetActiveCode}
                title="Reset to starter"
                className="inline-flex h-7 items-center gap-1 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11px] font-medium text-[var(--text-secondary)] whitespace-nowrap shrink-0 transition hover:text-[var(--text-primary)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span className="cq-studio-label">Reset</span>
              </button>

              <button
                type="button"
                data-testid="studio-save-code-btn"
                onClick={handleSaveActiveCode}
                title="Save workspace"
                className="inline-flex h-7 items-center gap-1 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11px] font-medium text-[var(--text-secondary)] whitespace-nowrap shrink-0 transition hover:text-[var(--text-primary)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
              >
                <Save className="h-3 w-3" aria-hidden="true" />
                <span className="cq-studio-label">Save</span>
              </button>

              {engineToggle}<Revisit course={batchId} path={activeFile.path}/>

              {/* Unified Run / Stop (Invisible Auto-Routing) */}
              {isRunning ? (
                <button
                  type="button"
                  data-testid="code-lab-stop-btn"
                  onClick={stopActiveRun}
                  className="inline-flex h-7 items-center gap-1.5 rounded-locus-xs border border-rose-500/40 bg-rose-500/15 px-2.5 text-xs font-semibold text-rose-600 whitespace-nowrap shrink-0 [[data-mode=extra-dark]_&]:text-rose-300"
                >
                  <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                  <span>Stop</span>
                </button>
              ) : (
                <>
                  {challenge && (
                    <button
                      className="study-chip"
                      disabled={testing}
                      onClick={() => void runCases()}
                    >
                      {testing ? 'Testing…' : 'Run tests'}
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="code-lab-run-btn"
                    disabled={testing}
                    onClick={() => {
                      if (isLiveCodesEngine) {
                        setStderr('');
                        setLiveCodesRunSeq((n) => n + 1);
                      } else {
                        void handleRunFile();
                      }
                    }}
                    title={`Run Active File (${formatChordForDisplay(shortcuts['run-code'])})`}
                    className="locus-accent-btn inline-flex h-7 items-center gap-1.5 rounded-locus-xs px-3 text-xs font-semibold whitespace-nowrap shrink-0 transition"
                  >
                    <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                    <span>Run</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Main VS Code Workbench Body: Activity Bar + Sidebar + Independent Editor Groups & Bottom Drawer */}
          <div className="studio-body relative flex min-h-0 flex-1 overflow-hidden">
            {/* Left Activity Bar */}
            <nav
              aria-label="Workbench Activity Bar"
              className="flex w-10 shrink-0 flex-col items-center justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5"
            >
              <div className="flex flex-col items-center gap-1">
                {(
                  [
                    {
                      id: 'explorer' as StudioSidebarTab,
                      label: 'Explorer',
                      icon: FileCode2,
                    },
                    {
                      id: 'search' as StudioSidebarTab,
                      label: 'Cross-File Search',
                      icon: Search,
                    },
                    {
                      id: 'git' as StudioSidebarTab,
                      label: 'Source Control (Git)',
                      icon: GitBranch,
                    },
                    {
                      id: 'snapshots' as StudioSidebarTab,
                      label: 'Snapshots',
                      icon: History,
                    },
                    {
                      id: 'runtimes' as StudioSidebarTab,
                      label: 'Runtimes & Toolchains',
                      icon: Cpu,
                    },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const isSelected = layout.sidebarOpen && layout.sidebarTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`studio-activity-${item.id}`}
                      title={item.label}
                      aria-label={item.label}
                      onClick={() =>
                        updateLayout((prev) =>
                          prev.sidebarOpen && prev.sidebarTab === item.id
                            ? { ...prev, sidebarOpen: false }
                            : {
                                ...prev,
                                sidebarOpen: true,
                                sidebarTab: item.id,
                              },
                        )
                      }
                      className={cn(
                        'relative flex h-8 w-8 items-center justify-center rounded-locus-xs transition',
                        isSelected
                          ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                          : 'text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                data-testid="studio-activity-shortcuts"
                title="Configure Keyboard Shortcuts"
                aria-label="Configure Keyboard Shortcuts"
                onClick={() => setOverlayMode('shortcuts')}
                className="flex h-8 w-8 items-center justify-center rounded-locus-xs text-[var(--text-muted)] transition hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
              >
                <Keyboard className="h-4 w-4" aria-hidden="true" />
              </button>
            </nav>

            {/* Collapsible Sidebar */}
            {layout.sidebarOpen ? (
              <aside
                aria-label="Code Studio Sidebar"
                className={cn(
                  'flex shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-elevated)]',
                  'min-w-[210px] w-[230px] max-w-[50%] resize-x overflow-auto',
                )}
              >
                {layout.sidebarTab === 'explorer' ? (
                  <div className="flex min-h-0 flex-1 flex-col p-2">
                    <div className="mb-2 flex items-center justify-between gap-1">
                      <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                        Explorer ({sortedPaths.length})
                      </span>
                      <button
                        type="button"
                        data-testid="studio-new-file-btn"
                        onClick={() => setCreatingFile((p) => !p)}
                        title="New file"
                        className="inline-flex h-6 items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 text-[10px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        <FilePlus2 className="h-3 w-3" aria-hidden="true" />
                        <span>New</span>
                      </button>
                    </div>

                    {creatingFile ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleCreateFile(newFilePath);
                        }}
                        className="mb-2 flex items-center gap-1"
                      >
                        <input
                          type="text"
                          data-testid="studio-new-file-input"
                          autoFocus
                          value={newFilePath}
                          onChange={(e) => setNewFilePath(e.target.value)}
                          aria-label="New file path"
                          onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === 'Escape') {
                              setCreatingFile(false);
                              setNewFilePath('');
                            }
                          }}
                          placeholder="src/algo.ts"
                          className="h-7 min-w-0 flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 font-mono text-[11px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="locus-accent-btn h-7 rounded px-2 text-[10px] font-semibold"
                        >
                          Add
                        </button>
                      </form>
                    ) : null}

                    <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto">
                      <StudioFileTree paths={sortedPaths} active={activeFile.path}>{(path, name) => {
                        const isRenaming = renamingPath === path;
                        return (
                          <div
                            key={path}
                            draggable={!isRenaming}
                            onDragStart={(e) => handleTabDragStart(e, null, path)}
                            className="group flex min-w-0 flex-1 items-center justify-between gap-1 py-1 pr-1"
                          >
                            {isRenaming ? (
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  handleRenameFile(path, renameDraft);
                                }}
                                className="flex min-w-0 flex-1 items-center gap-1"
                              >
                                <input
                                  type="text"
                                  autoFocus
                                  value={renameDraft}
                                  aria-label={`New path for ${path}`}
                                  onChange={(e) => setRenameDraft(e.target.value)}
                                  onKeyDown={(e) => {
                                    e.stopPropagation();
                                    if (e.key === 'Escape') {
                                      setRenamingPath(null);
                                      setRenameDraft('');
                                    }
                                  }}
                                  onBlur={() => handleRenameFile(path, renameDraft)}
                                  className="h-6 min-w-0 flex-1 rounded border border-[var(--accent-primary)] bg-[var(--bg-input)] px-1.5 font-mono text-[11px] text-[var(--text-primary)] focus:outline-none"
                                />
                              </form>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleSelectFile(path)}
                                  title={path} aria-label={path} className="min-w-0 flex-1 truncate text-left"
                                >
                                  {name}
                                </button>
                                <div className="flex shrink-0 items-center gap-0.5 transition [@media(hover:hover)]:opacity-0 group-hover:!opacity-100 group-focus-within:!opacity-100">
                                  <button
                                    type="button"
                                    aria-label={`Rename ${path}`}
                                    onClick={() => {
                                      setRenamingPath(path);
                                      setRenameDraft(path);
                                    }}
                                    className="grid size-7 place-items-center rounded hover:bg-[var(--bg-pill-track)] hover:text-[var(--accent-primary)]"
                                  >
                                    <Pencil className="h-3 w-3" aria-hidden="true" />
                                  </button>
                                  {sortedPaths.length > 1 ? (
                                    <button
                                      type="button"
                                      aria-label={`Delete ${path}`}
                                      onClick={() => handleDeleteFile(path)}
                                      className="grid size-7 place-items-center rounded hover:bg-[var(--bg-pill-track)] hover:text-rose-500"
                                    >
                                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                                    </button>
                                  ) : null}
                                </div>
                              </>
                            )}
                          </div>
                        );
                      }}</StudioFileTree>
                    </div>
                  </div>
                ) : layout.sidebarTab === 'search' ? (
                  <StudioSearchPanel
                    files={workspace.files}
                    onJumpToMatch={(path, line, column) =>
                      handleSelectFile(path, { line, column })
                    }
                  />
                ) : layout.sidebarTab === 'git' ? (
                  <StudioGitPanel
                    files={workspace.files}
                    gitEntries={workspace.gitEntries}
                    onGitUpdated={handleGitUpdated}
                  />
                ) : layout.sidebarTab === 'runtimes' ? (
                  <StudioRuntimesPanel
                    onDownloadClang={() => void handleExplicitDownloadClang()}
                    onCancelClangDownload={() =>
                      sharedClangToolchainController.cancelDownload()
                    }
                    onClearClangCache={() => void sharedClangToolchainController.clearCache()}
                  />
                ) : (
                  <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2.5">
                    <p className="font-mono text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                      Snapshots ({snapshots.length})
                    </p>
                    {snapshots.length > 0 ? (
                      snapshots.map((snap) => (
                        <div key={snap.id} className="grid gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              updateWorkspace((prev) =>
                                updateWorkspaceFileContent(prev, activeFile.path, snap.code),
                              );
                              pushSmartToast('Restored snapshot', 'success');
                            }}
                            className="flex flex-col gap-0.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-left transition hover:border-[var(--accent-border)]"
                          >
                            <span className="truncate text-[11px] font-medium text-[var(--text-primary)]">
                              {snap.label}
                            </span>
                            <span className="font-mono text-[10px] text-[var(--accent-primary)]">
                              Click to restore
                            </span>
                          </button>
                          <button
                            onClick={async () => {
                              await offlineDb.code_lab_snapshots.delete(snap.id);
                              setSnapshots((items) => items.filter((s) => s.id !== snap.id));
                            }}
                          >
                            Delete
                          </button>
                        </div>
                      ))
                    ) : (
                      <p className="text-[11px] text-[var(--text-muted)]">
                        No snapshots for {activeFile.path} yet. Click Snap to bookmark a state.
                      </p>
                    )}
                  </div>
                )}
              </aside>
            ) : null}

            {/* Center Workspace: Invisible Auto-Router (LiveCodes Split Sandbox vs Isolated Worker Compiler) */}
            <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
              {isLiveCodesEngine ? (
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                  <div className="min-h-0 flex-1">
                    <Suspense
                      fallback={
                        <div className="flex h-full min-h-[320px] items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                          <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
                          <span>Loading sandboxed workspace…</span>
                        </div>
                      }
                    >
                      <LazyLiveCodesRunner
                        language={activeUnifiedLang}
                        code={activeFile.content}
                        runTriggerSeq={liveCodesRunSeq}
                        onCodeChange={(nextContent) => {
                          markCodingActivity();
                          updateWorkspace((prev) =>
                            updateWorkspaceFileContent(prev, activeFile.path, nextContent),
                          );
                        }}
                        onRuntimeError={(errText) => setStderr(errText)}
                      />
                    </Suspense>
                  </div>
                  {hasExecutionError ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rose-500/25 bg-rose-500/8 px-3 py-2 text-xs">
                      <span className="min-w-0 flex-1 truncate font-mono text-rose-600 [[data-mode=extra-dark]_&]:text-rose-300">
                        {stderr.trim()}
                      </span>
                      <button
                        type="button"
                        data-testid="ask-ai-debug-btn"
                        onClick={handleAskAiToDebug}
                        className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 text-[11px] font-semibold text-[var(--accent-primary)] transition hover:brightness-110"
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Ask AI to Debug</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : (
                <>
              {/* Optional Clang WASM Cache Status Strip when C/C++ is chosen */}
              {activeMeta.supportsBrowserClangWasm && !clangSnap.cached ? (
                <div
                  data-testid="code-lab-experimental-notice"
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[11px] text-[var(--text-secondary)]"
                >
                  <p className="truncate leading-snug">
                    {clangSnap.status === 'downloading'
                      ? `Downloading C/C++ browser compiler (${formatBytesReadable(clangSnap.bytesLoaded)}${clangSnap.bytesTotal ? ` / ${formatBytesReadable(clangSnap.bytesTotal)}` : ''})...`
                      : 'C / C++ compiles natively in-browser via WebAssembly (cached offline once fetched).'}
                  </p>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {clangSnap.status === 'downloading' ||
                    clangSnap.status === 'verifying' ? (
                      <button
                        type="button"
                        onClick={() => sharedClangToolchainController.cancelDownload()}
                        className="rounded border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-rose-700 [[data-mode=extra-dark]_&]:text-rose-200"
                      >
                        Cancel
                      </button>
                    ) : (
                      <button
                        type="button"
                        data-testid="studio-banner-download-clang-btn"
                        onClick={() => void handleExplicitDownloadClang()}
                        className="rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-primary)] whitespace-nowrap"
                      >
                        Download Compiler (~100 MB)
                      </button>
                    )}
                  </div>
                </div>
              ) : null}

              {/* Independent Editor Groups Container (1 group default; horizontal or vertical splits) */}
              <div
                data-testid="studio-editor-groups"
                data-split-direction={layout.splitDirection}
                className={cn(
                  'flex min-h-0 flex-1 overflow-hidden',
                  layout.splitDirection === 'horizontal' ? 'flex-col' : 'flex-row',
                  mode === 'integrated' && 'min-h-[240px]',
                )}
              >
                {layout.groups.map((group, groupIdx) => {
                  const isGroupActive = group.id === activeGroup.id;
                  const groupFile =
                    (group.activeFilePath && workspace.files[group.activeFilePath]) ||
                    (group.openTabs[0] && workspace.files[group.openTabs[0]]) ||
                    activeFile;
                  const isDropTarget = dragOverGroupId === group.id;

                  return (
                    <section
                      key={group.id}
                      data-testid={`studio-editor-group-${group.id}`}
                      aria-label={`Editor group ${groupIdx + 1}`}
                      onClick={() => {
                        if (!isGroupActive) {
                          updateLayout((prev) => ({
                            ...prev,
                            activeGroupId: group.id,
                          }));
                        }
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (dragOverGroupId !== group.id) {
                          setDragOverGroupId(group.id);
                        }
                      }}
                      onDragLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                          setDragOverGroupId((cur) => (cur === group.id ? null : cur));
                        }
                      }}
                      onDrop={(e) => handleDropOnGroup(e, group.id)}
                      className={cn(
                        'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[var(--bg-surface)]',
                        groupIdx > 0 &&
                          (layout.splitDirection === 'horizontal'
                            ? 'border-t border-[var(--border-strong)]'
                            : 'border-l border-[var(--border-strong)]'),
                        isDropTarget && 'ring-1 ring-inset ring-[var(--accent-primary)]',
                      )}
                    >
                      {/* Group Draggable Tab Strip */}
                      <div
                        data-testid={`studio-group-tabs-${group.id}`}
                        className={cn(
                          'flex items-center justify-between gap-1 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-1',
                          layout.groups.length > 1 &&
                            isGroupActive &&
                            'border-t-2 border-t-[var(--accent-primary)]',
                        )}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
                          {group.openTabs.map((tabPath, tabIdx) => {
                            const isTabActive = tabPath === groupFile.path;
                            const tabKey = `${group.id}:${tabPath}`;
                            return (
                              <div
                                key={tabKey}
                                draggable
                                data-testid={`studio-tab-${group.id}-${tabPath}`}
                                onDragStart={(e) => handleTabDragStart(e, group.id, tabPath)}
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  if (dragOverTabKey !== tabKey) {
                                    setDragOverTabKey(tabKey);
                                  }
                                }}
                                onDragLeave={() => {
                                  setDragOverTabKey((cur) => (cur === tabKey ? null : cur));
                                }}
                                onDrop={(e) => handleDropOnGroup(e, group.id, tabIdx)}
                                className={cn(
                                  'inline-flex shrink-0 cursor-grab items-center gap-1.5 rounded-locus-xs border px-2 py-0.5 font-mono text-[11px] whitespace-nowrap transition active:cursor-grabbing',
                                  isTabActive
                                    ? 'border-[var(--accent-border)] bg-[var(--bg-surface)] font-semibold text-[var(--text-primary)]'
                                    : 'border-transparent text-[var(--text-muted)] hover:bg-[var(--bg-surface)]/70 hover:text-[var(--text-primary)]',
                                  dragOverTabKey === tabKey &&
                                    'border-l-2 border-l-[var(--accent-primary)]',
                                )}
                              >
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSelectFile(tabPath, {
                                      groupId: group.id,
                                    });
                                  }}
                                  className="truncate"
                                >
                                  {tabPath}
                                </button>
                                {layout.groups.length > 1 || group.openTabs.length > 1 ? (
                                  <button
                                    type="button"
                                    aria-label={`Close ${tabPath}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleCloseTabInGroup(group.id, tabPath);
                                    }}
                                    className="rounded p-0.5 hover:bg-[var(--bg-pill-track)]"
                                  >
                                    <X className="h-2.5 w-2.5" aria-hidden="true" />
                                  </button>
                                ) : null}
                              </div>
                            );
                          })}
                        </div>

                        {/* Per-Group Split & Close Actions */}
                        <div className="flex shrink-0 items-center gap-0.5 pl-1">
                          {layout.groups.length > 1 ? (
                            <button
                              type="button"
                              data-testid={`studio-close-group-${group.id}`}
                              title="Close editor group (preserves open files)"
                              aria-label="Close editor group"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCloseGroup(group.id);
                              }}
                              className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-rose-500"
                            >
                              <X className="h-3 w-3" aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                      </div>

                      {/* Subtle Breadcrumb Bar */}
                      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                        <span className="truncate">
                          {groupFile.path.split('/').join(' / ')}
                        </span>
                        <span className="shrink-0">
                          {getCodeLabLanguageMeta(groupFile.language).label}
                        </span>
                      </div>

                      {/* Monaco Editor Pane for This Group */}
                      <div className="min-h-0 flex-1">
                        <HybridCodeEditor
                          mode={engine}
                          workspaceScope={batchId}
                          value={groupFile.content}
                          language={mapToMonacoLanguage(groupFile.language, groupFile.path)}
                          path={groupFile.path}
                          diagnostics={
                            groupFile.path === activeFile.path ? inlineDiagnostics : []
                          }
                          wordWrap={layout.editorPrefs.wordWrap}
                          minimap={layout.editorPrefs.minimap}
                          fontSize={layout.editorPrefs.fontSize}
                          formatSeq={formatSeqByGroup[group.id] ?? 0}
                          revealTarget={revealTargetsByGroup[group.id] ?? null}
                          onFocus={() => {
                            if (!isGroupActive) {
                              updateLayout((prev) => ({
                                ...prev,
                                activeGroupId: group.id,
                              }));
                            }
                          }}
                          onCursorChange={(line, column) => {
                            if (isGroupActive) setCursorPos({ line, column });
                          }}
                          onWorkerDiagnosticsChange={(diagPath, diags) => {
                            setWorkerDiagnosticsByPath((prev) => {
                              const existing = prev[diagPath];
                              if (
                                existing &&
                                existing.length === diags.length &&
                                diags.length === 0
                              ) {
                                return prev;
                              }
                              return { ...prev, [diagPath]: diags };
                            });
                          }}
                          onChange={(nextContent) => {
                            markCodingActivity();
                            updateWorkspace((prev) =>
                              updateWorkspaceFileContent(prev, groupFile.path, nextContent),
                            );
                          }}
                          onRun={() => void handleRunFile(groupFile.path)}
                          onSave={() => {
                            if (workspaceRef.current) {
                              void persistImmediately(workspaceRef.current);
                            }
                          }}
                        />
                      </div>
                    </section>
                  );
                })}
              </div>

              {/* Collapsible Bottom Panel: Output · Multi-Session Terminal · Problems · Preview · Stdin */}
              <div
                className={cn(
                  'flex shrink-0 flex-col border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]',
                  !layout.bottomPanelOpen
                    ? 'h-8'
                    : mode === 'integrated'
                      ? 'h-[195px]'
                      : 'h-[245px]',
                )}
              >
                <div className="flex min-h-8 shrink-0 flex-wrap items-center justify-between gap-1 border-b border-[var(--border-subtle)] px-2 py-0.5">
                  <div className="flex min-w-0 items-center gap-1 overflow-x-auto">
                    <button
                      type="button"
                      aria-pressed={showTests && layout.bottomPanelOpen}
                      className="whitespace-nowrap rounded px-2 py-1 font-mono text-[10px] font-semibold aria-pressed:text-[var(--accent-primary)]"
                      onClick={() => {
                        setShowTests(true);
                        updateLayout((prev) => ({
                          ...prev,
                          bottomPanelOpen: true,
                        }));
                      }}
                    >
                      Test Cases
                    </button>
                    {(
                      [
                        { id: 'output' as StudioBottomTab, label: 'Output' },
                        {
                          id: 'terminal' as StudioBottomTab,
                          label: `Terminal (${terminalDock.sessions.length})`,
                          icon: TerminalIcon,
                        },
                        {
                          id: 'problems' as StudioBottomTab,
                          label: `Problems (${combinedProblems.length})`,
                        },
                        { id: 'preview' as StudioBottomTab, label: 'Preview' },
                        { id: 'stdin' as StudioBottomTab, label: 'Stdin' },
                      ] as const
                    ).map((tab) => {
                      const active =
                        layout.bottomPanelOpen && !showTests && layout.bottomTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          data-testid={`studio-bottom-tab-${tab.id}`}
                          onClick={() => {
                            setShowTests(false);
                            updateLayout((prev) => ({
                              ...prev,
                              bottomPanelOpen: true,
                              bottomTab: tab.id,
                            }));
                          }}
                          className={cn(
                            'inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] font-semibold whitespace-nowrap transition',
                            active
                              ? 'bg-[var(--bg-surface)] text-[var(--accent-primary)]'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                          )}
                        >
                          {'icon' in tab && tab.icon ? (
                            <tab.icon className="h-3 w-3" aria-hidden="true" />
                          ) : null}
                          <span>{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {runtimeNote ? (
                      <span className="hidden max-w-[240px] truncate font-mono text-[10px] tabular-nums text-[var(--text-muted)] sm:inline">
                        {runtimeNote}
                      </span>
                    ) : null}
                    <button
                      type="button"
                      data-testid="studio-toggle-bottom-btn"
                      onClick={() =>
                        updateLayout((prev) => ({
                          ...prev,
                          bottomPanelOpen: !prev.bottomPanelOpen,
                        }))
                      }
                      title={`Toggle Bottom Panel (${formatChordForDisplay(shortcuts['toggle-bottom-panel'])})`}
                      aria-label="Toggle Bottom Panel"
                      className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
                    >
                      {layout.bottomPanelOpen ? (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {layout.bottomPanelOpen ? (
                  <div className="min-h-0 flex-1 overflow-hidden">
                    {showTests ? (
                      runner
                    ) : layout.bottomTab === 'output' ? (
                      <div
                        data-testid="code-lab-output"
                        className="h-full overflow-y-auto p-3 font-mono text-xs"
                      >
                        {victoryBanner ? (
                          <div
                            data-testid="code-studio-victory-banner"
                            className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-locus-sm border border-emerald-500/35 bg-emerald-500/12 px-3 py-1.5 font-sans text-xs font-semibold text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-300"
                          >
                            <span>
                              {victoryBanner.label} · +{victoryBanner.xp} XP
                            </span>
                            <span className="font-mono text-[10px]">
                              Coding Streak: {victoryBanner.streak}d
                            </span>
                          </div>
                        ) : null}
                        {tables.length ? (
                          resultTables
                        ) : stdout ? (
                          <pre className="whitespace-pre-wrap text-[var(--text-primary)]">
                            {stdout}
                          </pre>
                        ) : null}
                        {stderr ? (
                          <pre className="mt-1 whitespace-pre-wrap text-rose-600 [[data-mode=extra-dark]_&]:text-rose-400">
                            {stderr}
                          </pre>
                        ) : null}
                        {outputTruncated ? (
                          <p className="mt-1.5 text-[10px] text-amber-700 [[data-mode=extra-dark]_&]:text-amber-300">
                            Output truncated at sandbox buffer limit to protect browser memory.
                          </p>
                        ) : null}
                        {!stdout && !stderr ? (
                          <p className="text-[var(--text-muted)]">
                            {activeMeta.experimental
                              ? activeMeta.supportsBrowserClangWasm
                                ? 'Press Run (Exp.) to opt into browser Clang/LLVM WASM compilation, or export ZIP to compile locally.'
                                : 'Edits, local Git commits, snapshots, and ZIP export work offline. Native compilation is Experimental.'
                              : `Press Run (${formatChordForDisplay(shortcuts['run-code'])}) to execute inside an isolated Web Worker.`}
                          </p>
                        ) : null}
                      </div>
                    ) : layout.bottomTab === 'terminal' ? (
                      <StudioTerminalDock
                        dock={terminalDock}
                        onSelectSession={(sessionId) =>
                          updateTerminalDockForBatch(batchId, (prev) => ({
                            ...prev,
                            activeSessionId: sessionId,
                          }))
                        }
                        onCreateSession={handleCreateTerminalSession}
                        onCloseSession={(sessionId) =>
                          updateTerminalDockForBatch(batchId, (prev) =>
                            closeTerminalSession(prev, sessionId),
                          )
                        }
                        onClearSession={(sessionId) =>
                          updateTerminalDockForBatch(batchId, (prev) =>
                            clearTerminalSession(prev, sessionId),
                          )
                        }
                        onRecordHistory={(sessionId, cmd) =>
                          updateTerminalDockForBatch(batchId, (prev) =>
                            recordTerminalHistory(prev, sessionId, cmd),
                          )
                        }
                        onAppendLines={(sessionId, lines) =>
                          updateTerminalDockForBatch(batchId, (prev) =>
                            appendTerminalLines(prev, sessionId, lines),
                          )
                        }
                        onCommand={handleTerminalCommand}
                        streamEvent={streamEvent}
                      />
                    ) : layout.bottomTab === 'problems' ? (
                      <div
                        data-testid="code-lab-problems"
                        className="h-full overflow-y-auto p-2.5 font-mono text-xs"
                      >
                        {combinedProblems.length > 0 ? (
                          <ul className="space-y-1">
                            {combinedProblems.map((diag, idx) => (
                              <li key={`${diag.path}-${diag.line}-${diag.column}-${idx}`}>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSelectFile(diag.path, {
                                      line: diag.line,
                                      column: diag.column,
                                    })
                                  }
                                  className="flex w-full items-start gap-2 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-left transition hover:border-[var(--accent-border)]"
                                >
                                  <span
                                    className={cn(
                                      'shrink-0 text-[10px] font-semibold uppercase',
                                      diag.severity === 'warning'
                                        ? 'text-amber-600 [[data-mode=extra-dark]_&]:text-amber-300'
                                        : 'text-rose-600 [[data-mode=extra-dark]_&]:text-rose-400',
                                    )}
                                  >
                                    {diag.severity}
                                  </span>
                                  <span className="shrink-0 tabular-nums text-[var(--text-muted)]">
                                    {diag.path}:{diag.line}:{diag.column}
                                  </span>
                                  <span className="min-w-0 flex-1 text-[var(--text-primary)]">
                                    {diag.message}
                                  </span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="p-1 text-[var(--text-muted)]">
                            No compiler or language-worker diagnostics in the current workspace.
                          </p>
                        )}
                      </div>
                    ) : layout.bottomTab === 'preview' ? (
                      <div className="h-full w-full bg-white">
                        {htmlPreviewDoc ? (
                          <iframe
                            title="Sandboxed HTML/CSS Preview"
                            data-testid="code-lab-html-preview"
                            sandbox="allow-scripts"
                            srcDoc={htmlPreviewDoc}
                            className="h-full w-full border-0"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center bg-[var(--bg-surface)] p-3 font-mono text-xs text-[var(--text-muted)]">
                            Run an HTML/CSS file to render a locked sandbox preview here.
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="h-full p-2.5">
                        <textarea
                          aria-label="Standard input (stdin)"
                          data-testid="code-lab-stdin"
                          value={workspace.stdin}
                          onKeyDown={(e) => e.stopPropagation()}
                          onChange={(e) =>
                            updateWorkspace((prev) => ({
                              ...prev,
                              stdin: e.target.value,
                            }))
                          }
                          placeholder="Provide standard input (stdin) lines for JS readline(), Python input(), or C/C++ WASI stdin..."
                          className="h-full w-full resize-none rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-input)] p-2 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                        />
                      </div>
                    )}
                  </div>
                ) : null}

                {hasExecutionError ? (
                  <div className="flex shrink-0 items-center justify-between gap-2 border-t border-rose-500/25 bg-rose-500/8 px-3 py-1.5 text-xs">
                    <span className="truncate font-mono text-[11px] text-rose-600 [[data-mode=extra-dark]_&]:text-rose-300">
                      Compilation or runtime error detected
                    </span>
                    <button
                      type="button"
                      data-testid="ask-ai-debug-btn"
                      onClick={handleAskAiToDebug}
                      className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 text-[11px] font-semibold text-[var(--accent-primary)] transition hover:brightness-110"
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ask AI to Debug</span>
                    </button>
                  </div>
                ) : null}
              </div>
              </>
              )}
            </div>
            {copilotOpen && activeFile && (
              <CodeStudioCopilotPanel
                filePath={activeFile.path}
                language={activeFile.language}
                code={activeFile.content}
                stderr={stderr}
                onApplyCode={(nextCode) => {
                  updateWorkspace((prev) =>
                    updateWorkspaceFileContent(prev, activeFile.path, nextCode),
                  );
                }}
                onClose={() => setCopilotOpen(false)}
              />
            )}
          </div>

          {/* Honest Workbench Status Bar (Zero fake telemetry) */}
          <footer className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1 font-mono text-[10px] text-[var(--text-muted)]">
            <div className="flex items-center gap-3 overflow-x-auto whitespace-nowrap">
              <button
                type="button"
                onClick={() =>
                  updateLayout((prev) => ({
                    ...prev,
                    sidebarOpen: true,
                    sidebarTab: 'git',
                  }))
                }
                className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
              >
                <GitBranch
                  className="h-3 w-3 text-[var(--accent-primary)]"
                  aria-hidden="true"
                />
                <span>{gitBranch}</span>
              </button>
              {layout.groups.length > 1 ? (
                <span className="tabular-nums">
                  Group {activeGroupIndex + 1}/{layout.groups.length} (
                  {layout.splitDirection === 'horizontal' ? 'H' : 'V'})
                </span>
              ) : null}
              <span className="tabular-nums">
                Ln {cursorPos.line}, Col {cursorPos.column}
              </span>
              <span>{activeUnifiedMeta.label}</span>
              <span>UTF-8</span>
            </div>

            <div className="flex shrink-0 items-center gap-3 whitespace-nowrap">
              <button
                type="button"
                data-testid="studio-status-shortcuts-btn"
                onClick={() => setOverlayMode('shortcuts')}
                className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
              >
                <Keyboard className="h-3 w-3" aria-hidden="true" />
                <span className="hidden sm:inline">Shortcuts</span>
              </button>
              <span className="inline-flex items-center gap-1">
                <Save className="h-3 w-3" aria-hidden="true" />
                <span>{saveState === 'saving' ? 'Saving...' : 'Saved locally'}</span>
              </span>
            </div>
          </footer>
        </>
      )}

      {/* Searchable Command Palette & Quick Open Overlay */}
      {overlayMode === 'palette' || overlayMode === 'quick-open' ? (
        <StudioCommandOverlay
          mode={overlayMode}
          commands={paletteCommands}
          filePaths={sortedPaths}
          recentFiles={activeGroup.openTabs}
          shortcuts={shortcuts}
          onSelectFile={(path, line) => handleSelectFile(path, { line })}
          onClose={() => setOverlayMode('none')}
        />
      ) : null}

      {/* Configurable Keyboard Shortcuts Modal */}
      {overlayMode === 'shortcuts' ? (
        <StudioShortcutsModal
          shortcuts={shortcuts}
          onUpdateBinding={setShortcutBinding}
          onResetDefaults={resetAllShortcuts}
          onClose={() => setOverlayMode('none')}
        />
      ) : null}
    </div>
  );
}
