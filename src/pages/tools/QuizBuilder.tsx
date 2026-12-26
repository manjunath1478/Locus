import {micro} from '@/lib/studyPulse'
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  FolderPlus,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Timer,
  Trash2,
} from 'lucide-react';
import { StudyVibeRecallModal } from '@/components/ai/StudyVibeRecallModal';
import { ToolCollectionBar } from '@/components/tools/ToolCollectionBar';
import {
  UniverseScopePill,
  UniverseScopeSelector,
} from '@/components/tools/UniverseScopeControl';
import {
  ImportExportActions,
  SmartModuleEmptyState,
} from '@/components/ui/ImportExportActions';
import type { SmartImportCommitPayload } from '@/components/ui/SmartAiImportModal';
import { FlowButton } from '@/components/ui/FlowButton';
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';
import { isItemVisibleInUniverse, type UniverseScope } from '@/features/universe/universeUtils';
import { useToolCollections } from '@/hooks/useToolCollections';
import {
  resolveToolWorkspaceId,
  TOOL_COLLECTION_META,
  updateTargetWorkspaceCollectionPayload,
} from '@/lib/toolCollections';
import { cn } from '@/lib/utils';
import { useUniverseStore } from '@/stores/useUniverseStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { exportJsonBackup } from '@/utils/smartImportParser';

interface QuizQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  universeScope?: UniverseScope;
}

interface QuizPayload {
  questions: QuizQuestion[];
}

const STARTER_QUIZ: QuizPayload = {
  questions: [
    {
      id: 'q-1',
      prompt: 'If a 3×3 matrix A has eigenvalues 2, -1, and 5, what is det(A)?',
      options: ['6', '-10', '10', '0'],
      correctIndex: 1,
    },
    {
      id: 'q-2',
      prompt: 'Which data structure guarantees O(log n) worst-case search and insertion?',
      options: ['Hash Table', 'Unsorted Array', 'Red-Black Tree', 'Singly Linked List'],
      correctIndex: 2,
    },
  ],
};

const EMPTY_QUIZ: QuizPayload = { questions: [] };

