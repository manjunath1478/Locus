import { create } from 'zustand';
import {
  captureLiveScreenContext,
  type AIToolId,
  type LiveDrawerContextSnapshot,
} from '@/lib/ai/aiToolsCatalog';

export interface OpenAIDrawerOptions {
  toolId?: AIToolId;
  initialPrompt?: string;
  contextSnapshot?: LiveDrawerContextSnapshot | string;
  autoRun?: boolean;
}

export interface ToolSessionState {
  prompt: string;
  lastUserPrompt: string;
  output: string;
  thinking: string;
  streaming: boolean;
  modelUsed: string | undefined;
  error: string | null;
  contextSnapshot: LiveDrawerContextSnapshot | null;
  quizSelections: Record<number, number>;
}

function createEmptyToolSession(): ToolSessionState {
  return {
    prompt: '',
    lastUserPrompt: '',
    output: '',
    thinking: '',
    streaming: false,
    modelUsed: undefined,
    error: null,
    contextSnapshot: null,
    quizSelections: {},
  };
}

const INITIAL_SESSIONS: Record<AIToolId, ToolSessionState> = {
  'flashcard-generator': createEmptyToolSession(),
  'smart-notes-cheatsheet': createEmptyToolSession(),
  'quiz-exam-maker': createEmptyToolSession(),
  'feynman-concept-check': createEmptyToolSession(),
  'task-study-plan': createEmptyToolSession(),
  'code-explainer-debugger': createEmptyToolSession(),
  'lecture-summary-gems': createEmptyToolSession(),
  'mind-map-expander': createEmptyToolSession(),
};

interface AIDrawerState {
  open: boolean;
  toolId: AIToolId;
  autoRunToken: number;
  sessionsByTool: Record<AIToolId, ToolSessionState>;

  // Derived active-tool convenience fields kept synced for existing selectors
  prompt: string;
  contextSnapshot: LiveDrawerContextSnapshot | null;
  lastUserPrompt: string;
  output: string;
  thinking: string;
  streaming: boolean;
  modelUsed: string | undefined;
  error: string | null;
  quizSelections: Record<number, number>;

  openAIDrawer: (options?: OpenAIDrawerOptions) => void;
  closeAIDrawer: () => void;
  switchTool: (toolId: AIToolId) => void;
  setPrompt: (prompt: string) => void;
  setQuizSelection: (questionIdx: number, optionIdx: number) => void;
  resetQuizSelections: () => void;
  setRunState: (
    patch: Partial<{
      lastUserPrompt: string;
      output: string;
      thinking: string;
      streaming: boolean;
      modelUsed: string | undefined;
      error: string | null;
    }>,
    targetToolId?: AIToolId,
  ) => void;
  resetOutput: (targetToolId?: AIToolId) => void;
}

function syncActiveFields(toolId: AIToolId, sessionsByTool: Record<AIToolId, ToolSessionState>) {
  const active = sessionsByTool[toolId] ?? createEmptyToolSession();
  return {
    prompt: active.prompt,
    contextSnapshot: active.contextSnapshot,
    lastUserPrompt: active.lastUserPrompt,
    output: active.output,
    thinking: active.thinking,
    streaming: active.streaming,
    modelUsed: active.modelUsed,
    error: active.error,
    quizSelections: active.quizSelections,
  };
}

