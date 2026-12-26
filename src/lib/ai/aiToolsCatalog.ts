import {
  BookOpen,
  Brain,
  Code2,
  GitBranch,
  HelpCircle,
  Layers,
  ListChecks,
  MessageSquareText,
  type LucideIcon,
} from 'lucide-react';
import { useBatchStore } from '@/stores/useBatchStore';
import { useCodeStudioStore } from '@/stores/useCodeStudioStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { usePlayerStore } from '@/stores/usePlayerStore';
import { useToolsStore } from '@/stores/useToolsStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

export type AIToolId =
  | 'flashcard-generator'
  | 'smart-notes-cheatsheet'
  | 'quiz-exam-maker'
  | 'feynman-concept-check'
  | 'task-study-plan'
  | 'code-explainer-debugger'
  | 'lecture-summary-gems'
  | 'mind-map-expander';

export type AIToolSaveActionKind =
  | 'flashcards'
  | 'library'
  | 'revision'
  | 'tasks'
  | 'planner'
  | 'code-studio'
  | 'mindmaps'
  | 'sticky-walls';

export interface AIToolDefinition {
  id: AIToolId;
  title: string;
  shortTitle: string;
  description: string;
  badge: string;
  icon: LucideIcon;
  primaryActionLabel: string;
  primaryActionKind: AIToolSaveActionKind;
  secondaryActionLabel?: string;
  secondaryActionKind?: AIToolSaveActionKind;
  placeholder: string;
  quickPrompts: readonly string[];
  systemPrompt: string;
}

