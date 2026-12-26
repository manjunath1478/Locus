import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAutoFixPrompt,
  buildExportFilename,
  buildSmartImportPrompt,
  extractJsonCandidate,
  layoutMindMapNodes,
  parseSmartImportInput,
  SMART_MODULE_META,
  type SmartImportModuleId,
} from './smartImportParser.ts';

test('SMART_MODULE_META covers the exact 10 scoped modules and excludes Goals & Music', () => {
  const ids = Object.keys(SMART_MODULE_META).sort();
  assert.deepEqual(ids, [
    'batches',
    'flashcards',
    'formulas',
    'mindmaps',
    'notes',
    'planner',
    'quizzes',
    'revision',
    'tasks',
    'whiteboard',
  ]);
  assert.equal('goals' in SMART_MODULE_META, false);
  assert.equal('music' in SMART_MODULE_META, false);
});

test('extractJsonCandidate strips conversational preamble, markdown fences, and trailing commas', () => {
  const messyReply = `Sure! Here are your Linear Algebra flashcards for exam prep:

\`\`\`json
{
  "cards": [
    { "deck": "Linear Algebra", "front": "What is det(I)?", "back": "1", },
  ],
}
\`\`\`

Let me know if you want more!`;

  const extracted = extractJsonCandidate(messyReply);
  assert.equal(extracted.repaired, true);
  assert.ok(extracted.jsonText);
  const parsed = JSON.parse(extracted.jsonText) as { cards: Array<{ front: string }> };
  assert.equal(parsed.cards.length, 1);
  assert.equal(parsed.cards[0]?.front, 'What is det(I)?');
});

test('parseSmartImportInput validates Quiz Builder with markdown fence and trailing comma', () => {
  const raw = `Here is your timed quiz:
\`\`\`json
{
  "title": "OS Paging Sprint",
  "timeLimitSec": 180,
  "questions": [
    {
      "prompt": "What does a TLB cache?",
      "options": ["Disk sectors", "Page table translations", "CPU registers", "Inodes",],
      "correctIndex": 1,
    },
    {
      "prompt": "Which replacement algorithm approximates LRU using a reference bit?",
      "options": ["FIFO", "Clock", "Random", "Belady"],
      "correctAnswer": "B",
    },
  ]
}
\`\`\``;

  const result = parseSmartImportInput('quizzes', raw);
  assert.equal(result.ok, true);
  if (!result.ok || result.data.moduleId !== 'quizzes') return;
  assert.equal(result.repaired, true);
  assert.equal(result.count, 2);
  assert.equal(result.data.quiz.title, 'OS Paging Sprint');
  assert.equal(result.data.quiz.timeLimitSec, 180);
  assert.equal(result.data.items[1]?.correctIndex, 1);
});

test('parseSmartImportInput auto-lays out Mind Map nodes when x/y coordinates are omitted', () => {
  const raw = JSON.stringify({
    nodes: [
      { id: 'root', label: 'Backpropagation', parentId: null },
      { id: 'b1', label: 'Forward Pass', parentId: 'root' },
      { id: 'b2', label: 'Loss Gradient', parentId: 'root' },
      { id: 'b3', label: 'Chain Rule', parentId: 'b2' },
    ],
  });

  const result = parseSmartImportInput('mindmaps', raw);
  assert.equal(result.ok, true);
  if (!result.ok || result.data.moduleId !== 'mindmaps') return;
  assert.equal(result.count, 4);

  const coords = new Set(result.data.items.map((n) => `${n.x}:${n.y}`));
  assert.equal(coords.size, 4, 'All 4 auto-laid-out nodes must have distinct coordinates');
  for (const node of result.data.items) {
    assert.ok(node.x >= 70 && node.x <= 720);
    assert.ok(node.y >= 44 && node.y <= 386);
  }
});

