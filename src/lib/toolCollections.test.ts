import assert from 'node:assert/strict';
import test from 'node:test';
import { useToolsStore } from '@/stores/useToolsStore';
import {
  buildDuplicateCollectionName,
  formatCollectionAsMarkdown,
  getCollectionItemCount,
  makeCollectionId,
  migrateAndLoadToolCollections,
  parseCollectionPayload,
  removeToolCollectionRecord,
  saveToolCollectionRecord,
  TOOL_COLLECTION_META,
} from './toolCollections';

test('migrateAndLoadToolCollections migrates legacy flat useToolsStore payloads without data loss', async () => {
  const wsId = 'ws-test-migration';
  const legacyCards = {
    cards: [
      { id: 'c1', deck: 'Legacy', front: 'Q1', back: 'A1', confidence: 'good' },
      { id: 'c2', deck: 'Legacy', front: 'Q2', back: 'A2', confidence: 'new' },
    ],
  };

  useToolsStore.setState((s) => ({
    payloadsByKey: {
      ...s.payloadsByKey,
      [`${wsId}::flashcards`]: legacyCards,
    },
  }));

  const cols = await migrateAndLoadToolCollections('flashcards', wsId, { cards: [] });
  assert.equal(cols.length, 1);
  assert.equal(cols[0]?.name, 'Default');
  const parsed = parseCollectionPayload(cols[0], { cards: [] as Array<{ id: string }> });
  assert.equal(parsed.cards.length, 2);
  assert.equal(parsed.cards[0]?.id, 'c1');
});

test('migrateAndLoadToolCollections migrates legacy Whiteboard multi-board payloads into collections', async () => {
  const wsId = 'ws-test-wb-migration';
  useToolsStore.setState((s) => ({
    payloadsByKey: {
      ...s.payloadsByKey,
      [`${wsId}::whiteboard`]: {
        activeBoardId: 'b2',
        boards: [
          { id: 'b1', name: 'Main Canvas', universeScope: 'studyvibe', strokes: [], boxes: [{ id: 'x1' }], arrows: [] },
          { id: 'b2', name: 'System Design', universeScope: 'batchify', strokes: [{ id: 's1' }], boxes: [], arrows: [] },
        ],
      },
    },
  }));

  const cols = await migrateAndLoadToolCollections('whiteboard', wsId, {
    strokes: [],
    backgroundImage: null,
    boxes: [],
    arrows: [],
  });
  assert.equal(cols.length, 2);
  assert.equal(cols[0]?.name, 'Main Canvas');
  assert.equal(cols[0]?.universeScope, 'studyvibe');
  assert.equal(cols[1]?.name, 'System Design');
  assert.equal(cols[1]?.universeScope, 'batchify');
});

test('multi-collection CRUD, duplicate naming, item count, and Markdown formatting work across all 8 tools', async () => {
  const names = ['Default', 'Default (Copy)'];
  assert.equal(buildDuplicateCollectionName('Default', names), 'Default (Copy 2)');
  assert.equal(buildDuplicateCollectionName('Default (Copy)', names), 'Default (Copy 2)');

  const wsId = 'ws-crud-test';
  const rec1 = await saveToolCollectionRecord({
    id: makeCollectionId('formulas'),
    toolType: 'formulas',
    workspaceId: wsId,
    name: 'Calculus Finals',
    universeScope: 'studyvibe',
    payloadJson: JSON.stringify({
      formulas: [
        { subject: 'Calculus', title: 'FTC', expression: '∫_a^b f(x)dx = F(b) - F(a)', note: 'Part 2' },
      ],
    }),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });

  const rec2 = await saveToolCollectionRecord({
    id: makeCollectionId('formulas'),
    toolType: 'formulas',
    workspaceId: wsId,
    name: 'Physics Constants',
    universeScope: 'batchify',
    payloadJson: JSON.stringify({ formulas: [] }),
    createdAt: Date.now() + 1,
    updatedAt: Date.now() + 1,
  });

  const loaded = await migrateAndLoadToolCollections('formulas', wsId, { formulas: [] });
  assert.equal(loaded.length, 2);
  assert.equal(getCollectionItemCount('formulas', rec1.payloadJson), 1);

  await removeToolCollectionRecord(rec2.id);
  const afterDelete = await migrateAndLoadToolCollections('formulas', wsId, { formulas: [] });
  assert.equal(afterDelete.length, 1);

  assert.equal(Object.keys(TOOL_COLLECTION_META).length, 8);

  const mdQuiz = formatCollectionAsMarkdown('quizzes', 'OS Sprint', {
    questions: [{ prompt: 'TLB?', options: ['A', 'B', 'C', 'D'], correctIndex: 1 }],
  });
  assert.ok(mdQuiz.includes('# OS Sprint'));
  assert.ok(mdQuiz.includes('*Answer:* **B**'));

  const mdGoals = formatCollectionAsMarkdown('goals', 'Semester Goals', {
    goals: [{ title: 'Finish OS', category: 'Exam', targetLabel: 'Dec 10', progressPct: 100 }],
  });
  assert.ok(mdGoals.includes('- [x] **Finish OS**'));
});
