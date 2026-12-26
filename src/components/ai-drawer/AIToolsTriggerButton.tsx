import { Sparkles } from 'lucide-react';
import { AppleButton, type AppleButtonSize } from '@/components/ui/apple';
import {
  captureLiveScreenContext,
  inferDefaultToolForRoute,
  type AIToolId,
} from '@/lib/ai/aiToolsCatalog';
import { openAIDrawer } from '@/stores/aiDrawerStore';

export interface AIToolsTriggerButtonProps {
  toolId?: AIToolId;
  initialPrompt?: string;
  contextOverride?: string;
  label?: string;
  size?: AppleButtonSize;
  className?: string;
  testId?: string;
}

const PAGE_SCOPED_LABELS: Record<AIToolId, string> = {
  'flashcard-generator': 'Flashcard AI',
  'smart-notes-cheatsheet': 'Notes AI',
  'task-study-plan': 'Plan / Task AI',
  'quiz-exam-maker': 'Quiz / Feynman AI',
  'feynman-concept-check': 'Quiz / Feynman AI',
  'code-explainer-debugger': 'Code Debug / Explain AI',
  'mind-map-expander': 'Mind Map AI',
  'lecture-summary-gems': 'Lecture AI',
};

/**
 * Page-scoped `✨ [Tool] AI` trigger that opens `AISideDrawer` strictly locked
 * to the active page's single matching tool and live screen context.
 */
export function AIToolsTriggerButton({
  toolId,
  initialPrompt,
  contextOverride,
  label,
  size = 'sm',
  className,
  testId = 'page-ai-tools-trigger',
}: AIToolsTriggerButtonProps) {
  const pathname =
    typeof window !== 'undefined' ? window.location.pathname : '/dashboard';
  const search = typeof window !== 'undefined' ? window.location.search : '';
  const resolvedTool = toolId ?? inferDefaultToolForRoute(pathname, search);
  const resolvedLabel = label ?? PAGE_SCOPED_LABELS[resolvedTool] ?? 'Page AI';

  const handleClick = () => {
    const livePath =
      typeof window !== 'undefined' ? window.location.pathname : pathname;
    const snapshot = captureLiveScreenContext(livePath);
    openAIDrawer({
      toolId: resolvedTool,
      initialPrompt,
      contextSnapshot: contextOverride ?? snapshot,
      autoRun: false,
    });
  };

  return (
    <AppleButton
      variant="tonal"
      size={size}
      data-testid={testId}
      leftIcon={
        <Sparkles
          className="h-3.5 w-3.5 text-[var(--accent-primary)]"
          aria-hidden="true"
        />
      }
      onClick={handleClick}
      className={className}
    >
      {resolvedLabel}
    </AppleButton>
  );
}