test('layoutMindMapNodes handles invalid parent references safely', () => {
  const nodes = layoutMindMapNodes([
    { id: 'r', label: 'Root', parentId: null },
    { id: 'c1', label: 'Orphan', parentId: 'missing-id' },
  ]);
  assert.equal(nodes[0]?.parentId, null);
  assert.equal(nodes[1]?.parentId, 'r');
});

test('parseSmartImportInput supports Study Planner, Formula Sheets, Tasks, Revision, and Batches JSON', () => {
  const plannerRes = parseSmartImportInput(
    'planner',
    JSON.stringify({
      blocks: [
        { day: 'Monday', startTime: '8:30', endTime: '10:00', subject: 'Algorithms', focusNote: 'DP drills' },
      ],
    }),
  );
  assert.equal(plannerRes.ok, true);
  if (plannerRes.ok && plannerRes.data.moduleId === 'planner') {
    assert.equal(plannerRes.data.items[0]?.day, 'Mon');
    assert.equal(plannerRes.data.items[0]?.startTime, '08:30');
  }

  const formulasRes = parseSmartImportInput(
    'formulas',
    JSON.stringify([
      { subject: 'Calculus', title: "Euler's Identity", expression: 'e^(iπ) + 1 = 0', note: 'Core identity' },
    ]),
  );
  assert.equal(formulasRes.ok, true);
  assert.equal(formulasRes.ok && formulasRes.count, 1);

  const tasksRes = parseSmartImportInput(
    'tasks',
    `Here are your tasks:\n\`\`\`json\n{"tasks":[{"title":"Solve 2025 Past Paper","priority":"urgent","dueDate":"2026-12-02","notes":"Timed 2h"}]}\n\`\`\``,
  );
  assert.equal(tasksRes.ok, true);
  if (tasksRes.ok && tasksRes.data.moduleId === 'tasks') {
    assert.equal(tasksRes.data.items[0]?.priority, 'critical');
    assert.ok(tasksRes.data.items[0]?.dueAt);
  }

  const revRes = parseSmartImportInput(
    'revision',
    JSON.stringify({
      checkpoints: [{ title: 'Spectral Theorem', excerpt: 'Real symmetric => orthonormal basis', priority: 'high' }],
    }),
  );
  assert.equal(revRes.ok, true);

  const batchRes = parseSmartImportInput(
    'batches',
    JSON.stringify({
      batches: [
        {
          title: 'Systems Design Track',
          channelTitle: 'CS Core',
          lectures: [{ title: 'Caching & CDN', durationSec: 1500 }],
        },
      ],
    }),
  );
  assert.equal(batchRes.ok, true);
  if (batchRes.ok && batchRes.data.moduleId === 'batches') {
    assert.equal(batchRes.data.items[0]?.lectures.length, 1);
  }
});