export const useAIDrawerStore = create<AIDrawerState>((set, get) => ({
  open: false,
  toolId: 'flashcard-generator',
  autoRunToken: 0,
  sessionsByTool: INITIAL_SESSIONS,

  ...createEmptyToolSession(),

  openAIDrawer: (options = {}) => {
    const fallbackCtx = captureLiveScreenContext();
    const resolvedCtx: LiveDrawerContextSnapshot =
      typeof options.contextSnapshot === 'string'
        ? {
            route: fallbackCtx.route,
            label: fallbackCtx.label,
            contextText: options.contextSnapshot,
            suggestedDeckOrTitle: fallbackCtx.suggestedDeckOrTitle,
          }
        : options.contextSnapshot ?? fallbackCtx;

    const state = get();
    const toolId = options.toolId ?? state.toolId;
    const prevSession = state.sessionsByTool[toolId] ?? createEmptyToolSession();
    const nextSession: ToolSessionState = {
      ...prevSession,
      contextSnapshot: resolvedCtx,
      prompt: options.initialPrompt !== undefined ? options.initialPrompt : prevSession.prompt,
      error: null,
    };
    const nextSessions = {
      ...state.sessionsByTool,
      [toolId]: nextSession,
    };

    set({
      open: true,
      toolId,
      sessionsByTool: nextSessions,
      autoRunToken: options.autoRun ? state.autoRunToken + 1 : state.autoRunToken,
      ...syncActiveFields(toolId, nextSessions),
    });
  },

  closeAIDrawer: () => set({ open: false }),

  switchTool: (toolId) =>
    set((state) => {
      const current = state.sessionsByTool[toolId] ?? createEmptyToolSession();
      const nextSessions = {
        ...state.sessionsByTool,
        [toolId]: { ...current, error: null },
      };
      return {
        toolId,
        sessionsByTool: nextSessions,
        ...syncActiveFields(toolId, nextSessions),
      };
    }),

  setPrompt: (prompt) =>
    set((state) => {
      const current = state.sessionsByTool[state.toolId] ?? createEmptyToolSession();
      const nextSessions = {
        ...state.sessionsByTool,
        [state.toolId]: { ...current, prompt },
      };
      return {
        sessionsByTool: nextSessions,
        prompt,
      };
    }),

  setQuizSelection: (questionIdx, optionIdx) =>
    set((state) => {
      const current = state.sessionsByTool[state.toolId] ?? createEmptyToolSession();
      const nextSelections = { ...current.quizSelections, [questionIdx]: optionIdx };
      const nextSessions = {
        ...state.sessionsByTool,
        [state.toolId]: { ...current, quizSelections: nextSelections },
      };
      return {
        sessionsByTool: nextSessions,
        quizSelections: nextSelections,
      };
    }),

  resetQuizSelections: () =>
    set((state) => {
      const current = state.sessionsByTool[state.toolId] ?? createEmptyToolSession();
      const nextSessions = {
        ...state.sessionsByTool,
        [state.toolId]: { ...current, quizSelections: {} },
      };
      return {
        sessionsByTool: nextSessions,
        quizSelections: {},
      };
    }),

  setRunState: (patch, targetToolId) =>
    set((state) => {
      const resolvedToolId = targetToolId ?? state.toolId;
      const current = state.sessionsByTool[resolvedToolId] ?? createEmptyToolSession();
      const updatedSession: ToolSessionState = { ...current, ...patch };
      const nextSessions = {
        ...state.sessionsByTool,
        [resolvedToolId]: updatedSession,
      };
      return {
        sessionsByTool: nextSessions,
        ...(resolvedToolId === state.toolId ? syncActiveFields(resolvedToolId, nextSessions) : {}),
      };
    }),

  resetOutput: (targetToolId) =>
    set((state) => {
      const resolvedToolId = targetToolId ?? state.toolId;
      const current = state.sessionsByTool[resolvedToolId] ?? createEmptyToolSession();
      const cleared: ToolSessionState = {
        ...current,
        prompt: '',
        output: '',
        thinking: '',
        lastUserPrompt: '',
        error: null,
        modelUsed: undefined,
        quizSelections: {},
      };
      const nextSessions = {
        ...state.sessionsByTool,
        [resolvedToolId]: cleared,
      };
      return {
        sessionsByTool: nextSessions,
        ...(resolvedToolId === state.toolId ? syncActiveFields(resolvedToolId, nextSessions) : {}),
      };
    }),
}));

export function openAIDrawer(options?: OpenAIDrawerOptions): void {
  useAIDrawerStore.getState().openAIDrawer(options);
}

export function closeAIDrawer(): void {
  useAIDrawerStore.getState().closeAIDrawer();
}
