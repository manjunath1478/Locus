import {ModuleCheck} from '@/components/study/FeynmanCheckModal';
import {ShareButton} from '@/components/power/StudyShare'
import { DeleteCourseButton } from './DeleteCourseButton';
import { lazy, Suspense, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { motion } from 'motion/react';
import { CalendarPlus, ChevronLeft, Play, Search, Sparkles, X } from 'lucide-react';
import { type Batch, type BatchVideo } from '@/types/database';
import {
  computeCourseCompletionStats,
  computeTargetDatePacing,
  paceLabel,
} from '@/lib/batchifyEngine';
import { type Group } from '@/lib/roadmapViews';
import { useBatchStore } from '@/stores/useBatchStore';
import { CourseModuleTree, useCourseGroups } from './CourseModuleTree';
import { HeaderOverflowMenu } from '@/components/ui/HeaderOverflowMenu';
import { pushSmartToast } from '@/components/ui/SmartToast';
import { cn } from '@/lib/utils';
const Graph = lazy(() => import('./MasteryRoadmapGraph'));
const Mind = lazy(() => import('./CourseMindMapView'));

export function ProgressRing({ pct }: { pct: number }) {
  return (
    <svg className="shrink-0" width="32" height="32" viewBox="0 0 36 36" aria-hidden="true">
      <circle
        cx="18"
        cy="18"
        r="14"
        stroke="var(--border-subtle)"
        strokeWidth="4"
        fill="none"
      />
      <circle
        cx="18"
        cy="18"
        r="14"
        stroke="var(--accent-primary)"
        fill="none"
        strokeLinecap="round"
        strokeWidth="4"
        pathLength="100"
        strokeDasharray={pct + ' 100'}
        transform="rotate(-90 18 18)"
      />
    </svg>
  );
}
export type CanvasProps = {
  groups: Group[];
  batch: Batch;
  activeVideoId: string | null;
  query: string;
  onPlay: (v: BatchVideo) => void;
};
type Props = {
  batch: Batch;
  videos: BatchVideo[];
  activeVideoId: string | null;
  onOpenAiSyllabus: () => void;
};
export function CourseRoadmapBoard({ batch, videos, activeVideoId, onOpenAiSyllabus }: Props) {
  const navigate = useNavigate(),
    groups = useCourseGroups(batch, videos);
  const [view, select] = useState(location.hash==='#mind'?2:0),
    [query, search] = useState(''),
    [selected, inspect] = useState(''),
    [focus, drill] = useState('');
  const group = groups.find((g) => g.id === selected);
  const params = { batchId: batch.id };
  const play = (v: BatchVideo) =>
    void navigate({ to: '/batches/$batchId', params, search: { v: v.id } });
  const props = { batch, groups, query, activeVideoId, onPlay: play };
  const stats = computeCourseCompletionStats(videos);
  const remaining = videos.filter((v) => !v.skipped && !v.is_completed);
  const pace = batch.target_date
    ? computeTargetDatePacing(
        remaining.length,
        remaining.reduce(
          (n, v) => n + Math.max(0, (v.duration_sec || 1500) - v.last_watched_sec),
          0,
        ),
        batch.target_date,
      )
    : null;
  function sync() {
    const result = useBatchStore
      .getState()
      .syncBatchToPlanner(batch.id, batch.workspace_ids[0]);
    pushSmartToast(
      'Planner · ' +
        result.added +
        ' added, ' +
        result.updated +
        ' updated, ' +
        result.removed +
        ' removed',
      'info',
    );
  }
  return (
    <section className="course-board">
      <header className="course-header flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            to="/batches/$batchId"
            params={params}
            aria-label="Back to Course Player"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] no-underline transition hover:text-[var(--text-primary)]"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
          <ProgressRing pct={stats.completionPct} />
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold text-[var(--text-primary)]">
              {batch.title}
            </h1>
            <div className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              {stats.completedCount}/{stats.activeCount} · {stats.completionPct}%
              {pace ? ` · ${paceLabel(pace)}` : ''}
            </div>
          </div>
        </div>

        {/* Segmented Switcher: Tree | Graph | Mind Map */}
        <div className="inline-flex h-9 items-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-0.5">
          {(['Tree', 'Graph', 'Mind Map'] as const).map((label, i) => (
            <button
              type="button"
              key={label}
              aria-pressed={view === i}
              onClick={() => {
                select(i);
                inspect('');
                drill('');
              }}
              className={cn(
                'h-full rounded-locus-xs px-3 text-xs font-medium whitespace-nowrap transition',
                view === i
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Search + Re-Modularize + Overflow + Resume */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden sm:inline-flex">
            <ShareButton kind="Roadmap" title={batch.title} content={JSON.stringify(groups.map(g=>({title:g.title,items:g.items.map(v=>({title:v.title,durationSec:v.duration_sec,youtubeId:v.youtube_id}))})))}/>
          </div>
          <div className="relative min-w-0 flex-1 sm:w-44 sm:flex-none">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search roadmap"
              placeholder="Find a lesson…"
              className="h-9 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] pr-7 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {query ? (
              <button
                type="button"
                onClick={() => search('')}
                aria-label="Clear roadmap search"
                className="absolute top-1/2 right-2 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-locus-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                ×
              </button>
            ) : null}
          </div>

          <button
            type="button"
            onClick={onOpenAiSyllabus}
            className="hidden h-9 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)] sm:inline-flex"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>Re-Modularize</span>
          </button>

          <HeaderOverflowMenu
            label="Roadmap actions"
            headerSlot={
              <div className="px-2 py-1 [&_button]:flex [&_button]:w-full [&_button]:items-center [&_button]:gap-2 [&_button]:rounded-locus-sm [&_button]:px-2 [&_button]:py-1.5 [&_button]:text-left [&_button]:text-xs [&_button]:font-medium">
                <div className="sm:hidden">
                  <ShareButton kind="Roadmap" title={batch.title} content={JSON.stringify(groups.map(g=>({title:g.title,items:g.items.map(v=>({title:v.title,durationSec:v.duration_sec,youtubeId:v.youtube_id}))})))}/>
                </div>
                <DeleteCourseButton batch={batch} leaveCourse />
              </div>
            }
            items={[
              {
                id: 'remodularize',
                label: 'Re-Modularize with AI',
                icon: <Sparkles className="h-3.5 w-3.5" />,
                onSelect: onOpenAiSyllabus,
              },
              {
                id: 'sync-planner',
                label: 'Sync to Planner',
                icon: <CalendarPlus className="h-3.5 w-3.5" />,
                onSelect: sync,
              },
            ]}
          />

          <button
            type="button"
            className="locus-accent-btn inline-flex h-9 items-center gap-1.5 rounded-locus-sm px-4 text-xs font-semibold"
            onClick={() =>
              void navigate({
                to: '/batches/$batchId',
                params,
                search: { v: activeVideoId ?? undefined },
              })
            }
          >
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            <span>Resume</span>
          </button>
        </div>
      </header>
      <div className="relative min-h-0 flex-1">
        <Suspense fallback={<p className="p-5">Opening canvas…</p>}>
          {view === 0 ? (
            <CourseModuleTree
              {...props}
              mode="full"
              courseThumbnailUrl={batch.thumbnail_url}
              onInspect={(g) => inspect(g.id)}
            />
          ) : view === 1 ? (
            <Graph {...props} focus={focus} drill={drill} inspect={inspect} />
          ) : (
            <Mind {...props} />
          )}
        </Suspense>
      </div>
      {group && (
        <Inspector
          key={group.id}
          {...props}
          group={group}
          close={() => inspect('')}
          drill={() => {
            select(1);
            drill(group.id);
            inspect('');
          }}
        />
      )}
    </section>
  );
}
function Inspector({
  batch,
  group: g,
  groups,
  onPlay,
  activeVideoId,
  close,
  drill,
}: CanvasProps & { group: Group; close: () => void; drill: () => void }) {
  const [answer, write] = useState(''),
    [confidence, rate] = useState(3),
    [prompt, ask] = useState(0);
  const question =
    g.recallPrompts[prompt] || 'What can you now explain about ' + g.title + '?';
  const store = useBatchStore.getState();
  const [lessonId, choose] = useState(
    g.items.find((v) => v.id === activeVideoId)?.id ?? g.items[0]?.id,
  );
  const [exported, message] = useState('');
  async function exportMap() {
    const { saveReplyToNotesStudio } = await import('@/features/ai-playground/locusBridge');
    const escape = (s: string) => s.replace(/[^\p{L}\p{N} ]/gu, ' ');
    const lines = ['graph LR', 'root["' + escape(batch.title) + '"]'];
    groups.forEach((group, i) => {
      lines.push('root --> m' + i + '["' + escape(group.title) + '"]');
      group.items.forEach((item, j) =>
        lines.push('m' + i + ' --> l' + i + '_' + j + '["' + escape(item.title) + '"]'),
      );
    });
    await saveReplyToNotesStudio(
      batch.workspace_ids[0],
      batch.title + ' · Mind map',
      '```mermaid\n' + lines.join('\n') + '\n```',
    );
    message('Saved to Library');
  }
  function saveGroups(mastered = false) {
    store.setBatchCurriculum(batch.id, {
      modules: groups.map((m) => ({
        id: m.id,
        title: m.title,
        summary: m.summary,
        objective: m.objective,
        prerequisites: m.prerequisites,
        videoIds: m.videoIds,
        recallPrompts: m.recallPrompts,
        mastered: m === g ? mastered : m.mastered,
      })),
    });
    close();
  }
  return (
    <motion.aside
      role="dialog"
      aria-label="Module inspector"
      initial={{ opacity: 0, x: 36 }}
      animate={{ opacity: 1, x: 0 }}
      className="study-panel module-inspector rounded-locus-md border border-[var(--border-strong)] shadow-2xl"
    >
      <div className="study-stack">
        <div className="study-row justify-between">
          <h2>{g.title}</h2>
          <button aria-label="Close inspector" onClick={close}>
            <X size={16} />
          </button>
        </div>
        <ModuleCheck group={g}/>
        <strong>{g.objective}</strong>
        <p className="study-caption">{g.summary}</p>
        <div className="study-row">
          {g.prerequisites?.map((id) => (
            <span key={id} className="study-chip">
              Requires {groups.find((x) => x.id === id)?.title ?? id}
            </span>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              g.generated ? saveGroups(true) : store.toggleModuleMastered(batch.id, g.id)
            }
            aria-pressed={!!g.mastered}
            className={cn(
              'inline-flex h-9 items-center rounded-locus-sm border px-3 text-xs font-medium transition',
              g.mastered
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-300'
                : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-primary)] hover:border-[var(--accent-border)]',
            )}
          >
            {g.mastered
              ? 'Mastered ✓'
              : g.generated
                ? 'Save suggested groups & confirm mastery'
                : 'Confirm mastery'}
          </button>
          <button
            type="button"
            onClick={drill}
            className="inline-flex h-9 items-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
          >
            Focus Module Lessons in Graph
          </button>
        </div>
        <CourseModuleTree
          mode="sidebar"
          groups={[g]}
          onPlay={onPlay}
          activeVideoId={activeVideoId}
        />
        {lessonId && (
          <>
            <h3 className="text-xs font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              Lesson study kit
            </h3>
            <select
              aria-label="Study kit lesson"
              value={lessonId}
              onChange={(e) => choose(e.target.value)}
              className="h-9 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              {g.items.map((v) => (
                <option value={v.id} key={v.id}>
                  {v.title}
                </option>
              ))}
            </select>
            <div className="study-row">
              {['brief', 'dpp', 'code'].map((kit, i) => (
                <Link
                  className="study-chip"
                  key={kit}
                  to="/batches/$batchId"
                  params={{ batchId: batch.id }}
                  search={{ v: lessonId, kit }}
                >
                  {['Concept brief', 'Daily practice', 'Code challenge'][i]}
                </Link>
              ))}
            </div>
          </>
        )}
        <button
          onClick={() => void exportMap().catch(() => message('Could not save this note'))}
        >
          Export Mermaid to Library
        </button>
        {exported && <p role="status">{exported}</p>}
        <h3>Micro-Recall</h3>
        {g.recallPrompts.length > 1 ? (
          <select value={prompt} onChange={(e) => ask(Number(e.target.value))}>
            {g.recallPrompts.map((q, i) => (
              <option key={i} value={i}>
                {q}
              </option>
            ))}
          </select>
        ) : (
          <p>{question}</p>
        )}
        <textarea
          aria-label="Recall answer"
          value={answer}
          onChange={(e) => write(e.target.value)}
          placeholder="Explain from memory…"
        />
        <label>
          Confidence · {confidence}/5{' '}
          <input
            type="range"
            min="1"
            max="5"
            value={confidence}
            onChange={(e) => rate(Number(e.target.value))}
          />
        </label>
        {g.generated ? (
          <button onClick={() => saveGroups()}>Save suggested modules to enable recall</button>
        ) : (
          <button
            disabled={!answer.trim()}
            onClick={async () => {
              await store.saveMicroRecall({
                batchId: batch.id,
                moduleId: g.id,
                moduleTitle: g.title,
                prompt: question,
                answer,
                confidence,
              });
              pushSmartToast('Recall saved', 'info');
              write('');
            }}
          >
            Save recall
          </button>
        )}
      </div>
    </motion.aside>
  );
}
