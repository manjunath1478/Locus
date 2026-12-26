import type { Task } from '@/types/database';
import type { LumiCheckIn } from './types';
import { offlineDb as db } from '@/lib/dexie';
import { textTask } from './aiRouter';
import { streamAiDetailed, type AiMessage, type StreamAiOptions } from '@/lib/ai/client';
import {
  buildLumiSystemPrompt,
  detectsSevereDistress,
  TELE_MANAS_SUPPORT_NOTE,
  type LumiMoodId,
} from '@/lib/ai/prompts';

export { detectsSevereDistress, TELE_MANAS_SUPPORT_NOTE, type LumiMoodId };

export function smallestTask(tasks: Task[]) {
  function effort(task: Task) {
    const match = /\b(\d+)\s*(min|m\b|hour|hr|h\b)/i.exec(task.title);
    if (match) return Number(match[1]) * (/^h/i.test(match[2]) ? 60 : 1);
    return /^(open|read|review|check|list)\b/i.test(task.title) ? 10 : 25;
  }
  return tasks.filter((task) => !task.is_done).sort((a, b) => effort(a) - effort(b) || a.title.length - b.title.length)[0] ?? null;
}

export function formatMemories(items: LumiCheckIn[]) {
  return items.slice(0, 3).map((item) => `${item.moodTag} · ${item.topicSummary.slice(0, 120)}`).join('\n');
}

export async function saveMemory(
  owner: string,
  _workspaceId: string,
  moodTag: string,
  note: string,
  tinyStepTaskId: string | null,
) {
  const check: LumiCheckIn = {
    id: owner + ':' + crypto.randomUUID(),
    moodTag,
    topicSummary: note.trim().slice(0, 120) || moodTag,
    reflectionText: note.trim(),
    tinyStepTaskId,
    createdAt: Date.now(),
  };
  await db.lumiCheckIns.put(check);
}

export async function recall(owner: string, query: string) {
  const rows = (await db.lumiCheckIns.where('id').startsWith(owner + ':').sortBy('createdAt')).reverse();
  const terms = [...new Set(query.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [])];
  const ranked = rows
    .map((row) => ({ row, score: terms.reduce((sum, term) => sum + Number(`${row.moodTag} ${row.topicSummary} ${row.reflectionText}`.toLowerCase().includes(term)), 0) }))
    .sort((a, b) => b.score - a.score || b.row.createdAt - a.row.createdAt)
    .map(({ row }) => row);
  return formatMemories(ranked);
}

export async function askLumi(owner: string, query: string, context: string) {
  if (detectsSevereDistress(query)) {
    return TELE_MANAS_SUPPORT_NOTE;
  }
  const memory = await recall(owner, query).catch(() => '');
  return textTask({
    taskName: 'LUMI',
    systemPrompt: buildLumiSystemPrompt(null, context),
    userPrompt: JSON.stringify({ context, memory, query }),
    temperature: 0.65,
    maxTokens: 220,
    fallbackFn: () => context + ' Take a slow breath, then give one small step five minutes.',
  });
}

export async function streamLumiChat(
  owner: string,
  history: AiMessage[],
  mood: LumiMoodId | null,
  statsSummary: string,
  options: StreamAiOptions = {},
) {
  const latestUser = [...history].reverse().find((m) => m.role === 'user');
  const latestText = typeof latestUser?.content === 'string' ? latestUser.content : '';
  if (detectsSevereDistress(latestText)) {
    options.onToken?.(TELE_MANAS_SUPPORT_NOTE);
    return { content: TELE_MANAS_SUPPORT_NOTE, thinking: '', latencyMs: 1, modelUsed: 'safety-guardrail' };
  }
  const memory = await recall(owner, latestText).catch(() => '');
  const system = buildLumiSystemPrompt(
    mood,
    [statsSummary, memory ? `Recent check-ins:\n${memory}` : ''].filter(Boolean).join('\n\n'),
  );
  return streamAiDetailed([{ role: 'system', content: system }, ...history], {
    ...options,
    temperature: 0.68,
    maxTokens: 700,
  });
}
