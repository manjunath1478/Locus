import { offlineDb as db } from '@/lib/dexie';
import {
  cleanYouTubeTitle,
  isPersonalizedYouTubeMixId,
  parseYouTubeInput,
} from '@/lib/youtube';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {fetchPlaylist,fetchVideoMeta} from '@/lib/youtube/metaClient';
import { useBatchStore } from '@/stores/useBatchStore';
import {
  computeTargetDatePacing,
  parseLocalIsoDate,
  type LectureTag,
  type BatchModule,
} from '@/lib/batchifyEngine';
import type { BatchVideo } from '@/types/database';
import type { Dna, TopicMastery } from './types';
import { modularize, splitOneShot } from './modularizer';
import { runStructuredTaskWithMeta } from './aiRouter';
import {
  COURSE_ARCHITECT_PROMPT,
  GAP_DETECTOR_PROMPT,
  SYLLABUS_TO_COURSE_PROMPT,
} from '@/lib/ai/prompts';
import type { AiRunMeta } from './types';
export const artifacts = [
  'Prerequisites & phases',
  'Concept briefs & formulas',
  'Daily practice (DPP)',
  'Flashcards',
  'Coding challenges',
  'Mind map & Mermaid',
  'Daily planner blocks',
];
export const modes = ['Exam Sprint', 'Deep Mastery', 'Hands-On Builder', '48-Hour Crash'];
export const difficulties = ['Beginner (From Scratch)', 'College CIE/SEE', 'GATE / Interview'];
export type Lesson = {
  id: string;
  title: string;
  youtubeId?: string | null;
  durationSec: number;
  start: number;
  phase: string;
  tag: LectureTag;
  isHighYield: boolean;
  skip: boolean;
  requires: string[];
  summary?: string;
  subtopic?: string;
  completed?: boolean;
  watchedSec?: number;
};
export type Course = {
  title: string;
  lessons: Lesson[];
  modules?: BatchModule[];
  dna: Dna;
  mode: string;
  difficulty: string;
  budget: number;
  deadline: string;
  artifacts: number[];
};
export const tags: LectureTag[] = ['core', 'exam-high-yield', 'code-lab', 'optional'];
export function lesson(title: string, durationSec = 1500): Lesson {
  return {
    id: crypto.randomUUID(),
    title: cleanYouTubeTitle(title) || title.trim(),
    durationSec,
    start: 0,
    phase: 'Foundations',
    tag: 'core',
    isHighYield: false,
    skip: false,
    requires: [],
  };
}
export function fromVideo(v: BatchVideo): Lesson {
  return {
    ...lesson(v.title, v.duration_sec || 1500),
    id: v.id,
    completed: v.is_completed,
    watchedSec: v.last_watched_sec,
    youtubeId: v.youtube_id,
    tag: v.tag ?? 'core',
    skip: !!v.skipped,
    isHighYield: v.tag === 'exam-high-yield',
  };
}
export function splitVideo(title: string, youtubeId: string, duration: number) {
  const video = { ...lesson(title, duration), youtubeId };
  return duration > 1800 ? splitOneShot(video) : [video];
}
export async function sources(urls: string, topic: string, pdf: File | null, _minutes: number, parent?: AbortSignal, warn?: (message: string) => void) {
  const timeout = AbortSignal.timeout(45_000);
  const signal = parent ? AbortSignal.any([parent, timeout]) : timeout;
  const result: Lesson[] = [];
  for (const urlOrId of urls.trim().split(/\s+/).filter(Boolean)) {
    signal.throwIfAborted();
    const parsed = parseYouTubeInput(urlOrId);
    if (!parsed.isValid) throw Error('Check the YouTube link.');
    if (parsed.playlistId) {
      if (isPersonalizedYouTubeMixId(parsed.playlistId)) {
        throw Error('YOUTUBE_MIX_UNSUPPORTED:' + parsed.playlistId);
      }
      // Prefer the dedicated youtube-playlist Edge Function (1 call with real batched durations).
      let playlistVideos: Array<{ youtubeId: string; title: string; durationSec: number }> = [];
      if (isSupabaseConfigured) {
        const edgeRes = await supabase.functions
          .invoke('youtube-playlist', { body: { urlOrId: parsed.playlistId }, signal, timeout: 25000 })
          .catch(() => null);
        signal.throwIfAborted();
        if (edgeRes?.data?.isPartial) warn?.('Only part of this playlist was available. Review lessons before saving.');
        const rows = (edgeRes?.data as { videos?: Array<{ youtubeId?: string; title?: string; durationSec?: number }> } | null)?.videos;
        if (Array.isArray(rows) && rows.length > 0) {
          playlistVideos = rows
            .filter((v): v is { youtubeId: string; title?: string; durationSec?: number } => typeof v?.youtubeId === 'string' && /^[\w-]{11}$/.test(v.youtubeId) && !/^(private|deleted|unavailable) video$/i.test(String(v.title ?? '').trim()))
            .map((v, idx) => ({
              youtubeId: v.youtubeId,
              title: (typeof v.title === 'string' && v.title.trim()) || `Lecture ${idx + 1}`,
              durationSec: Number.isFinite(v.durationSec) && (v.durationSec ?? 0) > 0 ? Math.round(v.durationSec!) : 0,
            }));
        }
      }
      if (playlistVideos.length === 0) {
        const fallbackRows = await fetchPlaylist(parsed.playlistId, signal);
        playlistVideos = fallbackRows.map((v) => ({
          youtubeId: v.youtubeId,
          title: v.title,
          durationSec: 0,
        }));
      }
      signal.throwIfAborted();
      const seen = new Set<string>();
      for (const v of playlistVideos) {
        if (!/^[\w-]{11}$/.test(v?.youtubeId ?? '') || seen.has(v.youtubeId) ||
            /^(private|deleted|unavailable) video$/i.test(v.title?.trim())) continue;
        seen.add(v.youtubeId);
        result.push({ ...lesson(v.title, v.durationSec > 0 ? v.durationSec : 1200), youtubeId: v.youtubeId });
      }
    } else if (parsed.videoId) {
      const videoId = parsed.videoId;
      const [meta, details] = await Promise.all([
        fetchVideoMeta(videoId, signal).catch(() => null),
        isSupabaseConfigured
          ? supabase.functions.invoke('youtube-playlist', { body: { urlOrId }, signal, timeout: 10000 }).catch(() => null)
          : null,
      ]);
      signal.throwIfAborted();
      const edgeVideo = (details?.data as { videos?: Array<{ youtubeId: string; title?: string; durationSec?: number }> } | null)?.videos?.find(
        (v) => v.youtubeId === videoId,
      );
      const dur =
        (meta?.durationSec && meta.durationSec > 0 ? meta.durationSec : 0) ||
        (edgeVideo?.durationSec && edgeVideo.durationSec > 0 ? edgeVideo.durationSec : 0) ||
        1200;
      const title = edgeVideo?.title || (meta as { title?: string } | null)?.title || 'YouTube video ' + videoId;
      result.push({ ...lesson(title, dur), youtubeId: videoId });
    }
  }
  let syllabus = '';
  if (pdf) {
    const { parseEphemeralFile } = await import('@/features/ai-playground/ephemeralFileParser');
    const file = await parseEphemeralFile(pdf);
    syllabus = file.pdfPages?.join('\n') || file.extractedText || '';
    if (!syllabus.trim()) throw Error('The PDF has no readable text. Paste the syllabus instead.');
  }
  const text = [topic, syllabus].filter(Boolean).join('\n');
  if (text.trim()) {
    const lines = text
      .split(/\n|;|(?=Unit \d)/i)
      .map((t) => t.trim())
      .filter(Boolean);
    const titles =
      lines.length > 1
        ? lines
        : ['Foundations', 'Worked examples', 'Practice', 'Review'].map(
            (t) => t + ' · ' + text.slice(0, 90),
          );
    result.push(...titles.map((t) => lesson(t.slice(0, 130))));
  }
  return result;
}
export async function combine(existing: Lesson[], added: Lesson[]) {
  const all = [...existing, ...added];
  // A time range in a one-shot is a distinct source even if titles are similar.
  const candidates = all.filter((l) => !l.start && !/ · Part \d+$/.test(l.title));
  const candidateIds = new Set(candidates);
  const kept = new Set(
    deduplicateLectureTitles(candidates.map((lesson) => lesson.title)).map((i) => candidates[i]),
  );
  const media = new Set<string>();
  return all.filter((l) => {
    if (l.youtubeId) {
      const key = l.youtubeId + ':' + l.start;
      if (media.has(key)) return false;
      media.add(key);
    }
    return !candidateIds.has(l) || kept.has(l);
  });
}

