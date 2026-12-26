import {ModuleCheck} from '@/components/study/FeynmanCheckModal';
import { queueStudyRequest } from '@/lib/studyRequest';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from '@tanstack/react-router';
import { useBatchStore } from '@/stores/useBatchStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { courseGroups, type Group } from '@/lib/roadmapViews';
import {
  canAnimate,
  completed,
  pulse,
  entry,
  once,
  useEvents,
  useHistory,
  streakOf,
} from '@/lib/studyPulse';
import { prepareRoute } from '@/lib/lumi/navigation';
import { toLocalIsoDate } from '@/lib/habitUtils';
import { X, Download } from 'lucide-react';
type Win = {
  title: string;
  course?: string;
  group?: Group;
  total?: number;
  next?: string;
  batch?: string;
  hours?: string;
  grand?: boolean;
};
function wallet(win: Win) {
  const canvas = document.createElement('canvas');
  canvas.width = 1400;
  canvas.height = 880;
  const c = canvas.getContext('2d')!;
  const gradient = c.createLinearGradient(0, 0, 1400, 880);
  gradient.addColorStop(0, '#092d33');
  gradient.addColorStop(1, '#0c1224');
  c.fillStyle = gradient;
  c.beginPath();
  c.roundRect(0, 0, 1400, 880, 64);
  c.fill();
  c.fillStyle = '#90efdb';
  c.font = 'bold 36px sans-serif';
  c.fillText('LOCUS     /     COURSE MASTERY', 82, 112);
  c.strokeStyle = '#90efdb';
  c.lineWidth = 5;
  for (const [x, y] of [
    [1090, 90],
    [1280, 118],
    [1130, 266],
    [1300, 245],
  ]) {
    c.beginPath();
    c.moveTo(1190, 175);
    c.lineTo(x, y);
    c.stroke();
    c.beginPath();
    c.arc(x, y, 18, 0, Math.PI * 2);
    c.fill();
  }
  c.beginPath();
  c.arc(1190, 175, 29, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = 'white';
  c.font = 'bold 78px sans-serif';
  c.fillText(win.course!, 82, 418, 1230);
  c.font = '44px sans-serif';
  c.fillText(win.total + ' lessons    ·    ' + win.hours + ' hours    ·    100%', 82, 530);
  c.fillStyle = '#90efdb';
  c.font = '36px sans-serif';
  c.fillText('Mind Map  ✓', 82, 760);
  c.fillText(new Date().toLocaleDateString(undefined, { dateStyle: 'long' }), 890, 760, 430);
  const link = document.createElement('a');
  link.download = 'LOCUS-mastery.png';
  link.href = canvas.toDataURL();
  link.click();
}
function Burst({ win }: { win: Win }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    window.dispatchEvent(new Event('lumi-win'));
    const el = canvas.current!,
      ctx = el.getContext('2d'),
      media = matchMedia('(prefers-reduced-motion: reduce)');
    if (!ctx || !canAnimate(media.matches)) return;
    const w = (el.width = innerWidth),
      h = (el.height = innerHeight);
    const colors = [
      getComputedStyle(document.documentElement).getPropertyValue('--accent-primary').trim() ||
        '#6366f1',
      '#14b8a6',
      '#ffbd58',
      '#818cf8',
      '#ff839b',
    ];
    const bits = Array.from({ length: win.grand ? 230 : win.group ? 145 : 38 }, (_, i) => ({
      x: win.grand ? Math.random() * w : w * (i % 2 ? 0.05 : 0.95),
      y: win.grand ? -Math.random() * h : h * 0.68,
      dx: (i % 2 ? 1 : -1) * Math.random() * w * (win.grand ? 0.1 : 0.58),
      dy: win.grand ? 120 : -(0.35 + Math.random()) * h,
      a: Math.random() * 10,
      color: colors[i % colors.length],
    }));
    let id = 0;
    const start = performance.now();
    function draw(now: number) {
      const t = (now - start) / 1000,
        end = win.grand ? 3 : win.group ? 2.6 : 1.2;
      ctx!.clearRect(0, 0, w, h);
      if (t > end || media.matches) return;
      ctx!.globalAlpha = Math.min(1, (end - t) * 2);
      for (const b of bits) {
        ctx!.save();
        ctx!.translate(b.x + b.dx * t, b.y + b.dy * t + 0.57 * h * t * t);
        ctx!.rotate(b.a + t * 5);
        ctx!.fillStyle = b.color;
        ctx!.fillRect(-4, -2, 9, 5 * Math.cos(b.a + t * 8));
        ctx!.restore();
      }
      id = requestAnimationFrame(draw);
    }
    id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, [win]);
  return (
    <canvas
      ref={canvas}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-[20100] h-dvh w-screen"
    />
  );
}
export function CelebrationEngine() {
  const [queue, set] = useState<Win[]>([]),
    nav = useNavigate();
  const events = useEvents(),
    days = useHistory(events);
  const win = queue[0],
    close = () => set((q) => q.slice(1));
  useEffect(() => {
    function add(w: Win) {
      set((q) => [...q, w]);
    }
    function small(e: Event) {
      add({ title: (e as CustomEvent<string>).detail });
    }
    window.addEventListener('study-win', small);
    const off = useBatchStore.subscribe((s, prev) => {
      if (!s.isLoaded || !prev.isLoaded || s.videosByBatch === prev.videosByBatch) return;
      for (const [id, vs] of Object.entries(s.videosByBatch)) {
        const before = prev.videosByBatch[id],
          batch = s.batches[id];
        if (!batch || !before || before === vs) continue;
        const pending = new Set(before.filter((v) => !v.is_completed).map((v) => v.id));
        const changed = vs.filter((v) => pending.has(v.id) && v.is_completed);
        if (!changed.length) continue;
        for (const v of changed) void pulse.events.put(entry('lesson', v.title, v.id, id, v.id));
        const groups = courseGroups(batch.modules, vs);
        const grand = vs.every((v) => v.is_completed);
        const group = completed(groups, new Set(changed.map((v) => v.id)))[0];
        if (!grand && !group) continue;
        const next =
          groups
            .slice(groups.indexOf(group) + 1)
            .flatMap((g) => g.items)
            .find((v) => !v.is_completed) ?? vs.find((v) => !v.is_completed);
        add({
          title: grand ? 'Course mastered' : 'Module mastered',
          grand,
          group,
          batch: id,
          course: batch.title,
          total: vs.length,
          hours: (vs.reduce((n, v) => n + v.duration_sec, 0) / 3600).toFixed(1),
          next: next?.id,
        });
      }
    });
    const stop = useCommandStore.subscribe((s, p) => {
      if (s.focusSessions.length !== p.focusSessions.length + 1) return;
      const goal = Math.max(15, useThemeStore.getState().dailyGoalMins || 90);
      const today = toLocalIsoDate(new Date());
      const sum = (sessions: typeof s.focusSessions) =>
        sessions.reduce(
          (n, f) => n + (toLocalIsoDate(new Date(f.completed_at)) === today ? f.duration_mins : 0),
          0,
        );
      if (sum(p.focusSessions) < goal && sum(s.focusSessions) >= goal)
        void once('goal:' + today, 'Daily focus goal reached');
    });
    return () => {
      off();
      stop();
      window.removeEventListener('study-win', small);
    };
  }, []);
  useEffect(() => {
    const { count } = streakOf(days);
    if (events && [7, 14, 30].includes(count) && days[0].minutes + days[0].runs + days[0].lessons)
      void once('streak:' + count + ':' + days[0].date, count + ' days of study');
  }, [days, events]);
  useEffect(() => {
    if (!win) return;
    const timer = !win.course ? window.setTimeout(close, 2300) : 0;
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', escape);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', escape);
    };
  }, [win]);
  if (!win) return null;
  const g = win.group;
  function tutor(prompt: string) {
    close();
    void nav({
      to: '/ai-studio',
      search: {
        prompt: queueStudyRequest(
          prompt +
            ' for ' +
            win.course +
            ' / ' +
            g?.title +
            '. Topics: ' +
            g?.items.map((v) => v.title).join(', '),
        ),
      },
    });
  }
  return createPortal(
    <>
      <Burst win={win} />
      {!win.course ? (
        <div role="status" className="pulse-toast">
          ✦ {win.title}
        </div>
      ) : (
        <div className="pulse-shade" onClick={close}>
          <section
            role="dialog"
            aria-label={win.title}
            className="pulse-card mastery"
            onClick={(e) => e.stopPropagation()}
          >
            <button className="float-right" aria-label="Close celebration" onClick={close}>
              <X size={18} />
            </button>
            <div className="pulse-label">✦ {win.title} · 100%</div>
            <h2 className="my-3 text-2xl font-semibold tracking-tight">
              {win.grand ? win.course : g?.title}
            </h2>
            {win.grand && (
              <button className="pulse-primary mb-4" onClick={() => wallet(win)}>
                <Download size={16} /> Save mastery PNG · {win.hours} hrs
              </button>
            )}
            {g && (
              <>
                <p>
                  {win.grand ? g.title + ' · ' : ''}
                  {g.total} lessons · {(g.seconds / 3600).toFixed(1)} hrs ·{' '}
                  {Math.round((100 * g.total) / win.total!)}% of course
                </p>
                <div className="mt-4 grid gap-2">
                  <button onClick={() => tutor('Create a concise module cheat sheet')}>
                    Module Cheat Sheet
                  </button>
                  <button onClick={() => tutor('@Quiz & Flashcards Create a 5-MCQ mastery check')}>
                    5-MCQ Mastery Check
                  </button>
                  <button
                    onClick={() =>
                      tutor(
                        'Coach me using the Feynman technique. Ask me to teach back one idea at a time',
                      )
                    }
                  >
                    Teach It Back (Feynman)
                  </button>
                  <ModuleCheck group={g}/>
                  {win.next && (
                    <button
                      className="pulse-primary"
                      onClick={() => {
                        prepareRoute('/batches');
                        void nav({
                          to: '/batches/$batchId',
                          params: { batchId: win.batch! },
                          search: { v: win.next },
                        });
                        close();
                      }}
                    >
                      Start Next Module →
                    </button>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </>,
    document.body,
  );
}
