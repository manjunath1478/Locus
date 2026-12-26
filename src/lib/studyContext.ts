import { useCountdownStore } from '@/stores/useCountdownStore';
export function nearestExam(workspace: string, now = Date.now()) {
  const exam = useCountdownStore
    .getState()
    .items.filter(
      (c) =>
        (workspace === 'all' || !c.workspace_id || c.workspace_id === workspace) &&
        /exam|test|viva|midterm|final|cie|see\b|sem|gate\b|jee|neet/i.test(c.title) &&
        Date.parse(c.target_date) >= now,
    )
    .sort((a, b) => a.target_date.localeCompare(b.target_date))[0];
  return exam
    ? { title: exam.title, days: Math.ceil((Date.parse(exam.target_date) - now) / 86400000) }
    : null;
}