function deduplicateLectureTitles(titles: string[]) {
  const accepted: Array<{ index: number; terms: Set<string> }> = [];
  const normalize = (value: string) =>
    new Set(value.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? []);
  for (let index = 0; index < titles.length; index += 1) {
    const terms = normalize(titles[index] ?? '');
    const duplicate = accepted.some(({ terms: previous }) => {
      const overlap = [...terms].filter((term) => previous.has(term)).length;
      const union = new Set([...terms, ...previous]).size;
      return union > 0 && overlap / union >= 0.72;
    });
    if (!duplicate) accepted.push({ index, terms });
  }
  return accepted.map(({ index }) => index);
}
export function pacing(c: {
  lessons: Pick<Lesson, 'durationSec' | 'skip' | 'completed' | 'watchedSec'>[];
  deadline: string;
}) {
  const remaining = c.lessons.filter((l) => !l.skip && !l.completed);
  return computeTargetDatePacing(
    remaining.length,
    remaining.reduce((n, l) => n + Math.max(0, l.durationSec - (l.watchedSec ?? 0)), 0),
    c.deadline,
  );
}
export function normalizeLessons(lessons: Lesson[]) {
  const previous = new Set<string>();
  return lessons.map((l) => {
    const requires = l.requires.filter((id) => previous.has(id));
    previous.add(l.id);
    return { ...l, requires };
  });
}
export function organize(c: Course, modules: BatchModule[]): Course {
  const byId = new Map(c.lessons.map((l) => [l.id, l]));
  const earlier = new Set<string>();
  const lessons: Lesson[] = [];
  const ordered = modules.map((m) => {
    const requires =
      m.prerequisites?.filter((id) => earlier.has(id) || !modules.some((x) => x.id === id)) ?? [];
    earlier.add(m.id);
    for (const id of m.videoIds) {
      const l = byId.get(id);
      if (!l) continue;
      lessons.push({
        ...l,
        phase: m.title,
        isHighYield: l.tag === 'exam-high-yield',
        summary: m.objective || l.summary,
      });
      byId.delete(id);
    }
    return { ...m, prerequisites: requires };
  });
  if (byId.size) throw Error('There are unassigned lessons.');
  return { ...c, modules: ordered, lessons: normalizeLessons(lessons) };
}
export function blueprint(c: Course) {
  const { lessons, modules } = modularize(c.lessons, !!c.lessons[0]?.youtubeId);
  return organize(
    {
      ...c,
      lessons: lessons.map((l, i) => ({
        ...l,
        requires:
          i && lessons[i - 1].phase === l.phase && lessons[i - 1].tag !== 'optional'
            ? [lessons[i - 1].id]
            : [],
      })),
    },
    modules,
  );
}

