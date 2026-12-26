import type { PriorityLevel, RevisionSourceType } from '@/types/database';

export type SmartImportModuleId =
  | 'flashcards'
  | 'quizzes'
  | 'mindmaps'
  | 'planner'
  | 'formulas'
  | 'whiteboard'
  | 'tasks'
  | 'notes'
  | 'revision'
  | 'batches';

export type WeekDay = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export interface ImportedFlashcard {
  id: string;
  deck: string;
  front: string;
  back: string;
  confidence: 'new' | 'hard' | 'good' | 'easy';
}

export interface ImportedQuizQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
}

export interface ImportedQuizPayload {
  title: string;
  timeLimitSec: number;
  questions: ImportedQuizQuestion[];
}

export interface ImportedMindNode {
  id: string;
  label: string;
  parentId: string | null;
  x: number;
  y: number;
}

export interface ImportedStudyBlock {
  id: string;
  day: WeekDay;
  startTime: string;
  endTime: string;
  subject: string;
  focusNote: string;
  color: string;
}

export interface ImportedFormula {
  id: string;
  subject: string;
  title: string;
  expression: string;
  note: string;
}

export interface WhiteboardBox {
  id: string;
  label: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  width: number; // normalized 0..1
  height: number; // normalized 0..1
  color: string;
}

export interface WhiteboardArrow {
  from: string;
  to: string;
  label?: string;
}

export interface WhiteboardStrokeImport {
  id: string;
  color: string;
  width: number;
  mode: 'pen' | 'eraser';
  points: Array<{ x: number; y: number }>;
}

export interface ImportedWhiteboardPayload {
  title: string;
  backgroundImage?: string | null;
  boxes: WhiteboardBox[];
  arrows: WhiteboardArrow[];
  strokes: WhiteboardStrokeImport[];
}

export interface ImportedTask {
  id: string;
  title: string;
  notes: string | null;
  priority: PriorityLevel;
  dueAt: string | null;
  isDone: boolean;
}

export interface ImportedNote {
  id: string;
  title: string;
  contentMd: string;
}

export interface ImportedRevisionItem {
  id: string;
  title: string;
  excerpt: string;
  priority: PriorityLevel;
  sourceType: RevisionSourceType;
  deepLink: string;
}

export interface ImportedBatchLecture {
  title: string;
  youtubeId?: string | null;
  durationSec: number;
}

export interface ImportedBatch {
  id: string;
  title: string;
  channelTitle: string;
  playlistId?: string | null;
  lectures: ImportedBatchLecture[];
}

export type ParsedModuleData =
  | { moduleId: 'flashcards'; items: ImportedFlashcard[]; summaryLabel: string }
  | { moduleId: 'quizzes'; quiz: ImportedQuizPayload; items: ImportedQuizQuestion[]; summaryLabel: string }
  | { moduleId: 'mindmaps'; items: ImportedMindNode[]; summaryLabel: string }
  | { moduleId: 'planner'; items: ImportedStudyBlock[]; summaryLabel: string }
  | { moduleId: 'formulas'; items: ImportedFormula[]; summaryLabel: string }
  | { moduleId: 'whiteboard'; diagram: ImportedWhiteboardPayload; itemCount: number; summaryLabel: string }
  | { moduleId: 'tasks'; items: ImportedTask[]; summaryLabel: string }
  | { moduleId: 'notes'; items: ImportedNote[]; summaryLabel: string }
  | { moduleId: 'revision'; items: ImportedRevisionItem[]; summaryLabel: string }
  | { moduleId: 'batches'; items: ImportedBatch[]; summaryLabel: string };

export type ParseImportResult =
  | { ok: true; data: ParsedModuleData; count: number; repaired: boolean }
  | { ok: false; error: string; missingHint: string };

export interface SmartModuleMeta {
  id: SmartImportModuleId;
  name: string;
  singular: string;
  plural: string;
  countLabel: string | null;
  countOptions: readonly number[] | null;
  defaultCount: number;
  topicLabel: string;
  topicPlaceholder: string;
  excerptPlaceholder: string;
  acceptedExtensions: string;
  acceptedLabel: string;
  exportExt: 'json' | 'md' | 'png';
  exportTooltip: string;
}

export const SMART_MODULE_META: Record<SmartImportModuleId, SmartModuleMeta> = {
  flashcards: {
    id: 'flashcards',
    name: 'Flashcards',
    singular: 'Flashcard',
    plural: 'Flashcards',
    countLabel: 'Number of Cards',
    countOptions: [10, 20, 30],
    defaultCount: 10,
    topicLabel: 'Subject / Deck Topic',
    topicPlaceholder: 'e.g., Linear Algebra Eigenvalues & Diagonalization',
    excerptPlaceholder: 'Optional: paste syllabus bullets, lecture notes, or key definitions...',
    acceptedExtensions: '.json,.csv,.md,.txt',
    acceptedLabel: '.json / .csv / .md',
    exportExt: 'json',
    exportTooltip: 'Export Backup (.json)',
  },
  quizzes: {
    id: 'quizzes',
    name: 'Quiz Builder',
    singular: 'MCQ Question',
    plural: 'MCQ Questions',
    countLabel: 'Number of Questions',
    countOptions: [10, 20, 30],
    defaultCount: 10,
    topicLabel: 'Exam Topic / Chapter',
    topicPlaceholder: 'e.g., Operating Systems Virtual Memory & Paging',
    excerptPlaceholder: 'Optional: paste past paper questions or syllabus outcomes...',
    acceptedExtensions: '.json,.txt',
    acceptedLabel: '.json',
    exportExt: 'json',
    exportTooltip: 'Export Backup (.json)',
  },
  mindmaps: {
    id: 'mindmaps',
    name: 'Mind Maps',
    singular: 'Concept Node',
    plural: 'Concept Nodes',
    countLabel: 'Branch Depth / Nodes',
    countOptions: [8, 12, 18],
    defaultCount: 12,
    topicLabel: 'Central Concept / Chapter',
    topicPlaceholder: 'e.g., Neural Networks & Backpropagation Architecture',
    excerptPlaceholder: 'Optional: paste chapter headings or subtopics to connect...',
    acceptedExtensions: '.json,.md,.txt',
    acceptedLabel: '.json / .md',
    exportExt: 'json',
    exportTooltip: 'Export Backup (.json)',
  },
  planner: {
    id: 'planner',
    name: 'Study Planner',
    singular: 'Study Block',
    plural: 'Study Blocks',
    countLabel: 'Weekly Blocks',
    countOptions: [6, 10, 14],
    defaultCount: 10,
    topicLabel: 'Exam / Weekly Focus',
    topicPlaceholder: 'e.g., End-Sem Finals Sprint (Math, OS, Algorithms)',
    excerptPlaceholder: 'Optional: paste available hours, weak topics, or exam dates...',
    acceptedExtensions: '.json,.csv,.txt',
    acceptedLabel: '.json / .csv',
    exportExt: 'json',
    exportTooltip: 'Export Backup (.json)',
  },
  formulas: {
    id: 'formulas',
    name: 'Formula Sheets',
    singular: 'Formula',
    plural: 'Formulas',
    countLabel: 'Number of Formulas',
    countOptions: [10, 20, 30],
    defaultCount: 10,
    topicLabel: 'Course / Unit',
    topicPlaceholder: 'e.g., Probability Distributions & Bayes Theorem',
    excerptPlaceholder: 'Optional: paste equation names or theorem list...',
    acceptedExtensions: '.json,.csv,.txt',
    acceptedLabel: '.json / .csv',
    exportExt: 'json',
    exportTooltip: 'Export Backup (.json)',
  },
  whiteboard: {
    id: 'whiteboard',
    name: 'Whiteboard',
    singular: 'Diagram Element',
    plural: 'Diagram Elements',
    countLabel: 'Diagram Nodes',
    countOptions: [5, 8, 12],
    defaultCount: 8,
    topicLabel: 'Diagram / Flowchart Topic',
    topicPlaceholder: 'e.g., TCP 3-Way Handshake or CPU Pipeline Stages',
    excerptPlaceholder: 'Optional: describe steps, architecture blocks, or upload a .png diagram directly in Step 2...',
    acceptedExtensions: '.json,.png,.jpg,.jpeg,.webp',
    acceptedLabel: '.json / .png / .jpg',
    exportExt: 'png',
    exportTooltip: 'Export Diagram (.png)',
  },
  tasks: {
    id: 'tasks',
    name: 'Tasks & Deadlines',
    singular: 'Task',
    plural: 'Tasks',
    countLabel: 'Number of Tasks',
    countOptions: [10, 20, 30],
    defaultCount: 10,
    topicLabel: 'Goal / Exam Sprint',
    topicPlaceholder: 'e.g., Complete CIE Unit 3 & Lab Submissions This Week',
    excerptPlaceholder: 'Optional: paste assignment deadlines or syllabus checklist...',
    acceptedExtensions: '.json,.csv,.md,.txt',
    acceptedLabel: '.json / .csv / .md',
    exportExt: 'json',
    exportTooltip: 'Export Backup (.json)',
  },
  notes: {
    id: 'notes',
    name: 'PDF & Notes Studio',
    singular: 'Study Note',
    plural: 'Study Notes',
    countLabel: 'Number of Notes',
    countOptions: [1, 3, 5],
    defaultCount: 3,
    topicLabel: 'Subject / Lecture Notes Topic',
    topicPlaceholder: 'e.g., Dynamic Programming Patterns & Recurrences',
    excerptPlaceholder: 'Optional: paste rough lecture transcript or bullet outline...',
    acceptedExtensions: '.md,.json,.txt',
    acceptedLabel: '.md / .json',
    exportExt: 'md',
    exportTooltip: 'Export Notes (.md)',
  },
  revision: {
    id: 'revision',
    name: 'Exam Revision Queue',
    singular: 'Checkpoint',
    plural: 'Checkpoints',
    countLabel: 'Number of Checkpoints',
    countOptions: [10, 20, 30],
    defaultCount: 10,
    topicLabel: 'Exam / High-Yield Topics',
    topicPlaceholder: 'e.g., High-Yield Proofs & Edge Cases for Midterm',
    excerptPlaceholder: 'Optional: paste mistakes from mock tests or tricky concepts...',
    acceptedExtensions: '.json,.csv,.txt',
    acceptedLabel: '.json / .csv',
    exportExt: 'json',
    exportTooltip: 'Export Backup (.json)',
  },
  batches: {
    id: 'batches',
    name: 'Batchify Courses Hub',
    singular: 'Course Cohort',
    plural: 'Course Cohorts',
    countLabel: 'Videos / Playlist Scope',
    countOptions: [0, 10, 25, 50],
    defaultCount: 0,
    topicLabel: 'Course / Curriculum Track',
    topicPlaceholder: 'e.g., Full-Stack Systems & DSA Lecture Track',
    excerptPlaceholder: 'Optional: paste YouTube video URLs/IDs or full lecture playlist...',
    acceptedExtensions: '.json,.txt,.md',
    acceptedLabel: '.json / .txt / .md',
    exportExt: 'json',
    exportTooltip: 'Export Backup (.json)',
  },
};

