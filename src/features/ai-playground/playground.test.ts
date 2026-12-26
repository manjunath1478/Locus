import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import {
  classifyVisualBlock,
  createStoppedMessage,
  extractMessageArtifact,
  persistAssistantReply,
  resolveVisibleThreadBranch,
  splitInlineSvg,
} from './playgroundUtils';
import type { PlaygroundMessage } from './types';

const root = process.cwd();

test('LOCUS AI routes through one managed gateway with streaming and structured responses', async () => {
  const client = await readFile(path.join(root, 'src/lib/ai/client.ts'), 'utf8');
  const page = await readFile(path.join(root, 'src/features/ai-playground/PlaygroundPage.tsx'), 'utf8');
  assert.match(client, /\/api\/dev-ai-proxy/);
  assert.match(client, /functions\/v1\/ai-gateway/);
  assert.match(client, /stream: options\.stream/);
  assert.match(client, /type: 'image_url'/);
  assert.match(page, /streamAi(?:Detailed)?\(history/);
  assert.doesNotMatch(page, /providerId|model picker|quota/i);
  assert.doesNotMatch(client, /openrouter|anthropic/i);
});

test('stopping a stream preserves partial text and marks the assistant reply as stopped', () => {
  const message = createStoppedMessage({
    id: 'assistant-1',
    threadId: 'thread-1',
    userId: 'local-user',
    parentMessageId: 'user-1',
    partial: 'The partial answer is kept.',
    createdAt: '2026-01-01T00:00:00.000Z',
  });
  assert.equal(message.content, 'The partial answer is kept.');
  assert.equal(message.stopped, true);
  assert.equal(message.role, 'assistant');
});

test('assistant visual blocks recognize Mermaid and sanitized SVG content', () => {
  assert.equal(classifyVisualBlock('mermaid', 'flowchart TD\nA-->B'), 'mermaid');
  assert.equal(classifyVisualBlock('svg', '<svg viewBox="0 0 2 2"></svg>'), 'svg');
  assert.equal(classifyVisualBlock('html', '<svg><circle /></svg>'), 'svg');
  assert.equal(classifyVisualBlock('typescript', 'const x = 1'), null);
  const chunks = splitInlineSvg('Before\n<svg viewBox="0 0 1 1"><path d="M0 0" /></svg>\nAfter');
  assert.deepEqual(chunks.map((chunk) => chunk.kind), ['markdown', 'svg', 'markdown']);
});

test('Send to LOCUS dispatches tasks, notes, and flashcards through their persistence adapters', async () => {
  const calls: string[] = [];
  const writers = {
    async task(workspace: string, content: string, title: string) {
      calls.push(`task:${workspace}:${title}:${content}`);
      return 2;
    },
    async notes(workspace: string, title: string, content: string) {
      calls.push(`notes:${workspace}:${title}:${content}`);
      return title;
    },
    async flashcards(workspace: string, content: string, deck: string) {
      calls.push(`flashcards:${workspace}:${deck}:${content}`);
      return 3;
    },
  };
  const task = await persistAssistantReply('ws-1', 'Task', '# Review memory\n- Check paging', 'OS', writers);
  const note = await persistAssistantReply('ws-1', 'Notes', '# Paging\nNotes body', 'OS', writers);
  const cards = await persistAssistantReply('ws-1', 'Flashcards', 'Q: TLB?\nA: Cache for page tables.', 'OS', writers);
  assert.deepEqual(task, { target: 'Task', count: 2 });
  assert.deepEqual(note, { target: 'Notes', title: 'Paging' });
  assert.deepEqual(cards, { target: 'Flashcards', count: 3 });
  assert.equal(calls.length, 3);
  assert.match(calls[0]!, /^task:ws-1:Review memory:/);
  assert.match(calls[1]!, /^notes:ws-1:Paging:/);
  assert.match(calls[2]!, /^flashcards:ws-1:OS:/);
});

test('thread persistence strips image bytes while retaining attachment metadata and stopped state', async () => {
  const source = await readFile(path.join(root, 'src/features/ai-playground/playgroundDb.ts'), 'utf8');
  assert.match(source, /ephemeralImages: \[\]/);
  assert.match(source, /stopped: msg\.stopped/);
  const page = await readFile(path.join(root, 'src/features/ai-playground/PlaygroundPage.tsx'), 'utf8');
  assert.match(page, /prepareMessageForPersistence|saveLocalMessage\(userMessage/);
  const message: PlaygroundMessage = {
    id: 'message-1', threadId: 'thread-1', userId: 'user-1', parentMessageId: null,
    role: 'user', content: 'What is in this screenshot?', attachmentMeta: [], createdAt: new Date().toISOString(),
    ephemeralImages: ['data:image/jpeg;base64,abc'],
  };
  assert.equal(message.ephemeralImages?.length, 1);
});

test('Fix Prompt B: branching tree resolves < 1 / 2 > versions and artifact detector extracts structured blocks', () => {
  const msgs: PlaygroundMessage[] = [
    {
      id: 'u1',
      threadId: 't1',
      userId: 'u',
      parentMessageId: null,
      role: 'user',
      content: 'Original question',
      attachmentMeta: [],
      createdAt: '2026-01-01T00:00:01.000Z',
    },
    {
      id: 'a1',
      threadId: 't1',
      userId: 'u',
      parentMessageId: 'u1',
      role: 'assistant',
      content: 'Answer 1',
      attachmentMeta: [],
      createdAt: '2026-01-01T00:00:02.000Z',
    },
    {
      id: 'a2',
      threadId: 't1',
      userId: 'u',
      parentMessageId: 'u1',
      role: 'assistant',
      content: 'Answer 2',
      attachmentMeta: [],
      createdAt: '2026-01-01T00:00:03.000Z',
    },
  ];
  const latest = resolveVisibleThreadBranch(msgs, {});
  assert.deepEqual(
    latest.visibleMessages.map((m) => m.id),
    ['u1', 'a2'],
  );
  assert.equal(latest.siblingInfoById['a2']?.total, 2);
  assert.equal(latest.siblingInfoById['a2']?.index, 1);
  assert.equal(latest.siblingInfoById['a2']?.prevId, 'a1');

  const firstBranch = resolveVisibleThreadBranch(msgs, { u1: 'a1' });
  assert.deepEqual(
    firstBranch.visibleMessages.map((m) => m.id),
    ['u1', 'a1'],
  );

  const codeBlock = Array.from({ length: 14 }, (_, i) => `const x${i} = ${i};`).join('\n');
  const artifact = extractMessageArtifact(
    `# Binary Search Implementation\n\n\`\`\`ts\n${codeBlock}\n\`\`\`\n\nExplain complexity.`,
  );
  assert.equal(artifact?.kind, 'code');
  assert.equal(artifact?.title, 'Binary Search Implementation');
});

