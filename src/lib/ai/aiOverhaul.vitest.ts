import { describe, expect, it } from 'vitest';
import {
  AiStreamAbortedError,
  createSseLineParser,
  parseSseDelta,
  readSseStream,
} from './client';
import {
  buildLumiSystemPrompt,
  detectsSevereDistress,
  TELE_MANAS_SUPPORT_NOTE,
} from './prompts';
import {
  computeLineDiff,
  extractFirstCodeBlock,
} from '@/components/code-studio/CodeStudioCopilotPanel';
import { architectCourseWithAi, detectSyllabusGapsWithAi, lesson } from '@/lib/local-ai/course';

describe('AI Overhaul — SSE Streaming, Prompts, Diff & Course Fallback', () => {
  it('parses split SSE chunks with reasoning_content and content tokens', () => {
    const events: Array<{ content: string; reasoning: string; done?: boolean }> = [];
    const parser = createSseLineParser((d) => events.push(d));

    // Split a single JSON data line across two network chunks
    parser.push('data: {"model":"nvidia/nemotron-3.5-super-vl-120b-a12b","choices":[{"delta":{"reasoning_content":"Think');
    parser.push('ing..."}}]}\n');
    parser.push('data: {"choices":[{"delta":{"content":"Hello"}}]}\n');
    parser.push('data: {"choices":[{"delta":{"content":" world"}}]}\n');
    parser.push('data: [DONE]\n');
    parser.flush();

    expect(events.map((e) => e.reasoning).join('')).toBe('Thinking...');
    expect(events.map((e) => e.content).join('')).toBe('Hello world');
    expect(events.at(-1)?.done).toBe(true);
  });

  it('parseSseDelta handles malformed frames safely', () => {
    expect(parseSseDelta('{not-json')).toEqual({ content: '', reasoning: '' });
    expect(parseSseDelta('[DONE]').done).toBe(true);
  });

  it('readSseStream preserves partial thinking and content on AbortController abort', async () => {
    const controller = new AbortController();
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(ctrl) {
        ctrl.enqueue(encoder.encode('data: {"choices":[{"delta":{"reasoning_content":"Step 1"}}]}\n'));
        ctrl.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"Partial answer"}}]}\n'));
      },
    });
    const response = new Response(stream, { status: 200 });

    let seenContent = '';
    const promise = readSseStream(response, {
      signal: controller.signal,
      onToken: (t) => {
        seenContent += t;
        controller.abort('user-stop');
      },
    });

    await expect(promise).rejects.toBeInstanceOf(AiStreamAbortedError);
    try {
      await promise;
    } catch (err) {
      expect(err).toBeInstanceOf(AiStreamAbortedError);
      if (err instanceof AiStreamAbortedError) {
        expect(err.partialContent).toBe('Partial answer');
        expect(err.partialThinking).toBe('Step 1');
      }
    }
    expect(seenContent).toBe('Partial answer');
  });

  it('Lumi safety guardrail detects distress and includes Tele-MANAS helplines', () => {
    expect(detectsSevereDistress('I feel hopeless and want to hurt myself')).toBe(true);
    expect(detectsSevereDistress('How do I study dynamic programming?')).toBe(false);
    expect(TELE_MANAS_SUPPORT_NOTE).toContain('14416');
    expect(TELE_MANAS_SUPPORT_NOTE).toContain('1-800-891-4416');

    const prompt = buildLumiSystemPrompt('overwhelmed', 'Focus today: 15 min');
    expect(prompt).toContain('not a licensed therapist');
    expect(prompt).toContain('Focus today: 15 min');
  });

  it('Code Studio Copilot extracts code block and computes line diff cleanly', () => {
    const reply = 'Here is the fix:\n```c\nint main() {\n  return 0;\n}\n```';
    const extracted = extractFirstCodeBlock(reply);
    expect(extracted).toBe('int main() {\n  return 0;\n}');

    const diff = computeLineDiff('int main() {\n  return 1;\n}', extracted!);
    expect(diff.some((d) => d.kind === 'remove' && d.text.includes('return 1;'))).toBe(true);
    expect(diff.some((d) => d.kind === 'add' && d.text.includes('return 0;'))).toBe(true);
  });

  it('AI-first Course Creator and Gap Detector fall back deterministically when offline', async () => {
    const lessons = [
      lesson('1. Arrays and Hashing', 1200),
      lesson('2. Two Pointers', 1500),
      lesson('3. Sliding Window', 1800),
    ];
    const arch = await architectCourseWithAi({
      title: 'DSA Prep',
      lessons,
      dna: 'code',
      mode: 'Deep Mastery',
      difficulty: 'College CIE/SEE',
      budget: 60,
      deadline: '2026-12-31',
      artifacts: [0, 1, 2],
    });
    expect(arch.course.modules?.length).toBeGreaterThan(0);
    expect(arch.course.lessons.length).toBe(3);
    expect(arch.meta.source).toBe('deterministic-engine');

    const gap = await detectSyllabusGapsWithAi(
      'Arrays and Hashing\nDynamic Programming Trees',
      lessons,
    );
    expect(gap.covered).toContain('Arrays and Hashing');
    expect(gap.missing.some((m) => m.topic.includes('Dynamic Programming'))).toBe(true);
  });
});
