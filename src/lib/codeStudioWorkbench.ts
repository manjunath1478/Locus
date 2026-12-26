import type { CodeStudioFile } from '@/lib/codeStudioWorkspace';

export type StudioSidebarTab =
  | 'explorer'
  | 'search'
  | 'git'
  | 'snapshots'
  | 'runtimes';

export type StudioBottomTab =
  | 'output'
  | 'terminal'
  | 'problems'
  | 'preview'
  | 'stdin';

export type EditorSplitDirection = 'vertical' | 'horizontal';

export interface EditorGroup {
  id: string;
  openTabs: string[];
  activeFilePath: string | null;
}

export interface StudioEditorPrefs {
  wordWrap: boolean;
  minimap: boolean;
  fontSize: number;
}

export interface CodeStudioLayoutState {
  splitDirection: EditorSplitDirection;
  groups: EditorGroup[];
  activeGroupId: string;
  sidebarOpen: boolean;
  sidebarTab: StudioSidebarTab;
  bottomPanelOpen: boolean;
  bottomTab: StudioBottomTab;
  editorPrefs: StudioEditorPrefs;
}

export interface TerminalSessionState {
  id: string;
  title: string;
  history: string[];
  lines: string[];
  createdAt: number;
}

export interface CodeStudioTerminalDockState {
  sessions: TerminalSessionState[];
  activeSessionId: string;
}

export interface CrossFileSearchOptions {
  caseSensitive?: boolean;
  wholeWord?: boolean;
  useRegex?: boolean;
  maxMatches?: number;
}

export interface CrossFileSearchHit {
  path: string;
  line: number;
  column: number;
  matchLength: number;
  lineText: string;
}

export interface CrossFileSearchFileGroup {
  path: string;
  hits: CrossFileSearchHit[];
}

export interface CrossFileSearchResult {
  groups: CrossFileSearchFileGroup[];
  totalMatches: number;
  truncated: boolean;
  error: string | null;
}

export interface QuickOpenResult {
  path: string;
  score: number;
  targetLine: number | null;
}

export const LAYOUT_STORAGE_PREFIX = 'locus_code_studio_layout_v2:';
export const TERMINAL_STORAGE_PREFIX = 'locus_code_studio_terminal_v2:';
const MAX_EDITOR_GROUPS = 3;
const MAX_TERMINAL_SESSIONS = 6;
const MAX_TERMINAL_LINES = 140;
const MAX_TERMINAL_HISTORY = 60;

export function createDefaultEditorPrefs(): StudioEditorPrefs {
  return {
    wordWrap: true,
    minimap: false,
    fontSize: 13,
  };
}

/**
 * Creates the default workbench layout with ONE editor pane by default.
 */
export function createDefaultLayoutState(
  openTabs: readonly string[],
  activeFilePath: string | null,
  defaultSidebarOpen = true,
): CodeStudioLayoutState {
  const cleanTabs = Array.from(new Set(openTabs.filter(Boolean)));
  const active =
    activeFilePath && cleanTabs.includes(activeFilePath)
      ? activeFilePath
      : (cleanTabs[0] ?? activeFilePath ?? null);
  if (active && !cleanTabs.includes(active)) {
    cleanTabs.unshift(active);
  }
  return {
    splitDirection: 'vertical',
    groups: [
      {
        id: 'group-1',
        openTabs: cleanTabs,
        activeFilePath: active,
      },
    ],
    activeGroupId: 'group-1',
    sidebarOpen: defaultSidebarOpen,
    sidebarTab: 'explorer',
    bottomPanelOpen: true,
    bottomTab: 'output',
    editorPrefs: createDefaultEditorPrefs(),
  };
}