test('parseSmartImportInput supports CSV, Markdown, and Whiteboard PNG data URLs', () => {
  const csvCards = parseSmartImportInput(
    'flashcards',
    'deck,front,back\nMath,Derivative of sin(x),cos(x)\nMath,Integral of 1/x,ln|x| + C',
  );
  assert.equal(csvCards.ok, true);
  assert.equal(csvCards.ok && csvCards.count, 2);

  const mdNotes = parseSmartImportInput(
    'notes',
    '# Graph Algorithms\n\n- BFS finds shortest path in unweighted graphs\n\n# Dynamic Programming\n\n- Optimal substructure',
  );
  assert.equal(mdNotes.ok, true);
  assert.equal(mdNotes.ok && mdNotes.count, 2);

  const mdTasks = parseSmartImportInput(
    'tasks',
    '- [ ] Review eigenvectors\n- [x] Finish Lab 3',
  );
  assert.equal(mdTasks.ok, true);
  if (mdTasks.ok && mdTasks.data.moduleId === 'tasks') {
    assert.equal(mdTasks.data.items.length, 2);
    assert.equal(mdTasks.data.items[1]?.isDone, true);
  }

  const wbImg = parseSmartImportInput('whiteboard', '', {
    fileName: 'tcp-handshake.png',
    imageDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB',
  });
  assert.equal(wbImg.ok, true);
  if (wbImg.ok && wbImg.data.moduleId === 'whiteboard') {
    assert.equal(wbImg.data.diagram.title, 'tcp-handshake');
    assert.ok(wbImg.data.diagram.backgroundImage?.startsWith('data:image/png'));
  }

  const wbBoxes = parseSmartImportInput(
    'whiteboard',
    JSON.stringify({
      title: 'CPU Pipeline',
      boxes: [
        { id: 'f', label: 'Fetch', x: 0.1, y: 0.4, width: 0.2, height: 0.15, color: '#8B5CF6' },
        { id: 'd', label: 'Decode', x: 0.4, y: 0.4, width: 0.2, height: 0.15, color: '#06B6D4' },
      ],
      arrows: [{ from: 'f', to: 'd', label: 'IR' }],
    }),
  );
  assert.equal(wbBoxes.ok, true);
  if (wbBoxes.ok && wbBoxes.data.moduleId === 'whiteboard') {
    assert.equal(wbBoxes.data.diagram.boxes.length, 2);
    assert.equal(wbBoxes.data.diagram.arrows.length, 1);
  }
});

test('malformed input returns actionable error and buildAutoFixPrompt builds targeted repair prompt', () => {
  const bad = parseSmartImportInput('quizzes', '{"broken": [1, 2');
  assert.equal(bad.ok, false);
  if (bad.ok) return;
  const repairPrompt = buildAutoFixPrompt('quizzes', bad.error, '{"broken": [1, 2');
  assert.match(repairPrompt, /Quiz Builder/);
  assert.match(repairPrompt, /"questions"/);
  assert.match(repairPrompt, /no trailing commas/i);
});

test('buildSmartImportPrompt & buildExportFilename work cleanly for all 10 modules', () => {
  const fixedDate = new Date('2026-11-26T12:00:00Z');
  for (const moduleId of Object.keys(SMART_MODULE_META) as SmartImportModuleId[]) {
    const prompt = buildSmartImportPrompt({
      moduleId,
      topic: 'Linear Algebra',
      count: 10,
      excerpt: 'Focus on eigenvalues',
      workspaceName: 'CIE Unit 3',
    });
    assert.ok(prompt.includes('Linear Algebra'));
    assert.ok(prompt.includes('Focus on eigenvalues'));
    assert.ok(prompt.includes('```json'));

    const filename = buildExportFilename(moduleId, 'CIE Unit 3', undefined, fixedDate);
    assert.match(filename, new RegExp(`^locus-${moduleId}-cie-unit-3-2026-11-26\\.(json|md|png)$`));
  }
});

test('batches prompt & parser retain all videos without 5-video truncation (JSON and plain-text playlists)', () => {
  assert.equal(SMART_MODULE_META.batches.defaultCount, 0);
  const fullPrompt = buildSmartImportPrompt({
    moduleId: 'batches',
    topic: 'MIT 6.006 Algorithms',
    count: 0,
  });
  assert.ok(fullPrompt.includes('EVERY single video/lecture'));
  assert.equal(fullPrompt.includes('3–6'), false);

  // 25 lectures in JSON should ALL be imported
  const lecturesJson = Array.from({ length: 25 }, (_, i) => ({
    title: `Lecture ${i + 1}: Graph Theory Topic ${i + 1}`,
    youtubeId: `vid_${String(i + 1).padStart(7, '0')}`,
    durationSec: 1200 + i * 30,
  }));
  const jsonRes = parseSmartImportInput(
    'batches',
    JSON.stringify({
      batches: [{ title: 'Complete 25-Lecture Course', channelTitle: 'MIT OCW', lectures: lecturesJson }],
    }),
  );
  assert.equal(jsonRes.ok, true);
  if (jsonRes.ok && jsonRes.data.moduleId === 'batches') {
    assert.equal(jsonRes.data.items.length, 1);
    assert.equal(jsonRes.data.items[0]?.lectures.length, 25);
  }

  // 25 numbered YouTube URLs / titles pasted as plain text should ALL be parsed
  const numberedPlaylist = Array.from(
    { length: 25 },
    (_, i) =>
      `${i + 1}. Lecture ${i + 1} — Dynamic Programming (${10 + i}:15) https://www.youtube.com/watch?v=abcDEF123${String(i).padStart(2, '0')}`,
  ).join('\n');
  const textRes = parseSmartImportInput('batches', numberedPlaylist);
  assert.equal(textRes.ok, true);
  if (textRes.ok && textRes.data.moduleId === 'batches') {
    assert.equal(textRes.data.items[0]?.lectures.length, 25);
    assert.equal(textRes.data.items[0]?.lectures[24]?.youtubeId, 'abcDEF12324');
  }
});