export interface PromptBuildInput {
  moduleId: SmartImportModuleId;
  topic: string;
  count: number;
  excerpt?: string;
  workspaceName?: string;
}

const VALID_DAYS: readonly WeekDay[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const BLOCK_PALETTE = ['#8B5CF6', '#06B6D4', '#F59E0B', '#10B981', '#F43F5E'];

function makeId(prefix: string, idx: number): string {
  return `${prefix}-${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
}

function getSchemaExample(moduleId: SmartImportModuleId): string {
  switch (moduleId) {
    case 'flashcards':
      return `{
  "cards": [
    {
      "deck": "Topic Name",
      "front": "Clear active-recall question or prompt",
      "back": "Concise, accurate answer with key intuition"
    }
  ]
}`;
    case 'quizzes':
      return `{
  "title": "Topic Practice Quiz",
  "timeLimitSec": 300,
  "questions": [
    {
      "prompt": "Clear exam-style multiple-choice question?",
      "options": ["Choice A", "Choice B", "Choice C", "Choice D"],
      "correctIndex": 1
    }
  ]
}`;
    case 'mindmaps':
      return `{
  "nodes": [
    { "id": "root", "label": "Central Topic", "parentId": null },
    { "id": "b1", "label": "Core Branch 1", "parentId": "root" },
    { "id": "b1-1", "label": "Key Sub-concept", "parentId": "b1" }
  ]
}`;
    case 'planner':
      return `{
  "blocks": [
    {
      "day": "Mon",
      "startTime": "09:00",
      "endTime": "10:30",
      "subject": "Linear Algebra",
      "focusNote": "Eigenvalues & worked proofs",
      "color": "#8B5CF6"
    }
  ]
}`;
    case 'formulas':
      return `{
  "formulas": [
    {
      "subject": "Linear Algebra",
      "title": "Eigenvalue Equation",
      "expression": "A · v = λ · v  ⟺  det(A − λI) = 0",
      "note": "Roots of the characteristic polynomial give eigenvalues λ."
    }
  ]
}`;
    case 'whiteboard':
      return `{
  "title": "Architecture / Process Diagram",
  "boxes": [
    { "id": "n1", "label": "Input Layer", "x": 0.12, "y": 0.38, "width": 0.22, "height": 0.16, "color": "#8B5CF6" },
    { "id": "n2", "label": "Processing Core", "x": 0.42, "y": 0.38, "width": 0.24, "height": 0.16, "color": "#06B6D4" }
  ],
  "arrows": [
    { "from": "n1", "to": "n2", "label": "data flow" }
  ]
}`;
    case 'tasks':
      return `{
  "tasks": [
    {
      "title": "Derive Spectral Theorem proof from past paper",
      "notes": "Focus on symmetric matrices and orthogonal eigenvectors.",
      "priority": "high",
      "dueDate": "2026-12-01"
    }
  ]
}`;
    case 'notes':
      return `{
  "notes": [
    {
      "title": "Dynamic Programming Patterns",
      "contentMd": "# Dynamic Programming\\n\\n- Define state clearly\\n- Write recurrence relation: $dp[i] = \\\\max(dp[i-1], dp[i-2] + a_i)$\\n\\n- [ ] Check base cases\\n- [ ] Verify time & space complexity\\n\\n> Exam Tip: Trace small inputs by hand first."
    }
  ]
}`;
    case 'revision':
      return `{
  "checkpoints": [
    {
      "title": "Rank-Nullity Theorem Edge Cases",
      "excerpt": "rank(A) + nullity(A) = n columns; verify det(A) != 0 before inverting.",
      "priority": "critical"
    }
  ]
}`;
    case 'batches':
      return `{
  "batches": [
    {
      "title": "Algorithms & Graphs — Complete Track",
      "channelTitle": "Study Curriculum",
      "lectures": [
        { "title": "Lecture 1: BFS, DFS & Topological Sort", "youtubeId": "8hly31xKli0", "durationSec": 1800 },
        { "title": "Lecture 2: Dijkstra Shortest Paths", "youtubeId": "RBSGKlAvoiM", "durationSec": 2100 }
      ]
    }
  ]
}`;
  }
}

export function buildSmartImportPrompt(input: PromptBuildInput): string {
  const meta = SMART_MODULE_META[input.moduleId];
  const cleanTopic = input.topic.trim() || meta.topicPlaceholder.replace(/^e\.g\.,\s*/i, '');
  const cleanExcerpt = input.excerpt?.trim();
  const countLine =
    input.moduleId === 'mindmaps'
      ? `Generate approximately ${input.count} interconnected nodes (1 root with parentId: null, plus clear branches and sub-concepts).`
      : input.moduleId === 'whiteboard'
        ? `Generate a clean flowchart/diagram with approximately ${input.count} non-overlapping boxes (normalized x, y, width, height between 0.05 and 0.92) and arrows connecting them.`
        : input.moduleId === 'batches'
          ? input.count > 0
            ? `Include EVERY single video/lecture from the playlist or syllabus in complete order—do NOT truncate, summarize, or limit to 5 videos (include at least ${input.count} lectures if generating a curriculum from a topic; include real 11-character youtubeId if known, otherwise omit youtubeId).`
            : `Include EVERY single video/lecture from the playlist or syllabus in complete order—do NOT truncate, summarize, or limit to 5 videos (include real 11-character youtubeId if known, otherwise omit youtubeId).`
          : `Generate exactly ${input.count} high-yield ${meta.plural.toLowerCase()}.`;

  const workspaceHint = input.workspaceName
    ? `Target study workspace: "${input.workspaceName}".`
    : '';

  const extraRules: Record<SmartImportModuleId, string> = {
    flashcards: 'Keep each front prompt crisp and each back answer concise and exam-accurate.',
    quizzes: 'Every question MUST have exactly 4 options and a valid 0-based correctIndex (0, 1, 2, or 3).',
    mindmaps: 'Every non-root node MUST reference an existing parentId from the list. Keep labels concise (2–5 words).',
    planner: 'Use exact 3-letter days ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun") and 24-hour HH:MM times where endTime > startTime.',
    formulas: 'Use clean Unicode math symbols (λ, ∑, ∫, √, ×, ≠, ≤, ≥, α, β, θ, π) in expression.',
    whiteboard: 'Keep box coordinates well-spaced so boxes do not overlap. Valid hex colors: #8B5CF6, #06B6D4, #F59E0B, #10B981, #F43F5E.',
    tasks: 'Valid priority values: "low", "medium", "high", "critical". Use YYYY-MM-DD for dueDate.',
    notes: 'Write rich, scannable Markdown with headings (# / ##), bullet points, interactive checklists (- [ ] task), callout blockquotes (> Exam Tip: ...), and LaTeX math ($...$ or $$...$$) in contentMd.',
    revision: 'Valid priority values: "low", "medium", "high", "critical". Focus on exam traps and active-recall cues.',
    batches: 'Each batch must have a title, channelTitle, and a lectures array with title and durationSec (in seconds).',
  };

  return [
    `You are generating structured study material for LOCUS (${meta.name}).`,
    workspaceHint,
    `Topic: ${cleanTopic}`,
    countLine,
    extraRules[input.moduleId],
    cleanExcerpt ? `\nReference syllabus / notes excerpt:\n"""\n${cleanExcerpt}\n"""` : '',
    `\nIMPORTANT: Return ONLY valid JSON matching this exact schema (no extra prose outside the JSON block):\n\`\`\`json\n${getSchemaExample(input.moduleId)}\n\`\`\``,
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildAutoFixPrompt(
  moduleId: SmartImportModuleId,
  errorReason: string,
  rawSnippet: string,
): string {
  const meta = SMART_MODULE_META[moduleId];
  const trimmed = rawSnippet.trim().slice(0, 1200);
  return [
    `The previous output for LOCUS (${meta.name}) could not be imported.`,
    `Issue detected: ${errorReason}`,
    `Please repair and return ONLY valid JSON matching this exact schema (no trailing commas, no commentary):`,
    '```json',
    getSchemaExample(moduleId),
    '```',
    trimmed ? `\nBroken input to repair:\n"""\n${trimmed}\n"""` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function escapeControlCharsInDoubleStrings(input: string): string {
  let out = '';
  let inString = false;
  let escaped = false;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i]!;
    if (inString) {
      if (escaped) {
        out += ch;
        escaped = false;
      } else if (ch === '\\') {
        out += ch;
        escaped = true;
      } else if (ch === '"') {
        out += ch;
        inString = false;
      } else if (ch === '\n') {
        out += '\\n';
      } else if (ch === '\r') {
        out += '\\r';
      } else if (ch === '\t') {
        out += '\\t';
      } else {
        out += ch;
      }
    } else {
      if (ch === '"') inString = true;
      out += ch;
    }
  }
  return out;
}

/**
 * Converts single-quoted JSON strings (`'key': 'val'`) and unquoted JS keys (`key:`)
 * into strict JSON while preserving apostrophes inside `"..."` strings.
 */
function repairSingleQuotedAndUnquotedJson(input: string): string {
  let out = '';
  let i = 0;
  let quoteMode: '"' | "'" | null = null;
  let escaped = false;

  while (i < input.length) {
    const ch = input[i]!;
    if (quoteMode === '"') {
      if (escaped) {
        out += ch;
        escaped = false;
      } else if (ch === '\\') {
        out += ch;
        escaped = true;
      } else if (ch === '"') {
        out += ch;
        quoteMode = null;
      } else if (ch === '\n') {
        out += '\\n';
      } else if (ch === '\r') {
        out += '\\r';
      } else if (ch === '\t') {
        out += '\\t';
      } else {
        out += ch;
      }
      i += 1;
      continue;
    }

    if (quoteMode === "'") {
      if (escaped) {
        if (ch === "'") {
          out += "'";
        } else if (ch === '"') {
          out += '\\"';
        } else {
          out += `\\${ch}`;
        }
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === "'") {
        out += '"';
        quoteMode = null;
      } else if (ch === '"') {
        out += '\\"';
      } else if (ch === '\n') {
        out += '\\n';
      } else if (ch === '\r') {
        out += '\\r';
      } else if (ch === '\t') {
        out += '\\t';
      } else {
        out += ch;
      }
      i += 1;
      continue;
    }

    if (ch === '"') {
      quoteMode = '"';
      out += '"';
      i += 1;
      continue;
    }

    if (ch === "'") {
      quoteMode = "'";
      out += '"';
      i += 1;
      continue;
    }

    // Quote unquoted object keys after { or , (e.g., { title: "X" })
    if (/[a-zA-Z_$]/.test(ch)) {
      const prevNonSpace = out.replace(/\s+$/, '').slice(-1);
      if (prevNonSpace === '{' || prevNonSpace === ',') {
        const keyMatch = input.slice(i).match(/^([a-zA-Z_$][a-zA-Z0-9_$]*)(\s*):/);
        if (keyMatch) {
          out += `"${keyMatch[1]}"${keyMatch[2]}:`;
          i += keyMatch[0].length;
          continue;
        }
      }
    }

    out += ch;
    i += 1;
  }

  return out.replace(/,(\s*[}\]])/g, '$1');
}