export function reconcileLayoutWithFiles(
  layout: CodeStudioLayoutState,
  availablePaths: readonly string[],
  fallbackActivePath: string | null,
): CodeStudioLayoutState {
  const validSet = new Set(availablePaths);
  const nextGroups: EditorGroup[] = [];

  for (const group of layout.groups) {
    const filteredTabs = Array.from(
      new Set(group.openTabs.filter((p) => validSet.has(p))),
    );
    const nextActive =
      group.activeFilePath && validSet.has(group.activeFilePath)
        ? group.activeFilePath
        : (filteredTabs[0] ?? null);
    if (nextActive && !filteredTabs.includes(nextActive)) {
      filteredTabs.unshift(nextActive);
    }
    if (filteredTabs.length > 0) {
      nextGroups.push({
        id: group.id,
        openTabs: filteredTabs,
        activeFilePath: nextActive,
      });
    }
  }

  if (nextGroups.length === 0) {
    const chosen =
      fallbackActivePath && validSet.has(fallbackActivePath)
        ? fallbackActivePath
        : (availablePaths[0] ?? null);
    nextGroups.push({
      id: 'group-1',
      openTabs: chosen ? [chosen] : [],
      activeFilePath: chosen,
    });
  }

  const activeGroupId = nextGroups.some((g) => g.id === layout.activeGroupId)
    ? layout.activeGroupId
    : nextGroups[0]!.id;

  return {
    ...layout,
    groups: nextGroups,
    activeGroupId,
  };
}

export function openFileInGroup(
  layout: CodeStudioLayoutState,
  groupId: string,
  filePath: string,
): CodeStudioLayoutState {
  const targetId = layout.groups.some((g) => g.id === groupId)
    ? groupId
    : (layout.groups[0]?.id ?? 'group-1');

  const nextGroups = layout.groups.map((group) => {
    if (group.id !== targetId) return group;
    const openTabs = group.openTabs.includes(filePath)
      ? group.openTabs
      : [...group.openTabs, filePath];
    return {
      ...group,
      openTabs,
      activeFilePath: filePath,
    };
  });

  return {
    ...layout,
    groups: nextGroups,
    activeGroupId: targetId,
  };
}

export function closeTabInGroup(
  layout: CodeStudioLayoutState,
  groupId: string,
  filePath: string,
): CodeStudioLayoutState {
  const group = layout.groups.find((g) => g.id === groupId);
  if (!group) return layout;

  // Keep at least one tab open when there is only a single editor group
  if (layout.groups.length === 1 && group.openTabs.length <= 1) {
    return layout;
  }

  const tabIdx = group.openTabs.indexOf(filePath);
  if (tabIdx === -1) return layout;
  const remainingTabs = group.openTabs.filter((t) => t !== filePath);

  // If this secondary group now has zero tabs, collapse the group cleanly
  if (remainingTabs.length === 0 && layout.groups.length > 1) {
    const nextGroups = layout.groups.filter((g) => g.id !== groupId);
    const nextActiveGroupId =
      layout.activeGroupId === groupId
        ? nextGroups[Math.max(0, nextGroups.length - 1)]!.id
        : layout.activeGroupId;
    return {
      ...layout,
      groups: nextGroups,
      activeGroupId: nextActiveGroupId,
    };
  }

  const nextActiveFile =
    group.activeFilePath === filePath
      ? (remainingTabs[Math.min(tabIdx, remainingTabs.length - 1)] ?? null)
      : group.activeFilePath;

  return {
    ...layout,
    groups: layout.groups.map((g) =>
      g.id === groupId
        ? { ...g, openTabs: remainingTabs, activeFilePath: nextActiveFile }
        : g,
    ),
  };
}

export function splitEditorGroup(
  layout: CodeStudioLayoutState,
  direction: EditorSplitDirection,
  sourceGroupId?: string,
  targetFilePath?: string | null,
): CodeStudioLayoutState {
  const srcId = sourceGroupId ?? layout.activeGroupId;
  const srcGroup =
    layout.groups.find((g) => g.id === srcId) ?? layout.groups[0];
  if (!srcGroup) return layout;

  // If already at max groups, update orientation cleanly without dropping tabs
  if (layout.groups.length >= MAX_EDITOR_GROUPS) {
    return {
      ...layout,
      splitDirection: direction,
    };
  }

  const chosenFile =
    targetFilePath ??
    srcGroup.activeFilePath ??
    srcGroup.openTabs[0] ??
    null;

  const existingIds = new Set(layout.groups.map((g) => g.id));
  let counter = layout.groups.length + 1;
  while (existingIds.has(`group-${counter}`)) {
    counter += 1;
  }
  const newGroupId = `group-${counter}`;

  const newGroup: EditorGroup = {
    id: newGroupId,
    openTabs: chosenFile ? [chosenFile] : [],
    activeFilePath: chosenFile,
  };

  return {
    ...layout,
    splitDirection: direction,
    groups: [...layout.groups, newGroup],
    activeGroupId: newGroupId,
  };
}

