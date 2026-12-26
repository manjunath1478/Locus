import { AiEngineBadge } from '@/components/ui/AiEngineBadge';
import { useAiStore } from '@/stores/useAiStore';

const styles = [
  ['visual', 'Visual-first', 'Diagrams and spatial intuition'],
  ['code', 'Code-first', 'Examples, dry runs, and edge cases'],
  ['exam', 'Exam-first', 'Concise notes and recall practice'],
] as const;

export function LocalAiSettings() {
  const learningStyle = useAiStore((state) => state.learningStyleDna);
  const setLearningStyle = useAiStore((state) => state.setLearningStyle);
  return (
    <section className="study-panel study-stack" aria-label="LOCUS AI">
      <div className="study-row justify-between">
        <div>
          <h2 className="text-lg font-semibold">LOCUS AI</h2>
          <p className="study-caption">Managed with Supabase. No model downloads or API keys are needed.</p>
        </div>
        <AiEngineBadge settings />
      </div>
      <div className="study-stack">
        <h3 className="font-semibold">Learning style</h3>
        <div className="grid gap-2 sm:grid-cols-3">
          {styles.map(([id, title, description]) => (
            <button
              type="button"
              className="study-panel text-left"
              key={id}
              aria-pressed={learningStyle === id}
              onClick={() => setLearningStyle(id)}
            >
              <strong className="block">{title}</strong>
              <span className="study-caption">{description}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
