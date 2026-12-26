import { create } from 'zustand';
import {
  normalizeUnifiedLanguage,
  type UnifiedLanguageId,
} from '@/lib/code-studio/engineRouter';
import { offlineDb } from '@/lib/dexie';
import {
  getDefaultStudioShortcuts,
  loadStudioShortcuts,
  resetStudioShortcuts,
  saveStudioShortcuts,
  type StudioShortcutId,
  type StudioShortcutMap,
} from '@/lib/codeStudioShortcuts';
import {
  createDefaultLayoutState,
  createDefaultTerminalDockState,
  loadTerminalDockState,
  loadWorkbenchLayout,
  reconcileLayoutWithFiles,
  saveTerminalDockState,
  saveWorkbenchLayout,
  type CodeStudioLayoutState,
  type CodeStudioTerminalDockState,
} from '@/lib/codeStudioWorkbench';
import {
  listSortedWorkspacePaths,
  loadOrCreateCodeStudioWorkspace,
  type CodeStudioWorkspace,
} from '@/lib/codeStudioWorkspace';

export interface CodeStudioSnippetRequest {
  language: UnifiedLanguageId;
  code: string;
  title?: string;
  autoRun?: boolean;
}

export interface CodeStudioDebugHandoff {
  language: string;
  code: string;
  error: string;
  filePath?: string;
}

export interface LessonCodeAlongSnapshot {
  language: UnifiedLanguageId;
  code: string;
  filename?: string;
  updatedAt: number;
}

export async function saveLessonCodeAlongSnapshot(
  lessonId: string,
  data: Omit<LessonCodeAlongSnapshot, 'updatedAt'>,
): Promise<void> {
  if (!lessonId || typeof window === 'undefined') return;
  try {
    await offlineDb.code_lab_files.put({
      id: `code_along:${lessonId}`,
      batchId: 'code_along',
      videoId: lessonId,
      language: data.language,
      filename: data.filename ?? `lesson.${data.language}`,
      code: data.code,
      stdin: '',
      updatedAt: Date.now(),
    });
  } catch {
    // ignore storage errors
  }
}

export async function loadLessonCodeAlongSnapshot(
  lessonId: string,
): Promise<LessonCodeAlongSnapshot | null> {
  if (!lessonId || typeof window === 'undefined') return null;
  try {
    const row = await offlineDb.code_lab_files.get(`code_along:${lessonId}`);
    if (!row) return null;
    return {
      language: normalizeUnifiedLanguage(row.language),
      code: row.code,
      filename: row.filename,
      updatedAt: row.updatedAt,
    };
  } catch {
    return null;
  }
}

interface CodeStudioStoreState {
  workspacesByBatch: Record<string, CodeStudioWorkspace>;
  layoutsByBatch: Record<string, CodeStudioLayoutState>;
  terminalsByBatch: Record<string, CodeStudioTerminalDockState>;
  shortcuts: StudioShortcutMap;
  pendingSnippet: CodeStudioSnippetRequest | null;
  debugHandoff: CodeStudioDebugHandoff | null;

  openSnippet: (req: {
    language: string;
    code: string;
    title?: string;
    autoRun?: boolean;
  }) => void;
  consumePendingSnippet: () => CodeStudioSnippetRequest | null;
  setDebugHandoff: (handoff: CodeStudioDebugHandoff | null) => void;
  consumeDebugHandoff: () => CodeStudioDebugHandoff | null;

  ensureBatchLoaded: (
    batchId: string,
    courseTitle: string,
    defaultSidebarOpen: boolean,
  ) => Promise<void>;
  setWorkspaceForBatch: (
    batchId: string,
    workspace: CodeStudioWorkspace,
  ) => void;
  updateLayoutForBatch: (
    batchId: string,
    updater: (prev: CodeStudioLayoutState) => CodeStudioLayoutState,
  ) => void;
  updateTerminalDockForBatch: (
    batchId: string,
    updater: (prev: CodeStudioTerminalDockState) => CodeStudioTerminalDockState,
  ) => void;
  setShortcutBinding: (id: StudioShortcutId, chord: string) => void;
  resetAllShortcuts: () => void;
}

const pendingLoads = new Map<string, Promise<void>>();