export function closeEditorGroup(
  layout: CodeStudioLayoutState,
  groupId: string,
): CodeStudioLayoutState {
  if (layout.groups.length <= 1) return layout;
  const closing = layout.groups.find((g) => g.id === groupId);
  if (!closing) return layout;

  const remaining = layout.groups.filter((g) => g.id !== groupId);
  const receiver = remaining[0]!;
  const mergedTabs = Array.from(
    new Set([...receiver.openTabs, ...closing.openTabs]),
  );

  const nextGroups = remaining.map((g, idx) =>
    idx === 0
      ? {
          ...g,
          openTabs: mergedTabs,
          activeFilePath: g.activeFilePath ?? closing.activeFilePath ?? mergedTabs[0] ?? null,
        }
      : g,
  );

  return {
    ...layout,
    groups: nextGroups,
    activeGroupId:
      layout.activeGroupId === groupId ? receiver.id : layout.activeGroupId,
  };
}

/**
 * Handles both reordering tabs within the same editor group and dragging tabs across groups.
 */
export function moveOrReorderTab(
  layout: CodeStudioLayoutState,
  fromGroupId: string,
  toGroupId: string,
  filePath: string,
  targetIndex?: number,
): CodeStudioLayoutState {
  const fromGroup = layout.groups.find((g) => g.id === fromGroupId);
  const toGroup = layout.groups.find((g) => g.id === toGroupId);
  if (!fromGroup || !toGroup) return layout;

  // Same group reorder
  if (fromGroupId === toGroupId) {
    const currentIdx = fromGroup.openTabs.indexOf(filePath);
    if (currentIdx === -1) return layout;
    const without = fromGroup.openTabs.filter((t) => t !== filePath);
    const boundedIdx =
      typeof targetIndex === 'number'
        ? Math.max(0, Math.min(without.length, targetIndex))
        : without.length;
    without.splice(boundedIdx, 0, filePath);
    return {
      ...layout,
      groups: layout.groups.map((g) =>
        g.id === fromGroupId
          ? { ...g, openTabs: without, activeFilePath: filePath }
          : g,
      ),
      activeGroupId: fromGroupId,
    };
  }

  // Cross-group transfer
  const nextToTabs = toGroup.openTabs.filter((t) => t !== filePath);
  const boundedIdx =
    typeof targetIndex === 'number'
      ? Math.max(0, Math.min(nextToTabs.length, targetIndex))
      : nextToTabs.length;
  nextToTabs.splice(boundedIdx, 0, filePath);

  const nextFromTabs = fromGroup.openTabs.filter((t) => t !== filePath);
  const shouldDropFromGroup =
    nextFromTabs.length === 0 && layout.groups.length > 1;

  const nextGroups: EditorGroup[] = [];
  for (const g of layout.groups) {
    if (g.id === fromGroupId) {
      if (shouldDropFromGroup) continue;
      const nextFromActive =
        g.activeFilePath === filePath
          ? (nextFromTabs[0] ?? null)
          : g.activeFilePath;
      nextGroups.push({
        ...g,
        openTabs: nextFromTabs,
        activeFilePath: nextFromActive,
      });
    } else if (g.id === toGroupId) {
      nextGroups.push({
        ...g,
        openTabs: nextToTabs,
        activeFilePath: filePath,
      });
    } else {
      nextGroups.push(g);
    }
  }

  return {
    ...layout,
    groups: nextGroups,
    activeGroupId: toGroupId,
  };
}

export function renameFileInLayout(
  layout: CodeStudioLayoutState,
  oldPath: string,
  newPath: string,
): CodeStudioLayoutState {
  return {
    ...layout,
    groups: layout.groups.map((g) => ({
      ...g,
      openTabs: Array.from(
        new Set(g.openTabs.map((t) => (t === oldPath ? newPath : t))),
      ),
      activeFilePath: g.activeFilePath === oldPath ? newPath : g.activeFilePath,
    })),
  };
}

export function getActiveGroup(layout: CodeStudioLayoutState): EditorGroup {
  return (
    layout.groups.find((g) => g.id === layout.activeGroupId) ?? layout.groups[0]!
  );
}

// ---------------------------------------------------------------------------
// Multi-session Terminal Dock State
// ---------------------------------------------------------------------------

