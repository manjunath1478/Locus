import {StudyTool} from '@/components/ai/StudyTools';
import {swipeTask} from '@/components/power/PowerLayer'
import { toLocalIsoDate } from '@/lib/habitUtils';
import { BottomSheet } from '@/components/ui/BottomSheet';
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Link } from '@tanstack/react-router';
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Columns3,
  Download,
  Flag,
  GripVertical,
  ListTodo,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { FlowButton } from '@/components/ui/FlowButton';
import {
  AppleCheckbox,
  AppleDisclosure,
  AppleDropdown,
  AppleSegmentedControl,
} from '@/components/ui/apple';
import { AIToolsTriggerButton } from '@/components/ai-drawer';
import { HeaderOverflowMenu } from '@/components/ui/HeaderOverflowMenu';
import { SmartModuleEmptyState } from '@/components/ui/ImportExportActions';
import { parseNaturalLanguageTask } from '@/lib/taskQuickParser';
import {
  SmartAiImportModal,
  type SmartImportCommitPayload,
} from '@/components/ui/SmartAiImportModal';
import { pushSmartToast } from '@/components/ui/SmartToast';
import { useStudySidePanelBridge } from '@/features/study-mode/StudySidePanelContext';
import {
  filterTasks,
  formatDueLabel,
  isOverdue,
  PRIORITY_META,
} from '@/lib/commandUtils';
import { cn } from '@/lib/utils';
import { useBatchStore } from '@/stores/useBatchStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { playThemeSfx } from '@/theme/sfx';
import type { PriorityLevel, Task } from '@/types/database';
import { exportJsonBackup } from '@/utils/smartImportParser';

type TasksViewMode = 'list' | 'kanban';
const TASKS_VIEW_MODE_KEY = 'locus_tasks_view_mode_v1';
const TASKS_IN_PROGRESS_KEY = 'locus_task_in_progress_v1';

const PRIORITIES: readonly PriorityLevel[] = ['low', 'medium', 'high', 'critical'];

type TaskKanbanColumnId = 'todo' | 'in_progress' | 'priority' | 'done';

interface KanbanColumnDef {
  id: TaskKanbanColumnId;
  label: string;
  defaultPriority: PriorityLevel;
  dotColor: string;
}

const KANBAN_COLUMNS: readonly KanbanColumnDef[] = [
  { id: 'todo', label: 'To Do', defaultPriority: 'medium', dotColor: '#64748B' },
  {
    id: 'in_progress',
    label: 'In Progress',
    defaultPriority: 'medium',
    dotColor: 'var(--accent-primary)',
  },
  { id: 'priority', label: 'Priority', defaultPriority: 'high', dotColor: '#F43F5E' },
  { id: 'done', label: 'Done', defaultPriority: 'low', dotColor: '#10B981' },
];

function readInProgressIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(TASKS_IN_PROGRESS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string')
      : [];
  } catch {
    return [];
  }
}

function EditTaskDetails({ task, onClose }: { task: Task; onClose: () => void }) {
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes ?? '');
  const [priority, setPriority] = useState<PriorityLevel>(task.priority);
  const [dueDate, setDueDate] = useState(() =>
    task.due_at ? task.due_at.slice(0, 10) : '',
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const editTask = useCommandStore((state) => state.editTaskDetails);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await editTask(task.id, {
        title,
        notes,
        priority,
        due_at: dueDate ? `${dueDate}T21:00:00` : null,
      });
      pushSmartToast('Task updated', 'success');
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this task. Try again.');
      setSaving(false);
    }
  }
  return (
    <BottomSheet open title="Edit task" onClose={() => { if (!saving) onClose(); }}>
      <form onSubmit={save} className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            Title
          </label>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="h-10 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Priority
            </label>
            <AppleDropdown<PriorityLevel>
              size="md"
              fullWidth
              ariaLabel="Task priority"
              value={priority}
              onChange={setPriority}
              options={PRIORITIES.map((lvl) => ({
                value: lvl,
                label: PRIORITY_META[lvl].label,
              }))}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Due date
            </label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="h-10 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            Notes
          </label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>
        {error ? <p role="alert" className="text-xs font-medium text-rose-500">{error}</p> : null}
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="inline-flex h-9 items-center rounded-locus-sm border border-[var(--border-subtle)] px-4 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || !title.trim()}
            className="locus-accent-btn inline-flex h-9 items-center rounded-locus-sm px-5 text-xs font-semibold disabled:opacity-45"
          >
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}

