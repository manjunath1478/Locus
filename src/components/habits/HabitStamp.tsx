import { useHabitStore } from '@/stores/useHabitStore';
import { computeHabitStreaks, toLocalIsoDate } from '@/lib/habitUtils';
import { Circle, CheckCircle2, Flame } from 'lucide-react';
export function HabitStamp({ now }: { now: Date }) {
  const today = toLocalIsoDate(now);
  const { habits, logsByHabitId, freezeDatesByHabitId, toggleHabitDate } = useHabitStore();
  const active = habits.filter((h) => !h.archived);
  return (
    <section className="study-ui space-y-2">
      <div className="study-head">
        <h3>Habit stamp</h3>
        <small>
          {active.filter((h) => logsByHabitId[h.id]?.includes(today)).length} / {active.length}
        </small>
      </div>
      <div className="max-h-52 overflow-auto space-y-1">
        {!active.length && 'No active habits yet.'}
        {active.map((h) => {
          const dates = logsByHabitId[h.id] ?? [];
          const done = dates.includes(today);
          return (
            <button
              key={h.id}
              className="study-head w-full text-left"
              aria-pressed={done}
              onClick={() => void toggleHabitDate(h.id, today)}
            >
              {done ? (
                <CheckCircle2
                  size={19}
                  className="shrink-0 fill-[var(--accent-primary)] text-[var(--bg-canvas)]"
                />
              ) : (
                <Circle size={19} className="shrink-0" />
              )}
              <span className="flex-1">{h.title}</span>
              <small className="flex gap-1">
                <Flame size={14} />
                {computeHabitStreaks(dates, today, freezeDatesByHabitId[h.id]).currentStreak}d
              </small>
            </button>
          );
        })}
      </div>
    </section>
  );
}