export function createDefaultTerminalDockState(): CodeStudioTerminalDockState {
  const id = 'term-1';
  return {
    sessions: [
      {
        id,
        title: 'Terminal 1',
        history: [],
        lines: [],
        createdAt: Date.now(),
      },
    ],
    activeSessionId: id,
  };
}

export function createTerminalSession(
  dock: CodeStudioTerminalDockState,
): CodeStudioTerminalDockState {
  if (dock.sessions.length >= MAX_TERMINAL_SESSIONS) {
    return dock;
  }
  const existingNums = new Set(
    dock.sessions.map((s) => {
      const m = s.title.match(/(\d+)$/);
      return m ? Number(m[1]) : 0;
    }),
  );
  let num = 1;
  while (existingNums.has(num)) num += 1;
  const id = `term-${Date.now().toString(36)}-${num}`;
  const session: TerminalSessionState = {
    id,
    title: `Terminal ${num}`,
    history: [],
    lines: [],
    createdAt: Date.now(),
  };
  return {
    sessions: [...dock.sessions, session],
    activeSessionId: id,
  };
}

export function closeTerminalSession(
  dock: CodeStudioTerminalDockState,
  sessionId: string,
): CodeStudioTerminalDockState {
  if (dock.sessions.length <= 1) {
    return clearTerminalSession(dock, sessionId);
  }
  const nextSessions = dock.sessions.filter((s) => s.id !== sessionId);
  const nextActive =
    dock.activeSessionId === sessionId
      ? nextSessions[nextSessions.length - 1]!.id
      : dock.activeSessionId;
  return {
    sessions: nextSessions,
    activeSessionId: nextActive,
  };
}

export function clearTerminalSession(
  dock: CodeStudioTerminalDockState,
  sessionId: string,
): CodeStudioTerminalDockState {
  return {
    ...dock,
    sessions: dock.sessions.map((s) =>
      s.id === sessionId ? { ...s, lines: [] } : s,
    ),
  };
}

export function appendTerminalLines(
  dock: CodeStudioTerminalDockState,
  sessionId: string,
  newLines: readonly string[],
): CodeStudioTerminalDockState {
  if (newLines.length === 0) return dock;
  return {
    ...dock,
    sessions: dock.sessions.map((s) => {
      if (s.id !== sessionId) return s;
      const merged = [...s.lines, ...newLines];
      const clamped =
        merged.length > MAX_TERMINAL_LINES
          ? merged.slice(merged.length - MAX_TERMINAL_LINES)
          : merged;
      return { ...s, lines: clamped };
    }),
  };
}

export function recordTerminalHistory(
  dock: CodeStudioTerminalDockState,
  sessionId: string,
  command: string,
): CodeStudioTerminalDockState {
  const trimmed = command.trim();
  if (!trimmed) return dock;
  return {
    ...dock,
    sessions: dock.sessions.map((s) => {
      if (s.id !== sessionId) return s;
      const last = s.history[s.history.length - 1];
      const nextHistory = last === trimmed ? s.history : [...s.history, trimmed];
      const clamped =
        nextHistory.length > MAX_TERMINAL_HISTORY
          ? nextHistory.slice(nextHistory.length - MAX_TERMINAL_HISTORY)
          : nextHistory;
      return { ...s, history: clamped };
    }),
  };
}

// ---------------------------------------------------------------------------
// Genuine Cross-File Search Engine
// ---------------------------------------------------------------------------