export async function polishModulesWithAi(c: Course, signal?: AbortSignal) {
  const modules = c.modules ?? [];
  if (!modules.length || modules.length > 18)
    throw Error('Auto-group into 1–18 modules before polishing.');
  const byId = new Map(c.lessons.map((l) => [l.id, l]));
  // Budget per field shrinks with course size. Only send labels, never IDs or notes.
  const width = Math.min(45, Math.floor(1530 / modules.length / 5));
  const clip = (s: string) => s.replace(/[|\r\n]+/g, ' ').slice(0, width);
  const input = modules
    .map((m) => {
      const lessons = m.videoIds.map((id) => byId.get(id)!);
      const topics = [...new Set(lessons.map((l) => l.subtopic).filter(Boolean))].join(', ');
      const samples = [lessons[0], lessons[Math.floor(lessons.length / 2)], lessons.at(-1)];
      return [m.title.replace(/^\d+ · /, ''), topics, ...samples.map((l) => l?.title || '')]
        .map(clip)
        .join('|');
    })
    .join('\n');
  return runStructuredTaskWithMeta({
    taskName: 'Refine modules',
    signal,
    singleAttempt: true,
    maxTokens: 2000,
    systemPrompt:
      'Each row is title|topics|three sample lessons. Keep row order. Return {"rows":[["title","objective","summary",[-1],["question","question"]]]}. Prerequisites are earlier zero-based row numbers or -1. Be concise and specific.',
    userPrompt: input,
    validate(value) {
      const rows = (value as { rows: unknown[] }).rows;
      if (!Array.isArray(rows) || rows.length !== modules.length) throw Error('Invalid count');
      const valid = (x: unknown) => typeof x === 'string' && x.trim() && x.length < 500;
      return organize(
        c,
        modules.map((m, i) => {
          const row = rows[i];
          if (!Array.isArray(row)) throw Error('Invalid row');
          const [title, objective, summary, parents, prompts] = row;
          if (
            ![title, objective, summary].every(valid) ||
            /^Unit \d+$/i.test(title) ||
            !Array.isArray(parents) ||
            !parents.every((p) => Number.isInteger(p) && p >= -1 && p < i) ||
            !Array.isArray(prompts) ||
            prompts.length < 2 ||
            !prompts.every(valid)
          )
            throw Error('Invalid metadata');
          return {
            ...m,
            title,
            objective,
            summary,
            prerequisites: parents.filter((p) => p >= 0).map((p) => modules[p].id),
            recallPrompts: prompts.slice(0, 3),
          };
        }),
      );
    },
    fallbackFn: () => c,
  });
}
export function parseCourse(text: string): Course {
  const c = JSON.parse(text) as Course;
  if (
    typeof c.title !== 'string' ||
    !c.title.trim() ||
    !Array.isArray(c.lessons) ||
    !c.lessons.length ||
    !modes.includes(c.mode) ||
    !difficulties.includes(c.difficulty) ||
    !['visual', 'code', 'exam'].includes(c.dna) ||
    !Number.isFinite(c.budget) ||
    c.budget < 20 ||
    c.budget > 180 ||
    !Array.isArray(c.artifacts) ||
    !c.artifacts.every((i) => Number.isInteger(i) && artifacts[i]) ||
    !parseLocalIsoDate(c.deadline)
  )
    throw Error('Invalid LOCUS course settings');
  const ids = new Map(c.lessons.map((l) => [l.id, crypto.randomUUID()]));
  if (ids.size !== c.lessons.length) throw Error('Duplicate lesson IDs');
  c.lessons = normalizeLessons(
    c.lessons.map((l) => {
      if (
        typeof l.title !== 'string' ||
        !l.title.trim() ||
        typeof l.phase !== 'string' ||
        (l.subtopic != null && typeof l.subtopic !== 'string') ||
        !tags.includes(l.tag) ||
        !Array.isArray(l.requires) ||
        !Number.isFinite(l.durationSec) ||
        l.durationSec <= 0 ||
        !Number.isFinite(l.start) ||
        l.start < 0 ||
        (l.youtubeId != null && !/^[\w-]{11}$/.test(l.youtubeId)) ||
        (l.summary != null && typeof l.summary !== 'string')
      )
        throw Error('Invalid lesson');
      return {
        ...l,
        id: ids.get(l.id)!,
        requires: l.requires.map((i) => ids.get(i)!).filter(Boolean),
        completed: false,
        watchedSec: 0,
        skip: !!l.skip,
        isHighYield: !!l.isHighYield,
      };
    }),
  );
  if (c.modules) {
    const keys = new Map(c.modules.map((m) => [m.id, crypto.randomUUID()]));
    const used = new Set<string>();
    return organize(
      c,
      c.modules.map((m) => {
        if (
          !m.title?.trim() ||
          !Array.isArray(m.videoIds) ||
          !Array.isArray(m.recallPrompts) ||
          !m.recallPrompts.every((p) => typeof p === 'string') ||
          [m.summary, m.objective].some((p) => p != null && typeof p !== 'string')
        )
          throw Error('Invalid module');
        return {
          ...m,
          id: keys.get(m.id)!,
          mastered: false,
          prerequisites: m.prerequisites?.map((p) => keys.get(p)!).filter(Boolean),
          videoIds: m.videoIds.map((id) => {
            if (!ids.has(id) || used.has(id)) throw Error('Invalid lesson reference');
            used.add(id);
            return ids.get(id)!;
          }),
        };
      }),
    );
  }
  return c;
}
export function seedMastery(batchId: string, l: Lesson): TopicMastery {
  return {
    id: batchId + ':' + l.id,
    batchId,
    videoId: l.id,
    topicKey: l.id,
    title: l.title,
    watchPct: 0,
    dppScore: null,
    codeTestsPassed: null,
    flashcardAccuracy: null,
    status: 'upcoming',
    lastReviewedAt: null,
    nextReviewAt: null,
    updatedAt: Date.now(),
    skipped: l.skip,
  };
}
export async function saveCourse(input: Course, workspace: string, jobId: string, target?: string) {
  const c = { ...input, lessons: normalizeLessons(input.lessons) };
  if (!c.lessons.length || new Set(c.lessons.map((l) => l.id)).size !== c.lessons.length)
    throw Error('Check the lesson IDs before saving.');
  const batchId = target ?? crypto.randomUUID(),
    store = useBatchStore.getState();
  const existing = store.videosByBatch[batchId] ?? [];
  const known = new Set(existing.map((v) => v.id));
  const added = c.lessons.filter((l) => !known.has(l.id));
  if (added.length)
    await store.importBatches(
      workspace,
      [
        {
          studioId: batchId,
          appendTo: target,
          title: c.title,
          channelTitle: 'LOCUS Course Studio',
          lectures: added.map((l) => ({ ...l, studioId: l.id })),
        },
      ],
      'merge',
    );
  const modules: BatchModule[] = c.modules ?? [];
  if (!c.modules)
    for (const l of c.lessons) {
      if (modules.at(-1)?.title !== l.phase)
        modules.push({
          id: crypto.randomUUID(),
          title: l.phase,
          videoIds: [],
          recallPrompts: [],
        });
      modules.at(-1)!.videoIds.push(l.id);
    }
  const active = new Set(c.lessons.filter((l) => !l.skip).map((l) => l.id));
  store.setBatchCurriculum(batchId, {
    modules,
    title: c.title,
    skippedByVideoId: Object.fromEntries(c.lessons.map((l) => [l.id, l.skip])),
    durations: Object.fromEntries(c.lessons.map((l) => [l.id, l.durationSec])),
    titlesByVideoId: Object.fromEntries(c.lessons.map((l) => [l.id, l.title])),
    targetDateIso: c.deadline,
    tagsByVideoId: Object.fromEntries(c.lessons.map((l) => [l.id, l.tag])),
  });
  store.setBatchGoalAndObjective(batchId, {
    difficulty: (['beginner', 'intermediate', 'advanced'] as const)[
      difficulties.indexOf(c.difficulty)
    ],
  });

  const json = JSON.stringify;
  await db.transaction(
    'rw',
    [db.courseBlueprints, db.topicMastery, db.localAiJobQueue],
    async () => {
      await db.courseBlueprints.put({
        batchId,
        modePreset: c.mode,
        difficulty: c.difficulty,
        learningStyleDna: c.dna,
        selectedArtifactsJson: json(c.artifacts),
        phasesJson: json(c.lessons),
        edgesJson: json(
          c.lessons.flatMap((l) =>
            l.requires.map((source) => ({
              source,
              target: l.id,
              optional: l.tag === 'optional',
            })),
          ),
        ),
        mindMapJson: json(
          c.artifacts.includes(5)
            ? {
                title: c.title,
                children: modules.map((m) => ({ title: m.title, children: m.videoIds })),
              }
            : null,
        ),
        pacingJson: json({ ...pacing(c), budget: c.budget }),
        diagnosticSkippedIdsJson: json(c.lessons.filter((l) => l.skip).map((l) => l.id)),
        updatedAt: Date.now(),
      });
      const prior = await db.topicMastery.where({ batchId }).toArray();
      const byId = new Map(prior.map((m) => [m.videoId, m]));
      await db.topicMastery.bulkPut(
        c.lessons.map((l) => ({
          ...seedMastery(batchId, l),
          ...byId.get(l.id),
          title: l.title,
          skipped: l.skip,
        })),
      );
      await db.topicMastery.bulkDelete(
        prior.filter((m) => !c.lessons.some((l) => l.id === m.videoId)).map((m) => m.id),
      );
      await db.localAiJobQueue.delete(jobId);
    },
  );
  if (c.artifacts.includes(6))
    store.syncBatchToPlanner(batchId, workspace, { ids: active, budget: c.budget });
  return batchId;
}

