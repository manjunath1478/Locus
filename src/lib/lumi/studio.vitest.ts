import { useBatchStore } from '@/stores/useBatchStore';
import { createDefaultNoteMeta, injectNoteMetaHeader } from '@/lib/noteStudioUtils';
import { readableNote } from './contextSnapshot';
import { ground } from '@/features/ai-playground/projects';
import { StreamingMarkdown } from '@/components/ai/chat/StreamingMessage';
import { it, expect, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { lane, requestLane } from '../../../supabase/functions/_shared/lanes';
import { parseReply } from './protocol';
import { execute } from './actionExecutor';
import { runCommand } from './commandRegistry';
import { listen } from './voiceEngine';
import { budget } from '@/features/ai-playground/projects';
import { Quiz, Chart, quizData, chartData } from '@/components/ai/chat/InteractiveBlocks';

it('hides split actions and emits only complete actions and three suggestions', () => {
  const raw =
    'Yes.<locus_action>{"type":"navigate","path":"/batches"}</locus_action><!--SUGGESTIONS:["a","b","c"]-->';
  for (let i = 4; i <= raw.length; i++) expect(parseReply(raw.slice(0, i)).text).toBe('Yes.');
  const parsed = parseReply(raw);
  expect(parsed.suggestions).toEqual(['a', 'b', 'c']);
  expect(parseReply(raw.slice(0, -1)).suggestions).toEqual([]);
  const go = vi.fn();
  execute(parsed.actions[0], go);
  expect(go).toHaveBeenCalledWith('/batches');
  expect(() => execute({ type: 'navigate', path: '//other.site' }, go)).toThrow();
});
it('routes Batchify synchronously and commits speech once after 700 ms', () => {
  vi.useFakeTimers();
  const go = vi.fn(),
    done = vi.fn();
  let result: (e: unknown) => void = () => {};
  class Recognition {
    start() {}
    abort() {}
    set onresult(fn: typeof result) {
      result = fn;
    }
  }
  vi.stubGlobal('window', { SpeechRecognition: Recognition, setTimeout });
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  try {
    runCommand('Open Batchify', go);
    expect(go).toHaveBeenCalledWith('/batches');
    listen('en', vi.fn(), done, vi.fn(), vi.fn());
    const e = { results: [[{ transcript: 'Open Batchify' }]] };
    result(e);
    vi.advanceTimersByTime(500);
    result(e);
    vi.advanceTimersByTime(699);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(done).toHaveBeenCalledExactlyOnceWith('Open Batchify');
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
it.each(['fast', 'deep', 'standard'])('routes %s with fallback', async (mode) => {
  const route = lane({ mode }, () => undefined);
  expect(route.tokens).toBe(mode === 'deep' ? 16384 : 8192);
  expect(Boolean(route.fast)).toBe(mode === 'fast');
  expect(route.models[0]).toBe({
    fast: 'meta/llama-3.1-8b-instruct',
    deep: 'deepseek-ai/deepseek-r1-distill-llama-70b',
    standard: 'meta/llama-3.3-70b-instruct',
  }[mode]);
  const { usedModel } = await requestLane(
    route.models,
    async (id) => new Response('', { status: id === route.models[0] ? 410 : 200 }),
  );
  expect(usedModel).toBe(route.models[1]);
});
it('shares the context budget with small sources', () => {
  const data = budget(['x'.repeat(400), 'brief', 'z'.repeat(400)], 100);
  expect(data.length).toBeLessThanOrEqual(100);
  expect(data).toContain('brief');
  expect(data).toContain('zzz');
});
it('renders valid interactive quiz and chart data only', () => {
  const quiz = JSON.stringify({
    questions: [{ prompt: 'Pick', options: ['Red', 'Blue'], correctIndex: 0 }],
  });
  expect(renderToStaticMarkup(createElement(Quiz, { code: quiz }))).toContain('Blue');
  expect(quizData(quiz.replace(':0', ':3'))).toEqual([]);
  const code = JSON.stringify({ type: 'bar', data: [{ name: 'Mon', value: 12 }] });
  expect(renderToStaticMarkup(createElement(Chart, { code }))).toContain('bar chart');
  expect(chartData('{}')).toBeUndefined();
});

it('recognizes validated quiz data in a generic JSON fence', () => {
  const code = JSON.stringify({
    questions: [{ prompt: 'Pick', options: ['A', 'B'], correctIndex: 0 }],
  });
  const content = '\x60\x60\x60json\n' + code + '\n\x60\x60\x60';
  expect(renderToStaticMarkup(createElement(StreamingMarkdown, { content }))).toContain(
    'Save to Flashcards',
  );
});

it('keeps private notes out of workspace context', () => {
  expect(
    readableNote(injectNoteMetaHeader(createDefaultNoteMeta({ isLocked: true, pinHash: 'test-only' }), 'private')),
  ).toBe(false);
  expect(
    readableNote(
      injectNoteMetaHeader(
        createDefaultNoteMeta({ trashedAt: new Date().toISOString() }),
        'discarded',
      ),
    ),
  ).toBe(false);
  expect(readableNote('Lesson notes')).toBe(true);
});
it('grounds Striver A2Z in the linked workspace and honors chat exclusions', async () => {
  const { batches } = useBatchStore.getState();
  vi.stubGlobal('location', { pathname: '/ai-studio' });
  try {
    useBatchStore.setState({
      batches: {
        a2z: {
          id: 'a2z',
          title: 'Striver A2Z',
          workspace_ids: ['exam'],
          user_id: 'me',
          playlist_id: null,
          channel_title: null,
          thumbnail_url: null,
          linked_folder_id: null,
          created_at: '',
          updated_at: '',
        },
      },
    });
    const p = {
      id: 'test',
      workspace: 'exam',
      userId: 'me',
      name: 'Algorithms',
      course: 'a2z',
      instructions: 'Use Python',
      updatedAt: '',
      folders: [],
      files: [{ name: 'main.py', text: 'print(42)', id: 'py' }],
    };
    const result = await ground('explain', 'me', 'exam', p);
    expect(result.data).toContain('Striver A2Z');
    expect(result.data).toContain('print(42)');
    const filtered = await ground('explain', 'me', 'exam', p, ['course', 'py']);
    expect(filtered.data).not.toContain('Striver A2Z');
    expect(filtered.data).not.toContain('print(42)');
    expect(filtered.data).toContain('Use Python');
  } finally {
    useBatchStore.setState({ batches });
    vi.unstubAllGlobals();
  }
});
