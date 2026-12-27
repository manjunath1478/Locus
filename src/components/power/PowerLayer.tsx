import { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import { ambientSynth, sounds } from '@/lib/audio/ambientSynth';
import { useAuthStore } from '@/stores/useAuthStore';
import { usePlayerStore } from '@/stores/usePlayerStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { useBatchStore } from '@/stores/useBatchStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { prepareRoute } from '@/lib/lumi/navigation';
import { micro, entry, pulse } from '@/lib/studyPulse';
import { pushSmartToast } from '@/components/ui/SmartToast';
import { Volume2, VolumeX } from 'lucide-react';
export function AmbientPill() {
  const [sound, choose] = useState<(typeof sounds)[number]>(sounds[0]),
    [level, set] = useState(0.25),
    [playing, play] = useState(false);
  const engine = useRef<ReturnType<typeof ambientSynth>>(null);
  function stop() {
    engine.current?.close();
    engine.current = null;
    play(false);
  }
  useEffect(
    () => () => {
      engine.current?.close();
    },
    [],
  );
  return (
    <div className="ambient-pill">
      <select
        aria-label="Ambient sound"
        value={sound}
        onChange={(e) => {
          stop();
          choose(e.target.value as typeof sound);
        }}
      >
        {sounds.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
      <input
        type="range"
        aria-label="Ambient volume"
        min="0"
        max="1"
        step=".01"
        value={level}
        onChange={(e) => {
          set(+e.target.value);
          engine.current?.volume(+e.target.value);
        }}
      />
      <button
        aria-label={playing ? 'Mute ambient sound' : 'Start ambient sound'}
        onClick={() => {
          if (playing) return stop();
          try {
            engine.current = ambientSynth(sound, true);
            engine.current?.volume(level);
            play(true);
          } catch {
            pushSmartToast('Audio unavailable in this browser', 'info');
          }
        }}
      >
        {playing ? <Volume2 size={16} /> : <VolumeX size={16} />}
      </button>
    </div>
  );
}
function ZenBar({ code, exit }: { code: boolean; exit: () => void }) {
  const fraction = usePlayerStore((s) => s.currentTime / (s.duration || 1));
  const focus = usePomodoroStore((s) => s.timeLeftSec);
  const [initial] = useState(focus);
  const ready = useBatchStore((s) => s.videosByBatch);
  const id = document.querySelector<HTMLElement>('.pulse-zen')?.dataset.course;
  const vs = id ? ready[id] : undefined;
  const ratio = code
    ? vs?.length
      ? vs.filter((v) => v.is_completed).length / vs.length
      : 1 - focus / (initial || 1)
    : fraction;
  const clampedRatio = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  const pct = Math.round(clampedRatio * 100);
  return (
    <div className="zen-bar" data-testid="zen-floating-dock">
      <i style={{ transform: 'scaleX(' + clampedRatio + ')' }} />
      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums text-[var(--text-primary)]">
        <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)] shadow-[0_0_8px_var(--accent-primary)]" />
        <span>{pct}%</span>
      </span>
      <AmbientPill />
      <button
        type="button"
        onClick={exit}
        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/90 px-3 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-border)] hover:text-[var(--accent-primary)] active:scale-95"
      >
        <span>Exit Zen</span>
        <kbd className="hidden rounded bg-black/15 px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)] sm:inline dark:bg-white/10">
          Esc
        </kbd>
      </button>
    </div>
  );
}
export function Revisit({ course, path }: { course: string; path: string }) {
  return (
    <button
      className="study-chip"
      onClick={async () => {
        const key = course + ':' + path;
        const item = entry(
          'problem',
          path,
          '/code-studio?batchId=' +
            encodeURIComponent(course) +
            '#file=' +
            encodeURIComponent(path),
          course,
          key,
        );
        await pulse.events.put(item);
        await pulse.events.delete(entry('review', '', undefined, undefined, item.id).id);
        pushSmartToast('Marked Revisit · Revision Radar', 'success');
      }}
    >
      Revisit
    </button>
  );
}
export function SyncBadge() {
  const [online, change] = useState(navigator.onLine);
  const state = useBatchStore((s) => s.syncState);
  const isDemoMode = useAuthStore((s) => s.isDemoMode);
  const hasUser = useAuthStore((s) => Boolean(s.user));
  const isLocalOnly = isDemoMode || !hasUser;
  useEffect(() => {
    const update = () => change(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return (
    <small className="pulse-label" title={isLocalOnly ? 'Local-first Dexie storage' : 'Course sync'}>
      {!online || state === 'offline'
        ? 'Offline'
        : isLocalOnly
          ? 'Local'
          : state === 'saved'
            ? 'Synced ✓'
            : state === 'saving'
              ? 'Saving…'
              : state === 'error' || state === 'migration-pending'
                ? 'Sync pending'
                : 'Local'}
    </small>
  );
}
export function PowerLayer() {
  const [modal, set] = useState(''),
    [zen, show] = useState<HTMLElement | null>(null);
  const path = useRouterState({ select: (s) => s.location.pathname });
  const nav = useNavigate();
  useEffect(() => {
    show(null);
    set('');
  }, [path]);
  useEffect(() => {
    if (!zen) return;
    zen.classList.add('pulse-zen');
    zen.setAttribute('popover', 'manual');
    zen.showPopover?.();
    return () => {
      if (zen.matches(':popover-open')) zen.hidePopover();
      zen.removeAttribute('popover');
      zen.classList.remove('pulse-zen');
    };
  }, [zen]);
  useEffect(() => {
    const togglePlayer = () => show(zen ? null : document.querySelector<HTMLElement>('[data-zen="player"]'));
    function key(e: KeyboardEvent) {
      if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || e.isComposing) return;
      const k = e.key.toLowerCase();
      if (k === 'escape' && (modal || zen)) {
        e.stopPropagation();
        set('');
        show(null);
        return;
      }
      if (
        (e.target as HTMLElement)?.closest(
          'textarea,input,select,[contenteditable=true], [role=dialog]',
        ) ||
        modal ||
        ['/auth', '/welcome'].includes(path)
      )
        return;
      const player=document.querySelector<HTMLElement>('[data-zen="player"]');
      if(player && (k==='n'||k==='t')) return;
      if (k === 'z') {
        const target = player ?? Array.from(document.querySelectorAll<HTMLElement>('[data-zen]'))
          .filter((el) => el.getClientRects().length)
          .at(-1);
        if (!target) return;
        show(zen ? null : target);
      } else if (!zen && ['?', 'n', 't'].includes(k)) set(k);
      else return;
      e.preventDefault();
      e.stopPropagation();
    }
    window.addEventListener('locus-player-zen',togglePlayer);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('locus-player-zen',togglePlayer);
      window.removeEventListener('keydown', key, true);
    };
  }, [path, modal, zen]);
  if (zen)
    return createPortal(<ZenBar code={zen.dataset.zen === 'code'} exit={() => show(null)} />, zen);
  if (!modal) return null;
  return createPortal(
    <div className="pulse-shade" onClick={() => set('')}>
      <section
        className="pulse-card mastery"
        role="dialog"
        aria-label="Shortcuts"
        onClick={(e) => e.stopPropagation()}
      >
        <button className="float-right" aria-label="Close" onClick={() => set('')}>
          ×
        </button>
        {modal === '?' ? (
          <>
            <h2>Keyboard shortcuts</h2>
            {[
              ['⌘ / Ctrl + K', 'Search workspace'],
              ['Alt + Space', 'Jarvis'],
              ['Z', 'Zen in player or editor'],
              ['N', 'New note'],
              ['T', 'New task'],
              ['?', 'Shortcuts'],
              ['Esc', 'Exit'],
            ].map(([k, label]) => (
              <p className="mt-3 flex justify-between" key={k}>
                {label}
                <kbd>{k}</kbd>
              </p>
            ))}
          </>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const title = String(new FormData(e.currentTarget).get('title')).trim();
              if (!title) return;
              const ws = useWorkspaceStore.getState(),
                id = ws.activeWorkspaceId === 'all' ? ws.workspaceOrder[0] : ws.activeWorkspaceId;
              try {
                if (modal === 'n') {
                  const note = await useLibraryStore
                    .getState()
                    .createMarkdownNote({
                      workspaceIds: [id],
                      title,
                      contentMd: '',
                      folderId: null,
                    });
                  prepareRoute('/library');
                  void nav({ to: '/library', search: { materialId: note.id } });
                } else {
                  const task = await useCommandStore
                    .getState()
                    .createTask({ workspaceId: id, title, priority: 'medium' });
                  if (!task) throw Error();
                  pushSmartToast('Task added');
                }
                set('');
              } catch {
                pushSmartToast('Could not save this item', 'info');
              }
            }}
          >
            <h2>{modal === 'n' ? 'New note' : 'New task'}</h2>
            <input className="my-4 w-full" autoFocus required name="title" placeholder="Title" />
            <button className="pulse-primary">Create</button>
          </form>
        )}
      </section>
    </div>,
    document.body,
  );
}
const swipeStarts = new WeakMap<Element, React.Touch>();
export function swipeTask(id: string) {
  return {
    onTouchStart: (e: React.TouchEvent) => {
      if (e.touches.length === 1) swipeStarts.set(e.currentTarget, e.touches[0]);
      else swipeStarts.delete(e.currentTarget);
    },
    onTouchEnd: async (e: React.TouchEvent) => {
      const start = swipeStarts.get(e.currentTarget);
      swipeStarts.delete(e.currentTarget);
      if (!start || start.identifier !== e.changedTouches[0].identifier) return;
      const { clientX: x, clientY: y } = start;
      const p = e.changedTouches[0],
        diff = p.clientX - x;
      if (Math.abs(diff) < 72 || Math.abs(p.clientY - y) > 35) return;
      const store = useCommandStore.getState(),
        t = store.tasksById[id];
      if (!t || t.is_done) return;
      if (diff > 0) {
        if (await store.toggleTaskDone(id)) micro('Task complete');
      } else {
        const due = new Date();
        due.setDate(due.getDate() + 1);
        due.setHours(9, 0, 0, 0);
        const move = (date: string | null) =>
          store.editTaskDetails(id, { title: t.title, notes: t.notes, due_at: date });
        await move(due.toISOString());
        pushSmartToast('Moved to tomorrow', 'info', {
          durationMs: 5000,
          actionLabel: 'Undo',
          onAction: () => void move(t.due_at),
        });
      }
    },
  };
}
