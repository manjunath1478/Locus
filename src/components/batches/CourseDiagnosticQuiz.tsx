import { useEffect, useState } from 'react';
import { runStructuredTask } from '@/lib/local-ai/aiRouter';
import type { Lesson } from '@/lib/local-ai/course';
import { validateQuestions } from '@/lib/local-ai/questions';
type Question = ReturnType<typeof validateQuestions>[number];
export function CourseDiagnosticQuiz({
  lessons,
  onDone,
}: {
  lessons: Lesson[];
  onDone: (ids: string[]) => void;
}) {
  const [quiz, setQuiz] = useState<Question[]>([]);
  const [answers, set] = useState<number[]>([]);
  const [topics] = useState(() =>
    Array.from({ length: 5 }, (_, i) => lessons[Math.floor((i * lessons.length) / 5)]),
  );
  useEffect(() => {
    const ctrl = new AbortController();
    void runStructuredTask({
      taskName: 'Placement check',
      signal: ctrl.signal,
      systemPrompt:
        'One distinct MCQ per input in order, 5 total. Return {"questions":[{"question":"...","options":["...","...","..."],"correct":0}]}. Zero-based index.',
      userPrompt: JSON.stringify(topics.map((t) => t.title)),
      validate: (v) => validateQuestions(v, 5),
      fallbackFn: () =>
        topics.map((t, i) => ({
          question:
            [
              'Define',
              'Give an example of',
              'Name a common error in',
              'Explain a use of',
              'Teach the main idea of',
            ][i] +
            ' ' +
            t.title +
            '. Can you do this without notes?',
          options: ['I need practice', 'Yes, from memory'],
          correct: 1,
        })),
    }).then((q) => {
      if (!ctrl.signal.aborted) setQuiz(q);
    });
    return () => ctrl.abort();
  }, [topics]);
  const index = answers.length,
    q = quiz[index];
  return (
    <div className="study-panel study-stack">
      <strong>2-minute diagnostic · {Math.min(index + 1, 5)} / 5</strong>
      {q ? (
        <>
          <p>{q.question}</p>
          {q.options.map((o, i) => (
            <button key={i} onClick={() => set([...answers, i])}>
              {o}
            </button>
          ))}
        </>
      ) : index === 5 ? (
        <button
          onClick={() =>
            onDone([
              ...new Set(
                topics
                  .filter((t) =>
                    topics.every(
                      (other, j) => other.id !== t.id || quiz[j].correct === answers[j],
                    ),
                  )
                  .map((t) => t.id),
              ),
            ])
          }
        >
          Apply results · {answers.filter((a, i) => quiz[i].correct === a).length}/5
        </button>
      ) : (
        <p>Preparing questions…</p>
      )}
    </div>
  );
}
