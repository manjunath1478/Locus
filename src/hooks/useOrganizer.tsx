import { useEffect, useState } from 'react';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
export function useOrganizer(text: string) {
  const [applied, set] = useState('');
  useEffect(() => {
    if (!text) set('');
  }, [text]);
  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const active = useWorkspaceStore((s) => s.activeWorkspaceId);
  const list = Object.values(workspaces);
  const tag = /exam|test|cie|see\b|final|revision|quiz/i.test(text)
    ? 'exam'
    : /code|python|algorithm|dsa|program/i.test(text)
      ? 'coding'
      : /personal|habit|health/i.test(text)
        ? 'personal'
        : 'study';
  const workspace =
    list.find((w) => w.name.toLowerCase().includes(tag)) ?? workspaces[active] ?? list[0];
  const priority = /today|urgent|deadline|tomorrow|exam/i.test(text)
    ? ('high' as const)
    : ('medium' as const);
  const chosen = !!text && applied === text;
  const chip =
    workspace && text.trim().length > 3 ? (
      <button
        type="button"
        className="study-chip"
        aria-pressed={chosen}
        onClick={() => set(chosen ? '' : text)}
      >
        {chosen ? '✓ Applied' : 'Suggest'} · {workspace.name} · {priority} · #{tag}
      </button>
    ) : null;
  return {
    chip,
    choice:
      chosen && workspace ? { workspaceId: workspace.id, priority, notes: '#' + tag } : null,
  };
}
