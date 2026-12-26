import {
  doesScheduleBlockOccurOnDate,
  parseTimeToMinutes,
  toLocalIsoFromDate,
} from '@/lib/scheduleUtils';
import { useScheduleStore } from '@/stores/useScheduleStore';
export function TimeBlocks({ now }: { now: Date }) {
  const blocks = useScheduleStore((s) => s.blocks);
  const today = toLocalIsoFromDate(now);
  const time = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const day = blocks
    .filter((b) => doesScheduleBlockOccurOnDate(b, today))
    .map((b) => ({
      ...b,
      start: parseTimeToMinutes(b.startTime),
      end: parseTimeToMinutes(b.endTime),
    }))
    .filter((b) => b.end > time)
    .sort((a, b) => a.start - b.start);
  const live = day.find((b) => b.start <= time);
  const next = day.filter((b) => b.start > time).slice(0, 2);
  return (
    <section className="study-ui space-y-3">
      <h3>Today’s timeline</h3>
      {!day.length && <p>No more blocks today.</p>}
      {(live ? [live, ...next] : next).map((b) => (
        <div key={b.id} className="border-l-2 border-[var(--accent-border)] pl-3">
          <small>
            {b.startTime} – {b.endTime}
            {b === live ? ' · Live · ' + Math.ceil(b.end - time) + 'm left' : ''}
          </small>
          <p>{b.title}</p>
          {b === live && (
            <div className="mt-1 h-1 rounded-full bg-[var(--bg-pill-track)]">
              <div
                className="h-full rounded-full bg-[var(--accent-primary)] shadow-[0_0_8px_var(--accent-border)]"
                style={{ width: (100 * (time - b.start)) / (b.end - b.start) + '%' }}
              />
            </div>
          )}
        </div>
      ))}
    </section>
  );
}
