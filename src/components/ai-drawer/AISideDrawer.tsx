import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  ArrowUpRight,
  BookmarkCheck,
  Check,
  Copy,
  FileText,
  Link2,
  Paperclip,
  Play,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AIMathMarkdown } from '@/components/ai-studio/AIMathMarkdown';
import { LumiAvatarStage } from '@/components/lumi/avatars/LumiAvatarStage';
import {
  AppleButton,
  AppleTextarea,
} from '@/components/ui/apple';
import {
  getAIToolById,
  type AIToolSaveActionKind,
} from '@/lib/ai/aiToolsCatalog';
import { AiStreamAbortedError, streamAiDetailed } from '@/lib/ai/client';
import {
  extractFlashcardsFromMarkdown,
  extractMindMapLabels,
  extractQuizzesFromMarkdown,
  extractTasksFromMarkdown,
  saveToFlashcards,
  saveToLibraryNote,
  saveToMindMapNodes,
  saveToPlannerBlock,
  saveToQuizzes,
  saveToRevision,
  saveToStickyWall,
  saveToTasks,
  toastSaveToLocusResult,
  type SaveToLocusResult,
} from '@/lib/ai/saveToLocusTools';
import {
  buildEphemeralContextPrompt,
  extractUrlsFromText,
  fetchLinkAttachment,
  parseEphemeralFile,
} from '@/features/ai-playground/ephemeralFileParser';
import type { EphemeralAttachment } from '@/features/ai-playground/types';
import { normalizeUnifiedLanguage } from '@/lib/code-studio/engineRouter';
import { queueSnippet } from '@/lib/lumi/codeBridge';
import { prepareRoute } from '@/lib/lumi/navigation';
import { queueStudyRequest } from '@/lib/studyRequest';
import { cn } from '@/lib/utils';
import { useAIDrawerStore } from '@/stores/aiDrawerStore';
import { useCodeStudioStore } from '@/stores/useCodeStudioStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

/**
 * In-page Slide-Over AI Sidebar (`AISideDrawer`):
 * - Desktop (`md+`): 420px spring Liquid Glass right sidebar keeping active page visible.
 * - Mobile (`< md`): iOS Bottom Sheet (`max-h-[82dvh]`) with grabber pill.
 * Also handles global `'locus:navigate'` events dispatched by `toastSaveToLocusResult`.
 */
