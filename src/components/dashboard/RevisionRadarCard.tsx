import { saveActiveCollectionSelection } from '@/lib/toolCollections';
import { useState, useEffect } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useBatchStore } from '@/stores/useBatchStore';
import { useCountdownStore } from '@/stores/useCountdownStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { useOfflineQuery } from '@/hooks/useOfflineQuery';
import { offlineDb } from '@/lib/dexie';
import {
  dayAgo,
  entry,
  micro,
  pulse,
  radar,
  readiness,
  streakOf,
  useDecks,
  useEvents,
  useHistory,
  type Review,
} from '@/lib/studyPulse';
import { toLocalIsoDate } from '@/lib/habitUtils';
import { prepareRoute } from '@/lib/lumi/navigation';
import { courseGroups } from '@/lib/roadmapViews';
import { Radar, ChartNoAxesColumn, GraduationCap } from 'lucide-react';
import { pushSmartToast } from '@/components/ui/SmartToast';

export function RevisionRadarCard() {
  const events = useEvents(),
    days = useHistory(events),
    cards = useDecks() ?? [];
  const batches = useBatchStore((s) => s.batches),
    videos = useBatchStore((s) => s.videosByBatch);
  const workspace = useWorkspaceStore((s) => s.activeWorkspaceId);
  const courses = Object.values(batches).filter(
    (c) => workspace === 'all' || c.workspace_ids.includes(workspace),
  );
  const mastery = useOfflineQuery(
    () => offlineDb.topicMastery.where('batchId').anyOf(Object.keys(batches)).toArray(),
    [batches],
  );
  const countdowns = useCountdownStore((s) => s.items);
  const [run, start] = useState<Review[]>([]),
    [left, seconds] = useState(300),
    [wrapped, wrap] = useState(new Date().getDay() === 0),
    [inspect, select] = useState(0);
  const nav = useNavigate();
  const notices = events ?? [],
    reviews = new Map(notices.filter((e) => e.kind === 'review').map((e) => [e.target, e.time]));
  const today = new Date();
  const candidates: Review[] = [];
  for (const c of courses) {
    for (const g of courseGroups(c.modules, videos[c.id] ?? [])) {
      const viewed = g.items.filter((v) => v.is_completed || v.last_watched_sec > 0);
      if (!viewed.length) continue;
      const time = Math.max(
        ...viewed.map((v) => Date.parse(v.updated_at)),
        ...(mastery ?? [])
          .filter((m) => m.batchId === c.id && g.videoIds.includes(m.videoId))
          .map((m) => m.lastReviewedAt ?? 0),
      );
      candidates.push({
        kind: 'Mind map',
        title: g.title,
        id: c.id + '-' + g.id,
        time,
        hint:
          g.recallPrompts?.[0] ||
          'Connect these ideas from memory: ' +
            viewed
              .slice(0, 4)
              .map((v) => v.title)
              .join(', '),
        href: '/batches/' + c.id + '/roadmap#mind',
      });
    }
  }
  for (const card of cards)
    if (['hard', 'again'].includes(card.confidence))
      candidates.push({
        kind: 'Flashcard',
        title: card.front,
        hint: card.back,
        id: card.collection + card.id,
        collection: card.collection,
        time: 0,
        href: '/tools?tool=flashcards',
      });
  for (const e of notices)
    if (e.kind === 'problem' && (workspace === 'all' || workspace === e.workspace))
      candidates.push({
        kind: 'DSA',
        title: e.title,
        id: e.id,
        hint: 'Describe the invariant, complexity and one edge case.',
        time: e.time,
        href: e.target!,
      });
  const list = radar(
    candidates.filter(
      (c) =>
        !reviews.has(c.id) ||
        Date.now() - reviews.get(c.id)! >= (c.kind === 'Mind map' ? 14 : 1) * 86400000,
    ),
  );
  const current = run[0],
    active = !!current;
  useEffect(() => {
    if (!active) return;
    const until = Date.now() + 300000;
    const id = setInterval(
      () => seconds(Math.max(0, Math.ceil((until - Date.now()) / 1000))),
      1000,
    );
    return () => clearInterval(id);
  }, [active]);
  const streak = streakOf(days),
    week = toLocalIsoDate(dayAgo((today.getDay() + 6) % 7));
  const totals = days
    .slice(0, 7)
    .reduce((a, d) => [a[0] + d.minutes, a[1] + d.lessons, a[2] + d.runs], [0, 0, 0]);
  const best = [...days.slice(0, 7)].sort((a, b) => b.minutes - a.minutes)[0];
  return (
    <div className="pulse-grid">
      <section className="pulse-card">
        <h2>
          <Radar size={17} />
          Revision Radar{' '}
          <small>
            {active ? Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') : '5 min'}
          </small>
        </h2>
        {current ? (
          <div className="my-3 space-y-2">
            <strong>{current.title}</strong>
            <details key={current.id}>
              <summary>{current.kind === 'Flashcard' ? 'Show answer' : 'Recall prompt'}</summary>
              {current.hint}
            </details>
            <button
              onClick={() => {
                if (current.collection) {
                  saveActiveCollectionSelection('flashcards', workspace, current.collection);
                }
                prepareRoute(current.href);
                void nav({ href: current.href });
              }}
            >
              Open source
            </button>
            <button
              className="pulse-primary"
              onClick={async () => {
                await pulse.events.put(
                  entry('review', current.title, current.id, undefined, current.id),
                );
                if (current.kind === 'DSA') await pulse.events.delete(current.id);
                start(run.slice(1));
                if (run.length === 1) micro('Revision sweep complete');
              }}
            >
              {run.length === 1 ? 'Finish sweep' : 'Reviewed · Next'}
            </button>{' '}
            <button onClick={() => start([])}>End</button>
          </div>
        ) : (
          <>
            {list.length ? (
              list.map((r) => (
                <div className="my-2 flex gap-2" key={r.id}>
                  <span className="pulse-label">{r.kind}</span>
                  <span className="truncate">{r.title}</span>
                </div>
              ))
            ) : (
              <p className="my-3 opacity-70">
                All clear. Missed cards, older modules and coding problems marked Revisit will
                appear here.
              </p>
            )}
            <button
              disabled={!list.length}
              className="pulse-primary"
              onClick={() => {
                seconds(300);
                start(list);
              }}
            >
              Start 5-Min Sweep
            </button>
          </>
        )}
      </section>
      <section className="pulse-card">
        <h2>
          <ChartNoAxesColumn size={17} />
          Study rhythm <small className="streak">{streak.count}d streak</small>
        </h2>
        <div className="pulse-heat">
          {days
            .slice(0, 112)
            .reverse()
            .map((d, i) => {
              const total = d.lessons * 15 + d.minutes + d.runs * 5;
              return (
                <button
                  key={d.date}
                  title={
                    d.date +
                    ' · ' +
                    d.minutes +
                    ' min · ' +
                    d.lessons +
                    ' lessons · ' +
                    d.runs +
                    ' runs'
                  }
                  aria-label={'Activity ' + d.date}
                  onFocus={() => select(111 - i)}
                  onMouseEnter={() => select(111 - i)}
                  style={{ opacity: total ? Math.min(1, 0.32 + total / 100) : 0.1 }}
                />
              );
            })}
        </div>
        <p className="text-[11px]">
          {days[inspect].date} · {days[inspect].minutes} min · {days[inspect].lessons} lessons ·{' '}
          {days[inspect].runs} runs
        </p>
        <div className="mt-2 flex items-center justify-between gap-1">
          <span className="text-xs opacity-70">
            Weekly freeze · {streak.used.has(week) ? 'used' : 'available'}
          </span>
          <button onClick={() => wrap(!wrapped)} aria-expanded={wrapped}>
            Mini Wrapped
          </button>
        </div>
        {wrapped && (
          <div className="mt-3">
            <div className="grid grid-cols-3 gap-2">
              {['Focus min', 'Lessons', 'Code runs'].map((label, i) => (
                <div key={label} className="rounded-locus-sm bg-current/5 p-2 text-xs">
                  <b className="block text-lg">{totals[i]}</b>
                  {label}
                </div>
              ))}
            </div>
            <p className="mt-2">
              Lumi ·{' '}
              {best.minutes
                ? 'Your longest focus day this week was ' +
                  best.date +
                  ' with ' +
                  best.minutes +
                  ' minutes.'
                : totals[1] + totals[2] + ' learning steps in the last seven days.'}
            </p>
          </div>
        )}
      </section>
      <details
        className="pulse-card col-span-full"
        open={
          notices.some((e) => e.kind === 'exam' && countdowns.some((c) => c.id === e.target)) ||
          undefined
        }
      >
        <summary className="cursor-pointer font-semibold">
          <GraduationCap className="mr-2 inline" size={17} />
          Exam readiness · Pin an exam
        </summary>
        {notices
          .filter((e) => e.kind === 'exam')
          .map((e) => {
            const exam = countdowns.find((c) => c.id === e.target),
              course = courses.find((c) => c.id === e.course);
            if (!course || !exam || !exam.is_pinned) return null;
            const vs = videos[course.id] ?? [],
              deck = cards.filter((c) =>
                e.collection
                  ? c.collection === e.collection
                  : c.batchId === course.id ||
                    [c.name, c.deck].some((x) =>
                      x?.toLowerCase().includes(course.title.toLowerCase()),
                    ),
              );
            const recent = new Set(
              mastery
                ?.filter(
                  (m) =>
                    m.batchId === course.id &&
                    m.lastReviewedAt &&
                    Date.now() - m.lastReviewedAt < 14 * 86400000,
                )
                .map((m) => m.videoId),
            );
            for (const group of courseGroups(course.modules, vs)) {
              const reviewed = reviews.get(course.id + '-' + group.id);
              if (reviewed && Date.now() - reviewed < 14 * 86400000) {
                for (const id of group.videoIds) recent.add(id);
              }
            }
            const pct = readiness(
              vs.filter((v) => v.is_completed).length / (vs.length || 1),
              deck.length
                ? deck.filter((c) => ['easy', 'good'].includes(c.confidence)).length / deck.length
                : null,
              vs.filter((v) => recent.has(v.id)).length / (vs.length || 1),
            );
            return (
              <div key={e.id} className="my-3">
                <b>
                  {exam.title} · {pct}% ready
                </b>{' '}
                · {Math.ceil((Date.parse(exam.target_date) - Date.now()) / 86400000)} days{' '}
                <progress className="w-full" value={pct} max={100} />
                <small>
                  Lessons · {deck.length ? deck.length + ' cards' : 'no linked cards'} ·{' '}
                  {recent.size} recently reviewed
                </small>
              </div>
            );
          })}
        {courses.length ? (
          <form
            className="mt-3 flex flex-wrap gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                course = batches[String(f.get('course'))];
              const title = f.get('kind') + ' · ' + course.title;
              const exam = await useCountdownStore
                .getState()
                .createCountdown({
                  workspaceId: workspace === 'all' ? course.workspace_ids[0] : workspace,
                  title,
                  targetDateIso: new Date(String(f.get('date')) + 'T09:00').toISOString(),
                  isPinned: true,
                });
              if (exam)
                await pulse.events.put({
                  ...entry('exam', title, exam.id, course.id),
                  collection: String(f.get('deck') ?? ''),
                });
              else pushSmartToast('Could not pin exam', 'info');
            }}
          >
            <select name="kind" aria-label="Exam type">
              <option>CIE</option>
              <option>SEE</option>
              <option>Lab</option>
            </select>
            <select className="max-w-full" aria-label="Exam course" name="course">
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
            <select className="max-w-full" name="deck" aria-label="Flashcard deck">
              <option value="">Auto-match cards</option>
              {Array.from(new Map(cards.map((c) => [c.collection, c.name]))).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
            <input
              required
              type="date"
              name="date"
              min={toLocalIsoDate(today)}
              aria-label="Exam date"
            />
            <button className="pulse-primary">Pin exam</button>
          </form>
        ) : (
          <p className="mt-2">Add a course in Batchify to link an exam date.</p>
        )}
      </details>
    </div>
  );
}