function withTimeoutSignal(external?: AbortSignal, timeoutMs = 15_000) {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort('timeout'), timeoutMs);
  const onAbort = () => controller.abort(external?.reason ?? 'aborted');
  if (external) {
    if (external.aborted) onAbort();
    else external.addEventListener('abort', onAbort, { once: true });
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      globalThis.clearTimeout(timer);
      external?.removeEventListener('abort', onAbort);
    },
  };
}

export interface CourseArchitectOutput {
  course: Course;
  meta: AiRunMeta;
  rationale: string;
  steps: Array<{ label: string; status: 'done' | 'fallback'; durationMs?: number }>;
}

export function moduleIndices(mod: { range?: number[]; indices?: number[] }, count: number) {
  let indices = mod.indices;
  if (mod.range) {
    const [a, b] = mod.range;
    if (
      mod.range.length !== 2 ||
      !Number.isInteger(a) ||
      !Number.isInteger(b) ||
      a < 0 ||
      b < a ||
      b >= count
    )
      throw Error('Invalid range');
    indices = Array.from({ length: b - a + 1 }, (_, i) => a + i);
  }
  if (
    !Array.isArray(indices) ||
    !indices.length ||
    new Set(indices).size !== indices.length ||
    indices.some((i) => !Number.isInteger(i) || i < 0 || i >= count)
  )
    throw Error('Invalid lesson indices');
  return indices;
}