function tryParseWithRepairs(candidate: string): { jsonText: string; repaired: boolean } | null {
  try {
    JSON.parse(candidate);
    return { jsonText: candidate, repaired: false };
  } catch {
    // Continue to repair passes
  }

  const normalizedQuotes = candidate
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'");
  const escapedCtrl = escapeControlCharsInDoubleStrings(normalizedQuotes).replace(
    /,(\s*[}\]])/g,
    '$1',
  );
  try {
    JSON.parse(escapedCtrl);
    return { jsonText: escapedCtrl, repaired: true };
  } catch {
    // Continue to single-quote / unquoted-key repair
  }

  const singleQuoteFixed = repairSingleQuotedAndUnquotedJson(normalizedQuotes);
  try {
    JSON.parse(singleQuoteFixed);
    return { jsonText: singleQuoteFixed, repaired: true };
  } catch {
    return null;
  }
}

function extractBalancedSlice(text: string, start: number): { candidate: string; end: number } {
  const openChar = text[start];
  const closeChar = openChar === '{' ? '}' : ']';

  let depth = 0;
  let quoteChar: '"' | "'" | null = null;
  let escaped = false;
  let end = -1;

  for (let i = start; i < text.length; i += 1) {
    const ch = text[i]!;
    if (quoteChar) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === quoteChar) {
        quoteChar = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quoteChar = ch;
    } else if (ch === openChar) {
      depth += 1;
    } else if (ch === closeChar) {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }

  return {
    candidate: end !== -1 ? text.slice(start, end + 1) : text.slice(start),
    end,
  };
}

/**
 * Strips markdown fences, conversational preambles/postambles, smart quotes,
 * trailing commas, unescaped string newlines, and single-quoted JSON so messy
 * LLM replies parse reliably.
 */
export function extractJsonCandidate(raw: string): {
  jsonText: string | null;
  repaired: boolean;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { jsonText: null, repaired: false };

  const candidates: Array<{ text: string; fencedOrPrefixed: boolean }> = [];

  // 1. Collect all fenced ```json ... ``` or ``` ... ``` blocks if present
  const fenceMatches = Array.from(
    trimmed.matchAll(/```(?:json|JSON|javascript|js)?\s*\n?([\s\S]*?)```/g),
  );
  for (const m of fenceMatches) {
    if (m[1]?.trim()) {
      candidates.push({ text: m[1].trim(), fencedOrPrefixed: true });
    }
  }
  candidates.push({ text: trimmed, fencedOrPrefixed: false });

  for (const source of candidates) {
    const text = source.text;
    const firstObj = text.indexOf('{');
    const firstArr = text.indexOf('[');
    const start =
      firstObj !== -1 && firstArr !== -1
        ? Math.min(firstObj, firstArr)
        : Math.max(firstObj, firstArr);

    if (start === -1) continue;

    const { candidate, end } = extractBalancedSlice(text, start);
    const trimmedAround = source.fencedOrPrefixed || start > 0 || (end !== -1 && end < text.length - 1);
    const withoutTrailing = candidate.replace(/,(\s*[}\]])/g, '$1');
    const repairedTrailing = withoutTrailing !== candidate;

    const parsed = tryParseWithRepairs(withoutTrailing);
    if (parsed) {
      return {
        jsonText: parsed.jsonText,
        repaired: trimmedAround || repairedTrailing || parsed.repaired,
      };
    }
  }

  const hasBraces = trimmed.includes('{') || trimmed.includes('[');
  return { jsonText: null, repaired: hasBraces && fenceMatches.length > 0 };
}