export const AI_TOOLS_CATALOG: readonly AIToolDefinition[] = [
  {
    id: 'flashcard-generator',
    title: 'Flashcard Generator',
    shortTitle: 'Flashcards',
    description: 'Turn any concept, note, or chapter into clean Q&A active-recall cards.',
    badge: 'Active Recall',
    icon: Layers,
    primaryActionLabel: 'Save to Flashcards',
    primaryActionKind: 'flashcards',
    secondaryActionLabel: 'Save Notes',
    secondaryActionKind: 'library',
    placeholder: 'Topic, formula list, or lecture excerpt (e.g. Karnaugh Maps & Quine-McCluskey)…',
    quickPrompts: [
      'Generate 6 exam-focused flashcards with intuition & edge cases',
      'Turn the current page topic into concise Q&A recall cards',
      'Make 5 high-yield definition & trade-off flashcards',
    ],
    systemPrompt: [
      'You are LOCUS Flashcard Generator.',
      'Return valid JSON matching `{ "deckTitle": "<Deck Name>", "cards": [{ "front": "<concise recall question>", "back": "<crisp answer with $...$ KaTeX math if helpful>", "hint": "<optional short nudge>", "tag": "<optional topic>" }] }` with 5 to 8 high-yield cards.',
      'Never output pipe-table delimiters, stray escaped pipes, or € symbols. Use `$...$` inline KaTeX for math.',
    ].join('\n'),
  },
  {
    id: 'smart-notes-cheatsheet',
    title: 'Smart Notes & KaTeX Cheat Sheet',
    shortTitle: 'Smart Notes',
    description: 'Synthesize clean structured study notes with formulas & worked intuition.',
    badge: 'Library',
    icon: BookOpen,
    primaryActionLabel: 'Save to Library',
    primaryActionKind: 'library',
    secondaryActionLabel: 'Make Flashcards',
    secondaryActionKind: 'flashcards',
    placeholder: 'Concept or syllabus unit to summarize into an exam cheat sheet…',
    quickPrompts: [
      'Create a 1-page KaTeX formula & theorem cheat sheet',
      'Summarize key definitions, pitfalls, and a worked example',
      'Turn these messy points into a structured exam revision note',
    ],
    systemPrompt: [
      'You are LOCUS Smart Notes Author.',
      'Write a crystal-clear, structured Markdown study note (or valid `{ "title", "summary", "sections": [{ "heading", "bullets", "formulas" }] }` JSON) starting with `# Title`.',
      'Use clean headings, concise bullet points, valid KaTeX math (`$...$` inline, `$$...$$` display), and never leave raw `€|` or escaped pipe fragments.',
    ].join('\n'),
  },
  {
    id: 'quiz-exam-maker',
    title: 'Quiz & Exam Maker',
    shortTitle: 'Quiz Maker',
    description: 'Generate practice MCQs with instant interactive scoring and weak-spot capture.',
    badge: 'Practice Test',
    icon: HelpCircle,
    primaryActionLabel: 'Save Quiz',
    primaryActionKind: 'revision',
    secondaryActionLabel: 'Save to Revision',
    secondaryActionKind: 'revision',
    placeholder: 'Subject, lecture, or weak topics to test with exam questions…',
    quickPrompts: [
      'Create a 5-question MCQ drill (easy to hard)',
      'Quiz me on conceptual traps & tricky corner cases',
      'Build 4 university-exam style multiple choice questions',
    ],
    systemPrompt: [
      'You are LOCUS Exam Quiz Maker.',
      'Generate 4 to 5 conceptual multiple-choice questions tailored to test true understanding.',
      'Format EVERY question strictly like this so the interactive grader can score answers:',
      '1. <Question prompt>',
      'A) <Option A>',
      'B) <Option B>',
      'C) <Option C>',
      'D) <Option D>',
      'Answer: <A/B/C/D>',
      'Why: <1-sentence explanation>',
    ].join('\n'),
  },
  {
    id: 'feynman-concept-check',
    title: 'Feynman Concept Check',
    shortTitle: 'Feynman Check',
    description: 'Explain a topic in plain words to pinpoint missing intuition & blind spots.',
    badge: 'Deep Mastery',
    icon: Brain,
    primaryActionLabel: 'Save Gaps to Flashcards',
    primaryActionKind: 'flashcards',
    secondaryActionLabel: 'Save to Revision',
    secondaryActionKind: 'revision',
    placeholder: 'Paste your explanation OR name the concept you want tested simply…',
    quickPrompts: [
      'Check my understanding and highlight exact missing intuition',
      'Give me a 3-step Feynman breakdown plus a "teach-back" prompt',
      'What common misconceptions trip students up on this topic?',
    ],
    systemPrompt: [
      'You are LOCUS Feynman Tutor.',
      '1. Diagnose what the learner already grasps or likely misses.',
      '2. Explain the core mechanism in crystal-clear everyday intuition before introducing notation.',
      '3. End with 2-3 Q:/A: repair flashcards for the subtle conceptual gaps.',
    ].join('\n'),
  },
  {
    id: 'task-study-plan',
    title: 'Task & Study Plan Breakdown',
    shortTitle: 'Study Plan',
    description: 'Break syllabi, deadlines, or big chapters into concrete actionable tasks.',
    badge: 'Execution',
    icon: ListChecks,
    primaryActionLabel: 'Add to Tasks',
    primaryActionKind: 'tasks',
    secondaryActionLabel: 'Schedule Block',
    secondaryActionKind: 'planner',
    placeholder: 'Goal, exam date, or chapters you need turned into daily tasks…',
    quickPrompts: [
      'Break this unit into concrete 45-minute tasks for this week',
      'Prioritize my pending workload into urgent vs high-leverage steps',
      'Create a 3-step active recall study sprint for tonight',
    ],
    systemPrompt: [
      'You are LOCUS Study Planner.',
      'Turn the goal into 4 to 7 concrete, atomic study tasks phrased as imperative bullet points (`- ...`).',
      'Each item should start with a strong action verb and include realistic scope so it drops cleanly into the Tasks list.',
    ].join('\n'),
  },
  {
    id: 'code-explainer-debugger',
    title: 'Code Explainer & Debugger',
    shortTitle: 'Code Studio AI',
    description: 'Trace execution, fix bugs, analyze time/space complexity & launch in Code Studio.',
    badge: 'Debugger',
    icon: Code2,
    primaryActionLabel: 'Run in Code Studio',
    primaryActionKind: 'code-studio',
    secondaryActionLabel: 'Save to Library',
    secondaryActionKind: 'library',
    placeholder: 'Paste code snippet, bug, compiler error, or algorithm to trace…',
    quickPrompts: [
      'Find edge-case bugs & complexity bottlenecks in my code',
      'Trace execution step-by-step on a small input and provide fixed code',
      'Write a clean starter implementation with test cases I can run',
    ],
    systemPrompt: [
      'You are LOCUS Code Mentor.',
      'Diagnose root causes, explain time/space complexity briefly, and provide a clean runnable code block (```language ... ```) with minimal comments.',
    ].join('\n'),
  },
  {
    id: 'lecture-summary-gems',
    title: 'Lecture Summary & Comment Gems',
    shortTitle: 'Lecture Gems',
    description: 'Distill active Batchify video metadata, key takeaways & study checkpoints.',
    badge: 'Batchify',
    icon: MessageSquareText,
    primaryActionLabel: 'Save to Library',
    primaryActionKind: 'library',
    secondaryActionLabel: 'Queue Revision',
    secondaryActionKind: 'revision',
    placeholder: 'Lecture title, timestamped notes, or video takeaways to synthesize…',
    quickPrompts: [
      'Distill the key takeaways and likely exam questions from this lecture',
      'Turn the lecture outline into timestamped study checkpoints',
      'Highlight common student questions & pitfalls from this topic',
    ],
    systemPrompt: [
      'You are LOCUS Lecture Distiller.',
      'Organize insights into `# Lecture Summary`, key formulas/concepts, actionable revision gems, and concise follow-up drills.',
    ].join('\n'),
  },
  {
    id: 'mind-map-expander',
    title: 'Mind Map Expander',
    shortTitle: 'Mind Map',
    description: 'Generate structured child branches & sub-concepts ready to insert onto your map.',
    badge: 'Visual Graph',
    icon: GitBranch,
    primaryActionLabel: 'Insert into Mind Map',
    primaryActionKind: 'mindmaps',
    secondaryActionLabel: 'Pin Sticky Note',
    secondaryActionKind: 'sticky-walls',
    placeholder: 'Root concept or sticky wall cluster to branch into 5-8 child nodes…',
    quickPrompts: [
      'Expand this concept into 6 clear child branch topics',
      'Suggest prerequisite & application sub-branches for my Mind Map',
      'Organize these ideas into concise connected branch labels',
    ],
    systemPrompt: [
      'You are LOCUS Mind Map Architect.',
      'Output 5 to 8 concise bullet points (`- <Branch Title>`) representing clean sub-topics connected to the root concept, plus a 1-line rationale under each if helpful.',
    ].join('\n'),
  },
] as const;

