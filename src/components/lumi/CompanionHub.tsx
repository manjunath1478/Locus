import { useMusicStore } from '@/stores/useMusicStore';
import { useEffect, useState } from 'react';
import { useCommandStore } from '@/stores/useCommandStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { useBatchStore } from '@/stores/useBatchStore';
import { computeGlobalStreak } from '@/lib/commandUtils';
import { useLumiPreferencesStore, type CompanionMode } from '@/stores/lumiPreferencesStore';
import { pushSmartToast } from '@/components/ui/SmartToast';
import type { Task } from '@/types/database';

function Rings({ values, label }: { values: number[]; label: string }) {
  return (
    <svg width="94" height="94" viewBox="0 0 100 100" className="shrink-0">
      {values.map((v, i) => (
        <g
          key={i}
          transform="rotate(-90 50 50)"
          stroke={['#9a74ff', '#15bca7', '#ef983d'][i]}
          strokeWidth="7"
          fill="none"
        >
          <circle cx="50" cy="50" r={45 - i * 9} opacity=".17" />
          <circle
            cx="50"
            cy="50"
            r={45 - i * 9}
            pathLength="100"
            strokeLinecap="round"
            className="transition-all duration-700"
            strokeDasharray={Math.min(100, v * 100) + ' 100'}
          />
        </g>
      ))}
      <text x="50" y="55" fill="currentColor" fontSize="14" textAnchor="middle">
        {label}
      </text>
    </svg>
  );
}
export function CompanionHub({
  mode,
  privateMode,
  toggle,
  send,
  nudge,
}: {
  mode: CompanionMode;
  privateMode: boolean;
  toggle: () => void;
  send: (text: string) => void;
  nudge: (value: boolean) => void;
}) {
  const { tasksById, focusSessions, editTaskDetails } = useCommandStore();
  const ws = useWorkspaceStore((s) => s.activeWorkspaceId);
  const videos = useBatchStore((s) => s.videosByBatch);
  const enabled = useLumiPreferencesStore((s) => s.nudges);
  const timer = usePomodoroStore();
  const rain = useMusicStore((s) => s.ambientVolumes.rain);
  const setChannel = useMusicStore((s) => s.setAmbientChannel);
  const [moving, setMoving] = useState(false);
  const [now, tick] = useState(Date.now),
    [eye, rest] = useState(0),
    [undo, setUndo] = useState<{ tasks: Task[]; due: string }>();
  useEffect(() => {
    const interval = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const tasks = Object.values(tasksById).filter((t) => ws === 'all' || t.workspace_id === ws);
  const pending = tasks
    .filter((t) => !t.is_done)
    .sort(
      (a, b) =>
        ['low', 'medium', 'high', 'critical'].indexOf(a.priority) -
        ['low', 'medium', 'high', 'critical'].indexOf(b.priority),
    );
  const wins = tasks.filter((t) => t.is_done && Date.parse(t.updated_at) >= +today).length;
  const week = new Date(today);
  week.setDate(week.getDate() - ((week.getDay() + 6) % 7));
  const lectures = Object.values(videos)
    .flat()
    .filter((v) => v.is_completed && Date.parse(v.completed_at || v.updated_at) >= +week).length;
  const streak = computeGlobalStreak(focusSessions);
  let focus = 0,
    breaks = 0,
    night = 0,
    continuous = 0,
    last = now;
  for (const s of [...focusSessions].sort(
    (a, b) => Date.parse(b.completed_at) - Date.parse(a.completed_at),
  )) {
    const end = Date.parse(s.completed_at),
      start = end - (s.actual_seconds ?? s.duration_mins * 60) * 1000;
    if (end < +today) continue;
    const mins = (end - Math.max(start, +today)) / 60000;
    if (/break|rest/i.test(s.mode)) {
      breaks += mins;
      continue;
    }
    focus += mins;
    night += Math.max(0, Math.min(end, +today + 6 * 3600000) - Math.max(start, +today)) / 60000;
    if (last - end <= 300000) {
      continuous += mins;
      last = start;
    }
  }
  if (timer.isRunning && timer.targetEndTimestamp && !/break/i.test(timer.mode)) {
    const elapsed =
      timer.mode === 'custom'
        ? timer.customDurationMins * 60 - timer.timeLeftSec
        : timer.mode === 'pomodoro'
          ? 1500 - timer.timeLeftSec
          : 0;
    focus += Math.max(0, elapsed / 60);
    continuous += Math.max(0, elapsed / 60);
  }
  const fatigue =
    enabled && (continuous >= 90 || (now - +today >= 1800000 && now - +today < 21600000));
  useEffect(() => {
    nudge(fatigue);
    return () => nudge(false);
  }, [fatigue, nudge]);
  const easiest =
    pending[0]?.title ||
    Object.values(videos)
      .flat()
      .filter((v) => !v.is_completed)
      .sort((a, b) => a.duration_sec - b.duration_sec)[0]?.title;
  function sprint(minutes: number, label: string) {
    if (timer.isRunning) return;
    timer.setCustomTimer(minutes);
    usePomodoroStore.setState({ focusLabel: label });
    timer.start();
  }
  async function lighten() {
    if (moving) return;
    setMoving(true);
    tomorrow.setHours(18);
    const due = tomorrow.toISOString(),
      moved: Task[] = [];
    try {
      for (const t of undo?.tasks ??
        pending.filter(
          (t) =>
            ['medium', 'low'].includes(t.priority) &&
            t.due_at &&
            Date.parse(t.due_at) < +new Date(today).setDate(today.getDate() + 1),
        )) {
        const current = useCommandStore.getState().tasksById[t.id];
        if (!current || current.is_done || current.due_at !== (undo?.due ?? t.due_at)) continue;
        await editTaskDetails(t.id, {
          title: current.title,
          notes: current.notes,
          due_at: undo ? t.due_at : due,
        });
        moved.push(t);
      }
      pushSmartToast(
        moved.length
          ? undo
            ? 'Restored dates'
            : 'Moved ' + moved.length + ' tasks to tomorrow'
          : 'No eligible tasks due today or overdue',
        'info',
      );
    } catch {
      pushSmartToast('Some dates could not be updated. Check your tasks.', 'info');
    } finally {
      setMoving(false);
      setUndo(!undo && moved.length ? { tasks: moved, due } : undefined);
    }
  }
  const left = Math.ceil((eye - now) / 1000);
  const summary =
    streak.currentStreakDays +
    ' day streak · ' +
    lectures +
    ' lectures this week · ' +
    wins +
    ' tasks done today';
  const seconds = timer.timeLeftSec;
  if (mode === 'Co-Pilot' && !fatigue && left <= 0) return null;
  return (
    <div className="space-y-3 rounded-locus-md bg-[var(--tone)] p-3 text-xs">
      {mode === 'Motivate' && (
        <>
          <p className="font-semibold">{summary}</p>
          <p>{easiest ? 'Start small · ' + easiest : 'Your task and lecture queues are clear.'}</p>
          <button
            disabled={!easiest || timer.isRunning}
            className="lumi-tool disabled:opacity-50"
            onClick={() => sprint(5, easiest!)}
          >
            Can’t start? 5m Kickstart
          </button>
          <button
            className="lumi-tool ml-2"
            onClick={() => send('Give me a short pep talk. ' + summary)}
          >
            Pep talk
          </button>
        </>
      )}
      {mode === 'Wellbeing' && (
        <>
          <div className="flex gap-4 items-center">
            <Rings
              values={[focus / 120, breaks / Math.max(1, focus / 5), night / 60]}
              label="Today"
            />
            <div className="space-y-2">
              <p>🟣 Focus · {Math.round(focus)} min</p>
              <p>🟢 Breaks · {Math.round(breaks)} min</p>
              <p>🟠 After midnight · {Math.round(night)} min</p>
            </div>
          </div>
          <button
            disabled={timer.isRunning}
            className="lumi-tool disabled:opacity-50"
            onClick={() => sprint(10, 'Zen reset')}
          >
            I’m distracted · 10m Zen reset
          </button>
          <button
            className="lumi-tool ml-2"
            aria-pressed={rain > 0}
            onClick={() => setChannel('rain', rain > 0 ? 0 : 0.35)}
          >
            Rain {rain > 0 ? 'on' : 'off'}
          </button>
        </>
      )}
      {(mode === 'Wellbeing' || fatigue) && left <= 0 && (
        <div>
          {fatigue && <p>Time to rest your eyes?</p>}
          <button className="lumi-tool" onClick={() => rest(Date.now() + 20000)}>
            20-20-20 Eye Break
          </button>
        </div>
      )}
      {left > 0 && (
        <div className="flex items-center gap-3">
          <Rings values={[left / 20]} label={left + 's'} />
          Look at something 20 feet away.
        </div>
      )}
      {timer.isRunning && ['Motivate', 'Wellbeing'].includes(mode) && (
        <div className="flex items-center gap-2">
          <Rings
            values={[seconds / (timer.customDurationMins * 60)]}
            label={Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')}
          />
          {timer.focusLabel}
        </div>
      )}
      {mode === 'Support' && (
        <>
          <p>What’s weighing on you? We can talk it through at your pace.</p>
          <label className="block">
            <input type="checkbox" checked={privateMode} onChange={toggle} /> Don’t save · clear on
            close
          </label>
          <p>
            Replies use cloud AI. Lighten My Load moves low and medium priority tasks due today or
            overdue to tomorrow.
          </p>
          <button className="lumi-tool" disabled={moving} onClick={() => void lighten()}>
            {undo ? 'Undo' : 'Lighten My Load'}
          </button>
        </>
      )}
    </div>
  );
}
