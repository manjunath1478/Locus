import { useEffect, useState } from 'react';
import { useScheduleStore } from '@/stores/useScheduleStore';
import { useCountdownStore } from '@/stores/useCountdownStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { nearestExam } from '@/lib/studyContext';
import { toLocalIsoDate } from '@/lib/habitUtils';
import { isBlockReadyToStart, makeOccurrenceKey } from '@/lib/scheduleUtils';
export function StudyNudge({ minutes, days }: { minutes: number; days: number }) {
  const workspace = useWorkspaceStore((s) => s.activeWorkspaceId);
  const blocks = useScheduleStore((s) => s.blocks);
  const status = useScheduleStore((s) => s.statusByOccurrence);
  useCountdownStore((s) => s.items);
  const [now, set] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => set(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  const day = toLocalIsoDate(now);
  const [hidden, dismiss] = useState(() => {
    try {
      return sessionStorage.getItem('study-nudge');
    } catch {
      return null;
    }
  });
  const block = blocks.find(
    (b) =>
      (workspace === 'all' || !b.workspaceId || workspace === b.workspaceId) &&
      isBlockReadyToStart(b, now, status[makeOccurrenceKey(b.id, day)]),
  );
  const exam = nearestExam(workspace);
  const note = block
    ? 'Ready when you are · ' + block.title
    : days > 0 && !minutes && now.getHours() >= 18
      ? 'Five minutes of focus will help keep your streak.'
      : exam && exam.days <= 3
        ? exam.title +
          ' · ' +
          (exam.days ? 'in ' + exam.days + ' days' : 'today') +
          '. Try one short review.'
        : '';
  if (!note || hidden === day) return null;
  return (
    <div className="study-row justify-between text-sm text-[var(--text-secondary)]">
      {note}
      <button
        type="button"
        className="inline-flex h-8 shrink-0 items-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        onClick={() => {
          dismiss(day);
          try {
            sessionStorage.setItem('study-nudge', day);
          } catch {
            /* Session storage blocked. */
          }
        }}
      >
        Dismiss today
      </button>
    </div>
  );
}