export default function QuizBuilderTool() {
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const activeUniverse = useUniverseStore((s) => s.activeUniverse);

  const {
    collections,
    activeCollection,
    activePayload,
    isLoading,
    selectCollection,
    createCollection,
    renameCollection,
    duplicateCollection,
    deleteCollection,
    updateCollectionScope,
    saveActivePayload,
    hiddenCount,
    showOtherUniverse,
    setShowOtherUniverse,
  } = useToolCollections<QuizPayload>({
    toolType: 'quizzes',
    starterPayload: STARTER_QUIZ,
    emptyPayload: EMPTY_QUIZ,
  });

  const questions = Array.isArray(activePayload?.questions) ? activePayload.questions : [];
  const visibleQuestions = questions.filter((q) =>
    isItemVisibleInUniverse(q.universeScope, activeUniverse),
  );

  const [mode, setMode] = useState<'build' | 'play' | 'review'>('build');
  const [playIndex, setPlayIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [importOpen, setImportOpen] = useState(false);
  const [recallOpen, setRecallOpen] = useState(false);
  const promptInputRef = useRef<HTMLInputElement | null>(null);

  const [prompt, setPrompt] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctIndex, setCorrectIndex] = useState(0);
  const [newScope, setNewScope] = useState<UniverseScope>(activeUniverse);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setNewScope(activeUniverse);
  }, [activeUniverse]);

  useEffect(() => {
    setMode('build');
    setAnswers({});
    setPlayIndex(0);
  }, [activeCollection?.id]);

  const workspaceLabel =
    activeWorkspaceId === 'all'
      ? 'all-workspaces'
      : (workspaces[activeWorkspaceId]?.name ?? activeWorkspaceId);

  useEffect(() => {
    if (mode !== 'play') return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setMode('review');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode]);

  const { requestDelete, dialogProps } = useDeleteConfirmation();

  const persist = (next: QuizQuestion[]) => {
    void saveActivePayload({ questions: next });
  };

  const handleCommitImport = async ({
    data: parsed,
    selectedIndices,
    targetWorkspaceId,
    mode: mergeMode,
    collectionTarget,
    newCollectionName,
  }: SmartImportCommitPayload) => {
    if (parsed.moduleId !== 'quizzes') return;
    const picked: QuizQuestion[] = selectedIndices
      .map((i) => parsed.items[i])
      .filter((q): q is NonNullable<typeof q> => Boolean(q))
      .map((q) => ({ ...q, universeScope: activeUniverse }));
    if (picked.length === 0) return;

    if (collectionTarget === 'new') {
      const name = newCollectionName?.trim() || parsed.quiz.title || 'Imported Quiz';
      await createCollection(name, { questions: picked }, activeUniverse, targetWorkspaceId);
    } else if (
      resolveToolWorkspaceId(targetWorkspaceId) ===
      (activeCollection?.workspaceId ?? resolveToolWorkspaceId(activeWorkspaceId))
    ) {
      const base = mergeMode === 'replace' ? [] : questions;
      await saveActivePayload({ questions: [...base, ...picked] });
    } else {
      await updateTargetWorkspaceCollectionPayload<QuizPayload>(
        'quizzes',
        targetWorkspaceId,
        STARTER_QUIZ,
        (existing) => ({
          questions:
            mergeMode === 'replace'
              ? picked
              : [...(Array.isArray(existing?.questions) ? existing.questions : []), ...picked],
        }),
      );
    }
  };

  const handleExport = () =>
    exportJsonBackup('quizzes', activeCollection?.name ?? workspaceLabel, {
      title: activeCollection?.name ?? `${workspaceLabel} Quiz Bank`,
      timeLimitSec: Math.max(30, visibleQuestions.length * 30),
      questions: visibleQuestions,
    });

  const handleAddQuestion = (event: FormEvent) => {
    event.preventDefault();
    const opts: [string, string, string, string] = [
      optA.trim(),
      optB.trim(),
      optC.trim(),
      optD.trim(),
    ];
    if (!prompt.trim() || opts.some((o) => !o)) {
      setFormError('Fill in the question prompt and all 4 answer choices.');
      return;
    }
    setFormError(null);
    persist([
      ...questions,
      {
        id: `q-${Date.now().toString(36)}`,
        prompt: prompt.trim(),
        options: opts,
        correctIndex,
        universeScope: newScope,
      },
    ]);
    setPrompt('');
    setOptA('');
    setOptB('');
    setOptC('');
    setOptD('');
    setCorrectIndex(0);
  };

  const handleScopeChange = (id: string, nextScope: UniverseScope) => {
    persist(questions.map((q) => (q.id === id ? { ...q, universeScope: nextScope } : q)));
  };

  const startTimedQuiz = () => {
    if (visibleQuestions.length === 0) return;
    setAnswers({});
    setPlayIndex(0);
    setSecondsLeft(Math.max(30, visibleQuestions.length * 30));
    setMode('play');
  };

  const score = visibleQuestions.reduce(
    (sum, q) => sum + (answers[q.id] === q.correctIndex ? 1 : 0),
    0,
  );

  if (mode === 'play') {
    const q = visibleQuestions[playIndex];
    if (!q) {
      setMode('review');
      return null;
    }
    return (
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 400, damping: 28 }}
        className="glass-card mx-auto max-w-2xl rounded-locus-lg p-6"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4 text-xs">
          <span className="font-mono tabular-nums text-[var(--text-secondary)]">
            Question {playIndex + 1} / {visibleQuestions.length}
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums text-[var(--accent-primary)]">
            <Timer className="h-3.5 w-3.5" aria-hidden="true" />
            {secondsLeft}s remaining
          </span>
        </div>

        <motion.h2
          whileTap={{ scale: 0.98 }}
          className="font-display mt-5 text-xl font-semibold text-[var(--text-primary)] sm:text-2xl"
        >
          {q.prompt}
        </motion.h2>

        <div className="mt-5 space-y-2.5">
          {q.options.map((opt, idx) => {
            const selected = answers[q.id] === idx;
            return (
              <motion.button
                key={idx}
                type="button"
                onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: idx }))}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                className={cn(
                  'flex w-full items-center gap-3 rounded-locus-md border px-4 py-3 text-left text-sm transition',
                  selected
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[0_0_0_1px_var(--accent-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-pill-track)]/80',
                )}
              >
                <span className={cn('font-mono text-xs font-semibold', selected ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]')}>
                  {String.fromCharCode(65 + idx)}.
                </span>
                <span className={selected ? 'font-medium' : 'font-normal'}>{opt}</span>
              </motion.button>
            );
          })}
        </div>

        <div className="mt-6 flex items-center justify-between gap-3">
          <FlowButton
            variant="ghost"
            size="sm"
            onClick={() => setMode('build')}
            className="min-h-[40px] rounded-locus-sm text-xs"
          >
            Exit Quiz
          </FlowButton>

          <div className="flex items-center gap-2">
            {playIndex > 0 && (
              <FlowButton
                variant="ghost"
                size="sm"
                onClick={() => setPlayIndex((i) => i - 1)}
                className="px-2 text-sm"
              >
                Previous
              </FlowButton>
            )}
            {playIndex < visibleQuestions.length - 1 ? (
              <FlowButton
                variant="accent"
                size="sm"
                onClick={() => setPlayIndex((i) => i + 1)}
                className="min-h-[40px] rounded-locus-sm px-5 text-xs font-semibold"
              >
                Next Question
              </FlowButton>
            ) : (
              <FlowButton
                variant="accent"
                size="sm"
                onClick={()=>{if(score===visibleQuestions.length&&score)micro('Quiz ace · 100%');setMode('review')}}
                className="min-h-[40px] rounded-locus-sm px-5 text-xs font-semibold"
              >
                Finish &amp; Review Score
              </FlowButton>
            )}
          </div>
        </div>
      </motion.section>
    );
  }

  if (mode === 'review') {
    const pct =
      visibleQuestions.length > 0 ? Math.round((score / visibleQuestions.length) * 100) : 0;
    return (
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 400, damping: 28 }}
        className="glass-card mx-auto max-w-2xl rounded-locus-lg p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <p className="text-xs text-[var(--text-muted)]">Timed Quiz Review</p>
            <h2 className="font-display mt-1 text-2xl font-semibold text-[var(--text-primary)]">
              Final Score:{' '}
              <span className="font-mono tabular-nums text-[var(--accent-primary)]">
                {score} / {visibleQuestions.length} ({pct}%)
              </span>
            </h2>
          </div>

          <div className="flex gap-2">
            <FlowButton
              variant="accent"
              size="sm"
              onClick={startTimedQuiz}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-locus-sm px-4 text-xs font-semibold"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry</span>
            </FlowButton>
            <FlowButton
              variant="secondary"
              size="sm"
              onClick={() => setMode('build')}
              className="min-h-[40px] rounded-locus-sm px-4 text-xs font-medium"
            >
              Back to Builder
            </FlowButton>
          </div>
        </div>

        <div className="mt-5 divide-y divide-[var(--border-subtle)]">
          {visibleQuestions.map((q, idx) => {
            const chosen = answers[q.id];
            const correct = chosen === q.correctIndex;
            return (
              <motion.div
                key={q.id}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ type: 'spring', stiffness: 400, damping: 22, delay: idx * 0.06 }}
                className="py-3.5 first:pt-1 last:pb-1 text-xs"
              >
                <p className="font-semibold text-[var(--text-primary)]">
                  {idx + 1}. {q.prompt}
                </p>
                <p
                  className={cn(
                    'mt-1.5 font-medium',
                    correct
                      ? 'text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-400'
                      : 'text-rose-700 [[data-mode=extra-dark]_&]:text-rose-400',
                  )}
                >
                  <span className={correct ? 'text-emerald-600' : 'text-rose-500'}>
                    Your answer: {q.options[chosen] ?? 'Unanswered'}
                  </span>
                  <br />
                  {correct ? 'Correct' : 'Needs Review'} · Correct answer:{' '}
                  {q.options[q.correctIndex]}
                </p>
              </motion.div>
            );
          })}
        </div>
      </motion.section>
    );
  }

  return (
    <div className="space-y-4">
      <ToolCollectionBar
        toolType="quizzes"
        collections={collections}
        activeCollection={activeCollection}
        activePayload={activePayload}
        onSelect={selectCollection}
        onCreate={(name) => createCollection(name, EMPTY_QUIZ, activeUniverse)}
        onRename={renameCollection}
        onDuplicate={duplicateCollection}
        onDelete={deleteCollection}
        onScopeChange={updateCollectionScope}
        hiddenCount={hiddenCount}
        showOtherUniverse={showOtherUniverse}
        onToggleShowOtherUniverse={() => setShowOtherUniverse((v) => !v)}
      />

      {!isLoading && !activeCollection ? (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 400, damping: 28 }}
          className="glass-card flex flex-col items-center justify-center rounded-locus-lg p-8 text-center"
        >
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            No quizzes in this view yet
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Create a new quiz file to build or import timed practice tests.
          </p>
          <FlowButton
            variant="accent"
            size="md"
            onClick={() => void createCollection('New Quiz', EMPTY_QUIZ, activeUniverse)}
            className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-locus-sm px-4 text-xs font-semibold whitespace-nowrap"
          >
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
            <span>Create Quiz</span>
          </FlowButton>
        </motion.div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Question Bank */}
          <section className="glass-card rounded-locus-lg p-5 sm:p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                  {activeCollection?.name ?? 'Workspace Quiz Bank'}
                </h2>
                <p className="mt-0.5 font-mono text-xs tabular-nums text-[var(--text-muted)]">
                  {visibleQuestions.length} MCQ{' '}
                  {visibleQuestions.length === 1 ? 'question' : 'questions'} ready
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRecallOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--accent-primary)] transition hover:brightness-105"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>AI Drill &amp; Cheat Sheet</span>
                </button>
                <ImportExportActions
                  moduleId="quizzes"
                  open={importOpen}
                  onOpenChange={setImportOpen}
                  onCommitImport={handleCommitImport}
                  onExport={handleExport}
                  activeCollectionName={activeCollection?.name}
                  collectionUnitLabel={TOOL_COLLECTION_META.quizzes.singular}
                />
                <FlowButton
                  variant="accent"
                  size="sm"
                  data-testid="start-timed-quiz-btn"
                  onClick={startTimedQuiz}
                  disabled={visibleQuestions.length === 0}
                  className="inline-flex min-h-[38px] items-center gap-2 rounded-locus-md px-4 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Play Timed Quiz</span>
                </FlowButton>
              </div>
            </div>

            <div className="mt-5 divide-y divide-[var(--border-subtle)]">
              {visibleQuestions.length === 0 ? (
                <SmartModuleEmptyState
                  title="No quiz questions in this workspace yet"
                  description="Add MCQs manually or ask LOCUS AI to generate a complete timed practice quiz."
                  manualLabel="Create Manually"
                  onCreateManual={() => promptInputRef.current?.focus()}
                  onOpenAiImport={() => setImportOpen(true)}
                />
              ) : (
                visibleQuestions.map((q, idx) => (
                  <article key={q.id} className="py-4 first:pt-1 last:pb-1">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-medium text-[var(--text-primary)]">
                        {idx + 1}. {q.prompt}
                      </p>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <UniverseScopePill
                          scope={q.universeScope}
                          onChange={(nextScope) => handleScopeChange(q.id, nextScope)}
                        />
                        <FlowButton
                          variant="danger"
                          size="sm"
                          onClick={() =>
                            requestDelete({
                              title: 'Delete question?',
                              description: `Remove question #${idx + 1} ("${q.prompt.slice(0, 72)}${q.prompt.length > 72 ? '…' : ''}") from this quiz bank?`,
                              confirmLabel: 'Delete Question',
                              onConfirm: () =>
                                persist(questions.filter((item) => item.id !== q.id)),
                            })
                          }
                          aria-label={`Delete question ${idx + 1}`}
                          className="h-8 w-8 shrink-0 rounded-locus-sm p-0 text-[var(--text-muted)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </FlowButton>
                      </div>
                    </div>
                    <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {q.options.map((opt, oIdx) => (
                        <div
                          key={oIdx}
                          className={cn(
                            'rounded-locus-sm px-2.5 py-1.5 text-xs',
                            oIdx === q.correctIndex
                              ? 'bg-emerald-500/12 font-medium text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-300'
                              : 'text-[var(--text-muted)]',
                          )}
                        >
                          <span className="font-mono mr-1.5">
                            {String.fromCharCode(65 + oIdx)}.
                          </span>
                          {opt}
                        </div>
                      ))}
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>

          {/* Add MCQ Composer */}
          <section className="glass-card rounded-locus-lg p-5 sm:p-6 lg:col-span-5">
            <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
              Add MCQ Question
            </h2>
            <form onSubmit={handleAddQuestion} noValidate className="mt-4 space-y-2.5">
              <div>
                <label
                  htmlFor="quiz-prompt-input"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Question Prompt
                </label>
                <input
                  ref={promptInputRef}
                  id="quiz-prompt-input"
                  type="text"
                  value={prompt}
                  onChange={(e) => {
                    setPrompt(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="Write a concise exam question..."
                  className="mt-1 min-h-[40px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(
                  [
                    ['Option A', optA, setOptA],
                    ['Option B', optB, setOptB],
                    ['Option C', optC, setOptC],
                    ['Option D', optD, setOptD],
                  ] as const
                ).map(([label, val, setter], idx) => (
                  <div key={label}>
                    <label
                      htmlFor={`quiz-opt-${idx}`}
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      {label}
                    </label>
                    <input
                      id={`quiz-opt-${idx}`}
                      type="text"
                      value={val}
                      onChange={(e) => setter(e.target.value)}
                      placeholder={`${label}...`}
                      className="mt-1 min-h-[38px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>
                ))}
              </div>

              <div>
                <label
                  htmlFor="quiz-correct-select"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Correct Option
                </label>
                <select
                  id="quiz-correct-select"
                  value={correctIndex}
                  onChange={(e) => setCorrectIndex(Number(e.target.value))}
                  className="mt-1 min-h-[40px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)]"
                >
                  <option value={0}>Option A</option>
                  <option value={1}>Option B</option>
                  <option value={2}>Option C</option>
                  <option value={3}>Option D</option>
                </select>
              </div>

              <div>
                <button
                  type="button"
                  aria-expanded={showAdvanced}
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="text-xs font-medium text-[var(--text-secondary)] underline-offset-4 transition hover:text-[var(--text-primary)] hover:underline"
                >
                  {showAdvanced ? 'Hide more options' : 'More options (Visibility scope)'}
                </button>

                {showAdvanced ? (
                  <div className="mt-3 border-t border-[var(--border-subtle)] pt-3">
                    <UniverseScopeSelector
                      value={newScope}
                      onChange={setNewScope}
                      compact
                      label="Visible in Universe"
                    />
                  </div>
                ) : null}
              </div>

              {formError ? (
                <p
                  role="alert"
                  className="text-xs font-medium text-rose-600 [[data-mode=extra-dark]_&]:text-rose-400"
                >
                  {formError}
                </p>
              ) : null}

              <FlowButton
                variant="accent"
                size="md"
                type="submit"
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-locus-md px-4 text-xs font-semibold"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add to Quiz Bank</span>
              </FlowButton>
            </form>
          </section>
        </div>
      )}
      <StudyVibeRecallModal
        open={recallOpen}
        onClose={() => setRecallOpen(false)}
        workspaceId={resolveToolWorkspaceId(activeWorkspaceId)}
        weakTopics={visibleQuestions.map((q) => q.prompt)}
        sourceText={visibleQuestions.map((q) => `${q.prompt}\nAnswer: ${q.options[q.correctIndex]}`).join('\n\n')}
        sourceTitle={activeCollection?.name || 'Quiz Bank'}
      />
      <ConfirmDeleteDialog {...dialogProps} />
    </div>
  );
}