function escapeRegexLiteral(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function searchWorkspaceFiles(
  files: Record<string, CodeStudioFile>,
  query: string,
  options: CrossFileSearchOptions = {},
): CrossFileSearchResult {
  const trimmed = query;
  if (!trimmed) {
    return { groups: [], totalMatches: 0, truncated: false, error: null };
  }

  const maxMatches = options.maxMatches ?? 250;
  let regex: RegExp;
  try {
    const body = options.useRegex ? trimmed : escapeRegexLiteral(trimmed);
    const wrapped = options.wholeWord ? `\\b(?:${body})\\b` : body;
    const flags = options.caseSensitive ? 'g' : 'gi';
    regex = new RegExp(wrapped, flags);
  } catch (err) {
    return {
      groups: [],
      totalMatches: 0,
      truncated: false,
      error: err instanceof Error ? err.message : 'Invalid regular expression.',
    };
  }

  const sortedPaths = Object.keys(files).sort((a, b) => a.localeCompare(b));
  const groups: CrossFileSearchFileGroup[] = [];
  let totalMatches = 0;
  let truncated = false;

  for (const path of sortedPaths) {
    const file = files[path];
    if (!file) continue;
    const lines = file.content.split(/\r?\n/);
    const hits: CrossFileSearchHit[] = [];

    for (let i = 0; i < lines.length; i += 1) {
      const lineText = lines[i] ?? '';
      regex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(lineText)) !== null) {
        const matchLen = match[0].length;
        hits.push({
          path,
          line: i + 1,
          column: match.index + 1,
          matchLength: Math.max(1, matchLen),
          lineText,
        });
        totalMatches += 1;
        if (totalMatches >= maxMatches) {
          truncated = true;
          break;
        }
        // Prevent zero-length regex infinite loops (e.g. ".*")
        if (matchLen === 0) {
          regex.lastIndex += 1;
        }
      }
      if (truncated) break;
    }

    if (hits.length > 0) {
      groups.push({ path, hits });
    }
    if (truncated) break;
  }

  return { groups, totalMatches, truncated, error: null };
}

// ---------------------------------------------------------------------------
// Fuzzy Matching for Command Palette & Quick Open (:line support)
// ---------------------------------------------------------------------------

export function fuzzyMatchScore(query: string, candidate: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  const c = candidate.toLowerCase();

  // Direct substring gets strong bonus
  const directIdx = c.indexOf(q);
  if (directIdx !== -1) {
    const boundaryBonus =
      directIdx === 0 || /[/._\-\s]/.test(c[directIdx - 1] ?? '') ? 40 : 10;
    return 200 + boundaryBonus - directIdx - (c.length - q.length) * 0.25;
  }

  let qi = 0;
  let score = 0;
  let consecutive = 0;
  for (let ci = 0; ci < c.length && qi < q.length; ci += 1) {
    if (c[ci] === q[qi]) {
      consecutive += 1;
      const boundary =
        ci === 0 || /[/._\-\s]/.test(c[ci - 1] ?? '') ? 14 : 0;
      score += 10 + boundary + consecutive * 4;
      qi += 1;
    } else {
      consecutive = 0;
    }
  }

  if (qi < q.length) return -1;
  return score - (c.length - q.length) * 0.15;
}

export function parseQuickOpenQuery(raw: string): {
  fileQuery: string;
  targetLine: number | null;
} {
  const trimmed = raw.trim();
  const match = trimmed.match(/^(.*?):(\d+)$/);
  if (match) {
    const parsedLine = Number.parseInt(match[2] ?? '', 10);
    return {
      fileQuery: (match[1] ?? '').trim(),
      targetLine: Number.isFinite(parsedLine) && parsedLine > 0 ? parsedLine : null,
    };
  }
  return { fileQuery: trimmed, targetLine: null };
}

export function rankQuickOpenFiles(
  paths: readonly string[],
  rawQuery: string,
  recentOpenOrder: readonly string[] = [],
): QuickOpenResult[] {
  const { fileQuery, targetLine } = parseQuickOpenQuery(rawQuery);
  const recentRank = new Map<string, number>();
  recentOpenOrder.forEach((p, idx) => recentRank.set(p, idx));

  const results: QuickOpenResult[] = [];
  for (const path of paths) {
    const baseScore = fuzzyMatchScore(fileQuery, path);
    if (baseScore < 0) continue;
    const recentBonus = recentRank.has(path)
      ? Math.max(0, 15 - (recentRank.get(path) ?? 0))
      : 0;
    results.push({
      path,
      score: baseScore + recentBonus,
      targetLine,
    });
  }

  return results.sort((a, b) =>
    b.score !== a.score ? b.score - a.score : a.path.localeCompare(b.path),
  );
}

// ---------------------------------------------------------------------------
// LocalStorage Persistence Helpers (Cross-Mode Restoration)
// ---------------------------------------------------------------------------

export function saveWorkbenchLayout(
  batchId: string,
  layout: CodeStudioLayoutState,
): void {
  if (typeof window === 'undefined' || !batchId) return;
  try {
    window.localStorage.setItem(
      `${LAYOUT_STORAGE_PREFIX}${batchId}`,
      JSON.stringify(layout),
    );
  } catch {
    // Ignore storage quota issues
  }
}