function parseCsvRows(raw: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  const input = raw.trim();

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    const next = input[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else if (ch !== '\r') {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((v) => v.length > 0)) rows.push(row);
  return rows;
}

function normalizePriority(val: unknown): PriorityLevel {
  const s = String(val ?? '').toLowerCase().trim();
  if (s === 'critical' || s === 'urgent' || s === 'p0') return 'critical';
  if (s === 'high' || s === 'p1') return 'high';
  if (s === 'low' || s === 'p3') return 'low';
  return 'medium';
}

function normalizeWeekDay(val: unknown): WeekDay | null {
  const s = String(val ?? '').trim().toLowerCase();
  if (!s) return null;
  if (s.startsWith('mon')) return 'Mon';
  if (s.startsWith('tue')) return 'Tue';
  if (s.startsWith('wed')) return 'Wed';
  if (s.startsWith('thu')) return 'Thu';
  if (s.startsWith('fri')) return 'Fri';
  if (s.startsWith('sat')) return 'Sat';
  if (s.startsWith('sun')) return 'Sun';
  return null;
}

function normalizeTimeHHMM(val: unknown, fallback: string): string {
  const s = String(val ?? '').trim();
  const match = s.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return fallback;
  const h = Math.max(0, Math.min(23, Number(match[1])));
  const m = Math.max(0, Math.min(59, Number(match[2])));
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function normalizeDueDateIso(val: unknown): string | null {
  if (!val) return null;
  const s = String(val).trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return new Date(`${s}T20:00:00`).toISOString();
  }
  const dt = new Date(s);
  return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
}

/**
 * Computes clean non-overlapping radial/hierarchical coordinates inside 780x430
 * whenever an AI omits x/y coordinates or collapses them.
 */
export function layoutMindMapNodes(
  rawNodes: Array<{
    id: string;
    label: string;
    parentId: string | null;
    x?: number;
    y?: number;
  }>,
): ImportedMindNode[] {
  if (rawNodes.length === 0) return [];

  const hasValidCoords = rawNodes.every(
    (n) =>
      typeof n.x === 'number' &&
      typeof n.y === 'number' &&
      Number.isFinite(n.x) &&
      Number.isFinite(n.y) &&
      n.x >= 30 &&
      n.y >= 20,
  );

  // Check if all coordinates are distinct enough
  let distinctCoords = false;
  if (hasValidCoords) {
    const coordSet = new Set(rawNodes.map((n) => `${Math.round(n.x! / 15)}:${Math.round(n.y! / 15)}`));
    distinctCoords = coordSet.size >= Math.min(rawNodes.length, 3);
  }

  const idSet = new Set(rawNodes.map((n) => n.id));
  // Ensure there is at least one root
  const normalized = rawNodes.map((n, idx) => ({
    id: n.id,
    label: n.label,
    parentId: n.parentId && idSet.has(n.parentId) && n.parentId !== n.id ? n.parentId : idx === 0 ? null : rawNodes[0]!.id,
    x: n.x,
    y: n.y,
  }));

  if (hasValidCoords && distinctCoords) {
    return normalized.map((n) => ({
      id: n.id,
      label: n.label,
      parentId: n.parentId,
      x: Math.max(70, Math.min(720, Math.round(n.x!))),
      y: Math.max(44, Math.min(386, Math.round(n.y!))),
    }));
  }

  const childrenMap = new Map<string, string[]>();
  const roots: string[] = [];
  for (const n of normalized) {
    if (n.parentId === null) {
      roots.push(n.id);
    } else {
      const list = childrenMap.get(n.parentId) ?? [];
      list.push(n.id);
      childrenMap.set(n.parentId, list);
    }
  }
  if (roots.length === 0) {
    roots.push(normalized[0]!.id);
    normalized[0]!.parentId = null;
  }

  const positions = new Map<string, { x: number; y: number }>();
  const centerX = 390;
  const centerY = 215;

  roots.forEach((rootId, rIdx) => {
    const rx = roots.length === 1 ? centerX : 200 + rIdx * (380 / Math.max(1, roots.length - 1));
    positions.set(rootId, { x: rx, y: centerY });

    const level1 = childrenMap.get(rootId) ?? [];
    level1.forEach((childId, cIdx) => {
      const angle = (cIdx / Math.max(1, level1.length)) * Math.PI * 2 - Math.PI / 2;
      const radiusX = level1.length <= 4 ? 215 : 240;
      const radiusY = level1.length <= 4 ? 128 : 145;
      const cx = Math.max(85, Math.min(695, Math.round(rx + Math.cos(angle) * radiusX)));
      const cy = Math.max(52, Math.min(378, Math.round(centerY + Math.sin(angle) * radiusY)));
      positions.set(childId, { x: cx, y: cy });

      const level2 = childrenMap.get(childId) ?? [];
      level2.forEach((grandId, gIdx) => {
        const spread = 0.55;
        const subAngle =
          angle + (gIdx - (level2.length - 1) / 2) * spread;
        const gx = Math.max(70, Math.min(710, Math.round(cx + Math.cos(subAngle) * 125)));
        const gy = Math.max(44, Math.min(386, Math.round(cy + Math.sin(subAngle) * 82)));
        positions.set(grandId, { x: gx, y: gy });
      });
    });
  });

  // Fallback for deeper nodes (depth 3+)
  normalized.forEach((n, idx) => {
    if (!positions.has(n.id)) {
      const parentPos = n.parentId ? positions.get(n.parentId) : undefined;
      const base = parentPos ?? { x: centerX, y: centerY };
      const angle = (idx * 1.1) % (Math.PI * 2);
      positions.set(n.id, {
        x: Math.max(70, Math.min(710, Math.round(base.x + Math.cos(angle) * 95))),
        y: Math.max(44, Math.min(386, Math.round(base.y + Math.sin(angle) * 68))),
      });
    }
  });

  return normalized.map((n) => {
    const pos = positions.get(n.id) ?? { x: centerX, y: centerY };
    return {
      id: n.id,
      label: n.label,
      parentId: n.parentId,
      x: pos.x,
      y: pos.y,
    };
  });
}

function asArray(obj: unknown, keys: string[]): unknown[] | null {
  if (Array.isArray(obj)) return obj;
  if (obj && typeof obj === 'object') {
    const rec = obj as Record<string, unknown>;
    for (const k of keys) {
      if (Array.isArray(rec[k])) return rec[k] as unknown[];
    }
  }
  return null;
}

export function parseSmartImportInput(
  moduleId: SmartImportModuleId,
  rawInput: string,
  options?: { fileName?: string; imageDataUrl?: string | null },
): ParseImportResult {
  const trimmed = rawInput.trim();

  // Special fast-path: Whiteboard uploaded image (PNG / JPG / WEBP data URL)
  if (moduleId === 'whiteboard' && options?.imageDataUrl) {
    const title =
      options.fileName?.replace(/\.[^/.]+$/, '') || 'Imported Whiteboard Diagram';
    return {
      ok: true,
      repaired: false,
      count: 1,
      data: {
        moduleId: 'whiteboard',
        itemCount: 1,
        summaryLabel: '1 Diagram Image',
        diagram: {
          title,
          backgroundImage: options.imageDataUrl,
          boxes: [],
          arrows: [],
          strokes: [],
        },
      },
    };
  }

  // Allow pasting a raw image data URL directly into Whiteboard
  if (moduleId === 'whiteboard' && /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,/i.test(trimmed)) {
    return {
      ok: true,
      repaired: false,
      count: 1,
      data: {
        moduleId: 'whiteboard',
        itemCount: 1,
        summaryLabel: '1 Diagram Image',
        diagram: {
          title: 'Imported Diagram Image',
          backgroundImage: trimmed,
          boxes: [],
          arrows: [],
          strokes: [],
        },
      },
    };
  }

  if (!trimmed) {
    return {
      ok: false,
      error: 'Paste an AI response or drop a file to validate.',
      missingHint: 'No content detected yet.',
    };
  }

  // Try JSON extraction first
  const { jsonText, repaired } = extractJsonCandidate(trimmed);
  let jsonFailure: ParseImportResult | null = null;

  if (jsonText) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      parsed = null;
    }

    if (parsed !== null) {
      const validated = validateParsedJson(moduleId, parsed, repaired);
      if (validated.ok) return validated;
      jsonFailure = validated;
    }
  }

  // Non-JSON friendly fallbacks (.md, .csv, bullet/numbered lists)
  const looksLikeBrokenJson = /^\s*[{[]/.test(trimmed) && !/^\s*\[[ xX]\]/.test(trimmed);

  if (moduleId === 'notes' && !looksLikeBrokenJson) {
    const notes = parseMarkdownNotesFallback(trimmed, options?.fileName);
    if (notes.length > 0) {
      return {
        ok: true,
        repaired: true,
        count: notes.length,
        data: {
          moduleId: 'notes',
          items: notes,
          summaryLabel: `${notes.length} ${notes.length === 1 ? 'Study Note' : 'Study Notes'}`,
        },
      };
    }
  }

  if (moduleId === 'flashcards' && !looksLikeBrokenJson) {
    const cards = parseFlashcardsCsvOrMd(trimmed);
    if (cards.length > 0) {
      return {
        ok: true,
        repaired: true,
        count: cards.length,
        data: {
          moduleId: 'flashcards',
          items: cards,
          summaryLabel: `${cards.length} ${cards.length === 1 ? 'Flashcard' : 'Flashcards'}`,
        },
      };
    }
  }

  if (moduleId === 'quizzes' && !looksLikeBrokenJson) {
    const quizFallback = parseQuizzesPlainTextFallback(trimmed);
    if (quizFallback && quizFallback.items.length > 0) {
      return {
        ok: true,
        repaired: true,
        count: quizFallback.items.length,
        data: {
          moduleId: 'quizzes',
          items: quizFallback.items,
          quiz: {
            title: quizFallback.title,
            timeLimitSec: Math.max(60, quizFallback.items.length * 30),
            questions: quizFallback.items,
          },
          summaryLabel: `${quizFallback.items.length} ${quizFallback.items.length === 1 ? 'MCQ Question' : 'MCQ Questions'}`,
        },
      };
    }
  }

  if (moduleId === 'tasks' && !looksLikeBrokenJson) {
    const tasks = parseTasksCsvOrMd(trimmed);
    if (tasks.length > 0) {
      return {
        ok: true,
        repaired: true,
        count: tasks.length,
        data: {
          moduleId: 'tasks',
          items: tasks,
          summaryLabel: `${tasks.length} ${tasks.length === 1 ? 'Task' : 'Tasks'}`,
        },
      };
    }
  }

  if (moduleId === 'formulas' && !looksLikeBrokenJson) {
    const formulas = parseFormulasFallback(trimmed);
    if (formulas.length > 0) {
      return {
        ok: true,
        repaired: true,
        count: formulas.length,
        data: {
          moduleId: 'formulas',
          items: formulas,
          summaryLabel: `${formulas.length} ${formulas.length === 1 ? 'Formula' : 'Formulas'}`,
        },
      };
    }
  }

  if (moduleId === 'planner' && !looksLikeBrokenJson) {
    const blocks = parsePlannerFallback(trimmed);
    if (blocks.length > 0) {
      return {
        ok: true,
        repaired: true,
        count: blocks.length,
        data: {
          moduleId: 'planner',
          items: blocks,
          summaryLabel: `${blocks.length} ${blocks.length === 1 ? 'Study Block' : 'Study Blocks'}`,
        },
      };
    }
  }

  if (moduleId === 'revision' && !looksLikeBrokenJson) {
    const items = parseRevisionCsv(trimmed);
    if (items.length > 0) {
      return {
        ok: true,
        repaired: true,
        count: items.length,
        data: {
          moduleId: 'revision',
          items,
          summaryLabel: `${items.length} ${items.length === 1 ? 'Checkpoint' : 'Checkpoints'}`,
        },
      };
    }
  }

  if (moduleId === 'mindmaps' && !looksLikeBrokenJson) {
    const nodes = parseMindMapMarkdownFallback(trimmed);
    if (nodes.length >= 2) {
      return {
        ok: true,
        repaired: true,
        count: nodes.length,
        data: {
          moduleId: 'mindmaps',
          items: nodes,
          summaryLabel: `${nodes.length} Concept Nodes`,
        },
      };
    }
  }

  if (moduleId === 'batches' && !looksLikeBrokenJson) {
    const batches = parseBatchesPlainTextFallback(trimmed, options?.fileName);
    if (batches.length > 0) {
      const totalLectures = batches.reduce((s, b) => s + b.lectures.length, 0);
      return {
        ok: true,
        repaired: true,
        count: batches.length,
        data: {
          moduleId: 'batches',
          items: batches,
          summaryLabel: `${batches.length} Course ${batches.length === 1 ? 'Cohort' : 'Cohorts'} · ${totalLectures} lectures`,
        },
      };
    }
  }

  if (jsonFailure) {
    return jsonFailure;
  }

  const meta = SMART_MODULE_META[moduleId];
  return {
    ok: false,
    error: `Could not find valid ${meta.name} content in this reply.`,
    missingHint: `Expected valid JSON matching the ${meta.name} schema or a structured Markdown/plain-text list (${meta.acceptedLabel}). Use "Copy Auto-Fix Prompt" below to repair it in 1 click.`,
  };
}

function validateParsedJson(
  moduleId: SmartImportModuleId,
  parsed: unknown,
  repaired: boolean,
): ParseImportResult {
  switch (moduleId) {
    case 'flashcards': {
      const arr = asArray(parsed, ['cards', 'flashcards', 'items']);
      if (!arr) {
        return {
          ok: false,
          error: 'Missing "cards" array in JSON.',
          missingHint: 'Each flashcard needs "front" (question) and "back" (answer).',
        };
      }
      const items: ImportedFlashcard[] = [];
      arr.forEach((raw, idx) => {
        if (!raw || typeof raw !== 'object') return;
        const r = raw as Record<string, unknown>;
        const clean = (val: unknown) =>
          String(val ?? '')
            .replace(/\u0000|\uFFFD|\uFEFF/g, '')
            .replace(/€\s*\\?\|+/g, ' ')
            .replace(/\\?\|\s*€/g, ' ')
            .replace(/^\|+\s*/, '')
            .replace(/\s*\|+$/, '')
            .trim();
        const front = clean(r.front ?? r.question ?? r.q ?? '');
        const back = clean(r.back ?? r.answer ?? r.a ?? '');
        if (!front || !back) return;
        const deck = clean(r.deck ?? r.subject ?? r.topic ?? 'AI Deck') || 'AI Deck';
        const confRaw = String(r.confidence ?? 'new').toLowerCase();
        const confidence: ImportedFlashcard['confidence'] =
          confRaw === 'hard' || confRaw === 'good' || confRaw === 'easy' ? confRaw : 'new';
        items.push({
          id: makeId('fc', idx),
          deck,
          front,
          back,
          confidence,
        });
      });
      if (items.length === 0) {
        return {
          ok: false,
          error: 'No valid flashcards found.',
          missingHint: 'Each card must include non-empty "front" and "back" text.',
        };
      }
      return {
        ok: true,
        repaired,
        count: items.length,
        data: {
          moduleId: 'flashcards',
          items,
          summaryLabel: `${items.length} ${items.length === 1 ? 'Flashcard' : 'Flashcards'}`,
        },
      };
    }

    case 'quizzes': {
      const rec = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
      const arr = asArray(parsed, ['questions', 'quiz', 'mcqs', 'items']);
      if (!arr) {
        return {
          ok: false,
          error: 'Missing "questions" array in Quiz JSON.',
          missingHint: 'Provide a "questions" array where each item has "prompt", 4 "options", and "correctIndex" (0–3).',
        };
      }
      const items: ImportedQuizQuestion[] = [];
      arr.forEach((raw, idx) => {
        if (!raw || typeof raw !== 'object') return;
        const r = raw as Record<string, unknown>;
        const prompt = String(r.prompt ?? r.question ?? '').trim();
        const rawOpts = Array.isArray(r.options)
          ? r.options
          : Array.isArray(r.choices)
            ? r.choices
            : null;
        if (!prompt || !rawOpts || rawOpts.length < 2) return;
        const cleanOpts = rawOpts.slice(0, 4).map((o) => String(o ?? '').trim());
        while (cleanOpts.length < 4) cleanOpts.push(`Option ${cleanOpts.length + 1}`);
        if (cleanOpts.some((o) => !o)) return;

        const rawCorrect = r.correctIndex ?? r.answerIndex ?? r.correct_index;
        let correctIndex =
          rawCorrect !== undefined && rawCorrect !== null && String(rawCorrect).trim() !== ''
            ? Number(rawCorrect)
            : -1;
        if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
          // Try matching string answer letter ("A".."D") or exact option text
          const ansStr = String(r.correctAnswer ?? r.answer ?? '').trim();
          const letterIdx = ['A', 'B', 'C', 'D'].indexOf(ansStr.toUpperCase());
          if (letterIdx !== -1) {
            correctIndex = letterIdx;
          } else {
            const matchIdx = cleanOpts.findIndex(
              (o) => o.toLowerCase() === ansStr.toLowerCase(),
            );
            correctIndex = matchIdx !== -1 ? matchIdx : 0;
          }
        }
        items.push({
          id: makeId('q', idx),
          prompt,
          options: [cleanOpts[0]!, cleanOpts[1]!, cleanOpts[2]!, cleanOpts[3]!],
          correctIndex,
        });
      });

      if (items.length === 0) {
        return {
          ok: false,
          error: 'No valid multiple-choice questions found.',
          missingHint: 'Each question requires "prompt", 4 "options", and "correctIndex" (0–3).',
        };
      }

      const title =
        String(rec?.title ?? rec?.quizTitle ?? rec?.name ?? '').trim() || 'AI Practice Quiz';
      const rawTime =
        rec?.timeLimitMinutes !== undefined && rec?.timeLimitMinutes !== null
          ? Number(rec.timeLimitMinutes) * 60
          : Number(rec?.timeLimitSec ?? rec?.timeLimit ?? items.length * 30);
      const timeLimitSec =
        Number.isFinite(rawTime) && rawTime >= 30 ? Math.round(rawTime) : items.length * 30;

      return {
        ok: true,
        repaired,
        count: items.length,
        data: {
          moduleId: 'quizzes',
          items,
          quiz: { title, timeLimitSec, questions: items },
          summaryLabel: `${items.length} ${items.length === 1 ? 'MCQ Question' : 'MCQ Questions'}`,
        },
      };
    }

    case 'mindmaps': {
      const arr = asArray(parsed, ['nodes', 'mindmap', 'items']);
      if (!arr) {
        return {
          ok: false,
          error: 'Missing "nodes" array in Mind Map JSON.',
          missingHint: 'Provide a "nodes" array with "id", "label", and "parentId" (null for root).',
        };
      }
      const rawNodes: Array<{
        id: string;
        label: string;
        parentId: string | null;
        x?: number;
        y?: number;
      }> = [];
      arr.forEach((raw, idx) => {
        if (!raw || typeof raw !== 'object') return;
        const r = raw as Record<string, unknown>;
        const label = String(r.label ?? r.title ?? r.text ?? '').trim();
        if (!label) return;
        const id = String(r.id ?? `n-${idx + 1}`).trim() || `n-${idx + 1}`;
        const parentId =
          r.parentId === null || r.parentId === undefined || r.parentId === ''
            ? null
            : String(r.parentId).trim();
        const x = typeof r.x === 'number' ? r.x : undefined;
        const y = typeof r.y === 'number' ? r.y : undefined;
        rawNodes.push({ id, label, parentId, x, y });
      });

      if (rawNodes.length === 0) {
        return {
          ok: false,
          error: 'No valid mind map nodes found.',
          missingHint: 'Each node needs an "id", "label", and "parentId" (null for the central root).',
        };
      }

      const laidOut = layoutMindMapNodes(rawNodes);
      return {
        ok: true,
        repaired,
        count: laidOut.length,
        data: {
          moduleId: 'mindmaps',
          items: laidOut,
          summaryLabel: `${laidOut.length} Concept ${laidOut.length === 1 ? 'Node' : 'Nodes'}`,
        },
      };
    }

    case 'planner': {
      const arr = asArray(parsed, ['blocks', 'schedule', 'sessions', 'items']);
      if (!arr) {
        return {
          ok: false,
          error: 'Missing "blocks" array in Study Planner JSON.',
          missingHint: 'Each block needs "day" (Mon–Sun), "startTime", "endTime", and "subject".',
        };
      }
      const items: ImportedStudyBlock[] = [];
      arr.forEach((raw, idx) => {
        if (!raw || typeof raw !== 'object') return;
        const r = raw as Record<string, unknown>;
        const day = normalizeWeekDay(r.day ?? r.weekday ?? 'Mon') ?? 'Mon';
        const subject = String(r.subject ?? r.title ?? r.topic ?? '').trim();
        if (!subject) return;
        const startTime = normalizeTimeHHMM(r.startTime ?? r.start, '09:00');
        const endTime = normalizeTimeHHMM(r.endTime ?? r.end, '10:30');
        const focusNote = String(r.focusNote ?? r.note ?? r.notes ?? '').trim();
        const rawColor = String(r.color ?? '').trim();
        const color = /^#[0-9a-fA-F]{6}$/.test(rawColor)
          ? rawColor
          : BLOCK_PALETTE[idx % BLOCK_PALETTE.length]!;
        items.push({
          id: makeId('sb', idx),
          day,
          startTime,
          endTime,
          subject,
          focusNote,
          color,
        });
      });

      if (items.length === 0) {
        return {
          ok: false,
          error: 'No valid study blocks found.',
          missingHint: 'Provide blocks with "day" (Mon–Sun), "startTime", "endTime", and "subject".',
        };
      }
      return {
        ok: true,
        repaired,
        count: items.length,
        data: {
          moduleId: 'planner',
          items,
          summaryLabel: `${items.length} Study ${items.length === 1 ? 'Block' : 'Blocks'}`,
        },
      };
    }

    case 'formulas': {
      const arr = asArray(parsed, ['formulas', 'equations', 'items']);
      if (!arr) {
        return {
          ok: false,
          error: 'Missing "formulas" array in JSON.',
          missingHint: 'Each formula needs "title", "expression", and optionally "subject" & "note".',
        };
      }
      const items: ImportedFormula[] = [];
      arr.forEach((raw, idx) => {
        if (!raw || typeof raw !== 'object') return;
        const r = raw as Record<string, unknown>;
        const title = String(r.title ?? r.name ?? '').trim();
        const expression = String(r.expression ?? r.formula ?? r.equation ?? '').trim();
        if (!title || !expression) return;
        const subject = String(r.subject ?? r.category ?? 'General').trim() || 'General';
        const note = String(r.note ?? r.notes ?? r.description ?? '').trim();
        items.push({
          id: makeId('fm', idx),
          subject,
          title,
          expression,
          note,
        });
      });
      if (items.length === 0) {
        return {
          ok: false,
          error: 'No valid formulas found.',
          missingHint: 'Each entry must include "title" and "expression".',
        };
      }
      return {
        ok: true,
        repaired,
        count: items.length,
        data: {
          moduleId: 'formulas',
          items,
          summaryLabel: `${items.length} ${items.length === 1 ? 'Formula' : 'Formulas'}`,
        },
      };
    }

    case 'whiteboard': {
      const rec =
        parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? (parsed as Record<string, unknown>)
          : {};
      const title = String(rec.title ?? 'AI Whiteboard Diagram').trim() || 'AI Whiteboard Diagram';
      const backgroundImage =
        typeof rec.backgroundImage === 'string' && rec.backgroundImage.startsWith('data:image/')
          ? rec.backgroundImage
          : null;

      const rawBoxes = asArray(parsed, ['boxes', 'shapes', 'nodes', 'elements']) ?? [];
      const boxes: WhiteboardBox[] = [];
      rawBoxes.forEach((raw, idx) => {
        if (!raw || typeof raw !== 'object') return;
        const r = raw as Record<string, unknown>;
        const label = String(r.label ?? r.text ?? r.title ?? '').trim();
        if (!label) return;
        const id = String(r.id ?? `b-${idx + 1}`);
        // Accept normalized 0..1 or pixel coords (convert if > 1)
        const rawX = Number(r.x ?? 0.1 + (idx % 3) * 0.28);
        const rawY = Number(r.y ?? 0.15 + Math.floor(idx / 3) * 0.25);
        const rawW = Number(r.width ?? 0.22);
        const rawH = Number(r.height ?? 0.14);
        const x = rawX > 1 ? Math.min(0.82, rawX / 900) : Math.max(0.03, Math.min(0.82, rawX));
        const y = rawY > 1 ? Math.min(0.82, rawY / 460) : Math.max(0.04, Math.min(0.82, rawY));
        const width = rawW > 1 ? Math.min(0.4, rawW / 900) : Math.max(0.12, Math.min(0.4, rawW));
        const height = rawH > 1 ? Math.min(0.3, rawH / 460) : Math.max(0.09, Math.min(0.3, rawH));
        const rawColor = String(r.color ?? '').trim();
        const color = /^#[0-9a-fA-F]{6}$/.test(rawColor)
          ? rawColor
          : BLOCK_PALETTE[idx % BLOCK_PALETTE.length]!;
        boxes.push({ id, label, x, y, width, height, color });
      });

      const rawArrows = Array.isArray(rec.arrows)
        ? rec.arrows
        : Array.isArray(rec.edges)
          ? rec.edges
          : [];
      const boxIds = new Set(boxes.map((b) => b.id));
      const arrows: WhiteboardArrow[] = [];
      for (const raw of rawArrows) {
        if (!raw || typeof raw !== 'object') continue;
        const r = raw as Record<string, unknown>;
        const from = String(r.from ?? r.source ?? '').trim();
        const to = String(r.to ?? r.target ?? '').trim();
        if (from && to && boxIds.has(from) && boxIds.has(to)) {
          arrows.push({
            from,
            to,
            label: typeof r.label === 'string' ? r.label.trim() : undefined,
          });
        }
      }

      const rawStrokes = Array.isArray(rec.strokes) ? rec.strokes : [];
      const strokes: WhiteboardStrokeImport[] = [];
      rawStrokes.forEach((raw, idx) => {
        if (!raw || typeof raw !== 'object') return;
        const r = raw as Record<string, unknown>;
        if (!Array.isArray(r.points) || r.points.length === 0) return;
        const points = r.points
          .filter((p): p is { x: number; y: number } => Boolean(p && typeof p === 'object' && typeof (p as { x?: unknown }).x === 'number' && typeof (p as { y?: unknown }).y === 'number'))
          .map((p) => ({
            x: Math.max(0, Math.min(1, p.x)),
            y: Math.max(0, Math.min(1, p.y)),
          }));
        if (points.length === 0) return;
        strokes.push({
          id: String(r.id ?? makeId('st', idx)),
          color: typeof r.color === 'string' ? r.color : '#8B5CF6',
          width: typeof r.width === 'number' ? Math.max(1, Math.min(16, r.width)) : 4,
          mode: r.mode === 'eraser' ? 'eraser' : 'pen',
          points,
        });
      });

      const itemCount = boxes.length + strokes.length + (backgroundImage ? 1 : 0);
      if (itemCount === 0) {
        return {
          ok: false,
          error: 'No diagram boxes, strokes, or image found in Whiteboard JSON.',
          missingHint: 'Include a "boxes" array, "strokes" array, or drop a .png/.jpg image directly.',
        };
      }

      return {
        ok: true,
        repaired,
        count: itemCount,
        data: {
          moduleId: 'whiteboard',
          itemCount,
          summaryLabel:
            boxes.length > 0
              ? `${boxes.length} Diagram ${boxes.length === 1 ? 'Box' : 'Boxes'}${arrows.length > 0 ? ` · ${arrows.length} Arrows` : ''}`
              : `${strokes.length} Vector ${strokes.length === 1 ? 'Stroke' : 'Strokes'}`,
          diagram: {
            title,
            backgroundImage,
            boxes,
            arrows,
            strokes,
          },
        },
      };
    }

    case 'tasks': {
      const arr = asArray(parsed, ['tasks', 'todos', 'items']);
      if (!arr) {
        return {
          ok: false,
          error: 'Missing "tasks" array in JSON.',
          missingHint: 'Provide a "tasks" array where each task has a "title" and optional "priority", "dueDate", and "notes".',
        };
      }
      const items: ImportedTask[] = [];
      arr.forEach((raw, idx) => {
        if (!raw || typeof raw !== 'object') return;
        const r = raw as Record<string, unknown>;
        const title = String(r.title ?? r.task ?? r.name ?? '').trim();
        if (!title) return;
        const notesRaw = String(r.notes ?? r.description ?? '').trim();
        items.push({
          id: makeId('task', idx),
          title,
          notes: notesRaw || null,
          priority: normalizePriority(r.priority),
          dueAt: normalizeDueDateIso(r.dueDate ?? r.due_at ?? r.due),
          isDone: Boolean(r.isDone ?? r.is_done ?? r.completed ?? false),
        });
      });
      if (items.length === 0) {
        return {
          ok: false,
          error: 'No valid tasks found.',
          missingHint: 'Each task requires a non-empty "title".',
        };
      }
      return {
        ok: true,
        repaired,
        count: items.length,
        data: {
          moduleId: 'tasks',
          items,
          summaryLabel: `${items.length} ${items.length === 1 ? 'Task' : 'Tasks'}`,
        },
      };
    }

    case 'notes': {
      const arr = asArray(parsed, ['notes', 'materials', 'documents', 'items']);
      if (!arr) {
        return {
          ok: false,
          error: 'Missing "notes" array in JSON.',
          missingHint: 'Provide a "notes" array with "title" and "contentMd" (or upload/paste Markdown directly).',
        };
      }
      const items: ImportedNote[] = [];
      arr.forEach((raw, idx) => {
        if (!raw || typeof raw !== 'object') return;
        const r = raw as Record<string, unknown>;
        const title = String(r.title ?? r.name ?? '')
          .replace(/€\s*\\?\|+/g, ' ')
          .trim();
        const contentMd = String(r.contentMd ?? r.content_md ?? r.content ?? r.markdown ?? '')
          .replace(/€\s*\\?\|+/g, ' ')
          .replace(/\\?\|\s*€/g, ' ')
          .trim();
        if (!title && !contentMd) return;
        items.push({
          id: makeId('note', idx),
          title: title || `Study Note ${idx + 1}`,
          contentMd: contentMd || `# ${title}\n`,
        });
      });
      if (items.length === 0) {
        return {
          ok: false,
          error: 'No valid Markdown notes found.',
          missingHint: 'Each note needs a "title" and "contentMd" body.',
        };
      }
      return {
        ok: true,
        repaired,
        count: items.length,
        data: {
          moduleId: 'notes',
          items,
          summaryLabel: `${items.length} Study ${items.length === 1 ? 'Note' : 'Notes'}`,
        },
      };
    }

    case 'revision': {
      const arr = asArray(parsed, ['checkpoints', 'revisionQueue', 'items', 'topics']);
      if (!arr) {
        return {
          ok: false,
          error: 'Missing "checkpoints" array in JSON.',
          missingHint: 'Provide a "checkpoints" array where each item has "title", "excerpt", and "priority".',
        };
      }
      const items: ImportedRevisionItem[] = [];
      arr.forEach((raw, idx) => {
        if (!raw || typeof raw !== 'object') return;
        const r = raw as Record<string, unknown>;
        const title = String(r.title ?? r.concept ?? r.topic ?? '').trim();
        if (!title) return;
        const excerpt = String(r.excerpt ?? r.notes ?? r.summary ?? r.prompt ?? '').trim();
        const rawSource = String(r.sourceType ?? r.source_type ?? 'manual');
        const sourceType: RevisionSourceType =
          rawSource === 'video_note' || rawSource === 'pdf_highlight' ? rawSource : 'manual';
        const rawLink = String(r.deepLink ?? r.deep_link ?? '/library').trim();
        items.push({
          id: makeId('rev', idx),
          title,
          excerpt,
          priority: normalizePriority(r.priority),
          sourceType,
          deepLink: rawLink.startsWith('/') ? rawLink : '/library',
        });
      });
      if (items.length === 0) {
        return {
          ok: false,
          error: 'No valid exam revision checkpoints found.',
          missingHint: 'Each checkpoint needs a "title" and optional "excerpt" & "priority".',
        };
      }
      return {
        ok: true,
        repaired,
        count: items.length,
        data: {
          moduleId: 'revision',
          items,
          summaryLabel: `${items.length} Exam ${items.length === 1 ? 'Checkpoint' : 'Checkpoints'}`,
        },
      };
    }

    case 'batches': {
      let arr = asArray(parsed, ['batches', 'courses', 'cohorts', 'playlists', 'items']);
      // Support single batch object `{ title, lectures: [...] }` or `{ videos: [...] }`
      if (!arr && parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const rec = parsed as Record<string, unknown>;
        if (Array.isArray(rec.lectures) || Array.isArray(rec.videos)) {
          arr = [rec];
        }
      }
      // Support flat array of lecture/video objects `[{ title, youtubeId/url }]`
      if (
        arr &&
        arr.length > 0 &&
        arr.every(
          (entry) =>
            entry &&
            typeof entry === 'object' &&
            !Array.isArray((entry as Record<string, unknown>).lectures) &&
            !Array.isArray((entry as Record<string, unknown>).videos) &&
            (typeof (entry as Record<string, unknown>).title === 'string' ||
              typeof (entry as Record<string, unknown>).name === 'string' ||
              typeof (entry as Record<string, unknown>).youtubeId === 'string' ||
              typeof (entry as Record<string, unknown>).url === 'string'),
        )
      ) {
        const rec =
          parsed && typeof parsed === 'object' && !Array.isArray(parsed)
            ? (parsed as Record<string, unknown>)
            : null;
        arr = [
          {
            title: String(rec?.title ?? rec?.playlistTitle ?? 'Imported Course Playlist').trim() || 'Imported Course Playlist',
            channelTitle: String(rec?.channelTitle ?? rec?.channel_title ?? 'LOCUS Study Cohort').trim() || 'LOCUS Study Cohort',
            playlistId: rec?.playlistId ?? rec?.playlist_id ?? null,
            lectures: arr,
          },
        ];
      }

      if (!arr) {
        return {
          ok: false,
          error: 'Missing "batches" array in JSON.',
          missingHint: 'Provide a "batches" array with "title", "channelTitle", and a "lectures" list (or paste a numbered lecture/YouTube URL list).',
        };
      }
      const items: ImportedBatch[] = [];
      arr.forEach((raw, idx) => {
        if (!raw || typeof raw !== 'object') return;
        const r = raw as Record<string, unknown>;
        const title = String(r.title ?? r.name ?? r.playlistTitle ?? '').trim();
        if (!title) return;
        const channelTitle =
          String(r.channelTitle ?? r.channel_title ?? r.instructor ?? 'LOCUS Study Cohort').trim() ||
          'LOCUS Study Cohort';
        const playlistId =
          typeof r.playlistId === 'string' && r.playlistId.trim()
            ? r.playlistId.trim()
            : typeof r.playlist_id === 'string' && r.playlist_id.trim()
              ? r.playlist_id.trim()
              : null;
        const rawLectures = Array.isArray(r.lectures)
          ? r.lectures
          : Array.isArray(r.videos)
            ? r.videos
            : Array.isArray(r.items)
              ? r.items
              : [];
        const lectures: ImportedBatchLecture[] = [];
        rawLectures.forEach((lv, lIdx) => {
          if (typeof lv === 'string' && lv.trim()) {
            const ytFromStr = extractYouTubeVideoIdFromText(lv);
            const cleanTitle = stripYouTubeUrlFromTitle(lv) || `Lecture ${lIdx + 1}`;
            lectures.push({ title: cleanTitle, youtubeId: ytFromStr, durationSec: 1200 });
            return;
          }
          if (!lv || typeof lv !== 'object') return;
          const lr = lv as Record<string, unknown>;
          const urlCandidate = String(lr.url ?? lr.videoUrl ?? lr.link ?? lr.youtubeUrl ?? '').trim();
          const ytRaw = String(lr.youtubeId ?? lr.youtube_id ?? lr.videoId ?? lr.video_id ?? '').trim();
          const youtubeId = /^[a-zA-Z0-9_-]{11}$/.test(ytRaw)
            ? ytRaw
            : extractYouTubeVideoIdFromText(urlCandidate);
          const lTitle = String(lr.title ?? lr.name ?? `Lecture ${lIdx + 1}`).trim();
          const rawDur = lr.durationSec ?? lr.duration_sec ?? lr.duration;
          const durationSec = parseFlexibleDurationSec(rawDur, 1200);
          lectures.push({
            title: lTitle,
            youtubeId,
            durationSec,
          });
        });

        items.push({
          id: makeId('batch', idx),
          title,
          channelTitle,
          playlistId,
          lectures:
            lectures.length > 0
              ? lectures
              : [{ title: `${title} — Introduction`, youtubeId: null, durationSec: 1200 }],
        });
      });

      if (items.length === 0) {
        return {
          ok: false,
          error: 'No valid course batches found.',
          missingHint: 'Each batch needs a "title" and a "lectures" array.',
        };
      }
      const totalLectures = items.reduce((s, b) => s + b.lectures.length, 0);
      return {
        ok: true,
        repaired,
        count: items.length,
        data: {
          moduleId: 'batches',
          items,
          summaryLabel: `${items.length} Course ${items.length === 1 ? 'Cohort' : 'Cohorts'} · ${totalLectures} lectures`,
        },
      };
    }
  }
}

