import { expect, it } from 'vitest';
import { parseMarkdownOrAiToBlocks, serializeBlocksToMarkdown, type NoteBlock } from '@/lib/noteStudioUtils';
import { createSpeechGate, voiceFileName } from '@/lib/lumi/voiceEngine';
import { readSseStream } from '@/lib/ai/client';
import { requestLane } from '../../supabase/functions/_shared/lanes';
import { resolveCinemaPageKey, DEFAULT_CINEMA_PAGE_VISIBILITY } from '@/theme/cinemaScene';

it('round-trips one-column tables, escaped separators, whitespace and dividers', () => {
  const blocks: NoteBlock[] = [
    { id: 'a', type: 'table', headers: [' A | B '], rows: [['multi\nline'], ['a\\|b'], ['&#10;']] },
    { id: 'b', type: 'divider' },
  ];
  const parsed = parseMarkdownOrAiToBlocks(serializeBlocksToMarkdown(blocks));
  expect(parsed.map(b => ({ ...b, id: '' }))).toEqual(blocks.map(b => ({ ...b, id: '' })));
});

it('ignores short noise, waits for a pause after speech, and names actual encoder formats', () => {
  const gate = createSpeechGate();
  for (let t = 0; t < 800; t += 20) expect(gate(t === 100 ? 0.1 : 0.005, t, 600).speech).toBe(false);
  for (let t = 800; t < 1100; t += 20) gate(0.1, t, 600);
  expect(gate(0, 1200, 600).ended).toBe(false);
  expect(gate(0, 1700, 600).ended).toBe(true);
  expect(voiceFileName('audio/mp4;codecs=mp4a.40.2')).toBe('voice.mp4');
  expect(voiceFileName('audio/ogg;codecs=opus')).toBe('voice.ogg');
});

it('ends an SSE stream on DONE and reports provider errors', async () => {
  const stream = new ReadableStream({ start(c) {
    c.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"first"}}]}\n\ndata: [DONE]\n\ndata: {"choices":[{"delta":{"content":"duplicate"}}]}\n'));
  } });
  expect((await readSseStream(new Response(stream))).content).toBe('first');
  await expect(readSseStream(new Response('data: {"error":{"message":"Unavailable"}}\n'))).rejects.toThrow('Unavailable');
});

it('does not retry duplicate models or continue a cancelled lane', async () => {
  const seen: string[] = [];
  const result = await requestLane(['one', 'one', 'two'], async id => {
    seen.push(id);
    return new Response('', { status: id === 'one' ? 422 : 200 });
  });
  expect(result.usedModel).toBe('two');
  expect(seen).toEqual(['one', 'two']);
  const controller = new AbortController();
  const request = requestLane(['one', 'two'], async () => new Response('', { status: 429 }), controller.signal);
  controller.abort();
  await expect(request).rejects.toThrow();
});

it('keeps cinema off the player and resource-heavy surfaces by default', () => {
  for (const route of ['/batches/123', '/settings', '/code-studio', '/pdf', '/themes/create'])
    expect(DEFAULT_CINEMA_PAGE_VISIBILITY[resolveCinemaPageKey(route)]).toBe(false);
  for (const route of ['/', '/focus', '/batches/123/overview', '/tasks', '/library', '/ai-studio'])
    expect(DEFAULT_CINEMA_PAGE_VISIBILITY[resolveCinemaPageKey(route)]).toBe(true);
});
