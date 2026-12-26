import { BookOpen, Code2, ListTodo, RotateCcw, Sparkles } from 'lucide-react';
import { useBatchStore } from '@/stores/useBatchStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

export interface AIWelcomeStageProps {
  embeddedMode?: 'video' | 'pdf' | null;
  onSelectPrompt: (prompt: string) => void;
}

export function AIWelcomeStage({ embeddedMode, onSelectPrompt }: AIWelcomeStageProps) {
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const batches = useBatchStore((s) => s.batches);
  const revisionQueue = useBatchStore((s) => s.revisionQueue);
  const tasksById = useCommandStore((s) => s.tasksById);

  const activeCourse = Object.values(batches).find(
    (b) => activeWorkspaceId === 'all' || b.workspace_ids.includes(activeWorkspaceId),
  );
  const dueRevision = revisionQueue.filter(
    (r) => !r.is_resolved && (activeWorkspaceId === 'all' || r.workspace_ids.includes(activeWorkspaceId)),
  );
  const pendingTasks = Object.values(tasksById).filter(
    (t) => !t.is_done && (activeWorkspaceId === 'all' || t.workspace_id === activeWorkspaceId),
  );

  const starterCards = embeddedMode
    ? [
        {
          icon: Sparkles,
          title: '30-second intuition',
          subtitle: 'Break down what is happening right here with a concrete analogy',
          prompt:
            'Give me a 30-second intuition-first explanation of this topic with one concrete worked example and common exam pitfalls.',
        },
        {
          icon: BookOpen,
          title: 'Exam cheat sheet',
          subtitle: 'Compress formulas, definitions, and traps into a clean sheet',
          prompt:
            'Create an Exam Cheat Sheet for this topic with Core Definitions, KaTeX Formulas, Common Traps, and a summary table.',
        },
        {
          icon: RotateCcw,
          title: 'Quick 3-question drill',
          subtitle: 'Test active recall on high-yield concepts immediately',
          prompt:
            'Quiz me with 3 targeted multiple-choice questions on this concept and explain each answer clearly.',
        },
        {
          icon: Code2,
          title: 'Dry-run walkthrough',
          subtitle: 'Step-by-step trace table with edge cases',
          prompt:
            'Walk through a concrete worked example or code dry-run step by step, including time and space complexity.',
        },
      ]
    : [
        {
          icon: BookOpen,
          title: activeCourse
            ? `Cheat sheet for ${activeCourse.title}`
            : 'Build an exam cheat sheet',
          subtitle: activeCourse
            ? 'Core formulas, definitions & high-yield exam pitfalls'
            : 'Turn any topic into structured notes & KaTeX formulas',
          prompt: activeCourse
            ? `Create a high-yield exam cheat sheet for "${activeCourse.title}" with core definitions, KaTeX formulas, and common pitfalls.`
            : 'Create a structured exam cheat sheet for a core CS/Engineering topic with KaTeX formulas and a comparison table.',
        },
        {
          icon: RotateCcw,
          title: dueRevision.length
            ? `Quiz me on ${dueRevision.length} Revision topic${dueRevision.length === 1 ? '' : 's'}`
            : 'Active recall micro-quiz',
          subtitle: dueRevision[0]?.title || 'Practice active recall with instant feedback',
          prompt: dueRevision[0]
            ? `Quiz me on "${dueRevision[0].title}" using 4 exam-style questions and pinpoint any weak spots.`
            : 'Quiz me with 4 active-recall questions on key fundamentals and explain the intuition behind each.',
        },
        {
          icon: ListTodo,
          title: pendingTasks.length
            ? `Plan my ${pendingTasks.length} pending task${pendingTasks.length === 1 ? '' : 's'}`
            : 'Plan today’s study sprint',
          subtitle: pendingTasks[0]?.title || 'Prioritize high-impact work into focused blocks',
          prompt: pendingTasks.length
            ? `Help me prioritize and sequence my pending tasks (${pendingTasks
                .slice(0, 4)
                .map((t) => t.title)
                .join('; ')}) into realistic deep-work blocks.`
            : 'Design a focused 2-hour deep work study plan with active recall checkpoints.',
        },
        {
          icon: Code2,
          title: 'Explain or debug a code snippet',
          subtitle: 'Dry-run trace tables, complexity & edge-case checks',
          prompt:
            'Explain how to analyze time and space complexity cleanly, then walk through a worked code trace example.',
        },
      ];

  return (
    <div
      data-testid="ai-welcome-stage"
      className="flex min-h-full flex-col items-center justify-center pb-8 text-center"
    >
      <div className="mb-4 grid size-12 place-items-center rounded-locus-md border border-slate-200/80 bg-[#F5F5F7] text-[var(--accent-primary)] dark:border-white/[0.08] dark:bg-[#141519]">
        <Sparkles size={22} aria-hidden="true" />
      </div>
      <h2 className="font-display text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl dark:text-[#F5F5F7]">
        {embeddedMode === 'video'
          ? 'Ask about this lecture'
          : embeddedMode === 'pdf'
            ? 'Ask about this document'
            : 'What are we mastering today?'}
      </h2>
      <p className="mt-2 max-w-md text-sm text-[var(--text-secondary)]">
        Attach courses, notes, or screenshots, pick a reasoning lane, or open any reply inside Study Canvas.
      </p>

      <div className="mt-6 grid w-full max-w-2xl grid-cols-1 gap-2.5 text-left sm:grid-cols-2">
        {starterCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.title}
              type="button"
              data-testid="ai-starter-card"
              onClick={() => onSelectPrompt(card.prompt)}
              className="group flex items-start gap-3 rounded-locus-md border border-slate-200/80 bg-white p-3.5 transition hover:border-[var(--accent-primary)] hover:bg-[#F5F5F7]/80 dark:border-white/[0.08] dark:bg-[#0B0C10] dark:hover:bg-[#141519] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
            >
              <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-locus-sm bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold text-[#0F172A] dark:text-[#F5F5F7]">
                  {card.title}
                </span>
                <span className="mt-0.5 line-clamp-2 block text-[11px] leading-snug text-[var(--text-muted)]">
                  {card.subtitle}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
