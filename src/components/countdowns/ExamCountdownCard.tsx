import type { ReactNode } from 'react';
import { Timer } from 'lucide-react';
import { CountdownStickerGlyph } from './CountdownStickerGlyph';
import type { CountdownItem } from '@/types/database';
import {
  computeCountdownSnapshot,
  normalizeDisplay,
  resolveCountdownAccent,
  displayStyles,
  resolveCountdownUrgency,
  readinessPercent,
  pickPrimaryCountdown,
  type CountdownDisplayStyle,
  type CountdownDisplayMeta,
} from '@/lib/countdownUtils';
import { useCountdownStore } from '@/stores/useCountdownStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { useBatchStore } from '@/stores/useBatchStore';
import '../widgets/study.css';

export function DisplayPicker({ id, meta }: { id: string; meta: CountdownDisplayMeta }) {
  const batches = useBatchStore((s) => s.batches);
  const update = useCountdownStore((s) => s.updateCountdownStyle);
  const current = normalizeDisplay(meta);
  return (
    <div className="study-ui space-y-2">
      <div className="grid grid-cols-2 gap-1">
        {(Object.keys(displayStyles) as CountdownDisplayStyle[]).map((displayStyle) => (
          <button
            key={displayStyle}
            aria-pressed={displayStyle === current.displayStyle}
            onClick={() => void update(id, { displayStyle })}
          >
            {displayStyles[displayStyle]}
          </button>
        ))}
      </div>
      <select
        aria-label="Linked course"
        className="w-full"
        value={current.linkedBatchId ?? ''}
        onChange={(e) => void update(id, { linkedBatchId: e.target.value || null })}
      >
        <option value="">Workspace tasks</option>
        {Object.values(batches).map((b) => (
          <option key={b.id} value={b.id}>
            {b.title}
          </option>
        ))}
      </select>
      <div className="flex gap-2">
        <input
          className="flex-1 w-0"
          aria-label="Exam sub-label"
          placeholder="Sub-label"
          value={current.customLabel}
          maxLength={64}
          onChange={(e) => void update(id, { customLabel: e.target.value })}
        />
        <label>
          <input
            className="w-16"
            aria-label="Study span in days"
            type="number"
            min={1}
            max={3650}
            defaultValue={current.totalSpanDays}
            onBlur={(e) => {
              const totalSpanDays = normalizeDisplay({
                totalSpanDays: e.target.valueAsNumber,
              }).totalSpanDays;
              e.target.value = String(totalSpanDays);
              void update(id, { totalSpanDays });
            }}
          />{' '}
          days
        </label>
      </div>
    </div>
  );
}

function Readiness({ batch, workspace }: { batch: string | null; workspace: string }) {
  const videos = useBatchStore((s) => (batch ? s.videosByBatch[batch] : undefined));
  const tasks = useCommandStore((s) => s.tasksById);
  const scoped = Object.values(tasks).filter(
    (t) => workspace === 'all' || t.workspace_id === workspace,
  );
  const linkedTasks = batch ? scoped.filter((t) => t.batch_id === batch) : [];
  const relevant = linkedTasks.length ? linkedTasks : scoped;
  const pct = videos?.length
    ? readinessPercent(videos.filter((v) => v.is_completed).length, videos.length)
    : readinessPercent(relevant.filter((t) => t.is_done).length, relevant.length);
  return (
    <div
      className="relative size-20"
      title={videos?.length ? 'Lessons completed' : 'Tasks completed'}
    >
      <svg className="-rotate-90" viewBox="0 0 80 80" fill="none" strokeWidth={6}>
        <circle cx="40" cy="40" r="35" stroke="var(--border-subtle)" />
        <circle
          cx="40"
          cy="40"
          r="35"
          pathLength="100"
          strokeDasharray={pct + ' 100'}
          strokeLinecap="round"
          stroke="var(--exam)"
        />
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <strong>{pct}%</strong>
        <small>ready</small>
      </div>
    </div>
  );
}

export function StandbyExam({ now }: { now: Date }) {
  const items = useCountdownStore((s) => s.items);
  const workspace = useWorkspaceStore((s) => s.activeWorkspaceId);
  const item = pickPrimaryCountdown(items, workspace, now.getTime());
  return item ? (
    <ExamCountdownCard item={item} nowMs={now.getTime()} />
  ) : (
    <p>Pin an exam from your Dashboard.</p>
  );
}