export async function architectCourseWithAi(
  draft: Course,
  signal?: AbortSignal,
): Promise<CourseArchitectOutput> {
  const t0 = performance.now();
  const { signal: timedSignal, cleanup } = withTimeoutSignal(signal, 45_000);
  const fallbackCourse = () => blueprint(draft);

  const payload = {
    courseTitle: draft.title,
    mode: draft.mode,
    difficulty: draft.difficulty,
    deadline: draft.deadline,
    finalIndex: draft.lessons.length - 1,
  };
  const maxTitleChars = draft.lessons.length > 150 ? 36 : 56;

  try {
    const res = await runStructuredTaskWithMeta<{
      course: Course;
      rationale: string;
    }>({
      taskName: 'AI Course Architect',
      mode: 'standard',
      signal: timedSignal,
      singleAttempt: false,
      maxTokens: 2400,
      temperature: 0,
      dna: draft.dna,
      systemPrompt: COURSE_ARCHITECT_PROMPT,
      userPrompt:
        JSON.stringify(payload) +
        '\n' +
        draft.lessons
          .map(
            (l, i) =>
              i +
              ': ' +
              l.title
                .replace(/\s+/g, ' ')
                .split(/\s+\|\s+/)[0]
                .slice(0, maxTitleChars),
          )
          .join('\n') +
        '\nEnd at ' +
        payload.finalIndex +
        '. At most 12 rows.',
      validate(value) {
        const raw = value as {
          courseTitle?: string;
          rationale?: string;
          rows?: [number, string, number[], number, string, string][];
          modules?: Array<{
            title?: string;
            objective?: string;
            summary?: string;
            estimatedHours?: number;
            prerequisites?: number[];
            range?: number[];
            indices?: number[];
            recallPrompts?: string[];
          }>;
        };
        const total = draft.lessons.length;
        if (!raw || typeof raw !== 'object') throw Error('Expected a course outline');
        if (Array.isArray(raw.rows) && raw.rows.length > 0) {
          let start = 0;
          const built: NonNullable<typeof raw.modules> = [];
          for (let rIdx = 0; rIdx < raw.rows.length; rIdx++) {
            const row = raw.rows[rIdx];
            if (!Array.isArray(row) || start >= total) continue;
            const [rawLast, title, prerequisites, estimatedHours, objective, summary] = row;
            const isFinalRow = rIdx === raw.rows.length - 1;
            const clampedLast = isFinalRow
              ? total - 1
              : Math.min(total - 1, Math.max(start, Math.floor(Number(rawLast) || start)));
            built.push({
              range: [start, clampedLast],
              title: typeof title === 'string' && title.trim() ? title.trim() : `Module ${built.length + 1}`,
              prerequisites: Array.isArray(prerequisites) ? prerequisites : [],
              estimatedHours: Number(estimatedHours) || 1,
              objective: typeof objective === 'string' ? objective : '',
              summary: typeof summary === 'string' ? summary : '',
            });
            start = clampedLast + 1;
          }
          if (built.length) built[built.length - 1].range![1] = total - 1;
          raw.modules = built;
        }
        if (!Array.isArray(raw.modules) || !raw.modules.length) {
          throw Error('Expected non-empty modules array');
        }
        const byId = new Map(draft.lessons.map((l) => [l.id, l]));
        const assigned = new Set<string>();
        const builtModules: BatchModule[] = [];
        const updatedLessons = new Map<string, Lesson>();

        let cursor = 0;
        const fromCompactRows = Array.isArray(raw.rows) && raw.rows.length > 0;
        raw.modules.forEach((mod, index) => {
          if (!mod || typeof mod !== 'object') return;
          if (!fromCompactRows && Array.isArray(mod.range) && Number.isFinite(mod.range[1])) {
            const rawEnd = Math.floor(mod.range[1]);
            if (index === raw.modules!.length - 1 && total > 20 && rawEnd < Math.floor((total - 1) * 0.9)) {
              throw Error('AI module ranges omitted too many lessons');
            }
          }
          if (cursor >= total && Array.isArray(mod.indices) && mod.indices.length > 0) {
            throw Error('AI module indices overlapped already-assigned lessons');
          }
          if (cursor >= total) return;
          if (Array.isArray(mod.range) && Number.isFinite(mod.range[1])) {
            const end = index === raw.modules!.length - 1 ? total - 1 :
              Math.min(total - 1, Math.max(cursor, Math.floor(mod.range[1])));
            mod.range = [cursor, end];
            cursor = end + 1;
          }
          const indices = moduleIndices(mod, total);
          if (indices.some((i) => assigned.has(draft.lessons[i].id))) {
            throw Error('AI module indices overlapped already-assigned lessons');
          }
          const ids = indices.map((i) => draft.lessons[i].id);
          if (!ids.length) return;
          const modId = crypto.randomUUID();
          const modTitle = mod.title?.trim() || `Module ${builtModules.length + 1}`;
          ids.forEach((id) => {
            assigned.add(id);
            const orig = byId.get(id)!;
            const cleanTitle = orig.title
              .replace(/\s*\|.*(?:subscribe|must watch|guaranteed).*$/i, '')
              .trim();
            updatedLessons.set(id, {
              ...orig,
              title: cleanTitle || orig.title,
              phase: modTitle,
            });
          });
          builtModules.push({
            id: modId,
            title: modTitle,
            objective: mod.objective?.trim(),
            summary: [
              mod.summary?.trim(),
              !ids.some(id => byId.get(id)?.youtubeId) && Number(mod.estimatedHours) > 0 ? mod.estimatedHours + ' h of study' : '',
            ]
              .filter(Boolean)
              .join(' · '),
            recallPrompts: Array.isArray(mod.recallPrompts)
              ? mod.recallPrompts.filter((p): p is string => typeof p === 'string').slice(0, 3)
              : [],
            prerequisites: [],
            videoIds: ids,
          });
        });

        if (!builtModules.length) throw Error('No valid modules mapped');
        // Auto-heal any unassigned trailing/gap lessons into the final module instead of dropping to rules.
        const leftoverIds = draft.lessons.map((l) => l.id).filter((id) => !assigned.has(id));
        if (leftoverIds.length > 0) {
          const lastMod = builtModules[builtModules.length - 1];
          for (const id of leftoverIds) {
            assigned.add(id);
            lastMod.videoIds.push(id);
            const orig = byId.get(id)!;
            updatedLessons.set(id, { ...orig, phase: lastMod.title });
          }
        }
        // Map prerequisite indices safely
        raw.modules.forEach((mod, idx) => {
          const target = builtModules[idx];
          if (!target || !Array.isArray(mod?.prerequisites)) return;
          target.prerequisites = Array.from(new Set(mod.prerequisites))
            .filter((p) => Number.isInteger(p) && p >= 0 && p < idx && builtModules[p])
            .map((p) => builtModules[p].id);
        });

        const useOrder = builtModules.length > 1 && builtModules.every(
          (module) => !module.prerequisites?.length,
        );
        if (useOrder) {
          for (let i = 1; i < builtModules.length; i++) {
            builtModules[i].prerequisites = [builtModules[i - 1].id];
          }
        }
        const nextCourse = organize(
          {
            ...draft,
            title: raw.courseTitle?.trim() || draft.title,
            lessons: draft.lessons.map((l) => updatedLessons.get(l.id) ?? l),
          },
          builtModules,
        );
        return {
          course: nextCourse,
          rationale: useOrder
            ? 'NVIDIA grouped the lessons. Mind Map links follow course order because the model supplied no valid prerequisites.'
            : raw.rationale?.trim() ||
              `Grouped ${draft.lessons.length} lessons into ${builtModules.length} progressive modules.`,
        };
      },
      fallbackFn: () => ({
        course: fallbackCourse(),
        rationale:
          'Offline Fallback Engine · Deterministic grouping applied. Re-run AI Refine anytime.',
      }),
    });

    const elapsed = Math.round(performance.now() - t0);
    const isCloud = res.meta.source === 'cloud-gateway';
    return {
      course: res.result.course,
      meta: res.meta,
      rationale: res.result.rationale,
      steps: [
        { label: `Read ${draft.lessons.length} ${draft.lessons.length===1?'lesson':'lessons'}`, status: 'done' },
        {
          label: isCloud
            ? `Structured ${res.result.course.modules?.length ?? 0} ${res.result.course.modules?.length===1?'module':'modules'}`
            : 'Offline Fallback Engine',
          status: isCloud ? 'done' : 'fallback',
          durationMs: elapsed,
        },
      ],
    };
  } catch (error) {
    if (signal?.aborted) throw error;
    const reason = timedSignal.aborted ? 'NVIDIA AI timed out after 45 seconds' : 'NVIDIA AI gateway unavailable';
    return {
      course: fallbackCourse(),
      rationale: reason,
      steps: [{ label: 'Offline fallback · ' + reason, status: 'fallback' }],
      meta: {
        source: 'deterministic-engine',
        taskName: 'Course Architect',
        timestamp: Date.now(),
        latencyMs: Math.round(performance.now() - t0),
        modelLabel: 'Offline rules',
        fallbackReason: reason,
      },
    };
  } finally {
    cleanup();
  }
}