export default function TasksPage() {
  const {
    isEmbeddedInStudyPanel,
    openBatchInPanel,
  } = useStudySidePanelBridge();

  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const workspaceOrder = useWorkspaceStore((s) => s.workspaceOrder);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);

  const batches = useBatchStore((s) => s.batches);
  const batchOrder = useBatchStore((s) => s.batchOrder);

  const tasksById = useCommandStore((s) => s.tasksById);
  const taskOrder = useCommandStore((s) => s.taskOrder);
  const createTask = useCommandStore((s) => s.createTask);
  const importTasks = useCommandStore((s) => s.importTasks);
  const toggleTaskDone = useCommandStore((s) => s.toggleTaskDone);
  const updateTaskPriority = useCommandStore((s) => s.updateTaskPriority);
  const deleteTask = useCommandStore((s) => s.deleteTask);

  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const sfxOn = useThemeStore((s) => s.sfxOn);

  const [viewMode, setViewMode] = useState<TasksViewMode>(() => {
    if (typeof window === 'undefined') return 'kanban';
    const saved = window.localStorage.getItem(TASKS_VIEW_MODE_KEY);
    return saved === 'list' ? 'list' : 'kanban';
  });

  const handleSelectViewMode = (mode: TasksViewMode) => {
    setViewMode(mode);
    try {
      window.localStorage.setItem(TASKS_VIEW_MODE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
  };

  const [showUrgentAll, setShowUrgentAll] = useState(false);
  const [sortOrder, setSortOrder] = useState('priority');
  const [searchQuery, setSearchQuery] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [compactActions, setCompactActions] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 639px)');
    const sync = () => setCompactActions(query.matches);
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);
  const [openMenuTaskId, setOpenMenuTaskId] = useState<string | null>(null);
  const [openMenuUpward, setOpenMenuUpward] = useState(false);
  const [inlineDrafts, setInlineDrafts] = useState<Record<string, string>>({});
  const [inProgressIds, setInProgressIds] = useState<string[]>(readInProgressIds);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TaskKanbanColumnId | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const persistInProgress = (next: string[]) => {
    setInProgressIds(next);
    try {
      window.localStorage.setItem(TASKS_IN_PROGRESS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const inProgressSet = useMemo(() => new Set(inProgressIds), [inProgressIds]);

  const [showAdvancedComposer, setShowAdvancedComposer] = useState(false);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [priority, setPriority] = useState<PriorityLevel>('high');
  const [dueDate, setDueDate] = useState(() => toLocalIsoDate(new Date()));
  const [batchId, setBatchId] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!openMenuTaskId || compactActions) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-task-menu-root="true"]')) return;
      setOpenMenuTaskId(null);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenMenuTaskId(null);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuTaskId, compactActions]);

  const allTasks = useMemo(
    () =>
      taskOrder
        .map((id) => tasksById[id])
        .filter((t): t is NonNullable<typeof t> => Boolean(t)),
    [taskOrder, tasksById],
  );

  const visibleTasks = useMemo(() => {
    const tasks = filterTasks(allTasks, { activeWorkspaceId, showAllWorkspacesUrgent: showUrgentAll, filter: 'all', search: searchQuery });
    if (sortOrder === 'title') return tasks.sort((a, b) => a.title.localeCompare(b.title));
    if (sortOrder === 'due') return tasks.sort((a, b) => (a.due_at ?? '9999').localeCompare(b.due_at ?? '9999'));
    return tasks;
  }, [allTasks, activeWorkspaceId, showUrgentAll, searchQuery, sortOrder]);

  const [showCompletedInList, setShowCompletedInList] = useState(true);
  const [listQuickAddDraft, setListQuickAddDraft] = useState('');
  const { requestDelete, dialogProps } = useDeleteConfirmation();

  // Keep inProgressIds clean whenever tasks are deleted or marked done externally
  useEffect(() => {
    setInProgressIds((prev) => {
      if (prev.length === 0) return prev;
      const validOpenIds = new Set(
        allTasks.filter((t) => !t.is_done).map((t) => t.id),
      );
      const next = prev.filter((id) => validOpenIds.has(id));
      if (next.length === prev.length) return prev;
      try {
        window.localStorage.setItem(TASKS_IN_PROGRESS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, [allTasks]);

  const listViewSections = useMemo(() => {
    const open = visibleTasks.filter(task => !task.is_done);
    const completed = visibleTasks.filter((t) => t.is_done);
    return { open, completed };
  }, [visibleTasks]);

  const columnsData = useMemo(() => {
    const grouped: Record<TaskKanbanColumnId, Task[]> = {
      todo: [],
      in_progress: [],
      priority: [],
      done: [],
    };
    for (const task of visibleTasks) {
      if (task.is_done) {
        grouped.done.push(task);
      } else if (inProgressSet.has(task.id)) {
        grouped.in_progress.push(task);
      } else if (task.priority === 'critical' || task.priority === 'high') {
        grouped.priority.push(task);
      } else {
        grouped.todo.push(task);
      }
    }
    return grouped;
  }, [visibleTasks, inProgressSet]);

  const workspaceCounts = useMemo(() => {
    const scoped =
      activeWorkspaceId === 'all'
        ? allTasks
        : allTasks.filter((t) => t.workspace_id === activeWorkspaceId);
    const open = scoped.filter((t) => !t.is_done).length;
    const completed = scoped.filter((t) => t.is_done).length;
    return { total: scoped.length, open, completed };
  }, [allTasks, activeWorkspaceId]);

  const workspaceBatches = useMemo(() => {
    return batchOrder
      .map((id) => batches[id])
      .filter((b): b is NonNullable<typeof b> => {
        if (!b) return false;
        if (activeWorkspaceId === 'all') return true;
        return b.workspace_ids.includes(activeWorkspaceId);
      });
  }, [batchOrder, batches, activeWorkspaceId]);

  const activeWorkspaceName =
    activeWorkspaceId === 'all'
      ? 'All Workspaces'
      : workspaces[activeWorkspaceId]?.name ?? 'Workspace';

  const resolveTargetWorkspaceId = () =>
    activeWorkspaceId !== 'all'
      ? activeWorkspaceId
      : workspaceOrder[0] ?? 'ws-exam';

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setFormError('Enter a task title.');
      return;
    }
    setFormError(null);
    const dueIso = dueDate ? new Date(`${dueDate}T20:00:00`).toISOString() : null;

    await createTask({
      workspaceId: resolveTargetWorkspaceId(),
      title: trimmed,
      notes: notes.trim() || null,
      priority,
      batchId: batchId || null,
      dueAt: dueIso,
    });

    setTitle('');
    setNotes('');
    setBatchId('');
    setComposerOpen(false);
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
  };

  const handleInlineAdd = async (
    event: FormEvent,
    col: KanbanColumnDef,
  ) => {
    event.preventDefault();
    const raw = (inlineDrafts[col.id] ?? '').trim();
    if (!raw) return;

    const created = await createTask({
      workspaceId: resolveTargetWorkspaceId(),
      title: raw,
      priority: col.defaultPriority,
      dueAt: new Date().toISOString(),
    });
    if (created && col.id === 'in_progress') {
      persistInProgress([...inProgressIds.filter((id) => id !== created.id), created.id]);
    }
    setInlineDrafts((prev) => ({ ...prev, [col.id]: '' }));
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
  };

  const handleListQuickAdd = async (event: FormEvent) => {
    event.preventDefault();
    const raw = listQuickAddDraft.trim();
    if (!raw) return;
    const parsed = parseNaturalLanguageTask(raw);
    await createTask({
      workspaceId: resolveTargetWorkspaceId(),
      title: parsed.title,
      priority: parsed.priority,
      dueAt: parsed.dueAt ?? new Date().toISOString(),
    });
    setListQuickAddDraft('');
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
  };

  const handleToggle = async (taskId: string) => {
    const done = await toggleTaskDone(taskId);
    if (done && inProgressSet.has(taskId)) {
      persistInProgress(inProgressIds.filter((id) => id !== taskId));
    }
    playThemeSfx(effectiveTheme, done ? 'complete' : 'tap', sfxOn);
  };

  const handleDeleteTask = (taskId: string) => {
    const snapshot = tasksById[taskId];
    setOpenMenuTaskId(null);
    requestDelete({
      title: 'Delete task?',
      description: snapshot
        ? `Remove "${snapshot.title}" from your tasks?`
        : 'Remove this task from your list?',
      confirmLabel: 'Delete Task',
      onConfirm: async () => {
        if (inProgressSet.has(taskId)) {
          persistInProgress(inProgressIds.filter((id) => id !== taskId));
        }
        try {
          await deleteTask(taskId);
          playThemeSfx(effectiveTheme, 'tap', sfxOn);
          if (snapshot) {
            pushSmartToast(`Deleted "${snapshot.title}"`, 'info', {
              durationMs: 5000,
              actionLabel: 'Undo',
              onAction: () => {
                void createTask({
                  workspaceId: snapshot.workspace_id,
                  title: snapshot.title,
                  notes: snapshot.notes ?? undefined,
                  priority: snapshot.priority,
                  batchId: snapshot.batch_id,
                  dueAt: snapshot.due_at,
                });
              },
            });
          }
        } catch {
          pushSmartToast('Could not delete task.', 'info');
        }
      },
    });
  };

  const handleMoveTaskToColumn = async (
    task: Task,
    targetColId: TaskKanbanColumnId,
  ) => {
    if (targetColId === 'done') {
      if (inProgressSet.has(task.id)) {
        persistInProgress(inProgressIds.filter((id) => id !== task.id));
      }
      if (!task.is_done) {
        await toggleTaskDone(task.id);
      }
      playThemeSfx(effectiveTheme, 'complete', sfxOn);
      return;
    }

    if (task.is_done) {
      await toggleTaskDone(task.id);
    }

    if (targetColId === 'in_progress') {
      if (!inProgressSet.has(task.id)) {
        persistInProgress([...inProgressIds, task.id]);
      }
    } else if (targetColId === 'priority') {
      if (inProgressSet.has(task.id)) {
        persistInProgress(inProgressIds.filter((id) => id !== task.id));
      }
      if (task.priority !== 'high' && task.priority !== 'critical') {
        await updateTaskPriority(task.id, 'high');
      }
    } else if (targetColId === 'todo') {
      if (inProgressSet.has(task.id)) {
        persistInProgress(inProgressIds.filter((id) => id !== task.id));
      }
      if (task.priority === 'high' || task.priority === 'critical') {
        await updateTaskPriority(task.id, 'medium');
      }
    }
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
  };

  const handleDropOnColumn = async (
    event: DragEvent<HTMLElement>,
    targetColId: TaskKanbanColumnId,
  ) => {
    event.preventDefault();
    const id = event.dataTransfer.getData('text/plain') || draggedTaskId;
    setDraggedTaskId(null);
    setDragOverCol(null);
    if (!id) return;
    const task = tasksById[id];
    if (!task) return;
    await handleMoveTaskToColumn(task, targetColId);
  };

  const handleCommitImport = async ({
    data: parsed,
    selectedIndices,
    targetWorkspaceId,
    mode,
  }: SmartImportCommitPayload) => {
    if (parsed.moduleId !== 'tasks') return;
    const picked = selectedIndices
      .map((i) => parsed.items[i])
      .filter((t): t is NonNullable<typeof t> => Boolean(t));
    if (picked.length === 0) return;
    await importTasks(targetWorkspaceId, picked, mode);
  };

  const handleExport = () => {
    const scoped =
      activeWorkspaceId === 'all'
        ? allTasks
        : allTasks.filter((t) => t.workspace_id === activeWorkspaceId);
    return exportJsonBackup('tasks', activeWorkspaceName, {
      tasks: scoped.map((t) => ({
        title: t.title,
        notes: t.notes,
        priority: t.priority,
        dueDate: t.due_at ? t.due_at.slice(0, 10) : null,
        isDone: t.is_done,
      })),
    });
  };

  const renderListTaskRow = (task: Task) => {
    const meta = PRIORITY_META[task.priority];
    const linkedBatch = task.batch_id ? batches[task.batch_id] : null;
    const overdue = isOverdue(task.due_at, task.is_done);
    const menuOpen = openMenuTaskId === task.id;
    const isInProgress = !task.is_done && inProgressSet.has(task.id);

    return (
      <motion.li
        key={task.id} {...swipeTask(task.id)}
        layout="position"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: 0.16 }}
        data-testid={`task-list-row-${task.id}`}
        data-lumi-id={task.id}
        whileHover={{ backgroundColor: 'var(--bg-pill-track)' }}
        whileTap={{ scale: 0.985 }}
        className="group relative flex items-center gap-3 px-1.5 py-2.5"
      >
        <AppleCheckbox
          checked={task.is_done}
          onChange={() => void handleToggle(task.id)}
          ariaLabel={
            task.is_done
              ? `Mark '${task.title}' incomplete`
              : `Complete '${task.title}'`
          }
          size="md"
        />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                'truncate text-sm transition-colors duration-200',
                task.is_done
                  ? 'text-[var(--text-muted)] line-through decoration-[var(--accent-primary)]/60'
                  : 'font-medium text-[var(--text-primary)]',
              )}
            >
              {task.title}
            </span>
            {isInProgress ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-locus-xs border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-primary)]">
                In Progress
              </span>
            ) : null}
            <span className="inline-flex shrink-0 items-center gap-1 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: meta.color }}
              />
              <span>{meta.label}</span>
            </span>
          </div>

          {task.notes || linkedBatch ? (
            <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
              {task.notes ? (
                <span className="truncate">{task.notes}</span>
              ) : null}
              {linkedBatch ? (
                isEmbeddedInStudyPanel ? (
                  <button
                    type="button"
                    onClick={() => openBatchInPanel({ batchId: linkedBatch.id })}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium text-[var(--accent-primary)] no-underline transition-opacity hover:opacity-75"
                  >
                    <span className="max-w-[140px] truncate">
                      {linkedBatch.title}
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </button>
                ) : (
                  <Link
                    to="/batches/$batchId"
                    params={{ batchId: linkedBatch.id }}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium text-[var(--accent-primary)] no-underline transition-opacity hover:opacity-75"
                  >
                    <span className="max-w-[140px] truncate">
                      {linkedBatch.title}
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </Link>
                )
              ) : null}
            </div>
          ) : null}
        </div>

        <span
          className={cn(
            'shrink-0 font-mono text-[11px] tabular-nums',
            overdue
              ? 'font-medium text-rose-600 [[data-mode=extra-dark]_&]:text-rose-400'
              : 'text-[var(--text-muted)]',
          )}
        >
          {task.is_done ? 'Completed' : formatDueLabel(task.due_at)}
        </span>

        <div data-task-menu-root="true" className="relative shrink-0"><StudyTool task={task}/>
          <button
            type="button"
            onClick={(e) => {
              if (!menuOpen && typeof window !== 'undefined') {
                const rect = e.currentTarget.getBoundingClientRect();
                const spaceBelow = window.innerHeight - rect.bottom;
                setOpenMenuUpward(spaceBelow < 240 && rect.top > spaceBelow);
              }
              setOpenMenuTaskId(menuOpen ? null : task.id);
            }}
            aria-expanded={menuOpen}
            aria-label={`Actions for '${task.title}'`}
            className="inline-flex h-10 w-10 items-center justify-center rounded-locus-sm text-[var(--text-muted)] opacity-85 transition hover:bg-[var(--bg-pill-active)] hover:text-[var(--text-primary)] sm:h-8 sm:w-8 sm:opacity-70 sm:group-hover:opacity-100"
          >
            <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {menuOpen && !compactActions ? (
            <div
              className={cn(
                'liquid-glass absolute right-0 z-20 w-44 rounded-locus-sm p-1',
                openMenuUpward ? 'bottom-full mb-1' : 'top-full mt-1',
              )}
            >
              {!task.is_done ? (
                <button
                  type="button"
                  onClick={() => {
                    if (isInProgress) {
                      persistInProgress(
                        inProgressIds.filter((id) => id !== task.id),
                      );
                    } else {
                      persistInProgress([...inProgressIds, task.id]);
                    }
                    setOpenMenuTaskId(null);
                    playThemeSfx(effectiveTheme, 'tap', sfxOn);
                  }}
                  className="flex w-full items-center gap-2 rounded-locus-sm px-2.5 py-2 text-left text-xs text-[var(--text-primary)] transition hover:bg-[var(--bg-pill-active)]"
                >
                  <ArrowRight
                    className="h-3.5 w-3.5 text-[var(--text-muted)]"
                    aria-hidden="true"
                  />
                  <span>
                    {isInProgress ? 'Move to To Do' : 'Mark In Progress'}
                  </span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  void updateTaskPriority(task.id, meta.next);
                  setOpenMenuTaskId(null);
                  playThemeSfx(effectiveTheme, 'tap', sfxOn);
                }}
                className="flex w-full items-center gap-2 rounded-locus-sm px-2.5 py-2 text-left text-xs text-[var(--text-primary)] transition hover:bg-[var(--bg-pill-active)]"
              >
                <Flag
                  className="h-3.5 w-3.5 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <span>Set {PRIORITY_META[meta.next].label}</span>
              </button>
              <button type="button" onClick={() => { setOpenMenuTaskId(null); setEditingTask(task); }}
                className="flex w-full items-center gap-2 rounded-locus-sm px-2.5 py-2 text-left text-xs hover:bg-[var(--bg-pill-active)]">
                <Pencil size={14} /> Edit task
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteTask(task.id)}
                className="flex w-full items-center gap-2 rounded-locus-sm px-2.5 py-2 text-left text-xs font-medium text-rose-600 transition hover:bg-rose-500/10 [[data-mode=extra-dark]_&]:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Delete</span>
              </button>
            </div>
          ) : null}
        </div>
      </motion.li>
    );
  };

  return (
    <div
      className={cn(
        'mx-auto w-full',
        isEmbeddedInStudyPanel
          ? 'px-3.5 pt-4 pb-8'
          : 'workspace-page',
      )}
    >
      {/* Unified 3-Control Header: [Search] · [⋯ Overflow] · [+ New Task] */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Tasks
          </h1>
          <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
            {workspaceCounts.open} open · {workspaceCounts.completed} done
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-52">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <label htmlFor="tasks-search-input" className="sr-only">
              Search tasks
            </label>
            <input
              id="tasks-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks..."
              className={cn(
                'h-10 sm:h-9 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] pl-9 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none',
                searchQuery ? 'pr-8' : 'pr-3',
              )}
            />
            {searchQuery ? (
              <button
                type="button"
                aria-label="Clear task search"
                onClick={() => setSearchQuery('')}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-0.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <AppleSegmentedControl<TasksViewMode>
            layoutId="tasks-view-mode"
            size="sm"
            ariaLabel="Task view mode"
            value={viewMode}
            onChange={(id) => handleSelectViewMode(id)}
            items={[
              {
                id: 'kanban',
                label: 'Board',
                icon: <Columns3 className="h-3.5 w-3.5" />,
                testId: 'tasks-view-kanban-btn',
              },
              {
                id: 'list',
                label: 'List',
                icon: <ListTodo className="h-3.5 w-3.5" />,
                testId: 'tasks-view-list-btn',
              },
            ]}
          />

          <AIToolsTriggerButton
            toolId="task-study-plan"
            testId="tasks-ai-tools-btn"
          />

          <AppleDropdown
            size="sm"
            ariaLabel="Sort tasks"
            value={sortOrder}
            onChange={(val) => setSortOrder(val)}
            options={[
              { value: 'priority', label: 'Priority' },
              { value: 'due', label: 'Due date' },
              { value: 'title', label: 'Title A–Z' },
            ]}
          />
          {searchQuery.trim() || showUrgentAll || sortOrder !== 'priority' ? (
            <button
              type="button"
              data-testid="tasks-clear-filters-btn"
              onClick={() => {
                setSearchQuery('');
                setShowUrgentAll(false);
                setSortOrder('priority');
              }}
              className="inline-flex h-9 items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear filters</span>
            </button>
          ) : null}
          <HeaderOverflowMenu
            label="Tasks actions"
            testId="tasks-overflow-menu"
            items={[
              {
                id: 'urgent-all',
                label: showUrgentAll ? 'Showing All Workspaces Urgent' : 'All Urgent Across Workspaces',
                icon: <Flag className="h-3.5 w-3.5" />,
                active: showUrgentAll,
                onSelect: () => {
                  setShowUrgentAll((prev) => !prev);
                  playThemeSfx(effectiveTheme, 'tap', sfxOn);
                },
              },
              {
                id: 'ai-import-tasks',
                label: 'AI Import Tasks',
                icon: <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />,
                dividerBefore: true,
                testId: 'ai-import-trigger-tasks',
                onSelect: () => setImportOpen(true),
              },
              {
                id: 'export-tasks',
                label: 'Export Backup (.json)',
                icon: <Download className="h-3.5 w-3.5" />,
                testId: 'export-backup-trigger-tasks',
                onSelect: () => {
                  const file = handleExport();
                  if (file) pushSmartToast(`Exported ${file}`, 'info');
                },
              },
            ]}
          />

          <FlowButton
            variant="accent"
            size="sm"
            data-testid="tasks-new-btn"
            onClick={() => {
              setComposerOpen((prev) => !prev);
              setTimeout(() => titleInputRef.current?.focus(), 40);
            }}
            className="min-h-[40px] sm:min-h-[36px]"
          >
            {composerOpen ? (
              <>
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Close</span>
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>New Task</span>
              </>
            )}
          </FlowButton>
        </div>
      </header>

      {/* Expandable Full New Task Composer */}
      {composerOpen ? (
        <section
          aria-labelledby="new-task-heading"
          className="mt-4 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              id="new-task-heading"
              className="text-sm font-semibold text-[var(--text-primary)]"
            >
              New Task
            </h2>
            <span className="text-xs text-[var(--text-muted)]">
              {activeWorkspaceName}
            </span>
          </div>

          <form
            onSubmit={(e) => void handleSubmit(e)}
            noValidate
            className={cn(
              'mt-4 grid grid-cols-1 gap-3',
              !isEmbeddedInStudyPanel && 'md:grid-cols-12',
            )}
          >
            <div className="md:col-span-5">
              <label
                htmlFor="task-title-input"
                className="block text-xs text-[var(--text-muted)]"
              >
                Title
              </label>
              <input
                ref={titleInputRef}
                id="task-title-input"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="e.g., Derive Spectral Theorem proof"
                className="mt-1 min-h-[38px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
              {formError ? (
                <p
                  role="alert"
                  className="mt-1 text-xs font-medium text-rose-600 [[data-mode=extra-dark]_&]:text-rose-400"
                >
                  {formError}
                </p>
              ) : (
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                  Saved to {activeWorkspaceName} · add a day or priority naturally if needed.
                </p>
              )}
            </div>

            <div className="md:col-span-2">
              <span className="block text-xs text-[var(--text-muted)]">
                Priority
              </span>
              <div className="mt-1">
                <AppleDropdown<PriorityLevel>
                  size="sm"
                  fullWidth
                  ariaLabel="New task priority"
                  value={priority}
                  onChange={setPriority}
                  options={PRIORITIES.map((lvl) => ({
                    value: lvl,
                    label: PRIORITY_META[lvl].label,
                  }))}
                />
              </div>
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="task-due-input"
                className="block text-xs text-[var(--text-muted)]"
              >
                Due
              </label>
              <input
                id="task-due-input"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-1 min-h-[38px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <div className="flex items-end md:col-span-3">
              <FlowButton
                variant="accent"
                type="submit"
                data-testid="create-task-submit"
                className="min-h-[38px] w-full"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Task</span>
              </FlowButton>
            </div>

            <div className="md:col-span-12">
              <AppleDisclosure
                variant="row"
                title="Advanced options"
                subtitle="Optional course link & note"
                open={showAdvancedComposer}
                onOpenChange={setShowAdvancedComposer}
              >
                <div
                  className={cn(
                    'grid grid-cols-1 gap-3 pt-2',
                    !isEmbeddedInStudyPanel && 'md:grid-cols-12',
                  )}
                >
                  <div className="md:col-span-4">
                    <span className="block text-xs text-[var(--text-muted)]">
                      Course (optional)
                    </span>
                    <div className="mt-1">
                      <AppleDropdown<string>
                        size="sm"
                        fullWidth
                        ariaLabel="Optional course link"
                        value={batchId}
                        onChange={setBatchId}
                        options={[
                          { value: '', label: 'None' },
                          ...workspaceBatches.map((batch) => ({
                            value: batch.id,
                            label: batch.title,
                          })),
                        ]}
                      />
                    </div>
                  </div>

                  <div className="md:col-span-8">
                    <label
                      htmlFor="task-notes-input"
                      className="block text-xs text-[var(--text-muted)]"
                    >
                      Optional note
                    </label>
                    <input
                      id="task-notes-input"
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Optional note..."
                      aria-label="Optional task note"
                      className="mt-1 min-h-[38px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>
                </div>
              </AppleDisclosure>
            </div>
          </form>
        </section>
      ) : null}

      {/* Unified List View or 4-Column Kanban Board */}
      {workspaceCounts.total === 0 && !showUrgentAll ? (
        <div className="mt-8">
          <SmartModuleEmptyState
            title={`No tasks in ${activeWorkspaceName} yet`}
            description="Create a task or import a checklist from any AI."
            manualLabel="New Task"
            onCreateManual={() => {
              setComposerOpen(true);
              setTimeout(() => titleInputRef.current?.focus(), 40);
            }}
            onOpenAiImport={() => setImportOpen(true)}
          />
        </div>
      ) : viewMode === 'list' ? (
        <div
          data-testid="tasks-list"
          data-view-mode="list"
          className="mt-6 space-y-4"
        >
          {/* Unified Open Tasks Section */}
          <section
            aria-label="Open Tasks"
            className="border-t border-[var(--border-subtle)] pt-3"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
              <div className="flex items-center gap-2">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                />
                <h2 className="text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
                  Open Tasks
                </h2>
              </div>
              <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                {listViewSections.open.length}{' '}
                {listViewSections.open.length === 1 ? 'task' : 'tasks'}
              </span>
            </div>

            <ul className="mt-1 divide-y divide-[var(--border-subtle)]">
              {listViewSections.open.length === 0 ? (
                <li className="py-6 text-center text-xs text-[var(--text-muted)]">
                  All caught up — no open tasks matching your filter.
                </li>
              ) : (
                <AnimatePresence initial={false}>
                  {listViewSections.open.map((task) => renderListTaskRow(task))}
                </AnimatePresence>
              )}
            </ul>

            <form
              onSubmit={(e) => void handleListQuickAdd(e)}
              className="mt-2 space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5"
            >
              <div className="flex items-center gap-1.5">
                <Plus
                  className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={listQuickAddDraft}
                  onChange={(e) => setListQuickAddDraft(e.target.value)}
                  placeholder='Quick add (e.g. "OS assignment Friday high priority")...'
                  aria-label="Quick add task"
                  className="min-h-[32px] min-w-0 flex-1 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                />
              </div>
              {(() => {
                const preview = parseNaturalLanguageTask(listQuickAddDraft);
                if (!listQuickAddDraft.trim() || !preview.hasSmartTokens) return null;
                return (
                  <div
                    data-testid="task-nl-preview"
                    className="flex flex-wrap items-center gap-1.5 pl-5 text-[10px]"
                  >
                    {preview.dueLabel ? (
                      <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 font-medium text-[var(--accent-primary)]">
                        Due {preview.dueLabel}
                      </span>
                    ) : null}
                    {preview.priorityLabel ? (
                      <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-medium text-amber-600 [[data-mode=extra-dark]_&]:text-amber-300">
                        {preview.priorityLabel} Priority
                      </span>
                    ) : null}
                  </div>
                );
              })()}
            </form>
          </section>

          {/* Collapsible Completed Tasks Section */}
          {listViewSections.completed.length > 0 ? (
            <section
              aria-label="Completed Tasks"
              className="border-t border-[var(--border-subtle)] pt-4"
            >
              <button
                type="button"
                onClick={() => setShowCompletedInList((prev) => !prev)}
                aria-expanded={showCompletedInList}
                className="flex w-full items-center justify-between text-left"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: '#10B981' }}
                  />
                  <h2 className="text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
                    Completed
                  </h2>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                    {listViewSections.completed.length}
                  </span>
                  <ChevronDown
                    className={cn(
                      'h-3.5 w-3.5 text-[var(--text-muted)] transition-transform duration-150',
                      showCompletedInList && 'rotate-180',
                    )}
                    aria-hidden="true"
                  />
                </div>
              </button>

              {showCompletedInList ? (
                <ul className="mt-2 divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] pt-1">
                  {listViewSections.completed.map((task) =>
                    renderListTaskRow(task),
                  )}
                </ul>
              ) : null}
            </section>
          ) : null}
        </div>
      ) : (
        <div
          data-testid="tasks-list"
          data-view-mode="kanban"
          className={cn(
            'mt-6 grid grid-cols-1 items-start gap-4',
            !isEmbeddedInStudyPanel && 'task-board-grid',
          )}
        >
          {KANBAN_COLUMNS.map((col) => {
            const colTasks = columnsData[col.id];
            const isDropTarget = dragOverCol === col.id;

            return (
              <section
                key={col.id}
                data-testid={`tasks-kanban-col-${col.id}`}
                aria-label={col.label}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverCol !== col.id) setDragOverCol(col.id);
                }}
                onDragLeave={() => {
                  if (dragOverCol === col.id) setDragOverCol(null);
                }}
                onDrop={(e) => void handleDropOnColumn(e, col.id)}
                className={cn(
                  'apple-grouped-surface flex flex-col rounded-locus-md p-3.5 transition-colors',
                  isDropTarget &&
                    'bg-[var(--accent-soft)]/35 ring-1 ring-[var(--accent-primary)]/40',
                )}
              >
                {/* Column Header */}
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-1 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: col.dotColor }}
                    />
                    <h2 className="text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
                      {col.label}
                    </h2>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                    {colTasks.length}
                  </span>
                </div>

                {/* Task Cards with Drag-and-Drop + Quick Controls */}
                <ul className="mt-2.5 flex flex-col gap-2">
                  {colTasks.length === 0 ? (
                    <li className="flex items-center justify-center rounded-locus-sm border border-dashed border-[var(--border-subtle)] px-3 py-5 text-center text-xs text-[var(--text-muted)]">
                      Drop a task here
                    </li>
                  ) : (
                    colTasks.map((task) => {
                      const meta = PRIORITY_META[task.priority];
                      const linkedBatch = task.batch_id
                        ? batches[task.batch_id]
                        : null;
                      const workspaceLabel = task.workspace_id
                        ? workspaces[task.workspace_id]?.name
                        : null;
                      const overdue = isOverdue(task.due_at, task.is_done);
                      const menuOpen = openMenuTaskId === task.id;

                      return (
                        <motion.li
                          key={task.id} {...swipeTask(task.id)}
                          data-testid={`task-kanban-card-${task.id}`}
                          data-lumi-id={task.id}
                          whileHover={{ y: -2 }}
                          whileTap={{ scale: 0.98 }}
                          className={cn(
                            'group relative rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/75 transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]',
                            draggedTaskId === task.id && 'opacity-50',
                          )}
                        >
                          <div
                            draggable
                            onDragStart={(e) => {
                              setDraggedTaskId(task.id);
                              e.dataTransfer.setData('text/plain', task.id);
                              e.dataTransfer.effectAllowed = 'move';
                            }}
                            onDragEnd={() => {
                              setDraggedTaskId(null);
                              setDragOverCol(null);
                            }}
                            className="cursor-grab p-3 active:cursor-grabbing"
                          >
                          <div className="flex items-start gap-2">
                            <GripVertical
                              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] opacity-45 group-hover:opacity-90"
                              aria-hidden="true"
                            />
                            <div className="pt-0.5">
                              <AppleCheckbox
                                checked={task.is_done}
                                onChange={() => void handleToggle(task.id)}
                                ariaLabel={
                                  task.is_done
                                    ? `Mark '${task.title}' incomplete`
                                    : `Complete '${task.title}'`
                                }
                                size="sm"
                              />
                            </div>

                            <div className="min-w-0 flex-1">
                              <div
                                className={cn(
                                  'text-xs leading-snug',
                                  task.is_done
                                    ? 'text-[var(--text-muted)] line-through'
                                    : 'font-medium text-[var(--text-primary)]',
                                )}
                              >
                                {task.title}
                              </div>
                              {task.notes ? (
                                <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--text-muted)]">
                                  {task.notes}
                                </p>
                              ) : null}
                            </div>

                            <div data-task-menu-root="true" className="relative shrink-0"><StudyTool task={task}/>
                              <button
                                type="button"
                                onClick={(e) => {
                                  if (!menuOpen && typeof window !== 'undefined') {
                                    const rect = e.currentTarget.getBoundingClientRect();
                                    const spaceBelow = window.innerHeight - rect.bottom;
                                    setOpenMenuUpward(spaceBelow < 260 && rect.top > spaceBelow);
                                  }
                                  setOpenMenuTaskId(menuOpen ? null : task.id);
                                }}
                                aria-expanded={menuOpen}
                                aria-label={`Actions for '${task.title}'`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-active)] hover:text-[var(--text-primary)]"
                              >
                                <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>

                              {menuOpen && !compactActions ? (
                                <div
                                  className={cn(
                                    'liquid-glass absolute right-0 z-50 w-48 rounded-locus-sm p-1',
                                    openMenuUpward ? 'bottom-full mb-1' : 'top-full mt-1',
                                  )}
                                >
                                  {KANBAN_COLUMNS.filter((c) => c.id !== col.id).map(
                                    (target) => (
                                      <button
                                        key={target.id}
                                        type="button"
                                        onClick={() => {
                                          void handleMoveTaskToColumn(
                                            task,
                                            target.id,
                                          );
                                          setOpenMenuTaskId(null);
                                        }}
                                        className="flex w-full items-center gap-2 rounded-locus-sm px-2.5 py-1.5 text-left text-xs text-[var(--text-primary)] transition hover:bg-[var(--bg-pill-active)]"
                                      >
                                        <ArrowRight
                                          className="h-3 w-3 text-[var(--text-muted)]"
                                          aria-hidden="true"
                                        />
                                        <span>Move to {target.label}</span>
                                      </button>
                                    ),
                                  )}
                                  <div className="my-1 border-t border-[var(--border-subtle)]" />
                                  {PRIORITIES.filter((p) => p !== task.priority).map((lvl) => (
                                    <button
                                      key={lvl}
                                      type="button"
                                      onClick={() => {
                                        void updateTaskPriority(task.id, lvl);
                                        setOpenMenuTaskId(null);
                                        playThemeSfx(effectiveTheme, 'tap', sfxOn);
                                      }}
                                      className="flex w-full items-center gap-2 rounded-locus-sm px-2.5 py-1.5 text-left text-xs text-[var(--text-primary)] transition hover:bg-[var(--bg-pill-active)]"
                                    >
                                      <span
                                        className="h-2 w-2 rounded-full"
                                        style={{ backgroundColor: PRIORITY_META[lvl].color }}
                                      />
                                      <span>Set {PRIORITY_META[lvl].label}</span>
                                    </button>
                                  ))}
                                  <button type="button" onClick={() => { setOpenMenuTaskId(null); setEditingTask(task); }}
                                    className="flex w-full items-center gap-2 rounded-locus-sm px-2.5 py-2 text-left text-xs hover:bg-[var(--bg-pill-active)]">
                                    <Pencil size={14} /> Edit task
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteTask(task.id)}
                                    className="flex w-full items-center gap-2 rounded-locus-sm px-2.5 py-1.5 text-left text-xs font-medium text-rose-600 transition hover:bg-rose-500/10 [[data-mode=extra-dark]_&]:text-rose-400"
                                  >
                                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                                    <span>Delete</span>
                                  </button>
                                </div>
                              ) : null}
                            </div>
                          </div>

                          {/* Task Meta Footer: Priority badge, Workspace tag, Due pill, Linked batch */}
                          <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-5">
                            <span className="inline-flex items-center gap-1 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: meta.color }}
                              />
                              <span>{meta.label}</span>
                            </span>

                            {workspaceLabel && activeWorkspaceId === 'all' ? (
                              <span className="max-w-[96px] truncate rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                                {workspaceLabel}
                              </span>
                            ) : null}

                            {task.due_at ? (
                              <span
                                className={cn(
                                  'rounded-locus-xs px-1.5 py-0.5 font-mono text-[10px] tabular-nums',
                                  overdue
                                    ? 'bg-rose-500/12 font-semibold text-rose-600 [[data-mode=extra-dark]_&]:text-rose-400'
                                    : 'text-[var(--text-muted)]',
                                )}
                              >
                                {task.is_done ? 'Completed' : formatDueLabel(task.due_at)}
                              </span>
                            ) : null}

                            {linkedBatch ? (
                              isEmbeddedInStudyPanel ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openBatchInPanel({ batchId: linkedBatch.id })
                                  }
                                  className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[var(--accent-primary)] no-underline transition-opacity hover:opacity-75"
                                >
                                  <span className="max-w-[100px] truncate">
                                    {linkedBatch.title}
                                  </span>
                                  <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                </button>
                              ) : (
                                <Link
                                  to="/batches/$batchId"
                                  params={{ batchId: linkedBatch.id }}
                                  className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[var(--accent-primary)] no-underline transition-opacity hover:opacity-75"
                                >
                                  <span className="max-w-[100px] truncate">
                                    {linkedBatch.title}
                                  </span>
                                  <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                </Link>
                              )
                            ) : null}
                          </div>
                          </div>
                        </motion.li>
                      );
                    })
                  )}
                </ul>

                {/* Inline + Add at column bottom (for open columns) */}
                {col.id !== 'done' ? (
                  <form
                    onSubmit={(e) => void handleInlineAdd(e, col)}
                    className="mt-2.5 flex items-center gap-1.5 border-t border-[var(--border-subtle)] pt-2"
                  >
                    <Plus
                      className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={inlineDrafts[col.id] ?? ''}
                      onChange={(e) =>
                        setInlineDrafts((prev) => ({
                          ...prev,
                          [col.id]: e.target.value,
                        }))
                      }
                      placeholder={`Add to ${col.label}...`}
                      aria-label={`Quick add task to ${col.label}`}
                      className="min-h-[30px] min-w-0 flex-1 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                    />
                  </form>
                ) : null}
              </section>
            );
          })}
        </div>
      )}

      <SmartAiImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        moduleId="tasks"
        onCommitImport={handleCommitImport}
      />
      {editingTask && <EditTaskDetails task={editingTask} onClose={() => setEditingTask(null)} />}
      {(() => {
        const menuTask = openMenuTaskId ? tasksById[openMenuTaskId] : null;
        if (!menuTask || !compactActions) return null;
        const currentCol =
          menuTask.is_done
            ? 'done'
            : inProgressSet.has(menuTask.id)
              ? 'in_progress'
              : menuTask.priority === 'high' || menuTask.priority === 'critical'
                ? 'priority'
                : 'todo';
        return (
          <BottomSheet
            open
            title={menuTask.title}
            description="Task actions"
            onClose={() => setOpenMenuTaskId(null)}
          >
            <div className="space-y-1.5">
              {KANBAN_COLUMNS.filter((c) => c.id !== currentCol).map((target) => (
                <button
                  key={target.id}
                  type="button"
                  onClick={() => {
                    void handleMoveTaskToColumn(menuTask, target.id);
                    setOpenMenuTaskId(null);
                  }}
                  className="flex h-11 w-full items-center gap-2.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3.5 text-left text-sm font-medium text-[var(--text-primary)]"
                >
                  <ArrowRight className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                  <span>Move to {target.label}</span>
                </button>
              ))}
              <div className="my-2 border-t border-[var(--border-subtle)]" />
              <div className="grid grid-cols-2 gap-1.5">
                {PRIORITIES.filter((p) => p !== menuTask.priority).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => {
                      void updateTaskPriority(menuTask.id, lvl);
                      setOpenMenuTaskId(null);
                      playThemeSfx(effectiveTheme, 'tap', sfxOn);
                    }}
                    className="flex h-10 items-center gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 text-xs font-medium text-[var(--text-primary)]"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: PRIORITY_META[lvl].color }}
                    />
                    <span>Set {PRIORITY_META[lvl].label}</span>
                  </button>
                ))}
              </div>
              <div className="my-2 border-t border-[var(--border-subtle)]" />
              <button
                type="button"
                onClick={() => {
                  setOpenMenuTaskId(null);
                  setEditingTask(menuTask);
                }}
                className="flex h-11 w-full items-center gap-2.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3.5 text-left text-sm font-medium text-[var(--text-primary)]"
              >
                <Pencil className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
                <span>Edit task</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteTask(menuTask.id)}
                className="flex h-11 w-full items-center gap-2.5 rounded-locus-sm border border-rose-500/30 bg-rose-500/10 px-3.5 text-left text-sm font-semibold text-rose-600 [[data-mode=extra-dark]_&]:text-rose-400"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Delete</span>
              </button>
            </div>
          </BottomSheet>
        );
      })()}
      <ConfirmDeleteDialog {...dialogProps} />
    </div>
  );
}