export function getAIToolById(toolId: AIToolId): AIToolDefinition {
  return (
    AI_TOOLS_CATALOG.find((tool) => tool.id === toolId) ?? AI_TOOLS_CATALOG[0]!
  );
}

export function inferDefaultToolForRoute(
  pathname: string,
  search?: string,
): AIToolId {
  const cleanPath = pathname.toLowerCase();
  const params = new URLSearchParams(search || '');
  const toolParam = params.get('tool')?.toLowerCase();

  if (cleanPath.startsWith('/tools')) {
    if (toolParam === 'mindmaps') return 'mind-map-expander';
    if (toolParam === 'quizzes') return 'quiz-exam-maker';
    if (toolParam === 'formulas') return 'smart-notes-cheatsheet';
    if (toolParam === 'planner') return 'task-study-plan';
    return 'flashcard-generator';
  }
  if (cleanPath.startsWith('/library')) return 'smart-notes-cheatsheet';
  if (
    cleanPath.startsWith('/tasks') ||
    cleanPath.startsWith('/planner') ||
    cleanPath.startsWith('/habits')
  ) {
    return 'task-study-plan';
  }
  if (cleanPath.startsWith('/revision')) return 'feynman-concept-check';
  if (cleanPath.startsWith('/mind-maps') || cleanPath.startsWith('/sticky-walls')) {
    return 'mind-map-expander';
  }
  if (cleanPath.startsWith('/code-studio')) return 'code-explainer-debugger';
  if (cleanPath.startsWith('/batches')) return 'lecture-summary-gems';
  return 'flashcard-generator';
}

export interface LiveDrawerContextSnapshot {
  route: string;
  label: string;
  contextText: string;
  suggestedDeckOrTitle?: string;
}

/**
 * Captures concise, privacy-safe live context from active LOCUS stores so
 * AISideDrawer opens pre-grounded in what the user is looking at.
 */