/* ---------- Friendly Non-JSON Fallbacks (Markdown & CSV) ---------- */

function parseMarkdownNotesFallback(raw: string, fileName?: string): ImportedNote[] {
  const sections = raw.split(/\n(?=^# )/m).map((s) => s.trim()).filter(Boolean);
  if (sections.length === 0) return [];
  return sections.map((sec, idx) => {
    const headingMatch = sec.match(/^#\s+(.+)/);
    const firstLine = sec.split('\n').find((l) => l.trim().length > 0)?.replace(/^[#>*\-\s]+/, '').trim();
    const fallbackTitle = firstLine && firstLine.length <= 72 ? firstLine : `Imported Study Note ${idx + 1}`;
    const title = headingMatch
      ? headingMatch[1]!.trim()
      : fileName
        ? fileName.replace(/\.(md|txt|markdown)$/i, '')
        : fallbackTitle;
    return {
      id: makeId('note', idx),
      title,
      contentMd: headingMatch ? sec : `# ${title}\n\n${sec}`,
    };
  });
}

function extractYouTubeVideoIdFromText(raw: string): string | null {
  if (!raw) return null;
  const watchMatch = raw.match(/(?:youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  if (watchMatch?.[1]) return watchMatch[1];
  const bracketId = raw.match(/\[([a-zA-Z0-9_-]{11})\]/);
  if (bracketId?.[1]) return bracketId[1];
  return null;
}

function stripYouTubeUrlFromTitle(raw: string): string {
  return raw
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\[([a-zA-Z0-9_-]{11})\]/g, '')
    .replace(/\s+[—–-]\s*$/, '')
    .replace(/^\s*[-—–|:]+\s*/, '')
    .trim();
}

function parseFlexibleDurationSec(val: unknown, fallback = 1200): number {
  if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
    return Math.round(val);
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (/^\d+$/.test(trimmed)) return Number(trimmed);
    const parts = trimmed.split(':').map(Number);
    if (parts.every((n) => Number.isFinite(n) && n >= 0)) {
      if (parts.length === 3) return parts[0]! * 3600 + parts[1]! * 60 + parts[2]!;
      if (parts.length === 2) return parts[0]! * 60 + parts[1]!;
    }
  }
  return fallback;
}

function sanitizeCardCell(cell: string): string {
  return cell
    .replace(/\u0000|\uFFFD|\uFEFF/g, '')
    .replace(/€\s*\\?\|+/g, ' ')
    .replace(/\\?\|\s*€/g, ' ')
    .replace(/\\\|/g, ' ')
    .replace(/\\\(([\s\S]*?)\\\)/g, (_m, inner: string) => `$${inner.trim()}$`)
    .trim();
}

function parseFlashcardsCsvOrMd(raw: string): ImportedFlashcard[] {
  const cleanedRaw = raw
    .replace(/\u0000|\uFFFD|\uFEFF/g, '')
    .replace(/€\s*\\?\|+/g, ' ')
    .replace(/\\?\|\s*€/g, ' ');
  // 1. Multi-line or adjacent Q:/A: or Front:/Back: patterns
  const qaMatches = Array.from(
    cleanedRaw.matchAll(
      /(?:^|\n)\s*(?:[-*]\s*)?(?:\*\*)?(?:Q|Question|Front)(?:\s*\d+)?[:.)]\s*(?:\*\*)?\s*([^\n]+(?:\n(?!(?:\*\*)?(?:A|Answer|Back)(?:\s*\d+)?[:.)])[^\n]+)*)\n+\s*(?:\*\*)?(?:A|Answer|Back)(?:\s*\d+)?[:.)]\s*(?:\*\*)?\s*([^\n]+(?:\n(?!\s*(?:[-*]\s*)?(?:\*\*)?(?:Q|Question|Front)(?:\s*\d+)?[:.)]|\s*$|\d+[.)]\s+)[^\n]+)*)/gi,
    ),
  );
  if (qaMatches.length > 0) {
    return qaMatches
      .map((m, idx) => ({
        id: makeId('fc', idx),
        deck: 'Imported Deck',
        front: sanitizeCardCell(m[1]!.replace(/\*\*/g, '').replace(/\s+/g, ' ')),
        back: sanitizeCardCell(m[2]!.replace(/\*\*/g, '').replace(/\s+/g, ' ')),
        confidence: 'new' as const,
      }))
      .filter((c) => c.front && c.back);
  }

  // 2. Markdown table `| Front | Back |` or `| Deck | Front | Back |`
  const tableLines = cleanedRaw
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('|') && l.endsWith('|') && !/^\|[\s:-]+\|$/.test(l.replace(/\|/g, '|').replace(/[^|: -]/g, '')));
  if (tableLines.length >= 2) {
    const cards: ImportedFlashcard[] = [];
    for (let i = 0; i < tableLines.length; i += 1) {
      const cells = tableLines[i]!
        .slice(1, -1)
        .split(/(?<!\\)\|/)
        .map((c) => sanitizeCardCell(c));
      if (cells.every((c) => /^[-:]+$/.test(c))) continue;
      if (i === 0 && cells.some((c) => /^(front|question|term|deck)$/i.test(c))) continue;
      if (cells.length >= 3 && cells[1] && cells[2]) {
        cards.push({
          id: makeId('fc', i),
          deck: cells[0] || 'Imported Deck',
          front: cells[1],
          back: cells[2],
          confidence: 'new',
        });
      } else if (cells.length === 2 && cells[0] && cells[1]) {
        cards.push({
          id: makeId('fc', i),
          deck: 'Imported Deck',
          front: cells[0],
          back: cells[1],
          confidence: 'new',
        });
      }
    }
    if (cards.length > 0) return cards;
  }

  // 3. Bullet / numbered `Term — Definition` or `**Term**: Definition` or `Term :: Definition`
  const bulletLines = cleanedRaw
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^([-*•]|\d+[.)])\s+/.test(l));
  if (bulletLines.length > 0) {
    const bulletCards: ImportedFlashcard[] = [];
    bulletLines.forEach((line, idx) => {
      const stripped = line.replace(/^([-*•]|\d+[.)])\s+/, '').trim();
      const splitMatch =
        stripped.match(/^\*\*(.+?)\*\*\s*(?:[:—–-]|::)\s*(.+)$/) ??
        stripped.match(/^(.+?)\s*(?:::|[—–]|:\s+)\s*(.+)$/);
      if (splitMatch && splitMatch[1] && splitMatch[2]) {
        const front = sanitizeCardCell(splitMatch[1].replace(/\*\*/g, ''));
        const back = sanitizeCardCell(splitMatch[2].replace(/\*\*/g, ''));
        if (front && back) {
          bulletCards.push({
            id: makeId('fc', idx),
            deck: 'Imported Deck',
            front,
            back,
            confidence: 'new',
          });
        }
      }
    });
    if (bulletCards.length > 0) return bulletCards;
  }

  // 4. CSV fallback: deck,front,back OR front,back
  const rows = parseCsvRows(raw);
  if (rows.length === 0) return [];
  const firstLower = rows[0]!.map((c) => c.toLowerCase());
  const hasHeader =
    firstLower.includes('front') || firstLower.includes('question') || firstLower.includes('back');
  const startIdx = hasHeader ? 1 : 0;
  const items: ImportedFlashcard[] = [];
  for (let i = startIdx; i < rows.length; i += 1) {
    const r = rows[i]!;
    if (r.length >= 3 && r[1] && r[2]) {
      items.push({
        id: makeId('fc', i),
        deck: r[0] || 'Imported Deck',
        front: r[1],
        back: r[2],
        confidence: 'new',
      });
    } else if (r.length === 2 && r[0] && r[1]) {
      items.push({
        id: makeId('fc', i),
        deck: 'Imported Deck',
        front: r[0],
        back: r[1],
        confidence: 'new',
      });
    }
  }
  return items;
}

