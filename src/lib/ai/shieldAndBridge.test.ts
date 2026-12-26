import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySlidingWindowBudget,
  estimateAiTokens,
  resolveAiTierAndMode,
  type AiMessage,
} from './client';
import {
  buildSourceBacklinkUrl,
  formatSourceBacklinkLabel,
} from '../ecosystem/bridge';

test('resolveAiTierAndMode maps tiers cleanly to gateway lanes', () => {
  assert.deepEqual(resolveAiTierAndMode('fast'), { tier: 'fast', mode: 'fast' });
  assert.deepEqual(resolveAiTierAndMode('balanced'), {
    tier: 'balanced',
    mode: 'standard',
  });
  assert.deepEqual(resolveAiTierAndMode('deep'), { tier: 'deep', mode: 'deep' });
  assert.deepEqual(resolveAiTierAndMode(undefined, 'gemma'), {
    tier: 'fast',
    mode: 'gemma',
  });
});

test('applySlidingWindowBudget retains system prompt, rolling summary <= 180 tokens, and last 6 turns', () => {
  const messages: AiMessage[] = [
    { role: 'system', content: 'You are LOCUS tutor.' },
    ...Array.from({ length: 10 }, (_, idx) => ({
      role: (idx % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
      content: `Turn ${idx + 1} explanation about eigenvalues and orthogonal projections `.repeat(3),
    })),
  ];

  const budgeted = applySlidingWindowBudget(messages, 6);
  // 1 original system + 1 rolling summary system + 6 recent turns = 8 messages
  assert.equal(budgeted.length, 8);
  assert.equal(budgeted[0]?.role, 'system');
  assert.equal(budgeted[1]?.role, 'system');
  assert.ok(String(budgeted[1]?.content).startsWith('Rolling context summary (4 earlier turns):'));
  const summaryBody = String(budgeted[1]?.content).replace(
    /^Rolling context summary \(\d+ earlier turns\): /,
    '',
  );
  assert.ok(estimateAiTokens([], summaryBody) <= 180);
  assert.ok(String(budgeted[2]?.content).startsWith('Turn 5'));
  assert.ok(String(budgeted[7]?.content).startsWith('Turn 10'));
});

test('ecosystem bridge formats and builds lecture and PDF backlinks accurately', () => {
  assert.equal(
    buildSourceBacklinkUrl({
      sourceType: 'lecture',
      batchId: 'batch-la',
      lectureId: 'lec-1',
      timestampSec: 125.8,
    }),
    '/batches/batch-la?v=lec-1&t=125',
  );
  assert.equal(
    buildSourceBacklinkUrl({
      sourceType: 'pdf',
      docId: 'doc-9',
      pageNum: 14,
    }),
    '/library?materialId=doc-9&page=14',
  );
  assert.equal(
    formatSourceBacklinkLabel({
      sourceType: 'pdf',
      docId: 'doc-9',
      pageNum: 14,
      title: 'Linear Algebra Notes',
    }),
    'Linear Algebra Notes · p.14',
  );
});