export async function buildCourseFromSyllabusWithAi(
  syllabusText: string,
  base: Course,
  signal?: AbortSignal,
): Promise<CourseArchitectOutput & { practiceTasks: string[] }> {
  const t0 = performance.now();
  const { signal: timedSignal, cleanup } = withTimeoutSignal(signal, 45_000);

  const deterministicFallback = () => {
    const lines = syllabusText
      .split(/\n|;|(?=Unit \d)/i)
      .map((s) => s.trim())
      .filter(Boolean);
    const lessons = (
      lines.length ? lines : ['Foundations', 'Core Concepts', 'Worked Examples', 'Exam Review']
    ).map((line) => lesson(line.slice(0, 120), 2100));
    return {
      course: blueprint({ ...base, title: base.title || lessons[0].title, lessons }),
      rationale: 'Offline Fallback Engine · Parsed syllabus lines deterministically.',
      practiceTasks: [] as string[],
    };
  };

  try {
    const res = await runStructuredTaskWithMeta<{
      course: Course;
      rationale: string;
      practiceTasks: string[];
    }>({
      taskName: 'AI Syllabus Architect',
      mode: 'standard',
      signal: timedSignal,
      singleAttempt: false,
      maxTokens: 3000,
      dna: base.dna,
      systemPrompt: SYLLABUS_TO_COURSE_PROMPT,
      userPrompt: JSON.stringify({
        courseTitle: base.title || undefined,
        difficulty: base.difficulty,
        mode: base.mode,
        deadline: base.deadline,
        syllabus: syllabusText.slice(0, 8000),
      }),
      validate(value) {
        const raw = value as {
          courseTitle?: string;
          rationale?: string;
          modules?: Array<{
            title?: string;
            objective?: string;
            summary?: string;
            prerequisites?: number[];
            lessons?: Array<{
              title?: string;
              tag?: LectureTag;
              estimatedMinutes?: number;
              summary?: string;
            }>;
            practiceTasks?: string[];
            recallPrompts?: string[];
          }>;
        };
        if (!Array.isArray(raw.modules) || !raw.modules.length) throw Error('Expected modules');
        const allLessons: Lesson[] = [];
        const builtModules: BatchModule[] = [];
        const practiceTasks: string[] = [];

        raw.modules.forEach((mod, idx) => {
          const modLessons = (mod.lessons ?? []).map((item) => {
            const tag = tags.includes(item.tag as LectureTag) ? (item.tag as LectureTag) : 'core';
            const dur = Math.max(10, Math.min(180, Number(item.estimatedMinutes) || 35)) * 60;
            return {
              ...lesson(item.title?.trim() || `Topic ${allLessons.length + 1}`, dur),
              phase: mod.title?.trim() || `Module ${idx + 1}`,
              tag,
              isHighYield: tag === 'exam-high-yield',
              summary: item.summary?.trim(),
            };
          });
          if (!modLessons.length) return;
          allLessons.push(...modLessons);
          if (Array.isArray(mod.practiceTasks)) {
            practiceTasks.push(
              ...mod.practiceTasks.filter((t): t is string => typeof t === 'string' && !!t.trim()),
            );
          }
          builtModules.push({
            id: crypto.randomUUID(),
            title: mod.title?.trim() || `Module ${idx + 1}`,
            objective: mod.objective?.trim(),
            summary: mod.summary?.trim(),
            recallPrompts: Array.isArray(mod.recallPrompts)
              ? mod.recallPrompts.filter((p): p is string => typeof p === 'string').slice(0, 3)
              : [],
            prerequisites: [],
            videoIds: modLessons.map((l) => l.id),
          });
        });

        if (!allLessons.length) throw Error('Expected at least one lesson');
        raw.modules.forEach((mod, idx) => {
          const target = builtModules[idx];
          if (!target || !Array.isArray(mod.prerequisites)) return;
          target.prerequisites = mod.prerequisites
            .filter((p) => Number.isInteger(p) && p >= 0 && p < idx && builtModules[p])
            .map((p) => builtModules[p].id);
        });

        return {
          course: organize(
            {
              ...base,
              title: raw.courseTitle?.trim() || base.title || builtModules[0].title,
              lessons: allLessons,
            },
            builtModules,
          ),
          rationale:
            raw.rationale?.trim() ||
            `Built ${builtModules.length} modules and ${allLessons.length} lessons from your syllabus.`,
          practiceTasks,
        };
      },
      fallbackFn: deterministicFallback,
    });

    const elapsed = Math.round(performance.now() - t0);
    const isCloud = res.meta.source === 'cloud-gateway';
    return {
      ...res.result,
      meta: res.meta,
      steps: [
        { label: 'Parsed syllabus units', status: 'done' },
        {
          label: isCloud
            ? `Built ${res.result.course.modules?.length ?? 0} modules`
            : 'Offline Fallback Engine',
          status: isCloud ? 'done' : 'fallback',
          durationMs: elapsed,
        },
      ],
    };
  } finally {
    cleanup();
  }
}