function parseQuizzesPlainTextFallback(
  raw: string,
): { title: string; items: ImportedQuizQuestion[] } | null {
  const headingMatch = raw.match(/^#\s+(.+)/m);
  const title = headingMatch?.[1]?.trim() || 'AI Practice Quiz';
  const blocks = raw.split(/\n(?=\s*(?:\*\*)?(?:Q(?:uestion)?\s*)?\d+[.):]\s+)/i);
  const items: ImportedQuizQuestion[] = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 3) continue;

    const firstLine = lines[0]!;
    if (!/^(?:\*\*)?(?:Q(?:uestion)?\s*)?\d+[.):]\s+/i.test(firstLine)) continue;
    const promptLine = firstLine
      .replace(/^(?:\*\*)?(?:Q(?:uestion)?\s*)?\d+[.):]\s+/i, '')
      .replace(/\*\*/g, '')
      .trim();

    const opts: string[] = [];
    let correctIndex = -1;

    for (const line of lines.slice(1)) {
      const optMatch = line.match(
        /^(?:[-*•]\s*)?(?:\*\*)?([A-Da-d])[.)\]:]\s*(?:\*\*)?\s*(.+)$/,
      );
      if (optMatch && optMatch[1] && optMatch[2] && opts.length < 4) {
        let optText = optMatch[2].replace(/\*\*/g, '').trim();
        if (/\((?:correct|answer)\)\s*$/i.test(optText) || /\s+✓$/.test(optText)) {
          correctIndex = opts.length;
          optText = optText.replace(/\((?:correct|answer)\)\s*$/i, '').replace(/\s+✓$/, '').trim();
        }
        opts.push(optText);
        continue;
      }

      const ansMatch = line.match(
        /(?:correct\s*answer|answer|correct|ans)\s*[:=-]\s*(?:option\s*)?\**([A-Da-d])\**/i,
      );
      if (ansMatch && ansMatch[1]) {
        const idx = ['A', 'B', 'C', 'D'].indexOf(ansMatch[1].toUpperCase());
        if (idx !== -1) correctIndex = idx;
      }
    }

    if (promptLine && opts.length >= 2) {
      while (opts.length < 4) opts.push(`Option ${opts.length + 1}`);
      items.push({
        id: makeId('q', items.length),
        prompt: promptLine,
        options: [opts[0]!, opts[1]!, opts[2]!, opts[3]!],
        correctIndex: correctIndex >= 0 && correctIndex <= 3 ? correctIndex : 0,
      });
    }
  }

  return items.length > 0 ? { title, items } : null;
}

