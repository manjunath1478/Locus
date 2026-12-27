import { useEffect, useState } from 'react';
import { Pin, RotateCw, Plus, Play } from 'lucide-react';
import { entry, pulse, useEvents, owner } from '@/lib/studyPulse';
import { supabase } from '@/lib/supabase';
import {
  isMissingTableOrColumnError,
  isTableKnownMissing,
  markTableMissing,
} from '@/lib/supabaseHelpers';
import { useAuthStore } from '@/stores/useAuthStore';
import { useCountdownStore } from '@/stores/useCountdownStore';
import { useBatchStore } from '@/stores/useBatchStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { cleanYouTubeTitle, formatTimestamp } from '@/lib/youtube';
import { prepareRoute } from '@/lib/lumi/navigation';
import { useNavigate } from '@tanstack/react-router';
import { pushSmartToast } from '@/components/ui/SmartToast';
const quotes = [
  ['Learning gives creativity.', 'A. P. J. Abdul Kalam'],
  ['What I cannot create, I do not understand.', 'Richard Feynman'],
  ['Simplicity is prerequisite for reliability.', 'Edsger Dijkstra'],
  ['What stands in the way becomes the way.', 'Marcus Aurelius'],
  ['Clarity about what matters provides clarity about what does not.', 'Cal Newport'],
];
export function ContextualQuoteStrip({ photo }: { photo: string }) {
  const [now, tick] = useState(new Date()),
    [index, next] = useState(0),
    [adding, add] = useState(false);
  const user = useAuthStore((s) => s.user?.id),
    demo = useAuthStore((s) => s.isDemoMode);
  const saved = useEvents()?.find((e) => e.kind === 'quote');
  const exams = useCountdownStore((s) => s.items);
  const workspace = useWorkspaceStore((s) => s.activeWorkspaceId);
  const batches = useBatchStore((s) => s.batches),
    videos = useBatchStore((s) => s.videosByBatch);
  const nav = useNavigate();
  useEffect(() => {
    const id = setInterval(() => tick(new Date()), 60000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!user || demo || isTableKnownMissing('study_preferences')) return;
    let cancelled = false;
    void (async () => {
      try {
        const { data, error } = await supabase
          .from('study_preferences')
          .select('user_id, mantra, favorite, changed')
          .eq('user_id', user)
          .maybeSingle();
        if (cancelled) return;
        if (error) {
          if (isMissingTableOrColumnError(error)) {
            markTableMissing('study_preferences', error);
          }
          return;
        }
        const local = await pulse.events.get(user + ':quote:personal');
        if (cancelled || owner() !== user) return;
        if (data && (data.changed ?? 0) > (local?.time ?? 0)) {
          await pulse.events.put({
            ...entry('quote', data.mantra ?? '', data.favorite ?? '', undefined, 'personal'),
            time: data.changed ?? Date.now(),
          });
        } else if (local && (!data || local.time > (data.changed ?? 0))) {
          const { error: upsertErr } = await supabase.from('study_preferences').upsert({
            user_id: user,
            mantra: local.title,
            favorite: local.target ?? '',
            changed: local.time,
          });
          if (upsertErr && isMissingTableOrColumnError(upsertErr)) {
            markTableMissing('study_preferences', upsertErr);
          }
        }
      } catch {
        // ignore transient network errors
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, demo]);
  const hour = now.getHours(),
    late = hour < 5 || hour >= 22;
  const exam = exams.some(
    (e) =>
      /exam|cie|see\b|lab|final/i.test(e.title) &&
      Date.parse(e.target_date) > +now &&
      Date.parse(e.target_date) - +now < 7 * 86400000,
  );
  const catalog = saved?.title ? [[saved.title, 'My mantra'], ...quotes] : quotes;
  const base = catalog.findIndex((q) => q[0] === saved?.target);
  const start =
    base >= 0
      ? base
      : (exam ? 1 : late ? 3 : hour < 12 ? 0 : hour < 17 ? 2 : 4) + (saved?.title ? 1 : 0);
  const [text, author] = catalog[(start + index) % catalog.length];
  async function save(mantra: string, favorite: string) {
    const record = entry('quote', mantra, favorite, undefined, 'personal');
    await pulse.events.put(record);
    next(0);
    add(false);
    if (user && !demo && !isTableKnownMissing('study_preferences')) {
      const { error } = await supabase
        .from('study_preferences')
        .upsert({ user_id: user, mantra, favorite, changed: record.time });
      if (error) {
        markTableMissing('study_preferences', error);
        pushSmartToast('Saved on this device · cloud sync pending', 'info');
      }
    }
  }
  const resume = Object.values(batches)
    .filter((b) => workspace === 'all' || b.workspace_ids.includes(workspace))
    .flatMap((b) => videos[b.id] ?? [])
    .filter((v) => !v.is_completed && v.last_watched_sec > 0)
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))[0];
  return (
    <section
      className="pulse-hero"
      style={{
        backgroundImage:
          'linear-gradient(90deg,rgba(5,12,24,.93),rgba(5,12,24,.58)),url(' + photo + ')',
      }}
    >
      <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
        {late
          ? 'Late-night flow'
          : hour < 12
            ? 'Good morning'
            : hour < 17
              ? 'Afternoon focus'
              : 'Good evening'}
      </h2>
      <p className="mt-2 text-sm leading-relaxed">
        “{text}” <span className="whitespace-nowrap opacity-80"> — {author}</span>
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <button title="Next quote" aria-label="Next quote" onClick={() => next((i) => i + 1)}>
          <RotateCw size={14} />
        </button>
        <button
          aria-pressed={saved?.target === text}
          onClick={() => void save(saved?.title ?? '', saved?.target === text ? '' : text)}
        >
          <Pin size={13} />
          {saved?.target === text ? 'Pinned' : 'Pin Favorite'}
        </button>
        <button onClick={() => add(!adding)}>
          <Plus size={14} />
          My Mantra
        </button>
        {resume && (
          <button
            type="button"
            className="inline-flex max-w-[min(100%,380px)] items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] backdrop-blur-md transition hover:brightness-110 active:scale-[0.98]"
            onClick={() => {
              prepareRoute('/batches');
              void nav({
                to: '/batches/$batchId',
                params: { batchId: resume.batch_id },
                search: { v: resume.id, t: Math.floor(resume.last_watched_sec) },
              });
            }}
          >
            <Play size={13} className="shrink-0 text-[var(--accent-primary)]" />
            <span className="truncate">
              Continue {cleanYouTubeTitle(batches[resume.batch_id]?.title)} · {cleanYouTubeTitle(resume.title)}
            </span>
            <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--accent-primary)]">
              @ {formatTimestamp(resume.last_watched_sec)}
            </span>
          </button>
        )}
      </div>
      {adding && (
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const value = String(new FormData(e.currentTarget).get('mantra')).trim();
            if (value) void save(value, value);
          }}
        >
          <input
            className="min-w-0 flex-1 rounded-locus-sm bg-black/60 px-3"
            name="mantra"
            required
            maxLength={180}
            defaultValue={saved?.title}
            placeholder="What do you want to remember?"
          />
          <button>Save</button>
        </form>
      )}
    </section>
  );
}