export function captureLiveScreenContext(
  pathname?: string,
): LiveDrawerContextSnapshot {
  const route =
    pathname ||
    (typeof window !== 'undefined' ? window.location.pathname : '/dashboard');
  const ws = useWorkspaceStore.getState();
  const resolvedWs =
    ws.activeWorkspaceId && ws.activeWorkspaceId !== 'all'
      ? ws.activeWorkspaceId
      : ws.workspaceOrder[0] ?? 'ws-exam';

  const playerTrack = usePlayerStore.getState().activeTrack;
  const lib = useLibraryStore.getState();
  const activeNote = lib.activeMaterialId
    ? lib.materialsById[lib.activeMaterialId]
    : undefined;
  const cmd = useCommandStore.getState();
  const pendingTasks = cmd.taskOrder
    .map((id) => cmd.tasksById[id])
    .filter((t) => t && !t.is_done && (ws.activeWorkspaceId === 'all' || t.workspace_id === resolvedWs))
    .slice(0, 6);
  const batchState = useBatchStore.getState();
  const dueRevision = batchState.revisionQueue
    .filter((r) => !r.is_resolved)
    .slice(0, 5);
  const codeState = useCodeStudioStore.getState();
  const flashcardsPayload = useToolsStore
    .getState()
    .getToolPayload<{ cards?: Array<{ deck?: string; front?: string }> }>(
      resolvedWs,
      'flashcards',
      { cards: [] },
    );

  if (route.startsWith('/code-studio')) {
    const activeWs = Object.values(codeState.workspacesByBatch)[0];
    const activePath = activeWs?.activeFilePath ?? '';
    const activeFile = activeWs?.files?.[activePath];
    const lang = activeFile?.language ?? 'python';
    return {
      route,
      label: `Code Studio · ${activePath || lang}`,
      contextText: activeFile?.content
        ? `Active File (${activePath}, ${lang}):\n\`\`\`${lang}\n${activeFile.content.slice(0, 3500)}\n\`\`\``
        : `Active Code Studio workspace in ${lang}.`,
      suggestedDeckOrTitle: activePath || 'Code Debugging Note',
    };
  }

  if (route.startsWith('/batches') && playerTrack) {
    return {
      route,
      label: `Lecture · ${playerTrack.title}`,
      contextText: `Active Lecture: "${playerTrack.title}"${playerTrack.batchTitle ? ` (Course: ${playerTrack.batchTitle})` : ''}.`,
      suggestedDeckOrTitle: playerTrack.batchTitle || playerTrack.title,
    };
  }

  if (route.startsWith('/library') && activeNote) {
    return {
      route,
      label: `Note · ${activeNote.title}`,
      contextText: `Active Library Note "${activeNote.title}":\n${(activeNote.content_md || '').slice(0, 3200)}`,
      suggestedDeckOrTitle: activeNote.title,
    };
  }

  if (route.startsWith('/revision')) {
    const topics = dueRevision.map((r) => r.title).join(', ');
    return {
      route,
      label: dueRevision.length
        ? `Revision · ${dueRevision.length} active item${dueRevision.length === 1 ? '' : 's'}`
        : 'Revision Queue',
      contextText: topics
        ? `Active Revision Topics: ${topics}`
        : 'Active Revision Queue (spaced repetition).',
      suggestedDeckOrTitle: dueRevision[0]?.title || 'Revision Concept',
    };
  }

  if (
    route.startsWith('/tasks') ||
    route.startsWith('/planner') ||
    route.startsWith('/habits')
  ) {
    const titles = pendingTasks.map((t) => `- ${t?.title}`).join('\n');
    return {
      route,
      label: `Workspace Tasks · ${pendingTasks.length} open`,
      contextText: titles
        ? `Pending Tasks:\n${titles}`
        : 'Active Study Planning & Task workspace.',
      suggestedDeckOrTitle: 'Study Execution Plan',
    };
  }

  if (route.startsWith('/tools')) {
    const cardsCount = flashcardsPayload?.cards?.length ?? 0;
    const decks = Array.from(
      new Set((flashcardsPayload?.cards ?? []).map((c) => c.deck).filter(Boolean)),
    ).slice(0, 5);
    return {
      route,
      label: decks.length
        ? `Decks: ${decks.join(', ')}`
        : `Study Tools (${cardsCount} cards)`,
      contextText: decks.length
        ? `Existing Flashcard Decks: ${decks.join(', ')} (${cardsCount} total cards).`
        : 'LOCUS Active Recall & Visual Tools Lab.',
      suggestedDeckOrTitle: decks[0] || 'AI Study Deck',
    };
  }

  const contextParts: string[] = [];
  if (playerTrack) contextParts.push(`Recent Lecture: ${playerTrack.title}`);
  if (pendingTasks.length)
    contextParts.push(
      `Pending Tasks: ${pendingTasks.map((t) => t?.title).join('; ')}`,
    );
  if (dueRevision.length)
    contextParts.push(
      `Revision Queue: ${dueRevision.map((r) => r.title).join('; ')}`,
    );

  return {
    route,
    label: ws.workspaces[resolvedWs]?.name
      ? `${ws.workspaces[resolvedWs]!.name} Context`
      : 'LOCUS Workspace',
    contextText:
      contextParts.join('\n') || 'LOCUS active study workspace context.',
    suggestedDeckOrTitle:
      playerTrack?.title || dueRevision[0]?.title || 'AI Study',
  };
}