export interface GapReport {
  summary: string;
  covered: string[];
  partial: Array<{ topic: string; note: string }>;
  missing: Array<{ topic: string; moduleHint: string; priority: 'high' | 'medium' }>;
  meta: AiRunMeta;
}

export async function detectSyllabusGapsWithAi(
  syllabusText: string,
  lessons: Pick<Lesson, 'title'>[],
  signal?: AbortSignal,
): Promise<GapReport> {
  const { signal: timedSignal, cleanup } = withTimeoutSignal(signal, 15_000);
  const syllabusLines = syllabusText
    .split(/\n|;/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3)
    .slice(0, 60);
  const lessonTitles = lessons.map((l) => l.title);

  const fallbackFn = () => {
    const joined = lessonTitles.join(' ').toLowerCase();
    const covered: string[] = [];
    const missing: Array<{ topic: string; moduleHint: string; priority: 'high' | 'medium' }> = [];
    for (const topic of syllabusLines) {
      const terms = topic.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [];
      const hits = terms.filter((t) => joined.includes(t)).length;
      if (terms.length > 0 && hits / terms.length >= 0.45) covered.push(topic);
      else missing.push({ topic, moduleHint: 'Custom Study Module', priority: 'high' });
    }
    return {
      summary: `Offline keyword audit: ${covered.length} covered, ${missing.length} potentially missing.`,
      covered,
      partial: [],
      missing,
    };
  };

  try {
    const res = await runStructuredTaskWithMeta<Omit<GapReport, 'meta'>>({
      taskName: 'Syllabus Gap Detector',
      signal: timedSignal,
      singleAttempt: true,
      maxTokens: 1600,
      systemPrompt: GAP_DETECTOR_PROMPT,
      userPrompt: JSON.stringify({
        syllabus: syllabusText.slice(0, 6000),
        courseLessons: lessonTitles.slice(0, 120),
      }),
      validate(value) {
        const raw = value as Partial<Omit<GapReport, 'meta'>>;
        if (
          typeof raw.summary !== 'string' ||
          !Array.isArray(raw.covered) ||
          !Array.isArray(raw.missing)
        ) {
          throw Error('Invalid gap report');
        }
        return {
          summary: raw.summary,
          covered: raw.covered.filter((x): x is string => typeof x === 'string'),
          partial: Array.isArray(raw.partial) ? raw.partial : [],
          missing: raw.missing.map((m) => ({
            topic: typeof m?.topic === 'string' ? m.topic : 'Topic',
            moduleHint: typeof m?.moduleHint === 'string' ? m.moduleHint : 'Extra Prep',
            priority: m?.priority === 'medium' ? 'medium' : 'high',
          })),
        };
      },
      fallbackFn,
    });
    return { ...res.result, meta: res.meta };
  } finally {
    cleanup();
  }
}