export const useCodeStudioStore = create<CodeStudioStoreState>((set, get) => ({
  workspacesByBatch: {},
  layoutsByBatch: {},
  terminalsByBatch: {},
  shortcuts:
    typeof window !== 'undefined'
      ? loadStudioShortcuts()
      : getDefaultStudioShortcuts(),
  pendingSnippet: null,
  debugHandoff: null,

  openSnippet: (req) => {
    set({
      pendingSnippet: {
        language: normalizeUnifiedLanguage(req.language),
        code: req.code,
        title: req.title,
        autoRun: req.autoRun,
      },
    });
  },

  consumePendingSnippet: () => {
    const item = get().pendingSnippet;
    if (item) set({ pendingSnippet: null });
    return item;
  },

  setDebugHandoff: (debugHandoff) => set({ debugHandoff }),

  consumeDebugHandoff: () => {
    const item = get().debugHandoff;
    if (item) set({ debugHandoff: null });
    return item;
  },

  ensureBatchLoaded: async (batchId, courseTitle, defaultSidebarOpen) => {
    const existingWs = get().workspacesByBatch[batchId];
    if (existingWs) {
      // Ensure layout & terminal exist in memory (e.g. restored from localStorage)
      const state = get();
      const sortedPaths = listSortedWorkspacePaths(existingWs);
      if (!state.layoutsByBatch[batchId]) {
        const storedLayout = loadWorkbenchLayout(batchId);
        const layout = reconcileLayoutWithFiles(
          storedLayout ??
            createDefaultLayoutState(
              existingWs.openTabs,
              existingWs.activeFilePath,
              defaultSidebarOpen,
            ),
          sortedPaths,
          existingWs.activeFilePath,
        );
        set((s) => ({
          layoutsByBatch: { ...s.layoutsByBatch, [batchId]: layout },
        }));
      }
      if (!state.terminalsByBatch[batchId]) {
        const terminalDock =
          loadTerminalDockState(batchId) ?? createDefaultTerminalDockState();
        set((s) => ({
          terminalsByBatch: {
            ...s.terminalsByBatch,
            [batchId]: terminalDock,
          },
        }));
      }
      return;
    }

    const inflight = pendingLoads.get(batchId);
    if (inflight) {
      await inflight;
      return;
    }

    const task = (async () => {
      const ws = await loadOrCreateCodeStudioWorkspace(batchId, courseTitle);
      const sortedPaths = listSortedWorkspacePaths(ws);
      const storedLayout = loadWorkbenchLayout(batchId);
      const layout = reconcileLayoutWithFiles(
        storedLayout ??
          createDefaultLayoutState(
            ws.openTabs,
            ws.activeFilePath,
            defaultSidebarOpen,
          ),
        sortedPaths,
        ws.activeFilePath,
      );
      const terminalDock =
        loadTerminalDockState(batchId) ?? createDefaultTerminalDockState();

      set((s) => ({
        workspacesByBatch: { ...s.workspacesByBatch, [batchId]: ws },
        layoutsByBatch: { ...s.layoutsByBatch, [batchId]: layout },
        terminalsByBatch: { ...s.terminalsByBatch, [batchId]: terminalDock },
      }));
    })().finally(() => {
      pendingLoads.delete(batchId);
    });

    pendingLoads.set(batchId, task);
    await task;
  },

  setWorkspaceForBatch: (batchId, workspace) => {
    const sortedPaths = listSortedWorkspacePaths(workspace);
    set((s) => {
      const prevLayout =
        s.layoutsByBatch[batchId] ??
        loadWorkbenchLayout(batchId) ??
        createDefaultLayoutState(
          workspace.openTabs,
          workspace.activeFilePath,
          true,
        );
      const reconciled = reconcileLayoutWithFiles(
        prevLayout,
        sortedPaths,
        workspace.activeFilePath,
      );
      saveWorkbenchLayout(batchId, reconciled);
      return {
        workspacesByBatch: { ...s.workspacesByBatch, [batchId]: workspace },
        layoutsByBatch: { ...s.layoutsByBatch, [batchId]: reconciled },
      };
    });
  },

  updateLayoutForBatch: (batchId, updater) => {
    set((s) => {
      const ws = s.workspacesByBatch[batchId];
      const fallback = createDefaultLayoutState(
        ws?.openTabs ?? [],
        ws?.activeFilePath ?? null,
        true,
      );
      const prev = s.layoutsByBatch[batchId] ?? fallback;
      const next = updater(prev);
      saveWorkbenchLayout(batchId, next);
      return {
        layoutsByBatch: { ...s.layoutsByBatch, [batchId]: next },
      };
    });
  },

  updateTerminalDockForBatch: (batchId, updater) => {
    set((s) => {
      const prev =
        s.terminalsByBatch[batchId] ??
        loadTerminalDockState(batchId) ??
        createDefaultTerminalDockState();
      const next = updater(prev);
      saveTerminalDockState(batchId, next);
      return {
        terminalsByBatch: { ...s.terminalsByBatch, [batchId]: next },
      };
    });
  },

  setShortcutBinding: (id, chord) => {
    set((s) => {
      const next: StudioShortcutMap = { ...s.shortcuts, [id]: chord };
      saveStudioShortcuts(next);
      return { shortcuts: next };
    });
  },

  resetAllShortcuts: () => {
    const defaults = resetStudioShortcuts();
    set({ shortcuts: defaults });
  },
}));