function parseTasksCsvOrMd(raw: string): ImportedTask[] {
  // Markdown checklist `- [ ] ...` or `- [x] ...`
  const mdLines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^[-*]\s+\[[ xX]\]\s+/.test(l));
  if (mdLines.length > 0) {
    return mdLines.map((line, idx) => {
      const done = /^[-*]\s+\[[xX]\]/.test(line);
      const title = line.replace(/^[-*]\s+\[[ xX]\]\s+/, '').trim();
      return {
        id: makeId('task', idx),
        title,
        notes: null,
        priority: 'medium',
        dueAt: null,
        isDone: done,
      };
    });
  }

  // CSV: title,priority,dueDate,notes
  const rows = parseCsvRows(raw);
  if (rows.length >= 2) {
    const firstLower = rows[0]!.map((c) => c.toLowerCase());
    if (firstLower.includes('title') || firstLower.includes('task')) {
      return rows
        .slice(1)
        .filter((r) => r[0] && r[0].trim().length > 0)
        .map((r, idx) => ({
          id: makeId('task', idx),
          title: r[0]!.trim(),
          priority: normalizePriority(r[1]),
          dueAt: normalizeDueDateIso(r[2]),
          notes: r[3]?.trim() || null,
          isDone: false,
        }));
    }
  }

  // Plain bullet or numbered list
  const listLines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^([-*•]|\d+[.)])\s+/.test(l));
  if (listLines.length > 0) {
    return listLines
      .map((line, idx) => {
        let title = line.replace(/^([-*•]|\d+[.)])\s+/, '').replace(/\*\*/g, '').trim();
        let priority: PriorityLevel = 'medium';
        const priMatch = title.match(/\[(critical|urgent|high|medium|low)\]|\((critical|urgent|high|medium|low)\)/i);
        if (priMatch) {
          priority = normalizePriority(priMatch[1] ?? priMatch[2]);
          title = title.replace(priMatch[0], '').trim();
        }
        return {
          id: makeId('task', idx),
          title,
          notes: null,
          priority,
          dueAt: null,
          isDone: false,
        };
      })
      .filter((t) => t.title.length > 0);
  }

  return [];
}

