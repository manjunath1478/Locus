import { useState } from 'react';
import { useCommandStore } from '@/stores/useCommandStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { Circle, CheckCircle2 } from 'lucide-react';
export function StudyTasks({ wide }: { wide: boolean }) {
  const [board, setBoard] = useState(false);
  const workspace = useWorkspaceStore((s) => s.activeWorkspaceId);
  const tasks = useCommandStore((s) => s.tasksById);
  const order = useCommandStore((s) => s.taskOrder);
  const toggle = useCommandStore((s) => s.toggleTaskDone);
  const all = order
    .map((id) => tasks[id])
    .filter((t) => t && (workspace === 'all' || t.workspace_id === workspace));
  const columns = wide && board;
  return (
    <section className="study-ui space-y-2">
      <header className="study-head flex-wrap">
        <h3>Today’s tasks</h3>
        {wide && (
          <div className="flex gap-1">
            <button aria-pressed={!columns} onClick={() => setBoard(false)}>
              List
            </button>
            <button aria-pressed={columns} onClick={() => setBoard(true)}>
              Board
            </button>
          </div>
        )}
      </header>
      <div className={columns ? 'grid grid-cols-2 gap-2' : ''}>
        {(columns ? [false, true] : [false]).map((done) => {
          const rows = all.filter((t) => t.is_done === done);
          return (
            <div key={String(done)} className="space-y-1">
              {columns && (
                <small>
                  {done ? 'Done' : 'Open'} · {rows.length}
                </small>
              )}
              <div className="max-h-52 space-y-1 overflow-auto">
                {rows.length ? (
                  rows.map((t) => (
                    <button
                      key={t.id}
                      className="flex w-full items-center gap-2 text-left"
                      aria-pressed={done}
                      onClick={() => void toggle(t.id)}
                    >
                      {done ? (
                        <CheckCircle2 className="shrink-0" size={16} />
                      ) : (
                        <Circle className="shrink-0" size={16} />
                      )}
                      <span className={done ? 'line-through' : ''}>{t.title}</span>
                    </button>
                  ))
                ) : (
                  <p>{done ? 'No completions yet' : 'All caught up'}</p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
