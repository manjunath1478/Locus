import { parseNoteMeta, stripNoteMetaHeader } from '@/lib/noteStudioUtils';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { useBatchStore } from '@/stores/useBatchStore';
import { usePlayerStore } from '@/stores/usePlayerStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { useThemeStore } from '@/stores/useThemeStore';
export function readableNote(content: string | null | undefined) {
  if (!content) return false;
  const meta = parseNoteMeta(content);
  return !meta.trashedAt && !meta.isLocked;
}

let code: {
  path: string;
  content: string;
  errors: string;
  owner: string;
  workspace: string;
} | null = null;
export function rememberCode(path: string, content: string, errors: string, owner: string) {
  code = {
    path,
    content: content.slice(0, 16000),
    errors: errors.slice(0, 1500),
    owner,
    workspace: useWorkspaceStore.getState().activeWorkspaceId,
  };
}
export function currentCode(owner: string) {
  return code?.owner === owner && code.workspace === useWorkspaceStore.getState().activeWorkspaceId
    ? code
    : null;
}
export function snapshot(owner: string) {
  const workspace = useWorkspaceStore.getState().activeWorkspaceId;
  const inScope = (item: { workspace_ids: string[] }) =>
    workspace === 'all' || item.workspace_ids.includes(workspace);
  const { activeTrack, currentTime } = usePlayerStore.getState();
  const { mode, isRunning, timeLeftSec } = usePomodoroStore.getState();
  const courses = Object.values(useBatchStore.getState().batches)
    .filter(inScope)
    .map(({ id, title }) => ({ id, title }));
  const currentRoute = typeof location !== 'undefined' ? location.pathname : '/';
  const activeCourse =
    courses.find((c) => currentRoute.includes(c.id)) ??
    courses.find((c) => c.id === activeTrack?.batchId);
  const dueTasks = Object.values(useCommandStore.getState().tasksById)
    .filter((t) => !t.is_done && (workspace === 'all' || t.workspace_id === workspace))
    .sort((a, b) => (a.due_at || 'z').localeCompare(b.due_at || 'z'))
    .map(({ id, title, due_at }) => ({ id, title, due_at }));
  const recentNotes = Object.values(useLibraryStore.getState().materialsById)
    .filter((n) => inScope(n) && readableNote(n.content_md))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .slice(0, 4)
    .map((n) => ({ title: n.title, excerpt: stripNoteMetaHeader(n.content_md).slice(0, 300) }));
  return {
    now: new Date().toString(),
    currentRoute,
    workspace,
    activeCourse: activeCourse ?? null,
    lesson: activeTrack?.title,
    videoTimestampSec: Math.floor(currentTime),
    activeCodeFile: currentCode(owner)?.path ?? null,
    dueTasks: dueTasks.slice(0, 24),
    recentNotes,
    courses: courses.slice(0, 30),
    pomodoro: { mode, isRunning, timeLeftSec },
    theme: useThemeStore.getState().colorMode,
  };
}