export function loadWorkbenchLayout(
  batchId: string,
): CodeStudioLayoutState | null {
  if (typeof window === 'undefined' || !batchId) return null;
  try {
    const raw = window.localStorage.getItem(`${LAYOUT_STORAGE_PREFIX}${batchId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CodeStudioLayoutState>;
    if (!Array.isArray(parsed.groups) || parsed.groups.length === 0) return null;
    return {
      splitDirection:
        parsed.splitDirection === 'horizontal' ? 'horizontal' : 'vertical',
      groups: parsed.groups.map((g, idx) => ({
        id: typeof g.id === 'string' && g.id ? g.id : `group-${idx + 1}`,
        openTabs: Array.isArray(g.openTabs)
          ? g.openTabs.filter((t): t is string => typeof t === 'string')
          : [],
        activeFilePath:
          typeof g.activeFilePath === 'string' ? g.activeFilePath : null,
      })),
      activeGroupId:
        typeof parsed.activeGroupId === 'string'
          ? parsed.activeGroupId
          : (parsed.groups[0]?.id ?? 'group-1'),
      sidebarOpen: Boolean(parsed.sidebarOpen),
      sidebarTab:
        parsed.sidebarTab === 'search' ||
        parsed.sidebarTab === 'git' ||
        parsed.sidebarTab === 'snapshots' ||
        parsed.sidebarTab === 'runtimes'
          ? parsed.sidebarTab
          : 'explorer',
      bottomPanelOpen:
        typeof parsed.bottomPanelOpen === 'boolean'
          ? parsed.bottomPanelOpen
          : true,
      bottomTab:
        parsed.bottomTab === 'terminal' ||
        parsed.bottomTab === 'problems' ||
        parsed.bottomTab === 'preview' ||
        parsed.bottomTab === 'stdin'
          ? parsed.bottomTab
          : 'output',
      editorPrefs: {
        wordWrap: parsed.editorPrefs?.wordWrap ?? true,
        minimap: parsed.editorPrefs?.minimap ?? false,
        fontSize:
          typeof parsed.editorPrefs?.fontSize === 'number'
            ? Math.min(20, Math.max(11, parsed.editorPrefs.fontSize))
            : 13,
      },
    };
  } catch {
    return null;
  }
}

export function saveTerminalDockState(
  batchId: string,
  state: CodeStudioTerminalDockState,
): void {
  if (typeof window === 'undefined' || !batchId) return;
  try {
    window.localStorage.setItem(
      `${TERMINAL_STORAGE_PREFIX}${batchId}`,
      JSON.stringify(state),
    );
  } catch {
    // Ignore storage quota issues
  }
}

export function loadTerminalDockState(
  batchId: string,
): CodeStudioTerminalDockState | null {
  if (typeof window === 'undefined' || !batchId) return null;
  try {
    const raw = window.localStorage.getItem(
      `${TERMINAL_STORAGE_PREFIX}${batchId}`,
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CodeStudioTerminalDockState>;
    if (!Array.isArray(parsed.sessions) || parsed.sessions.length === 0) {
      return null;
    }
    const sessions: TerminalSessionState[] = parsed.sessions
      .slice(0, MAX_TERMINAL_SESSIONS)
      .map((s, idx) => ({
        id: typeof s.id === 'string' && s.id ? s.id : `term-${idx + 1}`,
        title:
          typeof s.title === 'string' && s.title
            ? s.title
            : `Terminal ${idx + 1}`,
        history: Array.isArray(s.history)
          ? s.history
              .filter((x): x is string => typeof x === 'string')
              .slice(-MAX_TERMINAL_HISTORY)
          : [],
        lines: Array.isArray(s.lines)
          ? s.lines
              .filter((x): x is string => typeof x === 'string')
              .slice(-MAX_TERMINAL_LINES)
          : [],
        createdAt: typeof s.createdAt === 'number' ? s.createdAt : Date.now(),
      }));
    const activeSessionId = sessions.some((s) => s.id === parsed.activeSessionId)
      ? (parsed.activeSessionId as string)
      : sessions[0]!.id;
    return { sessions, activeSessionId };
  } catch {
    return null;
  }
}
