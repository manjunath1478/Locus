import { computeNodeMasteryState } from '@/lib/masteryEngine';
import { getCuratedYouTubeChapters, loadSavedChapters } from '@/lib/videoChapters';
import { offlineDb as db } from '@/lib/dexie';
import { useBatchStore } from '@/stores/useBatchStore';
import type { BatchVideo, VideoNote } from '@/types/database';
import { fromVideo, seedMastery, type Lesson } from './course';
import { runStructuredTaskWithMeta } from './aiRouter';
import { validateQuestions } from './questions';
import type { AiRunMeta, TopicMastery } from './types';

export type Challenge = {
  prompt: string;
  starter: string;
  tests: { stdin: string; expectedOutput: string }[];
};
export type Kit = {
  meta?: AiRunMeta;
  brief: string;
  formulas: string[];
  questions: ReturnType<typeof validateQuestions>;
  cards: { front: string; back: string }[];
  code: Challenge | null;
  diagram: string;
};
const inFlight = new Map<string, Promise<Kit>>();
export async function lectureContext(video: BatchVideo, query: string, notes: VideoNote[]) {
  const course = await db.courseBlueprints.get(video.batch_id);
  const chapters: Lesson[] = JSON.parse(course?.phasesJson ?? '[]');
  const current = chapters.find((l) => l.id === video.id);
  const saved =
    loadSavedChapters(video.youtube_id || video.id) ??
    getCuratedYouTubeChapters(video.youtube_id, video.duration_sec);
  const sections = [
    ...saved.map((c) => c.startSec + 's · ' + c.title),
    ...notes.map((n) => n.timestamp_sec + 's · ' + n.content_md.slice(0, 550)),
    ...chapters
      .filter((l) => l.phase === current?.phase)
      .map((l) => [l.title, l.summary].filter(Boolean).join(' · ')),
  ].slice(0, 40);
  const terms = [...new Set(query.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [])];
  const context = [...sections]
    .sort((a, b) => {
      const rank = (text: string) => terms.reduce((sum, term) => sum + Number(text.toLowerCase().includes(term)), 0);
      return rank(b) - rank(a);
    })
    .slice(0, 3);
  const module = useBatchStore
    .getState()
    .batches[video.batch_id]?.modules?.find((m) => m.videoIds.includes(video.id));
  const objective = module?.objective?.includes(' and apply it to a worked example')
    ? undefined
    : module?.objective;
  return {
    moduleObjective: objective,
    objective: objective ?? current?.summary,
    course,
    current,
    context: [
      video.title,
      module?.title,
      current?.subtopic,
      objective,
      current?.summary,
      ...context,
    ]
      .filter(Boolean)
      .join('\n'),
  };
}
export function studyKit(
  video: BatchVideo,
  notes: VideoNote[],
  signal?: AbortSignal,
  stage?: (value: string) => void,
) {
  const id = video.batch_id + ':' + video.id;
  if (signal) return generate(video, notes, id, signal, stage);
  const promise =
    inFlight.get(id) ?? generate(video, notes, id).finally(() => inFlight.delete(id));
  inFlight.set(id, promise);
  return promise;
}
export async function cachedKit(id: string): Promise<Kit | undefined> {
  const cached = await db.lessonStudyKits.get(id);
  if (cached)
    return {
      meta: cached.meta,
      brief: JSON.parse(cached.conceptBriefJson),
      questions: JSON.parse(cached.dppJson),
      cards: JSON.parse(cached.flashcardsJson),
      formulas: JSON.parse(cached.formulasJson),
      code: JSON.parse(cached.codeChallengeJson),
      diagram: cached.diagramMermaid,
    };
}
async function generate(
  video: BatchVideo,
  notes: VideoNote[],
  id: string,
  signal?: AbortSignal,
  stage?: (value: string) => void,
): Promise<Kit> {
  const { context, course, current, moduleObjective } = await lectureContext(
    video,
    video.title,
    notes,
  );
  const selected: number[] = JSON.parse(course?.selectedArtifactsJson ?? '[1,2,3,4,5]');
  const title = current?.title ?? video.title;
  signal?.throwIfAborted();

  const { result, meta } = await runStructuredTaskWithMeta<Kit>({
    signal,
    onStage: stage,
    taskName: 'Study kit',
    dna: course?.learningStyleDna,
    systemPrompt:
      'Write a brief, relevant bare LaTeX strings only if applicable, three MCQs with zero-based answer indices, two flashcards and Mermaid flowchart. Schema {"brief":"...","formulas":["..."],"questions":[{"question":"...","options":["...","..."],"correct":0,"explanation":"why this is correct"}],"cards":[{"front":"...","back":"..."}],"diagram":"graph LR...","code":' +
      (selected.includes(4)
        ? '{"prompt":"...","starter":"Python 3 starter using input()","tests":[{"stdin":"...","expectedOutput":"..."}]} with 2 or 3 tests'
        : 'null') +
      '}.',
    userPrompt: [course?.difficulty, course?.modePreset, context].join('\n'),
    maxTokens: 1300,
    validate: (v) => {
      const k = v as Kit;
      if (validateQuestions(k, 3).some((q) => !q.explanation?.trim()))
        throw Error('Explain each answer');
      if (
        typeof k.brief !== 'string' ||
        typeof k.diagram !== 'string' ||
        !Array.isArray(k.formulas) ||
        !k.formulas.every((x) => typeof x === 'string') ||
        !Array.isArray(k.cards) ||
        !k.cards.length ||
        !k.cards.every((x) => typeof x.front === 'string' && typeof x.back === 'string')
      )
        throw Error('Expected brief, diagram, formulas and flashcards');
      if (
        selected.includes(4) &&
        (!k.code ||
          typeof k.code.prompt !== 'string' ||
          typeof k.code.starter !== 'string' ||
          !Array.isArray(k.code.tests) ||
          ![2, 3].includes(k.code.tests.length) ||
          !k.code.tests.every(
            (t) => typeof t.stdin === 'string' && typeof t.expectedOutput === 'string',
          ))
      )
        throw Error('Need starter, prompt and 2-3 string test cases');
      return { ...k, code: selected.includes(4) ? k.code : null };
    },
    fallbackFn: () => ({
      brief: [
        current?.subtopic || title,
        moduleObjective,
        ...notes.slice(0, 3).map((n) => n.timestamp_sec + 's · ' + n.content_md.slice(0, 250)),
      ]
        .filter(Boolean)
        .join('\n'),
      formulas: [],
      questions: [],
      cards: [],
      code: null,
      diagram:
        'graph LR\n A["' +
        title.replace(/[^\p{L}\p{N} ]/gu, '') +
        '"] --> B[Example] --> C[Self check]',
    }),
  });
  signal?.throwIfAborted();
  stage?.('Formatting cards…');
  const kit = { ...result, meta };
  await db.lessonStudyKits.put({
    meta,
    id,
    batchId: video.batch_id,
    videoId: video.id,
    generatedAt: Date.now(),
    conceptBriefJson: JSON.stringify(kit.brief),
    formulasJson: JSON.stringify(kit.formulas),
    dppJson: JSON.stringify(kit.questions),
    flashcardsJson: JSON.stringify(kit.cards),
    codeChallengeJson: JSON.stringify(kit.code),
    diagramMermaid: kit.diagram,
  });
  return kit;
}
export async function recordResult(video: BatchVideo, patch: Partial<TopicMastery>) {
  const id = video.batch_id + ':' + video.id;
  await db.transaction('rw', db.topicMastery, async () => {
    const prev =
      (await db.topicMastery.get(id)) ?? seedMastery(video.batch_id, fromVideo(video));
    const now = Date.now(),
      result = { ...prev, ...patch, updatedAt: now };
    if (
      patch.dppScore != null ||
      patch.codeTestsPassed != null ||
      patch.flashcardAccuracy != null
    ) {
      const weak =
        (patch.dppScore ?? 100) < 80 ||
        patch.codeTestsPassed === false ||
        (patch.flashcardAccuracy ?? 100) < 80;
      const days = weak
        ? 1
        : prev.intervalDays === 1
          ? 3
          : prev.intervalDays === 3
            ? 7
            : prev.intervalDays
              ? 14
              : 1;
      result.intervalDays = days;
      result.lastReviewedAt = now;
      result.nextReviewAt = now + days * 86400000;
    }
    result.status = computeNodeMasteryState(result, now);
    await db.topicMastery.put(result);
  });
}
export async function grade(
  video: BatchVideo,
  kit: Kit,
  answers: number[],
  timestampSec: number,
) {
  const store = useBatchStore.getState();
  const misses = kit.questions.filter((q, i) => q.correct !== answers[i]);
  const score = Math.round(100 * (1 - misses.length / kit.questions.length));
  await recordResult(video, { dppScore: score });
  for (const q of misses)
    await store.flagToRevisionQueue({
      batchId: video.batch_id,
      videoId: video.id,
      videoTitle: video.title,
      workspaceIds: store.batches[video.batch_id].workspace_ids,
      timestampSec,
      excerpt: q.question + ' · ' + q.options[q.correct],
      priority: 'high',
    });
  return score;
}
