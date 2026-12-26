import { AIMathMarkdown } from '@/components/ai-studio/AIMathMarkdown';
import { AIMessageCard } from '@/components/ai-studio/AIMessageCard';

export function StreamingMarkdown({
  content,
  isStreaming = false,
  onSendToLocus,
}: {
  content: string;
  isStreaming?: boolean;
  onSendToLocus?: (target: 'Task' | 'Notes' | 'Flashcards', content: string) => void;
}) {
  return (
    <AIMathMarkdown
      content={content}
      isStreaming={isStreaming}
      onSendToLocus={onSendToLocus}
    />
  );
}

export const StreamingMessage = AIMessageCard;