export function ExamCountdownCard({
  item,
  nowMs,
  children,
}: {
  item: CountdownItem;
  nowMs: number;
  children?: ReactNode;
}) {
  const meta = useCountdownStore((s) => s.stickerMetaById[item.id]);
  const workspace = useWorkspaceStore((s) => s.activeWorkspaceId);
  const sprint = usePomodoroStore((s) => s.startPrepSprint);
  const running = usePomodoroStore((s) => s.isRunning && s.focusLabel === item.title);
  const { displayStyle, totalSpanDays, linkedBatchId, customLabel } = normalizeDisplay(
    meta ?? {},
  );
  const snap = computeCountdownSnapshot(item.target_date, item.created_at, nowMs);
  const days = Math.ceil(snap.totalMs / 86400000);
  const tone = resolveCountdownUrgency(days);
  const accent = resolveCountdownAccent(item.color_token).hex;
  const rim = snap.isPast
    ? 'var(--border-subtle)'
    : tone === 'urgent'
      ? '#d64a60'
      : tone === 'steady'
        ? '#cf902c'
        : accent;
  const elapsed = 1 - Math.min(1, Math.max(0, snap.totalMs / 86400000 / totalSpanDays));
  const dots = Math.min(60, totalSpanDays);
  return (
    <article
      className="study-ui study-face rounded-locus-md border p-3"
      data-testid={'countdown-card-' + item.id}
      data-display={displayStyle}
      style={{
        ...{ '--exam': accent },
        borderColor: 'color-mix(in srgb,' + rim + ' 62%,var(--border-subtle))',
        background:
          'linear-gradient(125deg,color-mix(in srgb,var(--exam) 10%,transparent),transparent)',
      }}
    >
      <header className="study-head">
        <CountdownStickerGlyph
          icon={meta?.icon ?? 'GraduationCap'}
          className="size-5 shrink-0"
        />
        <div className="min-w-0 flex-1">
          <h3>{item.title}</h3>
          {customLabel && <small>{customLabel}</small>}
        </div>
        <div className="flex gap-1">{children}</div>
      </header>
      <div className="study-head flex-wrap">
        {displayStyle !== 'split-flap' && (
          <strong className="text-xl tracking-tight tabular-nums">
            {snap.isPast ? 'Passed' : days <= 1 ? snap.compactLabel : days + 'd left'}
          </strong>
        )}
        {displayStyle === 'deadline-dots' && (
          <div className="grid flex-1 min-w-28 max-w-56 grid-cols-10 gap-1.5" aria-hidden>
            {Array.from({ length: dots }, (_, i) => (
              <i
                key={i}
                className="aspect-square w-full max-w-2 rounded-full"
                style={{
                  background: accent,
                  opacity: i < Math.floor(elapsed * dots) ? 0.2 : 1,
                  boxShadow:
                    i < Math.floor(elapsed * dots)
                      ? undefined
                      : '0 0 6px color-mix(in srgb,var(--exam) 36%,transparent)',
                }}
              />
            ))}
          </div>
        )}
        {displayStyle === 'readiness-ring' && (
          <Readiness batch={linkedBatchId} workspace={item.workspace_id || workspace} />
        )}
        {displayStyle === 'split-flap' && (
          <div className="flex items-center justify-center gap-2 w-full">
            {snap.isPast
              ? 'Passed'
              : [
                  [snap.paddedDays, 'DAYS'],
                  [snap.paddedHours, 'HRS'],
                ].map(([v, u]) => (
                  <div key={u} className="flex flex-col items-center">
                    <b
                      className="rounded-locus-sm border border-[var(--border-strong)] px-3 py-1 text-3xl tabular-nums shadow-sm"
                      style={{
                        background:
                          'linear-gradient(var(--bg-elevated) 48%,var(--border-strong) 49% 51%,var(--bg-pill-track) 52%)',
                      }}
                    >
                      {v}
                    </b>
                    <small>{u}</small>
                  </div>
                ))}
          </div>
        )}
        {displayStyle === 'milestone-bar' && (
          <div className="w-full">
            <div className="relative my-2 h-1.5 rounded-full bg-[var(--border-strong)]">
              <div
                className="h-full rounded-full"
                style={{ width: elapsed * 100 + '%', background: accent }}
              />
              {[0, 50, 100].map((x) => (
                <i
                  key={x}
                  className="absolute -top-1 h-3.5 w-px bg-current"
                  style={{ left: x + '%' }}
                />
              ))}
            </div>
            <small className="study-head">
              <span>Learn</span>
              <span>Revise</span>
              <span>Exam</span>
            </small>
          </div>
        )}
      </div>
      <footer className="study-head flex-wrap">
        <small>
          {new Date(item.target_date).toLocaleDateString(undefined, {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          })}
        </small>
        <button
          className="flex items-center gap-1 text-xs"
          disabled={running}
          onClick={() => sprint(item.title)}
        >
          <Timer size={14} />
          {running ? 'Sprint started' : 'Prep Sprint'}
        </button>
      </footer>
    </article>
  );
}
