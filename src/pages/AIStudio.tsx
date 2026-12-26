import { useSearch } from '@tanstack/react-router';
import { PlaygroundPage } from '@/features/ai-playground/PlaygroundPage';

export interface AIStudioPageProps {
  initialPrompt?: string;
}

export default function AIStudioPage({ initialPrompt }: AIStudioPageProps = {}) {
  const search = useSearch({ strict: false }) as { prompt?: string };
  return <PlaygroundPage initialPrompt={initialPrompt ?? search.prompt} />;
}