test('forgiving JSON repair handles single quotes, unquoted keys, and unescaped newlines inside strings', () => {
  const messy = `Here is the response:
  \`\`\`
  {
    cards: [
      {
        deck: 'OS Kernel',
        front: 'Explain
virtual memory',
        back: 'Maps virtual addresses to physical frames'
      },
    ]
  }
  \`\`\`
  Hope this helps!`;

  const res = parseSmartImportInput('flashcards', messy);
  assert.equal(res.ok, true);
  if (!res.ok || res.data.moduleId !== 'flashcards') return;
  assert.equal(res.count, 1);
  assert.equal(res.data.items[0]?.deck, 'OS Kernel');
  assert.ok(res.data.items[0]?.front.includes('virtual memory'));
});

test('plain-text and markdown fallbacks succeed for quizzes, flashcards, formulas, and planner', () => {
  const quizText = `1. What is the time complexity of binary search?
A) O(n)
B) O(log n)
C) O(n log n)
D) O(1)
Answer: B

2. Which data structure uses LIFO order?
A) Queue
B) Heap
C) Stack
D) Graph
Answer: C`;

  const quizRes = parseSmartImportInput('quizzes', quizText);
  assert.equal(quizRes.ok, true);
  if (quizRes.ok && quizRes.data.moduleId === 'quizzes') {
    assert.equal(quizRes.count, 2);
    assert.equal(quizRes.data.items[0]?.correctIndex, 1);
    assert.equal(quizRes.data.items[1]?.correctIndex, 2);
  }

  const qaCards = parseSmartImportInput(
    'flashcards',
    `Q: What is a mutex?\nA: Mutual exclusion lock for critical sections.\n\nQ: What is deadlock?\nA: Circular wait preventing thread progress.`,
  );
  assert.equal(qaCards.ok, true);
  assert.equal(qaCards.ok && qaCards.count, 2);

  const formulaText = `Physics — Newton's Second Law: F = m * a (Net force equals mass times acceleration)\nCalculus — Chain Rule: d/dx[f(g(x))] = f'(g(x)) * g'(x)`;
  const formulaRes = parseSmartImportInput('formulas', formulaText);
  assert.equal(formulaRes.ok, true);
  assert.equal(formulaRes.ok && formulaRes.count, 2);

  const plannerText = `- Mon 09:00-10:30: Linear Algebra — Eigenvalue proofs\n- Tue 14:00-15:30: Operating Systems — Page replacement`;
  const plannerRes = parseSmartImportInput('planner', plannerText);
  assert.equal(plannerRes.ok, true);
  if (plannerRes.ok && plannerRes.data.moduleId === 'planner') {
    assert.equal(plannerRes.count, 2);
    assert.equal(plannerRes.data.items[0]?.day, 'Mon');
    assert.equal(plannerRes.data.items[1]?.day, 'Tue');
  }
});

