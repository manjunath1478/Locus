import {ModuleCheck} from '@/components/study/FeynmanCheckModal';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Circle,
  Crown,
  Folder,
  Layers,
  Play,
  SkipForward,
  Undo2,
} from 'lucide-react';
import { WorkspaceBranch, treeBranchItemClass } from '@/components/ui/WorkspaceBranch';
import { useOfflineQuery } from '@/hooks/useOfflineQuery';
import { formatMinutes } from '@/lib/batchifyEngine';
import { offlineDb } from '@/lib/dexie';
import { courseGroups, matches, type Group, type TreeVideo } from '@/lib/roadmapViews';
import { cleanYouTubeTitle } from '@/lib/youtube';
import { cn } from '@/lib/utils';
import { useBatchStore } from '@/stores/useBatchStore';
import type { Batch, BatchVideo } from '@/types/database';

export function useCourseGroups(batch: Batch | null | undefined, videos: BatchVideo[]) {
  const bp = useOfflineQuery(
    () => offlineDb.courseBlueprints.get(batch?.id ?? ''),
    [batch?.id],
  );
  return useMemo(
    () => courseGroups(batch?.modules, videos, JSON.parse(bp?.phasesJson ?? '[]')),
    [batch?.modules, videos, bp?.phasesJson],
  );
}

type Props = {
  groups: Group[];
  activeVideoId?: string | null;
  mode: 'full' | 'sidebar' | 'fullscreen';
  query?: string;
  allowed?: Set<string>;
  courseThumbnailUrl?: string | null;
  onPlay: (v: BatchVideo) => void;
  onInspect?: (g: Group) => void;
};

type Row = { g: Group; v?: TreeVideo; heading?: string };

function groupBySubtopic(
  items: TreeVideo[],
): Array<{ subtopic: string | null; items: TreeVideo[] }> {
  const segments: Array<{ subtopic: string | null; items: TreeVideo[] }> = [];
  for (const v of items) {
    const sub = v.subtopic?.trim() || null;
    const prev = segments[segments.length - 1];
    if (prev && prev.subtopic === sub) {
      prev.items.push(v);
    } else {
      segments.push({ subtopic: sub, items: [v] });
    }
  }
  return segments;
}

