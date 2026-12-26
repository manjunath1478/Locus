type Question = { question: string; options: string[]; explanation?: string; correct: number };
export function validateQuestions(v: unknown, count: number) {
  const q = (v as { questions: Question[] }).questions;
  if (
    !Array.isArray(q) ||
    q.length !== count ||
    q.some(
      (item) =>
        typeof item.question !== 'string' ||
        !Array.isArray(item.options) ||
        item.options.length < 2 ||
        !item.options.every((x) => typeof x === 'string') ||
        !Number.isInteger(item.correct) ||
        !item.options[item.correct],
    )
  )
    throw Error(
      'Expected ' + count + ' questions with string options and a zero-based correct index',
    );
  return q;
}
