import {CoursePace} from '@/components/batches/CoursePace';
import {ModuleCheck} from '@/components/study/FeynmanCheckModal';
import { CourseArtwork } from '@/components/batches/CourseArtwork';
import { WorkspaceBranch } from '@/components/ui/WorkspaceBranch';
import { useState, type FormEvent } from 'react';
import { Link, useParams, useNavigate } from '@tanstack/react-router';
import { useBatchStore } from '@/stores/useBatchStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { CourseModuleTree, useCourseGroups } from '@/components/batches/CourseModuleTree';
import { DeleteCourseButton } from '@/components/batches/DeleteCourseButton';
import { SmartCurriculumModal } from '@/components/batches/SmartCurriculumModal';
import { getBatchMetrics } from '@/components/batches/batchHubMetrics';
import { exportBatchesJson } from '@/lib/batchExport';
import { computeTargetDatePacing, computeRecentCompletionVelocity } from '@/lib/batchifyEngine';
import { isLiveMaterial } from '@/lib/noteStudioUtils';
import { compressCourseCoverFile } from '@/lib/courseCoverUtils';
import { HeaderOverflowMenu } from '@/components/ui/HeaderOverflowMenu';
import { AppleSegmentedControl } from '@/components/ui/apple';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { pushSmartToast } from '@/components/ui/SmartToast';
import {
  CalendarPlus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Code2,
  Download,
  ImagePlus,
  Layers,
  Map as MapIcon,
  Pencil,
  Play,
  Search,
  Sparkles,
} from 'lucide-react';