function RichEpisodeRow({
  v,
  indexNumber,
  isActive,
  courseThumbnailUrl,
  onPlay,
}: {
  v: TreeVideo;
  indexNumber: number;
  isActive: boolean;
  courseThumbnailUrl?: string | null;
  onPlay: (v: BatchVideo) => void;
}) {
  const watchedPct = v.is_completed
    ? 100
    : v.duration_sec > 0 && v.last_watched_sec > 0
      ? Math.min(100, Math.round((v.last_watched_sec / v.duration_sec) * 100))
      : 0;

  const episodeThumbs = useMemo(() => {
    const list: string[] = [];
    if (v.youtube_id && /^[a-zA-Z0-9_-]{6,15}$/.test(v.youtube_id)) {
      list.push(
        `https://i.ytimg.com/vi/${v.youtube_id}/mqdefault.jpg`,
        `https://i.ytimg.com/vi/${v.youtube_id}/hqdefault.jpg`,
      );
    }
    if (courseThumbnailUrl && !list.includes(courseThumbnailUrl)) {
      list.push(courseThumbnailUrl);
    }
    return list;
  }, [v.youtube_id, courseThumbnailUrl]);

  const [thumbIdx, setThumbIdx] = useState(0);
  useEffect(() => {
    setThumbIdx(0);
  }, [v.id, v.youtube_id, courseThumbnailUrl]);

  const activeThumb = thumbIdx < episodeThumbs.length ? episodeThumbs[thumbIdx] : null;

  return (
    <div
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        treeBranchItemClass(isActive, 'items-center gap-3 px-2.5 py-2 min-h-[60px]'),
        v.skipped && 'opacity-55',
      )}
    >
      {/* Mini 16:9 Episode Index / Thumbnail Card (1-click Play) */}
      <button
        type="button"
        onClick={() => onPlay(v)}
        aria-label={`Play Episode ${indexNumber}: ${v.title}`}
        className="group/thumb relative grid aspect-video w-16 shrink-0 place-items-center overflow-hidden rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]"
      >
        {activeThumb ? (
          <img
            key={activeThumb}
            src={activeThumb}
            onError={() => setThumbIdx((i) => i + 1)}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            className="absolute inset-0 size-full object-cover opacity-85 transition duration-200 group-hover/thumb:scale-105"
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/35 to-black/15" />
        <span className="relative z-10 inline-flex items-center gap-0.5 font-mono text-[10px] font-semibold text-white">
          <Play size={10} className="fill-current" aria-hidden="true" />
          <span>{indexNumber}</span>
        </span>
        {watchedPct > 0 ? (
          <div className="absolute right-0 bottom-0 left-0 z-10 h-0.5 bg-white/25">
            <div
              className="h-full bg-[var(--accent-primary)]"
              style={{ width: `${watchedPct}%` }}
            />
          </div>
        ) : null}
      </button>

      {/* Episode Title, Metadata & Progress */}
      <button
        data-episode-link=""
        type="button"
        onClick={() => onPlay(v)}
        title={`Play Lesson · ${v.title}`}
        className="min-w-0 flex-1 text-left focus:outline-none"
      >
        <div
          className={cn(
            'line-clamp-1 text-xs font-semibold leading-snug sm:text-[13px]',
            isActive ? 'text-[var(--accent-primary)]' : 'text-[var(--text-primary)]',
            v.skipped && 'line-through',
          )}
        >
          {cleanYouTubeTitle(v.title)}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
          <span>{formatMinutes(v.duration_sec / 60)}</span>
          {v.tag && v.tag !== 'core' ? (
            <span
              className={cn(
                'rounded-full px-1.5 py-0.2 text-[10px] font-medium',
                v.tag === 'exam-high-yield'
                  ? 'bg-amber-500/12 text-amber-600 [[data-mode=extra-dark]_&]:text-amber-300'
                  : 'bg-sky-500/12 text-sky-600 [[data-mode=extra-dark]_&]:text-sky-300',
              )}
            >
              {v.tag === 'exam-high-yield' ? 'Exam Yield' : v.tag}
            </span>
          ) : null}
          {watchedPct > 0 && !v.is_completed ? (
            <span className="text-[var(--accent-primary)]">{watchedPct}% watched</span>
          ) : v.is_completed ? (
            <span className="text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-400">
              Completed
            </span>
          ) : null}
        </div>
      </button>

      {/* Completion Toggle + Skip */}
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          aria-label={
            (v.is_completed ? 'Mark incomplete' : 'Complete lesson') + ' · ' + v.title
          }
          aria-pressed={v.is_completed}
          onClick={() => void useBatchStore.getState().toggleVideoComplete(v.batch_id, v.id)}
          className={cn(
            'inline-flex h-8 w-8 items-center justify-center rounded-locus-sm border transition',
            v.is_completed
              ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-400'
              : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-muted)] hover:text-[var(--accent-primary)]',
          )}
        >
          {v.is_completed ? (
            <Check size={14} aria-hidden="true" />
          ) : (
            <Circle size={14} aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          aria-label={(v.skipped ? 'Restore lesson' : 'Skip lesson') + ' · ' + v.title}
          onClick={() => useBatchStore.getState().toggleVideoSkipped(v.batch_id, v.id)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
        >
          {v.skipped ? (
            <Undo2 size={14} aria-hidden="true" />
          ) : (
            <SkipForward size={14} aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}

export function CourseModuleTree({
  groups,
  activeVideoId,
  mode,
  query,
  allowed,
  courseThumbnailUrl,
  onPlay,
  onInspect,
}: Props) {
  const active = groups.find((g) => g.videoIds.includes(activeVideoId ?? '')) ?? groups[0];
  const [open, expand] = useState(() => new Set([active?.id]));
  const [term, search] = useState('');
  const [filter, set] = useState('All');
  const scroller = useRef<HTMLDivElement>(null);
  const q = (query ?? term).trim().toLowerCase();
  const filtering = !!q || filter !== 'All' || !!allowed;
  const [hidden, collapse] = useState(() => new Set<string>());

  useEffect(() => collapse((prev) => (prev.size ? new Set() : prev)), [q, filter, allowed]);

  const filteredGroups = useMemo(() => {
    return groups
      .map((g) => {
        if (!filtering) return g;
        const items = g.items.filter(
          (v) =>
            (!allowed || allowed.has(v.id)) &&
            (g.title.toLowerCase().includes(q) || matches(v, q)) &&
            (filter === 'All' ||
              (filter === 'Exam Cram'
                ? v.tag === 'exam-high-yield'
                : !v.is_completed && !v.skipped)),
        );
        return { ...g, items };
      })
      .filter((g) => !filtering || g.items.length > 0);
  }, [groups, q, filter, filtering, allowed]);

  const rows = useMemo(() => {
    const out: Row[] = [];
    for (const g of filteredGroups) {
      if (!filtering && !open.has(g.id)) {
        out.push({ g });
        continue;
      }
      out.push({ g });
      if (filtering ? !hidden.has(g.id) : open.has(g.id)) {
        g.items.forEach((v, i) =>
          out.push({
            g,
            v,
            heading: v.subtopic !== g.items[i - 1]?.subtopic ? v.subtopic : undefined,
          }),
        );
      }
    }
    return out;
  }, [filteredGroups, filtering, open, hidden]);

  const offsets = useMemo(() => {
    const result = [0];
    for (const r of rows) {
      result.push(result[result.length - 1] + (r.v ? 52 : 40) + (r.heading ? 24 : 0));
    }
    return result;
  }, [rows]);

  const [top, setTop] = useState(0);
  const [height, resize] = useState(mode === 'full' ? 750 : 480);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => resize(entry.contentRect.height));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const total = offsets[rows.length] ?? 0;
  const scroll = Math.min(top, Math.max(0, total - height));
  const first = Math.max(0, offsets.findIndex((y) => y >= scroll) - 2);
  const last = Math.min(rows.length, first + Math.ceil(height / 40) + 3);

  function reveal(i: number) {
    const el = scroller.current;
    if (!el) return;
    const next =
      offsets[i] < el.scrollTop ? offsets[i] : Math.max(el.scrollTop, offsets[i + 1] - height);
    el.scrollTop = next;
    setTop(next);
  }

  useEffect(() => {
    expand((prev) => (prev.size === 1 && prev.has(active?.id) ? prev : new Set([active?.id])));
  }, [active?.id]);

  const activeIndex = rows.findIndex((r) => r.v?.id === activeVideoId);
  const lastRevealedVideoIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (mode === 'full' || activeIndex < 0 || filtering) return;
    if (lastRevealedVideoIdRef.current === (activeVideoId ?? null)) return;
    lastRevealedVideoIdRef.current = activeVideoId ?? null;
    const id = requestAnimationFrame(() => reveal(activeIndex));
    return () => cancelAnimationFrame(id);
  }, [mode, activeVideoId, activeIndex, filtering]);

  useEffect(() => {
    if (mode === 'full') return;
    const id = requestAnimationFrame(() => {
      if (scroller.current && filtering) {
        scroller.current.scrollTop = 0;
        setTop(0);
      }
    });
    return () => cancelAnimationFrame(id);
  }, [mode, q, filter, filtering]);

  function focus(i: number) {
    if (i < 0 || i >= rows.length) return;
    reveal(i);
    requestAnimationFrame(() =>
      scroller.current?.querySelector<HTMLButtonElement>('[data-line="' + i + '"]')?.focus(),
    );
  }

  const renderFilterToolbar = () => (
    <div className="study-row flex flex-wrap items-center gap-2">
      {query === undefined && (
        <div className="relative min-w-[160px] flex-1">
          <input
            type="search"
            aria-label="Search modules and lessons"
            placeholder="Search modules & lessons"
            value={term}
            onChange={(e) => search(e.target.value)}
            className="h-9 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] pr-7 pl-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
          {term ? (
            <button
              type="button"
              onClick={() => search('')}
              aria-label="Clear module search"
              className="absolute top-1/2 right-2 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-locus-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              ×
            </button>
          ) : null}
        </div>
      )}
      {(mode === 'sidebar' && query !== undefined
        ? ['Unwatched']
        : ['Exam Cram', 'Unwatched']
      ).map((f) => (
        <button
          key={f}
          type="button"
          aria-pressed={filter === f}
          onClick={() => set(filter === f ? 'All' : f)}
          className={cn(
            'h-9 rounded-locus-sm border px-3 text-xs font-medium transition',
            filter === f
              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
          )}
        >
          {f}
        </button>
      ))}
      {!filtering && (
        <button
          type="button"
          onClick={() =>
            expand(open.size === groups.length ? new Set() : new Set(groups.map((g) => g.id)))
          }
          className="h-9 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
        >
          {open.size === groups.length ? 'Collapse All' : 'Expand All'}
        </button>
      )}
    </div>
  );

  // Full Mode (Course Overview Seasons & Episodes + Roadmap Tree View):
  // Uses native nested WorkspaceBranch (Module Seasons -> collapsible Sub-topics -> Rich Episode Rows)
  if (mode === 'full') {
    let runningEp = 0;
    return (
      <div className="course-tree full apple-grouped-surface rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
        {renderFilterToolbar()}
        <div
          className="min-h-0 flex-1 space-y-2 overflow-y-auto pt-2"
          onKeyDown={(event) => {
            const target = event.target as HTMLButtonElement;
            const selector = '[data-branch-toggle], [data-episode-link]';
            if (!target.matches(selector) || event.altKey || event.metaKey || event.ctrlKey)
              return;
            const items = Array.from(
              event.currentTarget.querySelectorAll<HTMLButtonElement>(selector),
            );
            const i = items.indexOf(target);
            const branch = target.closest('.workspace-branch');
            switch (event.key) {
              case 'ArrowDown':
                items[i + 1]?.focus();
                break;
              case 'ArrowUp':
                items[i - 1]?.focus();
                break;
              case 'Home':
                items[0]?.focus();
                break;
              case 'End':
                items.at(-1)?.focus();
                break;
              case 'ArrowRight':
                if (target.ariaExpanded === 'false') target.click();
                else if (
                  target.ariaExpanded === 'true' &&
                  branch?.contains(items[i + 1] ?? null)
                )
                  items[i + 1]?.focus();
                break;
              case 'ArrowLeft': {
                if (target.ariaExpanded === 'true') target.click();
                else {
                  const parent = target.hasAttribute('data-branch-toggle')
                    ? branch?.parentElement?.closest('.workspace-branch')
                    : branch;
                  parent?.querySelector<HTMLButtonElement>('[data-branch-toggle]')?.focus();
                }
                break;
              }
              default:
                return;
            }
            event.preventDefault();
          }}
        >
          {!filteredGroups.length ? (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">
              No matching episodes or modules.
            </p>
          ) : null}

          {filteredGroups.map((g) => {
            const isModuleOpen = filtering ? !hidden.has(g.id) : open.has(g.id);
            const subtopicSegments = groupBySubtopic(g.items);

            return (
              <div
                key={g.id}
                className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/45 p-2"
              >
                <WorkspaceBranch
                  title={g.title}
                  icon={<Folder size={18} strokeWidth={1.75} aria-hidden="true" />}
                  expanded={isModuleOpen}
                  onToggle={() =>
                    (filtering ? collapse : expand)((prev) => {
                      const next = new Set(prev);
                      if (next.has(g.id)) next.delete(g.id);
                      else next.add(g.id);
                      return next;
                    })
                  }
                  rightSlot={
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-pill-track)] px-2 py-0.5 font-mono text-[10.5px] tabular-nums text-[var(--text-secondary)]"
                        title={formatMinutes(g.seconds / 60)}
                      >
                        {g.done}/{g.total} ·{' '}
                        {g.mastered || (g.total > 0 && g.done === g.total) ? (
                          <span className="inline-flex items-center gap-0.5 font-semibold text-amber-600 [[data-mode=extra-dark]_&]:text-amber-300">
                            <Crown size={11} className="fill-current" aria-hidden="true" />
                            <span>Crown</span>
                          </span>
                        ) : (
                          <span>{formatMinutes(Math.max(0, Math.round(g.seconds / 60)))} left to Crown</span>
                        )}
                      </span>
                      <ModuleCheck group={g} compact/>
                      {onInspect ? (
                        <button
                          type="button"
                          onClick={() => onInspect(g)}
                          className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-primary)] hover:border-[var(--accent-border)]"
                        >
                          Review
                        </button>
                      ) : null}
                    </div>
                  }
                >
                  {subtopicSegments.map((seg, sIdx) => {
                    if (!seg.subtopic) {
                      return seg.items.map((v) => {
                        runningEp += 1;
                        return (
                          <RichEpisodeRow
                            key={v.id}
                            v={v}
                            indexNumber={runningEp}
                            isActive={v.id === activeVideoId}
                            courseThumbnailUrl={courseThumbnailUrl}
                            onPlay={onPlay}
                          />
                        );
                      });
                    }
                    return (
                      <WorkspaceBranch
                        key={`${g.id}-sub-${sIdx}-${seg.subtopic}`}
                        title={seg.subtopic}
                        initiallyOpen
                        icon={<Layers size={16} strokeWidth={1.75} aria-hidden="true" />}
                        rightSlot={
                          <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                            {seg.items.filter((i) => i.is_completed).length}/{seg.items.length}
                          </span>
                        }
                      >
                        {seg.items.map((v) => {
                          runningEp += 1;
                          return (
                            <RichEpisodeRow
                              key={v.id}
                              v={v}
                              indexNumber={runningEp}
                              isActive={v.id === activeVideoId}
                              courseThumbnailUrl={courseThumbnailUrl}
                              onPlay={onPlay}
                            />
                          );
                        })}
                      </WorkspaceBranch>
                    );
                  })}
                </WorkspaceBranch>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Sidebar / Fullscreen Drawer Virtualized Mode (fast even for 200+ lectures, exact DesktopSidebar trunk + branch connectors)
  return (
    <div className={'course-tree study-panel ' + mode}>
      {renderFilterToolbar()}
      <div
        ref={scroller}
        onScroll={(e) => setTop(e.currentTarget.scrollTop)}
        className="branch-scroll min-h-0 flex-1 overflow-auto"
        onKeyDown={(e) => {
          const target = e.target as HTMLElement;
          if (target.dataset.line === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
          const index = Number(target.dataset.line);
          const row = rows[index];
          if (!row) return;
          switch (e.key) {
            case 'Home':
              focus(0);
              break;
            case 'End':
              focus(rows.length - 1);
              break;
            case 'ArrowDown':
              focus(index + 1);
              break;
            case 'ArrowUp':
              focus(index - 1);
              break;
            case 'ArrowLeft':
              if (row.v) focus(rows.findIndex((r) => !r.v && r.g.id === row.g.id));
              else if (target.getAttribute('aria-expanded') === 'true') target.click();
              break;
            case 'ArrowRight':
              if (!row.v) {
                if (target.getAttribute('aria-expanded') === 'false') target.click();
                else if (rows[index + 1]?.v) focus(index + 1);
              }
              break;
            default:
              return;
          }
          e.preventDefault();
        }}
      >
        {!rows.length && (
          <p className="p-4 text-xs text-[var(--text-muted)]">No matching lessons</p>
        )}
        <div className="relative" style={{ height: total }}>
          {rows.slice(first, last).map((row, i) => {
            const index = first + i;
            const start = offsets[index];
            const key = row.v ? `v:${row.g.id}:${row.v.id}` : `g:${row.g.id}`;
            const { g, v, heading } = rows[index];
            const expanded = filtering ? !hidden.has(g.id) : open.has(g.id);

            return (
              <div
                key={key}
                data-index={index}
                className={
                  'absolute top-0 left-0 w-full overflow-hidden ' + (v ? 'branch-child' : 'branch-parent')
                }
                data-last={v && rows[index + 1]?.g.id !== g.id}
                style={{
                  transform: 'translateY(' + start + 'px)',
                  height: offsets[index + 1] - start,
                }}
              >
                {!v ? (
                  <div className="flex h-full items-center gap-1">
                    <button
                      type="button"
                      data-line={index}
                      className="tree-module branch-toggle"
                      title={g.title}
                      aria-expanded={expanded}
                      onClick={() =>
                        (filtering ? collapse : expand)((prev) => {
                          const n = new Set(prev);
                          if (n.has(g.id)) n.delete(g.id);
                          else n.add(g.id);
                          return n;
                        })
                      }
                    >
                      <Folder aria-hidden size={18} />
                      <span className="truncate">{g.title}</span>
                      <span
                        className="ml-auto flex items-center gap-1.5 font-mono text-[10.5px] tabular-nums"
                        title={formatMinutes(g.seconds / 60)}
                      >
                        {g.done}/{g.total}{' '}
                        {(g.mastered || (g.total > 0 && g.done === g.total)) && (
                          <Crown size={12} className="text-amber-400 fill-current" aria-hidden="true" />
                        )}
                      </span>
                      <ChevronDown
                        size={14}
                        className={expanded ? 'rotate-180' : ''}
                        aria-hidden="true"
                      />
                    </button>
                    <ModuleCheck group={g} compact/>
                    {onInspect && (
                      <button
                        type="button"
                        onClick={() => onInspect(g)}
                        className="h-7 shrink-0 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2 text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--accent-border)] hover:text-[var(--text-primary)]"
                      >
                        Review
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="flex h-full min-w-0 flex-col">
                    {heading && (
                      <h4
                        title={heading}
                        className="h-6 shrink-0 truncate px-2.5 text-[11px] font-semibold leading-6 text-[var(--text-muted)]"
                      >
                        {heading}
                      </h4>
                    )}
                    <div
                      className="tree-lesson branch-link flex min-w-0 flex-1 items-center"
                      aria-current={v.id === activeVideoId}
                    >
                      <button
                        type="button"
                        aria-label={
                          (v.is_completed ? 'Mark incomplete' : 'Complete lesson') +
                          ' · ' +
                          v.title
                        }
                        aria-pressed={v.is_completed}
                        onClick={() =>
                          void useBatchStore.getState().toggleVideoComplete(v.batch_id, v.id)
                        }
                      >
                        {v.is_completed ? <Check size={15} /> : <Circle size={15} />}
                      </button>
                      <button
                        type="button"
                        data-line={index}
                        title={'Play Lesson · ' + v.title}
                        onClick={() => onPlay(v)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <span
                          className={
                            'block truncate ' + (v.skipped ? 'line-through opacity-60' : '')
                          }
                        >
                          {cleanYouTubeTitle(v.title)}
                        </span>
                        <span className="study-caption flex items-center gap-1 overflow-hidden whitespace-nowrap">
                          <Play size={10} />
                          {formatMinutes(v.duration_sec / 60)}{' '}
                          {v.tag && v.tag !== 'core' && (
                            <span
                              className={
                                v.tag === 'exam-high-yield' ? 'text-amber-600' : 'text-sky-600'
                              }
                            >
                              ● {v.tag}
                            </span>
                          )}
                        </span>
                        {!v.is_completed && v.last_watched_sec > 0 && (
                          <span
                            className="block h-0.5 bg-[var(--accent-primary)]"
                            style={{
                              width:
                                Math.min(
                                  100,
                                  (100 * v.last_watched_sec) / (v.duration_sec || 1),
                                ) + '%',
                            }}
                          />
                        )}
                      </button>
                      <button
                        type="button"
                        aria-label={
                          (v.skipped ? 'Restore lesson' : 'Skip lesson') + ' · ' + v.title
                        }
                        onClick={() =>
                          useBatchStore.getState().toggleVideoSkipped(v.batch_id, v.id)
                        }
                      >
                        {v.skipped ? <Undo2 size={14} /> : <SkipForward size={14} />}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
