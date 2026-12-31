import { it, expect, vi, afterEach } from 'vitest';
import { architectCourseWithAi, lesson, type Course } from '../local-ai/course';
import { sentences, cancelVoice, cleanFlow } from './voiceEngine';
import { runCommand } from './commandRegistry';
import { transactional, previewAction } from './automation';
import { poses } from '@/components/lumi/LumiAvatar';
import { useCommandStore } from '@/stores/useCommandStore';
const draft: Course = {
  title: 'DSA',
  lessons: Array.from({ length: 451 }, (_, i) => ({
    ...lesson('Lesson ' + i),
    youtubeId: 'video-' + i,
  })),
  difficulty: 'College CIE/SEE',
  mode: 'Deep Mastery',
  dna: 'code',
  budget: 60,
  deadline: '2027-01-01',
  artifacts: [],
};
afterEach(() => vi.unstubAllGlobals());
it('sends every numbered title and maps compact ranges to original videos', async () => {
  const response = {
    modules: [
      { title: 'Trees', range: [0, 449] },
      { title: 'Graphs', indices: [450], prerequisites: [0] },
    ],
  };
  const fetch = vi.fn(async () =>
    Response.json({ choices: [{ message: { content: JSON.stringify(response) } }] }),
  );
  vi.stubGlobal('fetch', fetch);
  const result = await architectCourseWithAi(draft);
  expect(JSON.stringify(fetch.mock.calls)).toContain('450: Lesson 450');
  expect(result.meta.source).toBe('cloud-gateway');
  expect(result.course.lessons.map((l) => l.youtubeId)).toEqual(
    draft.lessons.map((l) => l.youtubeId),
  );
  expect(result.course.modules?.[1].prerequisites).toEqual([result.course.modules?.[0].id]);
});
it('hydrates inclusive endpoints and module prerequisites from NVIDIA rows', async () => {
  vi.stubGlobal('fetch', async () =>
    Response.json({
      content: JSON.stringify({
        rows: [
          [100, 'Basics', [], 5, 'Learn loops', 'Core syntax'],
          [450, 'Trees', [0], 20, 'Traverse trees', 'Build on basics'],
        ],
      }),
    }),
  );
  const result = await architectCourseWithAi(draft);
  expect(result.course.modules?.map((m) => m.videoIds.length)).toEqual([101, 350]);
  expect(result.course.modules?.[1].prerequisites).toEqual([result.course.modules?.[0].id]);
});
it('labels ordered links when the model omits prerequisites', async () => {
  vi.stubGlobal('fetch', async () =>
    Response.json({ content: JSON.stringify({ rows: [[200, 'Start', []], [450, 'Finish', []]] }) }),
  );
  const result = await architectCourseWithAi(draft);
  expect(result.course.modules?.[1].prerequisites).toEqual([result.course.modules?.[0].id]);
  expect(result.rationale).toContain('follow course order');
});
it.each([
  '{"modules":[{"title":"Trees","range":[0,8]}]}',
  '{"modules":[',
  '{"modules":[{"title":"Trees","range":[0,450]},{"title":"Overlap","indices":[9]}]}',
])('recovers all 451 lessons on invalid output %s', async (content) => {
  vi.stubGlobal('fetch', async () => Response.json({ content }));
  const result = await architectCourseWithAi(draft);
  expect(result.meta.source).toBe('deterministic-engine');
  expect(result.course.lessons).toHaveLength(451);
});
it('streams speech without narrating markdown or diagrams', () => {
  const spoken: string[] = [];
  const feed = sentences((t) => spoken.push(t));
  feed('**Hello**!');
  expect(spoken).toEqual(['Hello!']);
  feed(' \x60\x60\x60mermaid\nA. ');
  feed('B\x60\x60\x60 Read [this](https://example.org) $x$.', true);
  expect(spoken).toEqual(['Hello!', "I've put that on your screen.", 'Read this.']);
});
it('cancels synthesis and the stream together', () => {
  const cancel = vi.fn(),
    controller = new AbortController();
  vi.stubGlobal('window', { speechSynthesis: { cancel } });
  cancelVoice(controller);
  expect(controller.signal.aborted).toBe(true);
  expect(cancel).toHaveBeenCalledOnce();
});
it('preserves raw dictation when clean fails', async () => {
  expect(
    await cleanFlow('C++', async () => {
      throw Error();
    }),
  ).toBe('C++');
});
it('routes offline and defers distress to the guardrail', async () => {
  const go = vi.fn();
  runCommand('Open AI Studio', go);
  expect(go).toHaveBeenCalledWith('/ai-studio');
  expect(await previewAction('note: I want to kill myself')).toBeUndefined();
  expect(Object.keys(poses)).toHaveLength(8);
});
it('waits for Apply, supports undo, and rolls back partial writes', async () => {
  const undo = vi.fn(),
    operation = vi.fn(async () => undo);
  const apply = transactional([operation]);
  expect(operation).not.toHaveBeenCalled();
  await (
    await apply()
  )();
  expect(undo).toHaveBeenCalledOnce();
  await expect(
    transactional([
      operation,
      async () => {
        throw Error();
      },
    ])(),
  ).rejects.toThrow();
  expect(undo).toHaveBeenCalledTimes(2);
});
it('resolves "all" workspace cleanly instead of failing on workspace selection during reschedule preview', async () => {
  const prevTasks = useCommandStore.getState().tasksById;
  useCommandStore.setState({ tasksById: {} });
  try {
    await expect(previewAction('reschedule overdue tasks')).rejects.toThrow(
      /No matching study material/i,
    );
  } finally {
    useCommandStore.setState({ tasksById: prevTasks });
  }
});
