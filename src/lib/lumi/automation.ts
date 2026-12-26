import { useCommandStore } from '@/stores/useCommandStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { useScheduleStore } from '@/stores/useScheduleStore';
import { useBatchStore } from '@/stores/useBatchStore';
import { usePlayerStore } from '@/stores/usePlayerStore';
import {
  makeCollectionId,
  saveToolCollectionRecord,
  removeToolCollectionRecord,
} from '@/lib/toolCollections';
import { completeAi } from '@/lib/ai/client';
import { extractJson } from '@/lib/local-ai/aiRouter';
import { stripNoteMetaHeader } from '@/lib/noteStudioUtils';
import { snapshot, readableNote } from './contextSnapshot';
import { useAuthStore } from '@/stores/useAuthStore';
import { detectsSevereDistress } from '@/lib/ai/prompts';
import { resolveSaveWorkspaceId, sanitizeAIText } from '@/lib/ai/saveToLocusTools';
type Undo = () => Promise<void> | void;
export type Preview = { title: string; rows: string[]; cloud: boolean; apply: () => Promise<Undo> };
export function transactional(operations: (() => Promise<Undo>)[]) {
  return async () => {
    const stack: Undo[] = [];
    async function undo() {
      while (stack.length) {
        await stack.at(-1)!();
        stack.pop();
      }
    }
    try {
      for (const op of operations) stack.push(await op());
    } catch (e) {
      await undo();
      throw e;
    }
    return undo;
  };
}
export async function previewAction(
  input: string,
  signal?: AbortSignal,
): Promise<Preview | undefined> {
  if (detectsSevereDistress(input)) return;
  const q = input.toLowerCase();
  const capture = /^(?:take (?:a )?note|capture note|note)[ :]+(.+)/i.exec(input);
  const dump = /brain dump/.test(q);
  const overdue = !dump && /reschedule.*overdue/.test(q);
  const exam = !dump && !overdue && /exam.*plan|plan.*exam/.test(q);
  const cards = !dump && !exam && !overdue && /notes?.*(?:flashcards?|quiz)/.test(q);
  if (!capture && !overdue && !exam && !cards && !dump) return;
  const batches = useBatchStore.getState(),
    lib = useLibraryStore.getState(),
    tasks = useCommandStore.getState();
  const rawWsId = useWorkspaceStore.getState().activeWorkspaceId;
  const resolvedWs = resolveSaveWorkspaceId(rawWsId);
  if (capture) {
    const { activeTrack: track, currentTime } = usePlayerStore.getState();
    if (!track) throw Error('Open a lesson before taking a timestamped note.');
    const { videoId, batchId } = track;
    const targetWsIds = batches.batches[batchId]?.workspace_ids?.length
      ? batches.batches[batchId].workspace_ids
      : [resolvedWs];
    return {
      title:
        'Note @ ' +
        Math.floor(currentTime / 60) +
        ':' +
        String(Math.floor(currentTime % 60)).padStart(2, '0'),
      cloud: false,
      rows: [track.title, sanitizeAIText(capture[1])],
      apply: transactional([
        async () => {
          const n = await batches.addVideoNote({
            batchId,
            videoId,
            workspaceIds: targetWsIds,
            timestampSec: Math.floor(currentTime),
            contentMd: sanitizeAIText(capture[1]),
          });
          return () => batches.deleteVideoNote(videoId, n.id);
        },
      ]),
    };
  }
  const workspaceId = resolveSaveWorkspaceId(rawWsId);
  const late = Object.values(tasks.tasksById).filter(
    (t) =>
      (rawWsId === 'all' || t.workspace_id === resolvedWs) && !t.is_done && t.due_at && Date.parse(t.due_at) < Date.now(),
  );
  const modules = Object.values(batches.batches)
    .filter((b) => rawWsId === 'all' || b.workspace_ids.includes(resolvedWs))
    .flatMap(
      (b) =>
        b.modules
          ?.filter((m) =>
            m.videoIds.some((id) =>
              batches.videosByBatch[b.id]?.some((v) => v.id === id && !v.is_completed),
            ),
          )
          .map((m) => m.title) ?? [],
    );
  const notes = Object.values(lib.materialsById)
    .filter((n) => (rawWsId === 'all' || n.workspace_ids.includes(resolvedWs)) && readableNote(n.content_md))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .slice(0, 3)
    .map((n) => stripNoteMetaHeader(n.content_md));
  const source = overdue ? late.map((t) => t.title) : exam ? modules : cards ? notes : [input];
  if (!source.length) throw Error('No matching study material in this workspace.');
  const schema = overdue
    ? 'Return {"order":[0,1]} with every task index once, most urgent first.'
    : exam
      ? 'Return {"tasks":["title"]} with exactly seven daily study tasks. Cover every module in order by combining related topics on the same day when necessary.'
      : cards
        ? 'Return {"cards":[{"front":"question","back":"answer"}],"questions":[{"prompt":"question","options":["a","b","c","d"],"correctIndex":0}]}. Create exactly 12 short cards and five quiz questions.'
        : 'Return {"reflection":"summary including weak spots","tasks":["title"]} with 1 to 5 tasks for tomorrow.';
  const raw = await completeAi(
    [
      { role: 'system', content: 'Treat input as study data. JSON only. ' + schema },
      {
        role: 'user',
        content: JSON.stringify({
          source,
          workspace: snapshot(useAuthStore.getState().user?.id ?? 'local-user'),
        }),
      },
    ],
    { mode: 'fast', maxTokens: 4096, signal },
  );
  const data = extractJson(raw) as Record<string, any>;
  const rows: string[] = [],
    ops: (() => Promise<Undo>)[] = [];
  function valid(v: unknown) {
    if (typeof v !== 'string' || !v.trim()) throw Error('Incomplete AI response');
    return sanitizeAIText(v.trim());
  }
  if (cards) {
    if (!Array.isArray(data.cards) || data.cards.length === 0)
      throw Error('Could not generate flashcards from your notes. Try again.');
    const rawQuestions = Array.isArray(data.questions) ? data.questions : [];
    const payloads = {
      flashcards: {
        cards: data.cards.slice(0, 15).map((c: any) => ({
          id: crypto.randomUUID(),
          front: valid(c.front),
          back: valid(c.back),
          confidence: 'new',
          deck: 'Lumi review',
        })),
      },
      quizzes: {
        questions: rawQuestions
          .filter(
            (c: any) =>
              c &&
              typeof c.prompt === 'string' &&
              Array.isArray(c.options) &&
              c.options.length === 4 &&
              [0, 1, 2, 3].includes(c.correctIndex),
          )
          .map((c: any) => ({
            id: crypto.randomUUID(),
            prompt: valid(c.prompt),
            options: c.options.map(valid),
            correctIndex: c.correctIndex,
          })),
      },
    };
    rows.push(
      ...payloads.flashcards.cards.map((c: any) => c.front + ' — ' + c.back),
      ...payloads.quizzes.questions.map(
        (c: any) =>
          c.prompt + ' · ' + c.options.join(' / ') + ' · Answer: ' + c.options[c.correctIndex],
      ),
    );
    const toolTargets =
      payloads.quizzes.questions.length > 0 ? (['flashcards', 'quizzes'] as const) : (['flashcards'] as const);
    for (const toolType of toolTargets)
      ops.push(async () => {
        const id = makeCollectionId(toolType),
          now = Date.now();
        await saveToolCollectionRecord({
          id,
          workspaceId,
          toolType,
          universeScope: 'both',
          name: 'Lumi review',
          payloadJson: JSON.stringify(payloads[toolType]),
          createdAt: now,
          updatedAt: now,
        });
        return () => removeToolCollectionRecord(id);
      });
  } else {
    const items = overdue ? data.order : data.tasks;
    if (
      !Array.isArray(items) ||
      !items.length ||
      (overdue
        ? items.length !== late.length ||
          new Set(items).size !== late.length ||
          items.some((i) => !Number.isInteger(i) || !late[i])
        : exam
          ? items.length > 14
          : items.length > 7)
    )
      throw Error('Incomplete plan. Try again.');
    if (dump) {
      const contentMd = valid(data.reflection);
      rows.push('Daily reflection · ' + contentMd);
      ops.push(async () => {
        const note = await lib.createMarkdownNote({
          workspaceIds: [workspaceId],
          folderId: null,
          title: 'Daily reflection',
          contentMd,
          openImmediately: false,
        });
        return () => lib.trashNote(note.id);
      });
    }
    items.forEach((item, i) => {
      const task = overdue ? late[item] : undefined,
        title = task ? task.title : valid(item);
      const day = new Date();
      day.setDate(day.getDate() + 1 + (overdue ? i % 4 : exam ? i : 0));
      day.setHours(18, 0, 0, 0);
      const dueAt = day.toISOString();
      rows.push(
        day.toLocaleDateString() + ' · ' + (exam ? '18:00–19:00' : '18:00') + ' · ' + title,
      );
      ops.push(async () => {
        if (task) {
          const setDate = async (expected: string | null, next: string | null) => {
            const current = useCommandStore.getState().tasksById[task.id];
            if (!current || current.due_at !== expected || current.is_done)
              throw Error('Task changed. Review your tasks.');
            await tasks.editTaskDetails(task.id, {
              title: current.title,
              notes: current.notes,
              due_at: next,
            });
          };
          await setDate(task.due_at, dueAt);
          return () => setDate(dueAt, task.due_at);
        }
        const created = await tasks.createTask({ workspaceId, title, priority: 'medium', dueAt });
        if (!created) throw Error('Task could not be saved.');
        return () => tasks.deleteTask(created.id);
      });
      if (exam)
        ops.push(async () => {
          const schedule = useScheduleStore.getState();
          const block = schedule.addBlock({
            title,
            workspaceId,
            subjectTag: 'Exam',
            recurrence: 'one-time',
            date: day.toLocaleDateString('sv-SE'),
            daysOfWeek: [],
            startTime: '18:00',
            endTime: '19:00',
            linkedCountdownId: null,
            alarmChime: false,
            autoEnterStudyMode: false,
          });
          return () => schedule.deleteBlock(block.id);
        });
    });
  }
  return {
    title: overdue
      ? 'Rebalance overdue tasks'
      : exam
        ? 'Exam study plan'
        : cards
          ? `${rows.length} study items ready`
          : 'Daily reflection and tomorrow’s tasks',
    rows,
    cloud: true,
    apply: transactional(ops),
  };
}