export default function CourseOverview() {
  const { batchId } = useParams({ from: '/batches/$batchId/overview' });
  const batch = useBatchStore((s) => s.batches[batchId]);
  const videos = useBatchStore((s) => s.videosByBatch[batchId]) ?? [];
  const setBatchGoalAndObjective = useBatchStore((s) => s.setBatchGoalAndObjective);
  const setBatchCurriculum = useBatchStore((s) => s.setBatchCurriculum);
  const syncBatchToPlanner = useBatchStore((s) => s.syncBatchToPlanner);
  const materials = useLibraryStore((s) => s.materialsById);
  const groups = useCourseGroups(batch, videos);
  const [tab, change] = useState<'Episodes & Modules' | 'Overview' | 'Roadmap'>('Episodes & Modules');
  const [query, search] = useState('');

  const [curriculumOpen, setCurriculumOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [paceOpen, setPaceOpen] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editObjective, setEditObjective] = useState('');
  const [editDifficulty, setEditDifficulty] = useState<
    'beginner' | 'intermediate' | 'advanced'
  >('intermediate');
  const [editTargetDate, setEditTargetDate] = useState('');
  const navigate = useNavigate();

  if (!batch) {
    return (
      <div className="workspace-page">
        <Link
          to="/batches"
          className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[var(--accent-primary)] no-underline transition-opacity hover:opacity-75"
        >
          <ChevronLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Return to Courses</span>
        </Link>
      </div>
    );
  }

  const { total, completed, remainingSec, progressPct, resumeVideo, remainingLabel } =
    getBatchMetrics(batch, videos);
  const pacing = batch.target_date
    ? computeTargetDatePacing(
        Math.max(0, total - completed),
        remainingSec,
        batch.target_date,
        new Date(),
        computeRecentCompletionVelocity(videos),
      )
    : null;
  const days = batch.target_date
    ? Math.max(1, Math.ceil((Date.parse(batch.target_date) - Date.now()) / 86400000))
    : 0;
  const nextGroup = groups.find((g) => g.videoIds.includes(resumeVideo?.id ?? ''));
  const openPlayer = (v: { id: string }) =>
    void navigate({ to: '/batches/$batchId', params: { batchId }, search: { v: v.id } });
  const links = [...new Set(videos.map((v) => v.linked_material_id))].flatMap((id) =>
    id && materials[id] && isLiveMaterial(materials[id]) ? [materials[id]] : [],
  );

  const openEditDetails = () => {
    setEditTitle(batch.title);
    setEditObjective(batch.objective ?? '');
    setEditDifficulty(batch.difficulty ?? 'intermediate');
    setEditTargetDate(batch.target_date ?? '');
    setEditOpen(true);
  };

  const handleSaveDetails = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = editTitle.trim();
    if (!trimmed) return;
    setBatchCurriculum(batch.id, {
      title: trimmed,
      objective: editObjective.trim() || null,
      targetDateIso: editTargetDate || null,
      modules: batch.modules ?? [],
    });
    setBatchGoalAndObjective(batch.id, {
      difficulty: editDifficulty,
    });
    setEditOpen(false);
    pushSmartToast('Course details updated', 'success');
  };

  const handleSyncToPlanner = () => {
    const resolvedWs = batch.workspace_ids[0] ?? null;
    const summary = syncBatchToPlanner(batch.id, resolvedWs);
    pushSmartToast(
      summary.added > 0 || summary.updated > 0 || summary.removed > 0
        ? `Planner synced (${summary.added} added, ${summary.updated} updated)`
        : 'Planner blocks already up to date',
      'success',
    );
  };

  return (
    <div className="workspace-page space-y-6" data-testid="course-overview">
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/batches"
          className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[var(--accent-primary)] no-underline transition-opacity hover:opacity-75"
        >
          <ChevronLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Courses</span>
        </Link>
      </div>

      {/* Editorial Header Card */}
      <header className="apple-grouped-surface relative rounded-locus-lg border border-[var(--border-subtle)] p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center">
          {/* Left: 16:9 Editable Course Cover with Gradient Scrim */}
          <div className="course-art group relative grid aspect-video w-full shrink-0 place-items-center overflow-hidden rounded-locus-md border border-[var(--border-subtle)] bg-black sm:w-64 md:w-80">
            <CourseArtwork title={batch.title} url={batch.thumbnail_url} />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
            <label
              data-testid="course-change-cover-btn"
              className="absolute right-2.5 bottom-2.5 z-10 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/20 bg-black/65 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md transition hover:bg-black/85"
            >
              <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{coverBusy ? 'Saving…' : 'Change Cover'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="sr-only"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  setCoverBusy(true);
                  try {
                    const dataUrl = await compressCourseCoverFile(f);
                    setBatchGoalAndObjective(batch.id, { thumbnail_url: dataUrl });
                    pushSmartToast('Course cover updated', 'success');
                  } catch {
                    pushSmartToast('Could not read that image file', 'error');
                  } finally {
                    setCoverBusy(false);
                  }
                }}
              />
            </label>
          </div>

          {/* Center: Title, Difficulty & Pace Pills, Objective, Linear Progress */}
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 py-0.5 text-[11px] font-medium capitalize text-[var(--text-secondary)]">
                    {batch.difficulty ?? 'Intermediate'}
                  </span>
                  <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 py-0.5 font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                    {batch.target_date
                      ? pacing
                        ? `Target ${batch.target_date} · ${pacing.lecturesPerDay}/day (${pacing.status})`
                        : `Target ${batch.target_date}`
                      : 'Self-paced'}
                  </span>
                </div>
                <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                  {batch.title}
                </h1>
              </div>

              {/* Single top-right ••• Overflow Menu */}
              <HeaderOverflowMenu
                label="Course options"
                testId="course-overview-overflow"
                headerSlot={
                  <div className="space-y-0.5">
                    <div className="px-2.5 py-1 text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                      Danger Zone
                    </div>
                    <div className="px-2 py-1 [&_button]:flex [&_button]:w-full [&_button]:items-center [&_button]:gap-2 [&_button]:rounded-locus-sm [&_button]:px-2 [&_button]:py-1.5 [&_button]:text-left [&_button]:text-xs [&_button]:font-medium [&_button]:text-rose-500 hover:[&_button]:bg-rose-500/10">
                      <DeleteCourseButton batch={batch} leaveCourse />
                    </div>
                  </div>
                }
                items={[
                  {
                    id: 'edit-details',
                    label: 'Edit Details',
                    icon: <Pencil className="h-3.5 w-3.5" />,
                    onSelect: openEditDetails,
                  },
                  {
                    id: 'remodularize-ai',
                    label: 'Re-Modularize with AI',
                    icon: <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />,
                    onSelect: () => setCurriculumOpen(true),
                  },
                  {
                    id: 'export-playlist',
                    label: 'Export Playlist',
                    icon: <Download className="h-3.5 w-3.5" />,
                    onSelect: () => exportBatchesJson(batch.title, [{ batch, videos }]),
                  },
                  {
                    id: 'sync-planner',
                    label: 'Sync to Planner',
                    icon: <CalendarPlus className="h-3.5 w-3.5" />,
                    onSelect: handleSyncToPlanner,
                  },
                ]}
              />
            </div>

            {batch.objective ? (
              <p className="line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                {batch.objective}
              </p>
            ) : null}

            <div className="space-y-1.5 pt-1">
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-pill-track)]">
                <div
                  style={{
                    width: `${progressPct}%`,
                    backgroundColor: 'var(--accent-primary)',
                  }}
                  className="h-full rounded-full transition-all duration-300"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                <span>
                  {completed}/{total} completed · {progressPct}% · {remainingLabel}
                </span>
                <span>
                  {groups.length} {groups.length === 1 ? 'module' : 'modules'}
                </span>
              </div>
            </div>
          </div>

          {/* Right: Primary Resume Pill + Open Roadmap Pill */}
          <div className="flex shrink-0 flex-wrap items-center gap-2.5 lg:flex-col lg:items-stretch">
            <button
              type="button"
              disabled={!resumeVideo}
              onClick={() => resumeVideo && openPlayer(resumeVideo)}
              className="locus-accent-btn inline-flex h-10 items-center justify-center gap-2 rounded-full px-5 text-xs font-semibold whitespace-nowrap disabled:opacity-45"
            >
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>Resume</span>
            </button>
            <Link
              to="/batches/$batchId/roadmap"
              params={{ batchId }}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-5 text-xs font-medium whitespace-nowrap text-[var(--text-primary)] no-underline transition hover:border-[var(--border-strong)]"
            >
              <MapIcon
                className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                aria-hidden="true"
              />
              <span>Open Roadmap</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Up Next Lecture Strip + Collapsible What-if Pace Simulator */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {resumeVideo ? (
          <button
            type="button"
            data-testid="course-overview-up-next-btn"
            onClick={() => openPlayer(resumeVideo)}
            className="flex min-w-0 flex-1 items-center justify-between gap-3 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-left transition hover:border-[var(--accent-border)]"
          >
            <div className="min-w-0">
              <span className="block text-[10px] font-semibold tracking-wider text-[var(--accent-primary)] uppercase">
                Up Next{nextGroup ? ` · ${nextGroup.title}` : ''}
              </span>
              <span className="mt-0.5 block line-clamp-1 text-xs font-semibold text-[var(--text-primary)]">
                {resumeVideo.title}
              </span>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-primary)]">
              <Play className="h-3 w-3 fill-current" aria-hidden="true" />
              Play
            </span>
          </button>
        ) : null}
        <button
          type="button"
          aria-expanded={paceOpen}
          onClick={() => setPaceOpen((v) => !v)}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          <span>What-if Pace</span>
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform ${paceOpen ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
      </div>
      {paceOpen ? <CoursePace key={batch.id} batch={batch} videos={videos} expanded /> : null}

      {/* macOS Segmented Tab Bar: Episodes & Modules | Overview | Roadmap */}
      <AppleSegmentedControl<'Episodes & Modules' | 'Overview' | 'Roadmap'>
        layoutId="course-overview-tabs"
        size="sm"
        ariaLabel="Course sections"
        value={tab}
        onChange={(t) => change(t)}
        items={[
          { id: 'Episodes & Modules', label: 'Episodes & Modules' },
          { id: 'Overview', label: 'Overview' },
          { id: 'Roadmap', label: 'Roadmap' },
        ]}
      />

      {/* Active Tab Content */}
      {tab === 'Episodes & Modules' ? (
        <section className="space-y-4">
          <div className="relative max-w-md">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              className="h-10 sm:h-9 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] pr-3 pl-9 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              placeholder="Search lessons and topics..."
              aria-label="Search episodes and modules"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          <CourseModuleTree
            mode="full"
            groups={groups}
            activeVideoId={resumeVideo?.id}
            query={query}
            courseThumbnailUrl={batch.thumbnail_url}
            onPlay={openPlayer}
          />
        </section>
      ) : tab === 'Roadmap' ? (
        <section className="apple-grouped-surface flex flex-col items-start justify-between gap-4 rounded-locus-md border border-[var(--border-subtle)] p-6 sm:flex-row sm:items-center">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-primary)]">
              <Layers className="h-4 w-4" aria-hidden="true" />
              <span>Interactive Canvas</span>
            </div>
            <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
              Course Roadmap &amp; Mind Map
            </h2>
            <p className="max-w-xl text-xs leading-relaxed text-[var(--text-secondary)]">
              Explore {groups.length} {groups.length === 1 ? 'module' : 'modules'}, prerequisite
              links, mastery status, and topic nodes on a full-viewport Freeform canvas.
            </p>
          </div>
          <Link
            to="/batches/$batchId/roadmap"
            params={{ batchId }}
            className="locus-accent-btn inline-flex h-10 items-center gap-1.5 rounded-locus-sm px-5 text-xs font-semibold whitespace-nowrap no-underline"
          >
            <span>Launch Fullscreen Roadmap</span>
            <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
        </section>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
            {/* Next Up Lecture Card */}
            {resumeVideo ? (
              <button
                type="button"
                onClick={() => openPlayer(resumeVideo)}
                className="apple-grouped-surface group flex w-full items-center justify-between gap-4 rounded-locus-md border border-[var(--border-subtle)] p-5 text-left transition hover:border-[var(--border-strong)]"
              >
                <div className="min-w-0 space-y-1">
                  <span className="text-xs font-medium text-[var(--accent-primary)]">
                    Next Up{nextGroup ? ` · ${nextGroup.title}` : ''}
                  </span>
                  <h2 className="line-clamp-2 font-display text-lg font-semibold text-[var(--text-primary)]">
                    {resumeVideo.title}
                  </h2>
                </div>
                <span className="locus-accent-btn inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full shadow-sm transition group-hover:scale-105">
                  <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden="true" />
                </span>
              </button>
            ) : null}

            {/* Module Mastery Overview Strip */}
            <section className="apple-grouped-surface space-y-4 rounded-locus-md border border-[var(--border-subtle)] p-5">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => change('Episodes & Modules')}
                  className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[var(--accent-primary)] no-underline transition-opacity hover:opacity-75"
                >
                  <span>All Episodes</span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </button>
              </div>
              <WorkspaceBranch title="Module Mastery">
                {groups.map((g) => {
                  const pct = g.total > 0 ? Math.round((g.done / g.total) * 100) : 0;
                  return (
                    <div key={g.id} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        search(g.title);
                        change('Episodes & Modules');
                      }}
                      className="branch-link flex w-full items-center justify-between gap-4 px-2.5 py-2 text-left"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                            {g.title}
                          </span>
                          <span className="shrink-0 font-mono text-xs tabular-nums text-[var(--text-muted)]">
                            {g.done}/{g.total}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-pill-track)]">
                          <div
                            style={{
                              width: `${pct}%`,
                              backgroundColor: g.mastered
                                ? 'var(--semantic-success, #30d158)'
                                : 'var(--accent-primary)',
                            }}
                            className="h-full rounded-full transition-all"
                          />
                        </div>
                      </div>
                    </button>
                    <ModuleCheck group={g}/>
                    </div>
                  );
                })}
              </WorkspaceBranch>
            </section>
          </div>

          {/* Right: Pacing & Goal Summary + Linked Resources */}
          <aside className="space-y-5 lg:col-span-4">
            <section className="apple-grouped-surface space-y-3 rounded-locus-md border border-[var(--border-subtle)] p-5">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Pacing &amp; Goal
              </h2>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {(nextGroup?.objective?.includes(' and apply it to a worked example')
                  ? undefined
                  : nextGroup?.objective) || `Complete ${total} lessons in ${batch.title}.`}
              </p>
              <div className="rounded-locus-sm bg-[var(--bg-pill-track)] px-3 py-2.5 font-mono text-xs tabular-nums text-[var(--text-primary)]">
                {completed}/{total} complete · {remainingLabel}
                {days > 0 ? ` · ${days}d left` : ''}
              </div>
            </section>

            <section className="apple-grouped-surface space-y-3 rounded-locus-md border border-[var(--border-subtle)] p-5">
              <WorkspaceBranch title="Course Tools &amp; Resources" icon={<Layers size={18} />}>
                <Link
                  to="/batches/$batchId/studio"
                  params={{ batchId }}
                  search={{ v: resumeVideo?.id }}
                  className="branch-link flex w-full items-center justify-between gap-2 px-2.5 py-1.5 no-underline"
                >
                  <span className="inline-flex items-center gap-2">
                    <Code2
                      className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                      aria-hidden="true"
                    />
                    <span>Code Studio</span>
                  </span>
                  <ChevronRight
                    className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                    aria-hidden="true"
                  />
                </Link>
                <Link
                  to="/tools"
                  search={{ tool: 'flashcards' }}
                  className="branch-link flex w-full items-center justify-between gap-2 px-2.5 py-1.5 no-underline"
                >
                  <span className="inline-flex items-center gap-2">
                    <Layers
                      className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                      aria-hidden="true"
                    />
                    <span>Flashcards</span>
                  </span>
                  <ChevronRight
                    className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                    aria-hidden="true"
                  />
                </Link>
                {links.map((m) => (
                  <Link
                    key={m.id}
                    to="/library"
                    search={{ materialId: m.id }}
                    className="branch-link flex w-full items-center justify-between gap-2 px-2.5 py-1.5 no-underline"
                  >
                    <span className="truncate">{m.title}</span>
                    <ChevronRight
                      className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]"
                      aria-hidden="true"
                    />
                  </Link>
                ))}
              </WorkspaceBranch>
            </section>
          </aside>
        </div>
      )}

      {/* Edit Details Modal */}
      <BottomSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Course Details"
      >
        <form onSubmit={(e) => void handleSaveDetails(e)} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Course Title
            </label>
            <input
              type="text"
              required
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="h-10 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Objective
            </label>
            <textarea
              rows={2}
              value={editObjective}
              onChange={(e) => setEditObjective(e.target.value)}
              className="w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Difficulty
              </label>
              <select
                value={editDifficulty}
                onChange={(e) =>
                  setEditDifficulty(e.target.value as 'beginner' | 'intermediate' | 'advanced')
                }
                className="h-10 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Target Date
              </label>
              <input
                type="date"
                value={editTargetDate}
                onChange={(e) => setEditTargetDate(e.target.value)}
                className="h-10 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="h-9 rounded-locus-sm border border-[var(--border-subtle)] px-4 text-xs font-medium text-[var(--text-secondary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="locus-accent-btn h-9 rounded-locus-sm px-5 text-xs font-semibold"
            >
              Save
            </button>
          </div>
        </form>
      </BottomSheet>

      <SmartCurriculumModal
        open={curriculumOpen}
        onClose={() => setCurriculumOpen(false)}
        batch={batch}
        videos={videos}
      />
    </div>
  );
}
