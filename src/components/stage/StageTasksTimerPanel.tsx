import { useState } from 'react';
import { useCommandStore } from '@/stores/useCommandStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { clock } from '@/lib/stageContextBridge';
import { resolveToolWorkspaceId } from '@/lib/toolCollections';
export default function Tasks() {
  const { start, pause, reset, timeLeftSec, isRunning } = usePomodoroStore();
  const { taskOrder, tasksById, createTask, toggleTaskDone } =
    useCommandStore();
  const ws = useWorkspaceStore((s) => s.activeWorkspaceId);
  const [title, setTitle] = useState('');
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  return (
    <div className="stage-column">
      <div className="stage-row">
        <b className="text-lg tabular-nums">{clock(timeLeftSec)}</b>
        <button onClick={isRunning ? pause : start}>
          {isRunning ? 'Pause' : 'Start'}
        </button>
        <button onClick={reset}>Reset</button>
      </div>
      <form
        className="flex gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (title.trim())
            void createTask({
              workspaceId: resolveToolWorkspaceId(ws),
              priority: 'medium',
              title: title.trim(),
            }).then((t) => {
              if (t) setTitle('');
            });
        }}
      >
        <input
          className="min-w-0 flex-1"
          aria-label="Today's top tasks"
          placeholder="Today's top tasks"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <button>+ Add</button>
      </form>
      <div className="overflow-auto">
        {taskOrder
          .map((id) => tasksById[id])
          .filter(
            (t) =>
              t &&
              (ws === 'all' || t.workspace_id === ws) &&
              (!t.due_at || new Date(t.due_at) <= today),
          )
          .map((t) => (
            <label key={t.id} className="flex items-center gap-2 py-2">
              <input
                type="checkbox"
                checked={t.is_done}
                onChange={() => void toggleTaskDone(t.id)}
              />
              <span className={t.is_done ? 'line-through' : ''}>{t.title}</span>
            </label>
          ))}
      </div>
    </div>
  );
}
