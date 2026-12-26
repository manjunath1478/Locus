import { useCommandStore } from '@/stores/useCommandStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { useScheduleStore } from '@/stores/useScheduleStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { usePlayerStore } from '@/stores/usePlayerStore';
import {
  resolveSaveWorkspaceId,
  saveToFlashcards,
} from '@/lib/ai/saveToLocusTools';
import {
  getToolCollectionRecord,
  saveToolCollectionRecord,
  removeToolCollectionRecord,
} from '@/lib/toolCollections';
import { runCommand } from './commandRegistry';
import { transactional, type Preview } from './automation';
import type { Action } from './protocol';

function required(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) throw Error('Incomplete action');
  return value.trim();
}
export function execute(a: Action, go: (path: string) => void) {
  const op = a.command;
  if (a.type === 'navigate') {
    const path = required(a.path);
    if (
      /^\/(dashboard|batches|ai-studio|ai-playground|code-studio|library|planner|tasks|habits|revision|focus|sticky-walls|analytics|music|standby|settings|tools|study|flashcards|formulas|mindmaps|quizzes|whiteboard|goals)(?:\/[\w-]+(?:\/(?:overview|roadmap))?)?(?:\?[\w=&-]+)?$/.test(
        path,
      )
    ) {
      go(path);
      return 'Opened ' + path;
    }
  }
  if (a.type === 'set_theme' && ['dark', 'light'].includes(String(a.theme)))
    return runCommand(a.theme + ' mode', go);
  if (a.type === 'code_studio' && (op === 'open' || op === 'run'))
    return runCommand(op === 'run' ? 'run code' : 'open code studio', go);
  if (a.type === 'video_control') {
    if (
      op === 'seek' &&
      typeof a.seconds === 'number' &&
      Number.isFinite(a.seconds) &&
      a.seconds >= 0 &&
      usePlayerStore.getState().activeTrack
    ) {
      usePlayerStore.getState().seekTo(a.seconds);
      return 'Seek';
    }
    if (
      typeof op === 'string' &&
      /^(play|pause|next lesson|previous lesson|rewind \d+|forward \d+|speed \d+(\.\d+)?)$/.test(op)
    )
      return runCommand(op, go);
  }
  if (a.type === 'pomodoro') {
    if (op === 'reset') {
      usePomodoroStore.getState().reset();
      return 'Timer reset';
    }
    if (op === 'pause') return runCommand('pause timer', go);
    if (
      op === 'start' &&
      Number.isInteger(a.minutes) &&
      Number(a.minutes) > 0 &&
      Number(a.minutes) <= 180
    )
      return runCommand('start ' + a.minutes + ' minute timer', go);
  }
  throw Error('Unsupported action or missing context');
}
export function mutation(a: Action): Preview {
  const rawWs = useWorkspaceStore.getState().activeWorkspaceId;
  const workspaceId = resolveSaveWorkspaceId(rawWs);
  const tasks = useCommandStore.getState();
  const title = () => required(a.title);
  const preview = (name: string, rows: string[], apply: Preview['apply']): Preview => ({
    title: name,
    rows,
    cloud: false,
    apply: async () => {
      if (resolveSaveWorkspaceId(useWorkspaceStore.getState().activeWorkspaceId) !== workspaceId)
        throw Error('Workspace changed');
      return apply();
    },
  });
  const dueAt = a.dueAt ? new Date(required(a.dueAt)).toISOString() : null;
  switch (a.type) {
    case 'create_task':
      return preview(
        'Create task',
        [title(), ...(dueAt ? [new Date(dueAt).toLocaleString()] : [])],
        async () => {
          const t = await tasks.createTask({
            workspaceId,
            title: title(),
            priority: 'medium',
            dueAt,
          });
          if (!t) throw Error('Task could not be saved');
          return () => tasks.deleteTask(t.id);
        },
      );
    case 'complete_task':
    case 'reschedule_overdue_tasks': {
      const complete = a.type === 'complete_task';
      const targets = Object.values(tasks.tasksById).filter(
        (t) =>
          !t.is_done &&
          t.workspace_id === workspaceId &&
          (complete ? t.id === a.id : t.due_at && Date.parse(t.due_at) < Date.now()),
      );
      if (!targets.length || (!complete && !dueAt)) throw Error('Missing task or date');
      return preview(
        complete ? 'Complete task' : 'Move overdue tasks to ' + new Date(dueAt!).toLocaleString(),
        targets.map((t) => t.title),
        transactional(
          targets.map((t) => async () => {
            async function change(undo: boolean) {
              const now = useCommandStore.getState().tasksById[t.id];
              if (
                !now ||
                now.is_done !== (complete && undo) ||
                now.due_at !== (!complete && undo ? dueAt : t.due_at)
              )
                throw Error('Task changed');
              if (complete) await tasks.toggleTaskDone(t.id);
              else
                await tasks.editTaskDetails(t.id, {
                  title: now.title,
                  notes: now.notes,
                  due_at: undo ? t.due_at : dueAt,
                });
            }
            await change(false);
            return () => change(true);
          }),
        ),
      );
    }
    case 'save_note': {
      const contentMd = required(a.content);
      return preview('Save note', [title(), contentMd], async () => {
        const lib = useLibraryStore.getState();
        const note = await lib.createMarkdownNote({
          title: title(),
          contentMd,
          workspaceIds: [workspaceId],
          folderId: null,
          openImmediately: false,
        });
        return () => lib.trashNote(note.id);
      });
    }
    case 'generate_flashcards': {
      if (!Array.isArray(a.cards) || !a.cards.length) throw Error('No cards');
      const cards = a.cards.map((c) => ({
        front: required(c.front),
        back: required(c.back),
        deck: title(),
      }));
      return preview(
        'Flashcards · ' + title(),
        cards.map((c) => c.front + ' — ' + c.back),
        async () => {
          const res = await saveToFlashcards({
            workspaceId,
            deckTitle: title(),
            cards,
          });
          if (!res.ok) throw Error(res.error);
          const colId = res.collectionId;
          const savedIds = new Set(res.itemIds);
          return async () => {
            if (!colId) return;
            const rec = await getToolCollectionRecord(colId);
            if (!rec) return;
            try {
              const parsed = JSON.parse(rec.payloadJson) as { cards?: Array<{ id: string }> };
              const remaining = (parsed.cards ?? []).filter((c) => !savedIds.has(c.id));
              if (remaining.length === 0) {
                await removeToolCollectionRecord(colId);
              } else {
                await saveToolCollectionRecord({
                  ...rec,
                  payloadJson: JSON.stringify({ ...parsed, cards: remaining }),
                  updatedAt: Date.now(),
                });
              }
            } catch {
              await removeToolCollectionRecord(colId);
            }
          };
        },
      );
    }
    case 'calendar_block': {
      const date = required(a.date),
        startTime = required(a.startTime),
        endTime = required(a.endTime);
      if (
        !/^\d{4}-\d\d-\d\d$/.test(date) ||
        ![startTime, endTime].every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) ||
        startTime >= endTime
      )
        throw Error('Invalid time');
      return preview('Schedule', [title(), date + ' ' + startTime + '–' + endTime], async () => {
        const schedule = useScheduleStore.getState();
        const block = schedule.addBlock({
          title: title(),
          workspaceId,
          subjectTag: 'Study',
          recurrence: 'one-time',
          date,
          daysOfWeek: [],
          startTime,
          endTime,
          linkedCountdownId: null,
          alarmChime: false,
          autoEnterStudyMode: false,
        });
        return () => schedule.deleteBlock(block.id);
      });
    }
    default:
      throw Error('Unknown proposal');
  }
}