export function AISideDrawer() {
  const navigate = useNavigate();
  const prefersReduced = useReducedMotion();

  const open = useAIDrawerStore((s) => s.open);
  const toolId = useAIDrawerStore((s) => s.toolId);
  const prompt = useAIDrawerStore((s) => s.prompt);
  const contextSnapshot = useAIDrawerStore((s) => s.contextSnapshot);
  const autoRunToken = useAIDrawerStore((s) => s.autoRunToken);
  const lastUserPrompt = useAIDrawerStore((s) => s.lastUserPrompt);
  const output = useAIDrawerStore((s) => s.output);
  const thinking = useAIDrawerStore((s) => s.thinking);
  const streaming = useAIDrawerStore((s) => s.streaming);
  const error = useAIDrawerStore((s) => s.error);
  const quizSelections = useAIDrawerStore((s) => s.quizSelections);

  const closeAIDrawer = useAIDrawerStore((s) => s.closeAIDrawer);
  const setPrompt = useAIDrawerStore((s) => s.setPrompt);
  const setQuizSelection = useAIDrawerStore((s) => s.setQuizSelection);
  const resetQuizSelections = useAIDrawerStore((s) => s.resetQuizSelections);
  const setRunState = useAIDrawerStore((s) => s.setRunState);
  const resetOutput = useAIDrawerStore((s) => s.resetOutput);

  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const openSnippet = useCodeStudioStore((s) => s.openSnippet);

  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [itemCount, setItemCount] = useState<5 | 8 | 12>(8);
  const [depthMode, setDepthMode] = useState<'quick' | 'exam' | 'deep'>('exam');
  const [attachments, setAttachments] = useState<EphemeralAttachment[]>([]);
  const [linkInputOpen, setLinkInputOpen] = useState(false);
  const [linkDraft, setLinkDraft] = useState('');
  const [attaching, setAttaching] = useState(false);
  const [attachError, setAttachError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const lastAutoTokenRef = useRef<number>(0);

  const activeTool = useMemo(() => getAIToolById(toolId), [toolId]);
  const supportsCount = useMemo(
    () => ['flashcard-generator', 'quiz-exam-maker', 'task-extractor', 'mindmap-architect'].includes(toolId),
    [toolId],
  );

  const navigateSafely = useCallback(
    (href: string) => {
      prepareRoute(href);
      void navigate({ href });
    },
    [navigate],
  );

  // Listen for toast [View] navigation from utility modules without direct Router handle
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleNav = (e: Event) => {
      const path = (e as CustomEvent<{ path?: string }>).detail?.path;
      if (path) {
        prepareRoute(path);
        void navigate({ href: path });
      }
    };
    window.addEventListener('locus:navigate', handleNav);
    return () => window.removeEventListener('locus:navigate', handleNav);
  }, [navigate]);

  // Escape closes the drawer
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAIDrawer();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, closeAIDrawer]);

  const runTool = useCallback(
    async (overridePrompt?: string) => {
      const targetToolId = toolId;
      const userPrompt = (overridePrompt ?? prompt).trim();
      const basePrompt =
        userPrompt || activeTool.quickPrompts[0] || `Help with ${activeTool.title}`;
      const depthHint =
        depthMode === 'quick'
          ? 'Keep it concise and high-signal.'
          : depthMode === 'deep'
            ? 'Include intuition, worked edge cases, and common exam traps.'
            : 'Format for university exam mastery with crisp definitions and key distinctions.';
      const countHint = supportsCount ? ` Generate ${itemCount} well-structured items.` : '';
      const effectivePrompt = `${basePrompt}

[Preferences: ${depthHint}${countHint}]`;
      if (streaming) return;

      abortRef.current?.abort('superseded');
      const controller = new AbortController();
      abortRef.current = controller;
      resetQuizSelections();
      setRunState(
        {
          lastUserPrompt: effectivePrompt,
          output: '',
          thinking: '',
          streaming: true,
          error: null,
          modelUsed: undefined,
        },
        targetToolId,
      );

      const contextSection = contextSnapshot?.contextText
        ? `\n\n[Live Screen Context: ${contextSnapshot.label}]\n${contextSnapshot.contextText}`
        : '';

      const pastedUrls = extractUrlsFromText(effectivePrompt).filter(
        (url) => !attachments.some((a) => a.url === url),
      );
      const autoLinks = pastedUrls.length
        ? (await Promise.all(pastedUrls.map((u) => fetchLinkAttachment(u).catch(() => null)))).filter(
            (item): item is EphemeralAttachment => Boolean(item),
          )
        : [];
      const ephemeral = buildEphemeralContextPrompt([...attachments, ...autoLinks], effectivePrompt);
      const attachmentSection = ephemeral.textContext ? `\n\n${ephemeral.textContext}` : '';
      const fullUserText = `${effectivePrompt}${contextSection}${attachmentSection}`;
      const userContent =
        ephemeral.imageUrls.length > 0
          ? [
              { type: 'text' as const, text: fullUserText },
              ...ephemeral.imageUrls.map((url) => ({
                type: 'image_url' as const,
                image_url: { url },
              })),
            ]
          : fullUserText;

      let accOutput = '';
      let accThinking = '';

      try {
        const res = await streamAiDetailed(
          [
            { role: 'system', content: activeTool.systemPrompt },
            {
              role: 'user',
              content: userContent,
            },
          ],
          {
            mode: ephemeral.imageUrls.length > 0 ? 'standard' : 'fast',
            temperature: 0.4,
            signal: controller.signal,
            onModelUsed: (m) => setRunState({ modelUsed: m }, targetToolId),
            onThinkingToken: (t) => {
              accThinking += t;
              setRunState({ thinking: accThinking }, targetToolId);
            },
            onToken: (t) => {
              accOutput += t;
              setRunState({ output: accOutput }, targetToolId);
            },
          },
        );
        setRunState(
          {
            output: res.content || accOutput,
            thinking: res.thinking || accThinking,
            streaming: false,
            modelUsed: res.modelUsed,
          },
          targetToolId,
        );
      } catch (err) {
        if (err instanceof AiStreamAbortedError || controller.signal.aborted) {
          setRunState(
            {
              output:
                err instanceof AiStreamAbortedError
                  ? err.partialContent
                  : accOutput,
              streaming: false,
            },
            targetToolId,
          );
        } else {
          setRunState(
            {
              streaming: false,
              error:
                err instanceof Error
                  ? err.message
                  : 'AI Gateway could not complete the request.',
            },
            targetToolId,
          );
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [toolId, prompt, streaming, activeTool, contextSnapshot, attachments, setRunState, resetQuizSelections, depthMode, itemCount, supportsCount],
  );

  // Trigger auto-run when opened with `autoRun: true`
  useEffect(() => {
    if (!open || autoRunToken === 0) return;
    if (autoRunToken !== lastAutoTokenRef.current) {
      lastAutoTokenRef.current = autoRunToken;
      void runTool();
    }
  }, [open, autoRunToken, runTool]);

  const parsedFlashcards = useMemo(() => {
    if (!output.trim()) return [];
    if (
      toolId !== 'flashcard-generator' &&
      toolId !== 'feynman-concept-check' &&
      toolId !== 'smart-notes-cheatsheet'
    ) {
      return [];
    }
    return extractFlashcardsFromMarkdown(
      output,
      contextSnapshot?.suggestedDeckOrTitle || 'AI Study Deck',
    );
  }, [output, toolId, contextSnapshot]);

  const parsedQuiz = useMemo(() => {
    if (!output.trim() || toolId !== 'quiz-exam-maker') return [];
    return extractQuizzesFromMarkdown(output);
  }, [output, toolId]);

  const parsedTasks = useMemo(() => {
    if (!output.trim() || toolId !== 'task-study-plan') return [];
    return extractTasksFromMarkdown(output, lastUserPrompt);
  }, [output, toolId, lastUserPrompt]);

  const parsedMindMapNodes = useMemo(() => {
    if (!output.trim() || toolId !== 'mind-map-expander') return [];
    return extractMindMapLabels(output);
  }, [output, toolId]);

  const dynamicPrimaryLabel = useMemo(() => {
    if (toolId === 'flashcard-generator' && parsedFlashcards.length > 0) {
      return `Save ${parsedFlashcards.length} Cards to Flashcards`;
    }
    if (toolId === 'task-study-plan' && parsedTasks.length > 0) {
      return `Add ${parsedTasks.length} Task${parsedTasks.length === 1 ? '' : 's'} to Tasks`;
    }
    if (toolId === 'mind-map-expander' && parsedMindMapNodes.length > 0) {
      return `Insert ${parsedMindMapNodes.length} Nodes to Mind Map`;
    }
    if (toolId === 'quiz-exam-maker') {
      const wrongIndices = parsedQuiz
        .map((q, i) =>
          quizSelections[i] !== undefined && quizSelections[i] !== q.correctIndex
            ? i
            : -1,
        )
        .filter((i) => i >= 0);
      if (wrongIndices.length > 0) {
        return `Save ${wrongIndices.length} Weak Topic${wrongIndices.length === 1 ? '' : 's'} to Revision`;
      }
      if (parsedQuiz.length > 0) {
        return `Save ${parsedQuiz.length} Questions to Quiz Builder`;
      }
    }
    return activeTool.primaryActionLabel;
  }, [
    toolId,
    parsedFlashcards.length,
    parsedTasks.length,
    parsedMindMapNodes.length,
    parsedQuiz,
    quizSelections,
    activeTool.primaryActionLabel,
  ]);

  const executeSaveKind = async (kind: AIToolSaveActionKind) => {
    if (!output.trim() || saving) return;
    setSaving(true);
    const titleFallback =
      contextSnapshot?.suggestedDeckOrTitle ||
      lastUserPrompt.slice(0, 72) ||
      activeTool.title;

    try {
      let res: SaveToLocusResult;
      switch (kind) {
        case 'flashcards':
          res = await saveToFlashcards({
            workspaceId: activeWorkspaceId,
            deckTitle: titleFallback,
            rawMarkdown: output,
          });
          break;
        case 'library':
          res = await saveToLibraryNote({
            workspaceId: activeWorkspaceId,
            title: titleFallback,
            content: output,
          });
          break;
        case 'tasks':
          res = await saveToTasks({
            workspaceId: activeWorkspaceId,
            rawMarkdown: output,
            fallbackTitle: titleFallback,
          });
          break;
        case 'planner':
          res = await saveToPlannerBlock({
            workspaceId: activeWorkspaceId,
            title: titleFallback,
            subject: activeTool.shortTitle,
          });
          break;
        case 'mindmaps':
          res = await saveToMindMapNodes({
            workspaceId: activeWorkspaceId,
            rootTopic: titleFallback,
            rawMarkdown: output,
          });
          break;
        case 'sticky-walls':
          res = await saveToStickyWall({
            workspaceId: activeWorkspaceId,
            content: output.slice(0, 600),
          });
          break;
        case 'code-studio': {
          const codeMatch = /```([\w+-]*)\n([\s\S]*?)```/.exec(output);
          const lang = normalizeUnifiedLanguage(codeMatch?.[1] || 'python');
          const snippet = codeMatch?.[2] || output;
          openSnippet({
            language: lang,
            code: snippet,
            title: titleFallback,
            autoRun: false,
          });
          queueSnippet(lang, snippet);
          closeAIDrawer();
          navigateSafely('/code-studio');
          return;
        }
        case 'revision':
        default: {
          if (toolId === 'quiz-exam-maker' && parsedQuiz.length > 0) {
            const missed = parsedQuiz.filter(
              (q, i) =>
                quizSelections[i] !== undefined &&
                quizSelections[i] !== q.correctIndex,
            );
            if (missed.length > 0) {
              res = await saveToRevision({
                workspaceId: activeWorkspaceId,
                topic: missed.map((m) => m.prompt).join(' · ').slice(0, 120),
                notes: missed
                  .map(
                    (m) =>
                      `Q: ${m.prompt} (Correct: ${m.options[m.correctIndex]})`,
                  )
                  .join('\n'),
              });
            } else {
              res = await saveToQuizzes({
                workspaceId: activeWorkspaceId,
                quizTitle: titleFallback,
                questions: parsedQuiz,
              });
            }
          } else {
            res = await saveToRevision({
              workspaceId: activeWorkspaceId,
              topic: titleFallback,
              notes: output,
            });
          }
          break;
        }
      }
      toastSaveToLocusResult(res, navigateSafely);
    } finally {
      setSaving(false);
    }
  };

  const handleExpandToStudio = () => {
    const draft = [
      lastUserPrompt || prompt.trim() || `Help me with ${activeTool.title}`,
      output.trim() ? `\n\nDraft generated in ${activeTool.title}:\n${output.trim()}` : '',
      contextSnapshot?.contextText ? `\n\nContext (${contextSnapshot.label}):\n${contextSnapshot.contextText}` : '',
    ]
      .filter(Boolean)
      .join('');
    const token = queueStudyRequest(draft);
    closeAIDrawer();
    prepareRoute('/ai-studio');
    void navigate({
      to: '/ai-studio',
      search: { studyAction: token },
    });
  };

  const handleCopy = async () => {
    if (!output.trim()) return;
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // Ignore clipboard denials
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runTool();
  };

  const ActiveIcon = activeTool.icon;

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Mobile + iPadOS Tablet backdrop so desktop workspace stays clickable */}
          <motion.div
            aria-hidden="true"
            initial={prefersReduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={closeAIDrawer}
            className="fixed inset-0 z-[91] bg-black/45 lg:hidden"
          />

          <motion.aside
            role="complementary"
            aria-label="In-page AI Assistant Drawer"
            data-testid="ai-side-drawer"
            data-locked-tool={toolId}
            initial={
              prefersReduced
                ? false
                : { opacity: 0, x: 24, y: 12 }
            }
            animate={{ opacity: 1, x: 0, y: 0 }}
            exit={
              prefersReduced
                ? undefined
                : { opacity: 0, x: 24, y: 12 }
            }
            transition={
              prefersReduced
                ? { duration: 0.01 }
                : { type: 'spring', stiffness: 410, damping: 34, mass: 0.85 }
            }
            className={cn(
              'liquid-glass fixed inset-x-0 bottom-0 z-[92] flex max-h-[84dvh] flex-col overflow-hidden',
              'rounded-t-locus-lg',
              'md:inset-x-auto md:top-[var(--top-hud-h,56px)] md:right-0 md:bottom-0 md:max-h-none md:w-[420px] md:max-w-[92vw]',
              'md:rounded-t-none md:rounded-l-locus-lg md:border-t-0 md:border-l',
            )}
          >
            {/* Mobile iOS grabber pill */}
            <div className="flex justify-center pt-2 pb-1 md:hidden">
              <span
                aria-hidden="true"
                className="h-1 w-10 rounded-full bg-[var(--text-muted)]/35"
              />
            </div>

            {/* Locked Page-Scoped Header — full title visible without awkward truncation */}
            <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <LumiAvatarStage
                  size="hud"
                  interactive={false}
                  eventOverride={streaming ? 'ai_thinking' : undefined}
                />
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-locus-sm bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                  <ActiveIcon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-display text-sm font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                    {activeTool.title}
                  </h2>
                  <span className="mt-0.5 inline-flex rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-primary)]">
                    {activeTool.badge}
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <AppleButton
                  variant="ghost"
                  size="sm"
                  data-testid="ai-drawer-expand-btn"
                  onClick={handleExpandToStudio}
                  rightIcon={<ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />}
                  title="Open full AI Studio"
                >
                  <span>Studio</span>
                </AppleButton>
                <AppleButton
                  variant="tonal"
                  size="sm"
                  iconOnly
                  data-testid="ai-drawer-close-btn"
                  aria-label="Close AI drawer"
                  onClick={closeAIDrawer}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </AppleButton>
              </div>
            </header>

            {/* Drawer Body */}
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3.5">
              {/* Concise Page-Scoped Description & Context badge */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                  {activeTool.description}
                </p>
                {contextSnapshot?.label && (
                  <span
                    data-testid="ai-drawer-context-pill"
                    className="inline-flex max-w-full items-center gap-1 rounded-locus-xs border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-primary)]"
                  >
                    <Sparkles className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{contextSnapshot.label}</span>
                  </span>
                )}
              </div>

              {/* Quick Prompts */}
              <div className="flex flex-wrap gap-1.5">
                {activeTool.quickPrompts.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={streaming}
                    onClick={() => {
                      setPrompt(chip);
                      void runTool(chip);
                    }}
                    className="cursor-pointer rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 py-1 text-left text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--accent-border)] hover:text-[var(--text-primary)] disabled:opacity-45 outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
                  >
                    {chip}
                  </button>
                ))}
              </div>

              {/* Smart Tool Controls: Depth & Item Count */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px]">
                <div className="flex items-center gap-1">
                  <span className="mr-1 text-[10px] font-semibold text-[var(--text-muted)] uppercase">Depth</span>
                  {([
                    { id: 'quick', label: 'Quick' },
                    { id: 'exam', label: 'Exam' },
                    { id: 'deep', label: 'Deep' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDepthMode(opt.id)}
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[10px] font-semibold transition',
                        depthMode === opt.id
                          ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {supportsCount && (
                  <div className="flex items-center gap-1">
                    <span className="mr-0.5 text-[10px] font-semibold text-[var(--text-muted)] uppercase">Items</span>
                    {([5, 8, 12] as const).map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setItemCount(n)}
                        className={cn(
                          'rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums transition',
                          itemCount === n
                            ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                        )}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Input Form with File / PDF / Image / Link Attachments */}
              <form onSubmit={handleSubmit} className="space-y-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,.txt,.md,.csv,.json,.ts,.tsx,.js,.jsx,.py,.c,.cpp,.java"
                  className="hidden"
                  onChange={(e) => {
                    const files = Array.from(e.target.files ?? []);
                    e.target.value = '';
                    if (!files.length) return;
                    setAttaching(true);
                    setAttachError(null);
                    void Promise.all(
                      files.map(async (f) => {
                        try {
                          return await parseEphemeralFile(f);
                        } catch (err) {
                          setAttachError(err instanceof Error ? err.message : `Could not attach ${f.name}`);
                          return null;
                        }
                      }),
                    )
                      .then((parsed) => {
                        const valid = parsed.filter((x): x is EphemeralAttachment => Boolean(x));
                        if (valid.length) setAttachments((prev) => [...prev, ...valid]);
                      })
                      .finally(() => setAttaching(false));
                  }}
                />

                {attachments.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {attachments.map((att) => (
                      <span
                        key={att.id}
                        className="inline-flex max-w-full items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent-primary)]"
                      >
                        {att.type === 'link' ? (
                          <Link2 className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <FileText className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                        )}
                        <span className="truncate max-w-[160px]">{att.name}</span>
                        <button
                          type="button"
                          aria-label={`Remove ${att.name}`}
                          onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                          className="ml-0.5 rounded-full p-0.5 hover:bg-black/10"
                        >
                          <X className="h-2.5 w-2.5" aria-hidden="true" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {linkInputOpen && (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="url"
                      value={linkDraft}
                      onChange={(e) => setLinkDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const trimmed = linkDraft.trim();
                          if (!trimmed || attaching) return;
                          setAttaching(true);
                          setAttachError(null);
                          void fetchLinkAttachment(trimmed)
                            .then((att) => {
                              setAttachments((prev) => [...prev, att]);
                              setLinkDraft('');
                              setLinkInputOpen(false);
                            })
                            .catch(() => setAttachError('Enter a valid URL (e.g. https://...)'))
                            .finally(() => setAttaching(false));
                        }
                      }}
                      placeholder="Paste YouTube, Wikipedia, or article URL…"
                      className="h-8 flex-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
                    />
                    <AppleButton
                      type="button"
                      variant="tonal"
                      size="sm"
                      disabled={attaching || !linkDraft.trim()}
                      onClick={() => {
                        const trimmed = linkDraft.trim();
                        if (!trimmed || attaching) return;
                        setAttaching(true);
                        setAttachError(null);
                        void fetchLinkAttachment(trimmed)
                          .then((att) => {
                            setAttachments((prev) => [...prev, att]);
                            setLinkDraft('');
                            setLinkInputOpen(false);
                          })
                          .catch(() => setAttachError('Enter a valid URL (e.g. https://...)'))
                          .finally(() => setAttaching(false));
                      }}
                    >
                      {attaching ? 'Reading…' : 'Add'}
                    </AppleButton>
                  </div>
                )}

                {attachError && (
                  <p className="text-[10px] text-rose-400">{attachError}</p>
                )}

                <AppleTextarea
                  rows={2}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void runTool();
                    }
                  }}
                  placeholder={activeTool.placeholder}
                  aria-label="AI tool prompt"
                  data-testid="ai-drawer-prompt-input"
                />
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={attaching || streaming}
                      onClick={() => fileInputRef.current?.click()}
                      title="Attach PDF, DOCX, image, or code file"
                      className="inline-flex h-7 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--accent-border)] hover:text-[var(--text-primary)] disabled:opacity-45"
                    >
                      <Paperclip className="h-3 w-3" aria-hidden="true" />
                      <span>{attaching ? 'Reading…' : 'File'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={attaching || streaming}
                      onClick={() => setLinkInputOpen((v) => !v)}
                      title="Attach YouTube or web link"
                      className={cn(
                        'inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium transition disabled:opacity-45',
                        linkInputOpen
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      <Link2 className="h-3 w-3" aria-hidden="true" />
                      <span>Link</span>
                    </button>
                  </div>
                  {streaming ? (
                    <AppleButton
                      variant="destructive"
                      size="sm"
                      onClick={() => abortRef.current?.abort('user-stop')}
                      leftIcon={<Square className="h-3 w-3 fill-current" aria-hidden="true" />}
                    >
                      Stop
                    </AppleButton>
                  ) : (
                    <AppleButton
                      type="submit"
                      variant="primary"
                      size="sm"
                      data-testid="ai-drawer-run-btn"
                      leftIcon={<Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />}
                    >
                      Generate
                    </AppleButton>
                  )}
                </div>
              </form>

              {error && (
                <div className="rounded-locus-sm border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 [[data-mode=extra-dark]_&]:text-rose-300">
                  {error}
                </div>
              )}

              {!streaming && !output && !thinking && !error && (
                <div
                  data-testid="ai-drawer-ready-card"
                  className="space-y-2.5 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/55 p-3.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text-primary)]">
                      Ready to build {activeTool.shortTitle}
                    </span>
                    <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                      1-tap Save included
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                    Pick a starter prompt above or type your topic. Once generated, you can copy or save directly into your LOCUS workspace without leaving this page.
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
                    <span className="rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono">
                      Enter
                    </span>
                    <span>to generate</span>
                    <span aria-hidden="true">·</span>
                    <span className="rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono">
                      Shift + Enter
                    </span>
                    <span>new line</span>
                  </div>
                </div>
              )}

              {(streaming || output || thinking) && (
                <div
                  data-testid="ai-drawer-output"
                  className="space-y-3 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/75 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[var(--accent-primary)]">
                      {streaming ? 'Streaming response…' : activeTool.shortTitle}
                    </span>
                    {output && !streaming && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleCopy()}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-locus-xs px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
                        >
                          {copied ? (
                            <Check className="h-3 w-3 text-emerald-500" aria-hidden="true" />
                          ) : (
                            <Copy className="h-3 w-3" aria-hidden="true" />
                          )}
                          <span>{copied ? 'Copied' : 'Copy'}</span>
                        </button>
                        <button
                          type="button"
                          data-testid="ai-drawer-clear-btn"
                          onClick={() => resetOutput(toolId)}
                          className="inline-flex cursor-pointer items-center rounded-locus-xs px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>

                  {thinking && (
                    <p className="rounded-locus-xs bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] text-[var(--text-muted)]">
                      {thinking}
                    </p>
                  )}

                  <AIMathMarkdown content={output || '…'} />

                  {/* Interactive MCQ Quiz Scorer for Quiz & Exam Maker */}
                  {!streaming && toolId === 'quiz-exam-maker' && parsedQuiz.length > 0 && (
                    <div
                      data-testid="ai-drawer-interactive-quiz"
                      className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-primary)]">
                        <span>Interactive Check</span>
                        <span className="font-mono tabular-nums text-[var(--accent-primary)]">
                          {
                            parsedQuiz.filter(
                              (q, idx) => quizSelections[idx] === q.correctIndex,
                            ).length
                          }{' '}
                          / {parsedQuiz.length}
                        </span>
                      </div>
                      {parsedQuiz.map((q, qIdx) => {
                        const chosen = quizSelections[qIdx];
                        const answered = chosen !== undefined;
                        return (
                          <div
                            key={`${q.prompt}-${qIdx}`}
                            className="space-y-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5"
                          >
                            <p className="text-xs font-medium text-[var(--text-primary)]">
                              {qIdx + 1}. {q.prompt}
                            </p>
                            <div className="grid grid-cols-1 gap-1">
                              {q.options.map((opt, optIdx) => {
                                const isPicked = chosen === optIdx;
                                const isRight = q.correctIndex === optIdx;
                                return (
                                  <button
                                    key={optIdx}
                                    type="button"
                                    onClick={() => setQuizSelection(qIdx, optIdx)}
                                    className={cn(
                                      'cursor-pointer rounded-locus-xs border px-2.5 py-1.5 text-left text-[11px] transition',
                                      !answered &&
                                        'border-[var(--border-subtle)] hover:border-[var(--accent-border)]',
                                      answered &&
                                        isRight &&
                                        'border-emerald-500/50 bg-emerald-500/12 font-semibold text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-300',
                                      answered &&
                                        isPicked &&
                                        !isRight &&
                                        'border-rose-500/50 bg-rose-500/12 text-rose-700 [[data-mode=extra-dark]_&]:text-rose-300',
                                      answered &&
                                        !isRight &&
                                        !isPicked &&
                                        'border-[var(--border-subtle)] opacity-70',
                                    )}
                                  >
                                    {String.fromCharCode(65 + optIdx)}. {opt}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Verified 1-Click Save Action Footer */}
            {output.trim() && !streaming && (
              <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                {activeTool.secondaryActionLabel && activeTool.secondaryActionKind && (
                  <AppleButton
                    variant="tonal"
                    size="sm"
                    disabled={saving}
                    onClick={() => void executeSaveKind(activeTool.secondaryActionKind!)}
                  >
                    {activeTool.secondaryActionLabel}
                  </AppleButton>
                )}
                <AppleButton
                  variant="primary"
                  size="sm"
                  loading={saving}
                  data-testid="ai-drawer-primary-save-btn"
                  className="ml-auto"
                  leftIcon={<BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => void executeSaveKind(activeTool.primaryActionKind)}
                >
                  {dynamicPrimaryLabel}
                </AppleButton>
              </footer>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