function parseFormulasFallback(raw: string): ImportedFormula[] {
  // 1. Bullet, numbered, or plain `Title: Expression` / `Subject — Title: Expression` lines
  const nonEmptyLines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^\|[\s:-]+\|$/.test(l));
  const candidateLines = nonEmptyLines.filter(
    (l) => /^([-*•]|\d+[.)])\s+/.test(l) || /^[^,]+(?::|[—–])\s+.+$/.test(l),
  );
  if (candidateLines.length > 0) {
    const items: ImportedFormula[] = [];
    candidateLines.forEach((line, idx) => {
      const stripped = line.replace(/^([-*•]|\d+[.)])\s+/, '').trim();
      const m =
        stripped.match(/^\*\*(.+?)\*\*\s*(?::|[—–-])\s*(.+)$/) ??
        stripped.match(/^([^:=]+?)\s*:\s*(.+)$/) ??
        stripped.match(/^(.+?)\s+[—–]\s+(.+)$/);
      if (m && m[1] && m[2]) {
        let subject = 'General';
        let title = m[1].replace(/\*\*/g, '').trim();
        const subjSplit = title.match(/^(.+?)\s+[—–]\s+(.+)$/);
        if (subjSplit && subjSplit[1] && subjSplit[2]) {
          subject = subjSplit[1].trim();
          title = subjSplit[2].trim();
        }
        const expression = m[2].replace(/`/g, '').trim();
        if (title && expression) {
          items.push({
            id: makeId('fm', idx),
            subject,
            title,
            expression,
            note: '',
          });
        }
      }
    });
    if (items.length > 0) return items;
  }

  // 2. CSV fallback
  const rows = parseCsvRows(raw);
  if (rows.length < 2) return [];
  const firstLower = rows[0]!.map((c) => c.toLowerCase());
  const hasHeader =
    firstLower.includes('expression') || firstLower.includes('formula') || firstLower.includes('title');
  const startIdx = hasHeader ? 1 : 0;
  const items: ImportedFormula[] = [];
  for (let i = startIdx; i < rows.length; i += 1) {
    const r = rows[i]!;
    if (r.length >= 3 && r[1] && r[2]) {
      items.push({
        id: makeId('fm', i),
        subject: r[0] || 'General',
        title: r[1],
        expression: r[2],
        note: r[3] || '',
      });
    } else if (r.length === 2 && r[0] && r[1]) {
      items.push({
        id: makeId('fm', i),
        subject: 'General',
        title: r[0],
        expression: r[1],
        note: '',
      });
    }
  }
  return items;
}

function parsePlannerFallback(raw: string): ImportedStudyBlock[] {
  // 1. Plain text lines like `- Mon 09:00-10:30 Linear Algebra: Eigenvalues`
  const plainBlocks: ImportedStudyBlock[] = [];
  const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    const cleaned = line.replace(/^([-*•]|\d+[.)])\s+/, '').replace(/\*\*/g, '').trim();
    const m = cleaned.match(
      /^(Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?)\s*[,|(\s]*(\d{1,2}:\d{2})\s*[-–to]+\s*(\d{1,2}:\d{2})[)\]:,\s-]+(.+)$/i,
    );
    if (m && m[1] && m[2] && m[3] && m[4]) {
      const day = normalizeWeekDay(m[1]);
      if (!day) continue;
      const [subjectPart, ...noteParts] = m[4].split(/\s+[—–-]\s+|\s*:\s*/);
      const subject = (subjectPart ?? '').trim();
      if (!subject) continue;
      plainBlocks.push({
        id: makeId('sb', plainBlocks.length),
        day,
        startTime: normalizeTimeHHMM(m[2], '09:00'),
        endTime: normalizeTimeHHMM(m[3], '10:30'),
        subject,
        focusNote: noteParts.join(' — ').trim(),
        color: BLOCK_PALETTE[plainBlocks.length % BLOCK_PALETTE.length]!,
      });
    }
  }
  if (plainBlocks.length > 0) return plainBlocks;

  // 2. CSV fallback
  const rows = parseCsvRows(raw);
  if (rows.length < 2) return [];
  const firstLower = rows[0]!.map((c) => c.toLowerCase());
  const startIdx = firstLower.includes('day') || firstLower.includes('subject') ? 1 : 0;
  const items: ImportedStudyBlock[] = [];
  for (let i = startIdx; i < rows.length; i += 1) {
    const r = rows[i]!;
    const day = normalizeWeekDay(r[0]);
    if (!day || !r[3]) continue;
    items.push({
      id: makeId('sb', i),
      day,
      startTime: normalizeTimeHHMM(r[1], '09:00'),
      endTime: normalizeTimeHHMM(r[2], '10:30'),
      subject: r[3],
      focusNote: r[4] || '',
      color: BLOCK_PALETTE[items.length % BLOCK_PALETTE.length]!,
    });
  }
  return items;
}

function parseBatchesPlainTextFallback(raw: string, fileName?: string): ImportedBatch[] {
  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  let courseTitle =
    fileName?.replace(/\.[^/.]+$/, '').trim() || 'Imported Course Playlist';
  let channelTitle = 'LOCUS Study Cohort';
  const lectures: ImportedBatchLecture[] = [];

  for (const line of lines) {
    if (/^#\s+/.test(line)) {
      courseTitle = line.replace(/^#+\s+/, '').trim() || courseTitle;
      continue;
    }
    const titleMeta = line.match(/^(?:course|playlist|title)\s*:\s*(.+)$/i);
    if (titleMeta?.[1] && lectures.length === 0) {
      courseTitle = titleMeta[1].trim();
      continue;
    }
    const channelMeta = line.match(/^(?:channel|instructor|author)\s*:\s*(.+)$/i);
    if (channelMeta?.[1] && lectures.length === 0) {
      channelTitle = channelMeta[1].trim();
      continue;
    }

    const ytId = extractYouTubeVideoIdFromText(line);
    const isListLine = /^([-*•]|\d+[.)])\s+/.test(line);
    if (!ytId && !isListLine) continue;

    // Extract markdown link `[Title](url)` if present
    const mdLink = line.match(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/);
    let working = mdLink ? `${mdLink[1]} ${mdLink[2]}` : line;
    working = working.replace(/^([-*•]|\d+[.)])\s+/, '').replace(/\*\*/g, '').trim();

    // Extract optional duration e.g. `(14:30)` or `[1:05:20]`
    let durationSec = 1200;
    const durMatch = working.match(/[([](\d{1,2}:\d{2}(?::\d{2})?)[)\]]/);
    if (durMatch?.[1]) {
      durationSec = parseFlexibleDurationSec(durMatch[1], 1200);
      working = working.replace(durMatch[0], '').trim();
    }

    const title =
      stripYouTubeUrlFromTitle(working) || `Lecture ${lectures.length + 1}`;
    lectures.push({
      title,
      youtubeId: ytId,
      durationSec,
    });
  }

  if (lectures.length === 0) return [];
  return [
    {
      id: makeId('batch', 0),
      title: courseTitle,
      channelTitle,
      playlistId: null,
      lectures,
    },
  ];
}

function parseRevisionCsv(raw: string): ImportedRevisionItem[] {
  const rows = parseCsvRows(raw);
  if (rows.length < 2) return [];
  const firstLower = rows[0]!.map((c) => c.toLowerCase());
  if (!firstLower.includes('title') && !firstLower.includes('concept')) return [];
  return rows
    .slice(1)
    .filter((r) => r[0] && r[0].trim().length > 0)
    .map((r, idx) => ({
      id: makeId('rev', idx),
      title: r[0]!.trim(),
      priority: normalizePriority(r[1]),
      excerpt: r[2]?.trim() || '',
      sourceType: 'manual',
      deepLink: '/library',
    }));
}

function parseMindMapMarkdownFallback(raw: string): ImportedMindNode[] {
  const lines = raw
    .split('\n')
    .filter((l) => /^\s*([-*+]|\d+\.)\s+/.test(l) || /^#\s+/.test(l));
  if (lines.length < 2) return [];

  const nodes: Array<{ id: string; label: string; parentId: string | null }> = [];
  const stack: Array<{ indent: number; id: string }> = [];

  lines.forEach((line, idx) => {
    const isH1 = /^#\s+/.test(line);
    const indent = isH1 ? -1 : (line.match(/^(\s*)/)?.[1]?.length ?? 0);
    const label = line
      .replace(/^#\s+/, '')
      .replace(/^\s*(?:[-*+]|\d+\.)\s+/, '')
      .trim();
    if (!label) return;
    const id = `n-md-${idx + 1}`;

    while (stack.length > 0 && stack[stack.length - 1]!.indent >= indent) {
      stack.pop();
    }
    const parentId = stack.length > 0 ? stack[stack.length - 1]!.id : null;
    nodes.push({ id, label, parentId });
    stack.push({ indent, id });
  });

  return layoutMindMapNodes(nodes);
}

/* ---------- 1-Click Export Helpers ---------- */

export function sanitizeWorkspaceSlug(nameOrId: string): string {
  const slug = nameOrId
    .toLowerCase()
    .replace(/^ws-/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'workspace';
}

export function buildExportFilename(
  moduleId: SmartImportModuleId,
  workspaceName: string,
  ext?: 'json' | 'md' | 'png' | 'svg' | 'excalidraw.json',
  date: Date = new Date(),
): string {
  const finalExt = ext ?? SMART_MODULE_META[moduleId].exportExt;
  const wsSlug = sanitizeWorkspaceSlug(workspaceName);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `locus-${moduleId}-${wsSlug}-${y}-${m}-${d}.${finalExt}`;
}

export function triggerTextDownload(
  content: string,
  filename: string,
  mimeType = 'application/json;charset=utf-8',
): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function triggerDataUrlDownload(dataUrl: string, filename: string): void {
  if (typeof document === 'undefined') return;
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function exportJsonBackup(
  moduleId: SmartImportModuleId,
  workspaceName: string,
  payload: unknown,
): string {
  const filename = buildExportFilename(moduleId, workspaceName, 'json');
  const content = JSON.stringify(
    {
      exportedBy: 'LOCUS',
      module: moduleId,
      workspace: workspaceName,
      exportedAt: new Date().toISOString(),
      ...(typeof payload === 'object' && payload !== null && !Array.isArray(payload)
        ? (payload as Record<string, unknown>)
        : { items: payload }),
    },
    null,
    2,
  );
  triggerTextDownload(content, filename, 'application/json;charset=utf-8');
  return filename;
}

export function exportMarkdownBundle(
  workspaceName: string,
  notes: Array<{ title: string; contentMd: string }>,
): string {
  const filename = buildExportFilename('notes', workspaceName, 'md');
  const body = notes
    .map((n) => {
      const stripped = n.contentMd
        .replace(/^<!--\s*locus-note-meta:[\s\S]*?-->\s*\n*/m, '')
        .trim();
      return /^#\s+/.test(stripped) ? stripped : `# ${n.title}\n\n${stripped}`;
    })
    .join('\n\n---\n\n');
  triggerTextDownload(body || '# Empty Notes Export\n', filename, 'text/markdown;charset=utf-8');
  return filename;
}

export const parseSmartImport = parseSmartImportInput;
export { VALID_DAYS };
