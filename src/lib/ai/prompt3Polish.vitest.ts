import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { inferDefaultToolForRoute } from './aiToolsCatalog';
import { useAIDrawerStore } from '@/stores/aiDrawerStore';

const rootDir = process.cwd();

describe('Prompt 3 Final Apple Polish contracts', () => {
  it('removes global AIToolsHub launcher references from barrel, Dashboard, AI Studio, and Spotlight', () => {
    const barrel = fs.readFileSync(
      path.join(rootDir, 'src/components/ai-drawer/index.ts'),
      'utf8',
    );
    const dashboard = fs.readFileSync(path.join(rootDir, 'src/pages/Dashboard.tsx'), 'utf8');
    const aiWelcome = fs.readFileSync(
      path.join(rootDir, 'src/components/ai-studio/AIWelcomeStage.tsx'),
      'utf8',
    );
    const spotlight = fs.readFileSync(
      path.join(rootDir, 'src/components/ai/SpotlightAIBar.tsx'),
      'utf8',
    );

    expect(barrel).not.toContain('AIToolsHub');
    expect(dashboard).not.toContain('AIToolsHub');
    expect(aiWelcome).not.toContain('AIToolsHub');
    expect(spotlight).not.toContain('openAIDrawer');
    expect(fs.existsSync(path.join(rootDir, 'src/components/ai-drawer/AIToolsHub.tsx'))).toBe(
      false,
    );
  });

  it('locks AISideDrawer header without multi-tool switcher dropdown and enforces page-scoped labels', () => {
    const drawer = fs.readFileSync(
      path.join(rootDir, 'src/components/ai-drawer/AISideDrawer.tsx'),
      'utf8',
    );
    const triggerBtn = fs.readFileSync(
      path.join(rootDir, 'src/components/ai-drawer/AIToolsTriggerButton.tsx'),
      'utf8',
    );

    expect(drawer).not.toContain('ai-drawer-tool-switcher');
    expect(drawer).not.toContain('AI_TOOLS_CATALOG');
    expect(triggerBtn).toContain('Flashcard AI');
    expect(triggerBtn).toContain('Notes AI');
    expect(triggerBtn).toContain('Plan / Task AI');
    expect(triggerBtn).toContain('Quiz / Feynman AI');
    expect(triggerBtn).toContain('Code Debug / Explain AI');
    expect(triggerBtn).toContain('Mind Map AI');
    expect(triggerBtn).toContain('Lecture AI');

    expect(inferDefaultToolForRoute('/flashcards')).toBe('flashcard-generator');
    expect(inferDefaultToolForRoute('/library')).toBe('smart-notes-cheatsheet');
    expect(inferDefaultToolForRoute('/tasks')).toBe('task-study-plan');
    expect(inferDefaultToolForRoute('/planner')).toBe('task-study-plan');
    expect(inferDefaultToolForRoute('/revision')).toBe('feynman-concept-check');
    expect(inferDefaultToolForRoute('/code-studio')).toBe('code-explainer-debugger');
    expect(inferDefaultToolForRoute('/tools', '?tool=mindmaps')).toBe('mind-map-expander');
    expect(inferDefaultToolForRoute('/mind-maps')).toBe('mind-map-expander');
    expect(inferDefaultToolForRoute('/batches/demo')).toBe('lecture-summary-gems');
  });

  it('applies Warm-Alabaster Light Mode tokens and 90% Light Liquid Glass cap cleanly', () => {
    const indexCss = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');
    const themesCss = fs.readFileSync(path.join(rootDir, 'src/theme/themes.css'), 'utf8');

    expect(indexCss).toContain('rgba(253, 252, 248, 0.90)');
    expect(indexCss).toContain('blur(14px)');
    expect(themesCss).toContain('#F7F5EE');
    expect(themesCss).toContain('#FDFCF8');
    expect(themesCss).toContain('#1C1917');
  });

  it('keeps prompt, output, error, and quiz selections strictly isolated per AI tool in the AI Tools Hub', () => {
    const store = useAIDrawerStore;
    store.getState().openAIDrawer({ toolId: 'flashcard-generator', initialPrompt: 'Heap sort cards' });
    store.getState().setRunState({ output: 'Flashcards ready' }, 'flashcard-generator');

    store.getState().switchTool('quiz-exam-maker');
    expect(store.getState().prompt).toBe('');
    expect(store.getState().output).toBe('');

    store.getState().setPrompt('OS scheduling MCQ');
    store.getState().setRunState({ output: 'Q1. Round Robin' }, 'quiz-exam-maker');
    store.getState().setQuizSelection(0, 2);

    store.getState().switchTool('flashcard-generator');
    expect(store.getState().prompt).toBe('Heap sort cards');
    expect(store.getState().output).toBe('Flashcards ready');
    expect(store.getState().quizSelections).toEqual({});

    store.getState().switchTool('quiz-exam-maker');
    expect(store.getState().prompt).toBe('OS scheduling MCQ');
    expect(store.getState().output).toBe('Q1. Round Robin');
    expect(store.getState().quizSelections).toEqual({ 0: 2 });

    store.getState().resetOutput('quiz-exam-maker');
    expect(store.getState().output).toBe('');
    store.getState().switchTool('flashcard-generator');
    expect(store.getState().output).toBe('Flashcards ready');
  });
});
