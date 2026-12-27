import { formatSmartClock } from '@/lib/durationFormat';
import { useBatchStore } from '@/stores/useBatchStore';
import { useState, useRef, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from '@tanstack/react-router';
import { offlineDb } from '@/lib/dexie';
import { useOfflineQuery } from '@/hooks/useOfflineQuery';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useAiStore } from '@/stores/useAiStore';
import {
  architectCourseWithAi,
  blueprint,
  buildCourseFromSyllabusWithAi,
  lesson,
  organize,
  difficulties,
  fromVideo,
  modes,
  pacing,
  saveCourse,
  sources,
  tags,
  type Course,
  type Lesson,
} from '@/lib/local-ai/course';
import type { SmartCurriculumModalProps } from './SmartCurriculumModal';
import { AiEngineBadge } from '@/components/ui/AiEngineBadge';
import { AppleButton, AppleDropdown } from '@/components/ui/apple';
import { cn } from '@/lib/utils';
import { pushSmartToast } from '@/components/ui/SmartToast';
import type { AiRunMeta } from '@/lib/local-ai/types';
import {
  formatMinutes,
  paceLabel,
  parseLocalIsoDate,
  type BatchModule,
} from '@/lib/batchifyEngine';
import {
  cleanYouTubeTitle,
  extractVideoIdFromMixOrUrl,
  isPersonalizedYouTubeMixId,
  parseYouTubeInput,
} from '@/lib/youtube';
import { compressCourseCoverFile } from '@/lib/courseCoverUtils';
import { AlertTriangle, Flame, Folder, ImagePlus, Play, Sparkles, Trophy, X } from 'lucide-react';
import { motion } from 'motion/react';
import { WorkspaceBranch, treeBranchItemClass } from '@/components/ui/WorkspaceBranch';

function date(days: number, raw?: string | null) {
  const d = (raw && parseLocalIsoDate(raw)) || new Date();
  if (!raw) d.setDate(d.getDate() + days);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}
export function exportCourse(c: Course) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(c, null, 2)], { type: 'application/json' }),
  );
  a.download = c.title.replace(/[^\w-]/g, '_') + '.locus-course.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function CourseStudio({
  batch,
  videos,
  onClose,
  manual,
}: SmartCurriculumModalProps & { manual: () => void }) {
  const nav = useNavigate();
  const ws = useWorkspaceStore(
    (s) =>
      batch?.workspace_ids[0] ??
      (s.activeWorkspaceId === 'all' ? s.workspaceOrder[0] : s.activeWorkspaceId),
  );
  const owner = useAuthStore((s) => s.user?.id ?? 'guest_default');
  const key = 'studio:' + owner + ':' + ws + ':' + (batch?.id ?? 'new');
  const job = useOfflineQuery(() => offlineDb.localAiJobQueue.get(key), [key]);
  const prior = useOfflineQuery(() => offlineDb.courseBlueprints.get(batch?.id ?? ''), [batch?.id]);
  const [source, choose] = useState(batch ? 1 : 0),
    [preview, show] = useState(false);
  const [metadata, setMetadata] = useState<Lesson[]>([]);
  const [reading, setReading] = useState('');
  const [mixNotice, setMixNotice] = useState<{
    playlistId: string;
    fallbackVideoId: string | null;
  } | null>(null);
  const [urls, links] = useState(''),
    [topic, write] = useState(''),
    [file, attach] = useState<File | null>(null);
  useEffect(() => {
    if (batch) return;
    try {
      const pending = sessionStorage.getItem('locus_pending_course_topic')?.trim();
      if (pending) {
        sessionStorage.removeItem('locus_pending_course_topic');
        choose(2);
        write(pending);
        update((prev) => ({ ...prev, title: prev.title || pending }));
      }
    } catch {
      // ignore
    }
  }, [batch]);
  const metadataCacheRef = useRef<Map<string, Lesson[]>>(new Map());
  const [manualDeadline, setManualDeadline] = useState(Boolean(batch?.target_date));
  useEffect(() => {
    let stale = false;
    const normalizedUrls = urls.trim();
    if (!normalizedUrls) {
      setMetadata([]);
      setReading('');
      setMixNotice(null);
      return;
    }
    if (source !== 0) return;

    const cached = metadataCacheRef.current.get(normalizedUrls);
    if (cached) {
      setMetadata(cached);
      setReading('');
      setMixNotice(null);
      return;
    }

    setMixNotice(null);
    const tokens = normalizedUrls.split(/\s+/).filter(Boolean);
    for (const token of tokens) {
      const parsed = parseYouTubeInput(token);
      if (parsed.playlistId && isPersonalizedYouTubeMixId(parsed.playlistId)) {
        setMetadata([]);
        setReading('');
        setMixNotice({
          playlistId: parsed.playlistId,
          fallbackVideoId: extractVideoIdFromMixOrUrl(token),
        });
        return;
      }
    }

    setReading('Reading video details…');
    const timer = setTimeout(
      () =>
        void sources(normalizedUrls, '', null, 0)
          .then((rows) => {
            if (!stale) {
              const cleanedRows = rows.map((r) => ({
                ...r,
                title: cleanYouTubeTitle(r.title) || r.title,
              }));
              metadataCacheRef.current.set(normalizedUrls, cleanedRows);
              setMetadata(cleanedRows);
              setReading(cleanedRows.length ? '' : 'No available videos');
            }
          })
          .catch((e) => {
            if (!stale) {
              const msg = e instanceof Error ? e.message : String(e);
              setReading(
                msg.startsWith('YOUTUBE_MIX_UNSUPPORTED:')
                  ? ''
                  : msg.replace(/^Error:\s*/, ''),
              );
            }
          }),
      650,
    );
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [source, urls]);
  const [open, expand] = useState(new Set<string>()),
    [busy, status] = useState(''),
    [error, fail] = useState('');
  const [confirmDeleteModuleIdx, setConfirmDeleteModuleIdx] = useState<number | null>(null);
  const [meta, record] = useState<AiRunMeta>();
  const [aiRationale, setAiRationale] = useState('');
  const [groupingEngine, setGroupingEngine] = useState<'ai' | 'rules'>('ai');
  const [customCoverUrl, setCustomCoverUrl] = useState<string>(batch?.thumbnail_url ?? '');
  const [coverUploading, setCoverUploading] = useState(false);
  const [c, update] = useState<Course>(() => ({
    title: batch?.title ?? '',
    lessons: [],
    mode: modes[1],
    difficulty:
      difficulties[batch?.difficulty === 'beginner' ? 0 : batch?.difficulty === 'advanced' ? 2 : 1],
    budget: 60,
    deadline: date(13, batch?.target_date),
    artifacts: [0, 1, 2, 3, 4, 5],
    dna: useAiStore.getState().learningStyleDna,
  }));
  const patch = (p: Partial<Course>) => update({ ...c, ...p });
  const dynamicCourseDays = useMemo(() => {
    const dailyMins = Math.max(20, Number(c.budget) || 60);
    if (source === 0 && metadata.length > 0) {
      const totalMins = metadata.reduce((sum, l) => sum + Math.max(5, (l.durationSec || 900) / 60), 0);
      return Math.max(1, Math.ceil(totalMins / dailyMins));
    }
    if (source === 1 && videos.length > 0) {
      const totalMins = videos.reduce((sum, v) => sum + Math.max(5, (v.duration_sec || 900) / 60), 0);
      return Math.max(1, Math.ceil(totalMins / dailyMins));
    }
    if (c.lessons.length > 0) {
      const totalMins = c.lessons.reduce((sum, l) => sum + Math.max(5, (l.durationSec || 900) / 60), 0);
      return Math.max(1, Math.ceil(totalMins / dailyMins));
    }
    if (source === 2 && topic.trim().length > 0) {
      const unitLines = topic
        .split(/\n+|[,;]+/)
        .map((s) => s.trim())
        .filter(Boolean).length;
      const estLessons = Math.max(6, Math.min(40, unitLines * 2));
      return Math.max(3, Math.ceil((estLessons * 20) / dailyMins));
    }
    return Math.max(3, Math.ceil(420 / dailyMins));
  }, [source, metadata, videos, c.lessons, c.budget, topic]);
  useEffect(() => {
    if (manualDeadline) return;
    const nextDeadline = date(dynamicCourseDays);
    update((prev) => (prev.deadline === nextDeadline ? prev : { ...prev, deadline: nextDeadline }));
  }, [dynamicCourseDays, manualDeadline]);
  const restored = useRef(false);
  useEffect(() => {
    if (!prior || restored.current) return;
    restored.current = true;
    const budget = JSON.parse(prior.pacingJson).budget;
    update((prev) => ({
      ...prev,
      mode: prior.modePreset,
      dna: prior.learningStyleDna,
      budget: budget >= 20 && budget <= 180 ? budget : prev.budget,
    }));
  }, [prior]);
  const abort = useRef(new AbortController());
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose, busy]);
  useEffect(() => () => abort.current.abort(), []);
  useEffect(() => {
    if (!preview || busy) return;
    const timer = setTimeout(
      () =>
        void offlineDb.localAiJobQueue
          .put({
            id: key,
            kind: 'course',
            status: 'pending',
            stepLabel: 'Preview',
            checkpointJson: JSON.stringify(c.lessons),
            progressPct: 100,
            payloadJson: JSON.stringify(c),
            updatedAt: Date.now(),
          })
          .catch(() => {}),
      350,
    );
    return () => clearTimeout(timer);
  }, [preview, c, key, busy]);
  const existing = useMemo(() => {
    const saved = new Map(
      (JSON.parse(prior?.phasesJson ?? '[]') as Lesson[]).map((l) => [l.id, l]),
    );
    return videos.map((v) => {
      const old = saved.get(v.id);
      return {
        ...old,
        ...fromVideo(v),
        phase: old?.phase ?? 'Foundations',
        start: old?.start ?? 0,
        requires: old?.requires ?? [],
        tag: v.tag ?? old?.tag ?? 'core',
      };
    });
  }, [prior, videos]);
  const modules = c.modules ?? [];
  const byId = new Map(c.lessons.map((l) => [l.id, l]));
  const estimate = preview
    ? c.lessons
    : [
        ...existing,
        ...(source === 0
          ? metadata
          : source === 2 && topic.trim()
            ? Array.from(
                {
                  length:
                    topic.trim().split(/[;\n]/).filter(Boolean).length === 1
                      ? 4
                      : topic.trim().split(/[;\n]/).filter(Boolean).length,
                },
                () => ({
                  durationSec: 1500,
                  skip: false,
                }),
              )
            : []),
      ];
  const pace = pacing({ deadline: c.deadline, lessons: estimate });
  const days = Math.max(
    1,
    Math.ceil(
      c.lessons.filter((l) => !l.skip).reduce((n, l) => n + l.durationSec, 0) /
        (Math.max(1, c.budget) * 60),
    ),
  );
  const finish = new Date();
  finish.setHours(0, 0, 0, 0);
  finish.setDate(finish.getDate() + days - 1);
  const margin = Math.round((Date.parse(c.deadline + 'T00:00:00') - finish.getTime()) / 86400000);
  async function run(label: string, fn: () => Promise<void>) {
    fail('');
    status(label);
    try {
      await fn();
    } catch (e) {
      fail(String(e));
    } finally {
      status('');
    }
  }
  function present(next: Course) {
    record(undefined);
    update(next);
    expand(new Set([next.modules?.[0]?.id ?? '']));
    show(true);
    panel.current?.scrollTo(0, 0);
  }
  async function build(draft: Course, engine: 'ai' | 'rules' = groupingEngine) {
    if (engine === 'rules') {
      const ruled = blueprint(draft);
      present(ruled);
      record({
        source: 'deterministic-engine',
        taskName: 'Offline Study Rules',
        modelLabel: 'Offline rules',
        timestamp: Date.now(),
        latencyMs: 0,
      });
      setAiRationale('Grouped instantly using Offline Study Rules.');
      return;
    }
    const controller = new AbortController();
    abort.current = controller;
    status(
      'Analyzing ' +
        draft.lessons.length +
        (draft.lessons.length === 1 ? ' lesson' : ' lessons') +
        ' with NVIDIA AI…',
    );
    const out = await architectCourseWithAi(draft, controller.signal);
    if (controller.signal.aborted) return;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    present(out.course);
    record(out.meta);
    setAiRationale(out.rationale);
    if (out.meta.source === 'deterministic-engine') {
      fail(out.meta.fallbackReason ?? 'Offline Fallback Engine · Try regenerating with NVIDIA AI.');
    }
  }
  async function prepare() {
    if (source === 2 || source === 3) {
      let syllabus = source === 2 ? topic.trim() : '';
      if (source === 3 && file) {
        const { parseEphemeralFile } = await import('@/features/ai-playground/ephemeralFileParser');
        const parsed = await parseEphemeralFile(file);
        const extracted = parsed.pdfPages?.join('\n') || parsed.extractedText || '';
        syllabus = [syllabus, extracted].filter(Boolean).join('\n');
      }
      if (!syllabus.trim()) throw Error('Paste a syllabus, learning goal, or attach a PDF first.');
      if (groupingEngine === 'rules') {
        const lines = syllabus
          .split(/\n|;|(?=Unit \d)/i)
          .map((s) => s.trim())
          .filter(Boolean);
        const parsedLessons = (
          lines.length ? lines : ['Foundations', 'Core Concepts', 'Worked Examples', 'Exam Review']
        ).map((line) => lesson(line.slice(0, 120), 2100));
        present(blueprint({ ...c, title: c.title.trim() || parsedLessons[0].title, lessons: parsedLessons }));
        record({
          source: 'deterministic-engine',
          taskName: 'Offline Study Rules',
          modelLabel: 'Offline rules',
          timestamp: Date.now(),
          latencyMs: 0,
        });
        setAiRationale('Parsed syllabus lines instantly with Offline Study Rules.');
        return;
      }
      const controller = new AbortController();
      abort.current = controller;
      status('Building syllabus roadmap with NVIDIA AI…');
      const out = await buildCourseFromSyllabusWithAi(syllabus, c, controller.signal);
      if (controller.signal.aborted) return;
      present(out.course);
      record(out.meta);
      setAiRationale(out.rationale);
      return;
    }
    const added = source === 0 ? metadata : [];
    if (!added.length && source !== 1) throw Error('Add a source first.');
    const lessons = [...existing, ...added];
    if (!lessons.length) throw Error('No lessons found.');
    const draft = { ...c, title: c.title.trim() || lessons[0].title, lessons };
    if (source === 1 && batch?.modules?.length) {
      const known = new Set(lessons.map((l) => l.id));
      const saved = batch.modules.map((m) => ({
        ...m,
        videoIds: m.videoIds.filter((id) => known.delete(id)),
      }));
      if (known.size)
        saved.push({
          id: crypto.randomUUID(),
          title: 'Other lessons',
          videoIds: [...known],
          recallPrompts: [],
        });
      present(organize(draft, saved));
    } else await build(draft);
  }
  function change(next: BatchModule[]) {
    update(organize(c, next));
  }
  function modify(i: number, p: Partial<BatchModule>) {
    change(modules.map((m, j) => (i === j ? { ...m, ...p } : m)));
  }
  function move(i: number, d: number) {
    const a = [...modules];
    a.splice(i + d, 0, ...a.splice(i, 1));
    change(a);
  }
  function remove(i: number, merge = false) {
    const m = modules[i],
      a = modules.filter((x) => x !== m);
    if (merge || batch) {
      const j = Math.max(0, i - 1);
      a[j] = {
        ...a[j],
        videoIds: i ? [...a[j].videoIds, ...m.videoIds] : [...m.videoIds, ...a[j].videoIds],
      };
    }
    const lessons =
      merge || batch ? c.lessons : c.lessons.filter((l) => !m.videoIds.includes(l.id));
    update(
      organize(
        { ...c, lessons },
        a.map((x) => ({ ...x, prerequisites: x.prerequisites?.filter((id) => id !== m.id) })),
      ),
    );
  }
  function split(i: number) {
    const a = [...modules],
      m = a[i],
      mid = Math.ceil(m.videoIds.length / 2);
    a.splice(
      i,
      1,
      { ...m, videoIds: m.videoIds.slice(0, mid) },
      {
        ...m,
        id: crypto.randomUUID(),
        title: m.title + ' · Practice',
        videoIds: m.videoIds.slice(mid),
        mastered: false,
        prerequisites: [m.id],
      },
    );
    change(a);
  }
  function edit(l: Lesson, p: Partial<Lesson>) {
    patch({ lessons: c.lessons.map((x) => (x.id === l.id ? { ...x, ...p } : x)) });
  }
  return createPortal(
    <div className="fixed inset-0 z-[9999] grid place-items-center bg-slate-950/20 p-2 sm:p-6">
      <motion.div
        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
        data-glow={!!busy}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        role="dialog"
        aria-modal="true"
        aria-label="AI Course Studio"
        className="liquid-glass study-panel locus-overlay-safe relative flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden !p-0"
      >
        <div ref={panel} className="study-stack min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
        <header className="study-row justify-between">
          <h2>Create Course · AI Studio</h2>
          {meta && !busy && (
            <AiEngineBadge meta={meta} offline={meta.source === 'deterministic-engine'} />
          )}
          {busy && (
            <button
              onClick={() => {
                abort.current.abort();
                status('');
              }}
            >
              Keep current grouping
            </button>
          )}
          <button disabled={busy === 'Saving…'} onClick={onClose}>
            Close
          </button>
        </header>
        <div role="status" className="text-xs text-[var(--text-muted)]">
          {busy || (preview ? '02 / 02 · Review modules' : '01 / 02 · Course source & goal')}
        </div>
        {error && (
          <div
            role="alert"
            className="rounded-locus-sm border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
          >
            {error.replace(/^Error:\s*/, '')}
          </div>
        )}
        <fieldset disabled={!!busy} className="study-stack min-w-0">
          {!preview ? (
            <>
              <div className="study-row">
                {[
                  'YouTube Playlist / Video',
                  'Current Course',
                  'Syllabus / Topic',
                  'Syllabus PDF',
                ].map((t, i) =>
                  i === 1 && !batch ? null : (
                    <button
                      key={t}
                      aria-pressed={source === i}
                      onClick={() => {
                        choose(i);
                        fail('');
                      }}
                    >
                      {t}
                    </button>
                  ),
                )}
              </div>
              {source === 0 ? (
                <>
                  <textarea
                    rows={2}
                    aria-label="YouTube links"
                    placeholder="Paste a public YouTube playlist (PL...) or video link"
                    value={urls}
                    onChange={(e) => links(e.target.value)}
                    className="w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                  {mixNotice && (
                    <div
                      data-testid="course-studio-mix-alert"
                      role="status"
                      className="rounded-locus-md border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-[var(--text-primary)]"
                    >
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle
                          className="mt-0.5 h-4 w-4 shrink-0 text-amber-500"
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1 space-y-2">
                          <p className="leading-relaxed">
                            YouTube Mix playlists (<code className="font-mono">{mixNotice.playlistId}</code>) are
                            private/personalized and can&apos;t be fetched as a playlist. Paste a public
                            playlist (<code className="font-mono">PL...</code>) or import this single video instead.
                          </p>
                          {mixNotice.fallbackVideoId && (
                            <AppleButton
                              variant="primary"
                              size="sm"
                              data-testid="course-studio-import-single-btn"
                              leftIcon={<Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />}
                              onClick={() => {
                                const singleUrl = `https://www.youtube.com/watch?v=${mixNotice.fallbackVideoId}`;
                                setMixNotice(null);
                                links(singleUrl);
                              }}
                            >
                              Import Single Video Instead
                            </AppleButton>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                  {reading && !mixNotice && (
                    <div
                      role="status"
                      className={cn(
                        'rounded-locus-sm px-3 py-2 text-xs',
                        reading.startsWith('Reading') || reading.startsWith('Missing duration')
                          ? 'border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)]'
                          : 'border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
                      )}
                    >
                      {reading.startsWith('Missing duration')
                        ? 'Some lesson durations will auto-fill once playback starts.'
                        : reading}
                    </div>
                  )}
                  {metadata.length > 0 && (
                    <div className="study-row">
                      <img
                        alt=""
                        className="w-28 rounded-locus-sm object-cover"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                        src={'https://i.ytimg.com/vi/' + metadata[0].youtubeId + '/mqdefault.jpg'}
                      />
                      <p>
                        {metadata.length} {metadata.length === 1 ? 'video' : 'videos'} ·{' '}
                        {formatSmartClock(metadata.reduce((sum, v) => sum + v.durationSec, 0))}
                      </p>
                    </div>
                  )}
                </>
              ) : source === 1 ? (
                <p className="study-caption">
                  {videos.length} lessons · Review saved modules first. Regenerate replaces them in
                  the preview.
                </p>
              ) : source === 2 ? (
                <>
                  <textarea
                    aria-label="Syllabus or topic"
                    rows={4}
                    placeholder="Paste college syllabus (Units 1–5), textbook TOC, or learning goal..."
                    value={topic}
                    onChange={(e) => write(e.target.value)}
                  />
                </>
              ) : (
                <input
                  aria-label="Syllabus PDF"
                  type="file"
                  accept=".pdf"
                  onChange={(e) => attach(e.target.files?.[0] ?? null)}
                />
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
                <div className="space-y-1.5">
                  <label
                    htmlFor="course-studio-title-input"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Course Title
                  </label>
                  <input
                    id="course-studio-title-input"
                    className="h-10 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                    value={c.title}
                    placeholder="Use the first lesson title"
                    onChange={(e) => patch({ title: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-[var(--text-secondary)]">
                    Course Cover (optional)
                  </span>
                  <div className="flex items-center gap-2">
                    {customCoverUrl ? (
                      <div className="relative h-10 w-16 shrink-0 overflow-hidden rounded-locus-xs border border-[var(--border-subtle)] bg-black">
                        <img src={customCoverUrl} alt="Course cover preview" className="h-full w-full object-cover" />
                        <button
                          type="button"
                          aria-label="Clear custom cover"
                          onClick={() => setCustomCoverUrl('')}
                          className="absolute top-0.5 right-0.5 rounded-full bg-black/70 p-0.5 text-white hover:bg-black"
                        >
                          <X className="h-2.5 w-2.5" aria-hidden="true" />
                        </button>
                      </div>
                    ) : null}
                    <label className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-border)] hover:text-[var(--accent-primary)]">
                      <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{coverUploading ? 'Optimizing…' : customCoverUrl ? 'Change' : 'Upload Cover'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        data-testid="course-studio-cover-upload"
                        className="sr-only"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          setCoverUploading(true);
                          try {
                            const compressed = await compressCourseCoverFile(f);
                            setCustomCoverUrl(compressed);
                          } catch {
                            pushSmartToast('Could not read that image file', 'error');
                          } finally {
                            setCoverUploading(false);
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-[var(--text-secondary)]">
                    Difficulty
                  </span>
                  <AppleDropdown<string>
                    fullWidth
                    size="sm"
                    ariaLabel="Difficulty"
                    value={c.difficulty}
                    onChange={(val) => patch({ difficulty: val })}
                    options={difficulties.map((d, i) => ({
                      value: d,
                      label: ['Beginner', 'Intermediate', 'Advanced'][i],
                    }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <label
                      htmlFor="course-studio-deadline-input"
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Target Date
                    </label>
                    {manualDeadline ? (
                      <button
                        type="button"
                        onClick={() => setManualDeadline(false)}
                        className="text-[10px] font-medium text-[var(--accent-primary)] hover:underline"
                      >
                        Auto
                      </button>
                    ) : (
                      <span
                        data-testid="dynamic-deadline-badge"
                        className="font-mono text-[10px] text-[var(--accent-primary)]"
                      >
                        Auto · {dynamicCourseDays}d
                      </span>
                    )}
                  </div>
                  <input
                    id="course-studio-deadline-input"
                    className="h-9 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 font-mono text-xs tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    type="date"
                    value={c.deadline}
                    onChange={(e) => {
                      setManualDeadline(true);
                      patch({ deadline: e.target.value });
                    }}
                  />
                </div>
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-[var(--text-secondary)]">
                    Mode
                  </span>
                  <AppleDropdown<string>
                    fullWidth
                    size="sm"
                    ariaLabel="Course mode"
                    value={c.mode}
                    onChange={(val) => patch({ mode: val })}
                    options={modes.map((m) => ({ value: m, label: m }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="course-studio-budget-input"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Minutes per day
                  </label>
                  <input
                    id="course-studio-budget-input"
                    className="h-9 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 font-mono text-xs tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    type="number"
                    min="20"
                    max="180"
                    value={c.budget}
                    onChange={(e) => patch({ budget: Number(e.target.value) })}
                  />
                </div>
              </div>
              <div
                data-testid="duolingo-daily-goal-picker"
                className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/75 p-3"
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                    <Flame className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                    Daily Goal &amp; Streak Commitment
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-amber-600 dark:text-amber-300">
                    <Trophy className="h-3 w-3" aria-hidden="true" />
                    7d Streak: +{Math.round(c.budget * 2 * 7)} XP
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { mins: 20, label: 'Casual', xp: 40, tag: 'Easy win' },
                    { mins: 45, label: 'Regular', xp: 90, tag: 'Recommended' },
                    { mins: 90, label: 'Intense', xp: 180, tag: 'Exam sprint' },
                  ] as const).map((tier) => {
                    const active = c.budget === tier.mins;
                    return (
                      <button
                        key={tier.label}
                        type="button"
                        data-testid={`daily-goal-${tier.label.toLowerCase()}`}
                        onClick={() => patch({ budget: tier.mins })}
                        className={cn(
                          'flex flex-col items-start rounded-locus-sm border px-2.5 py-2 text-left transition',
                          active
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-sm'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
                        )}
                      >
                        <span className="flex w-full items-center justify-between text-xs font-semibold">
                          <span>{tier.label}</span>
                          <span className="font-mono text-[10px] text-[var(--accent-primary)]">
                            +{tier.xp} XP
                          </span>
                        </span>
                        <span className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                          {tier.mins}m/day · {tier.tag}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 text-[11px] tabular-nums text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1">
                    <Sparkles className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
                    {estimate.length
                      ? 'Estimated · ' + paceLabel(pace)
                      : 'Daily pace updates automatically once lessons load'}
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">1 Streak Freeze at 7d</span>
                </div>
              </div>
              <div
                data-testid="course-studio-engine-picker"
                className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/75 p-2.5"
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    Modularization Engine
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    Choose before grouping
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid="engine-choice-ai"
                    aria-pressed={groupingEngine === 'ai'}
                    onClick={() => setGroupingEngine('ai')}
                    className={cn(
                      'flex flex-col items-start rounded-locus-sm border px-3 py-2 text-left transition',
                      groupingEngine === 'ai'
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-sm'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
                    )}
                  >
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                      <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                      <span>NVIDIA AI</span>
                    </span>
                    <span className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                      Smart semantic modules &amp; links
                    </span>
                  </button>
                  <button
                    type="button"
                    data-testid="engine-choice-rules"
                    aria-pressed={groupingEngine === 'rules'}
                    onClick={() => setGroupingEngine('rules')}
                    className={cn(
                      'flex flex-col items-start rounded-locus-sm border px-3 py-2 text-left transition',
                      groupingEngine === 'rules'
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-sm'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
                    )}
                  >
                    <span className="text-xs font-semibold">Offline Rules</span>
                    <span className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                      Instant local grouping, zero wait
                    </span>
                  </button>
                </div>
              </div>
              <AppleButton
                variant="primary"
                size="lg"
                fullWidth
                className="rounded-locus-md"
                disabled={
                  (source === 0 && !metadata.length) ||
                  (source === 2 && !topic.trim()) ||
                  (source === 3 && !file) ||
                  !c.deadline ||
                  c.budget < 20 ||
                  c.budget > 180
                }
                onClick={() =>
                  void run(
                    groupingEngine === 'ai' ? 'Analyzing with NVIDIA AI…' : 'Grouping with rules…',
                    prepare,
                  )
                }
              >
                {groupingEngine === 'rules'
                  ? 'Organize with Offline Rules'
                  : source === 0
                    ? 'Organize with NVIDIA AI'
                    : 'Build NVIDIA AI Roadmap'}
              </AppleButton>
              <div className="study-row">
                {batch && <button onClick={manual}>Manual import</button>}
                {job && (
                  <button
                    onClick={() =>
                      void run('Opening draft…', async () => {
                        const d = JSON.parse(job.payloadJson) as Course;
                        present(d.modules ? d : blueprint(d));
                      })
                    }
                  >
                    Resume draft
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="study-row flex-wrap">
                <label>
                  Target exam date{' '}
                  <input
                    type="date"
                    value={c.deadline}
                    onChange={(e) => patch({ deadline: e.target.value })}
                  />
                </label>
                <label>
                  Min/day{' '}
                  <input
                    className="w-20"
                    type="number"
                    min={20}
                    max={180}
                    value={c.budget}
                    onChange={(e) => patch({ budget: +e.target.value })}
                  />
                </label>
                {c.deadline && c.budget >= 20 && (
                  <p>
                    Finish {finish.toLocaleDateString()} ·{' '}
                    {margin === 0
                      ? 'exam day'
                      : `${Math.abs(margin)} ${Math.abs(margin) === 1 ? 'day' : 'days'} ${margin > 0 ? 'before' : 'after'} exam`}
                  </p>
                )}
              </div>
              <div className="study-row flex-wrap">
                <span className="inline-flex items-center gap-2 text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                  <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] text-[var(--accent-primary)]">
                    Mind Map · {modules.reduce((n, m) => n + (m.prerequisites?.length ?? 0), 0)}{' '}
                    links
                  </span>{' '}
                  {modules.length} {modules.length === 1 ? 'Module' : 'Modules'} ·{' '}
                  {c.lessons.length} {c.lessons.length === 1 ? 'Lesson' : 'Lessons'} ·{' '}
                  {formatSmartClock(c.lessons.reduce((n, l) => n + l.durationSec, 0))} · Minimum{' '}
                  {formatMinutes(pace.minsPerDay)}/day
                </span>
              </div>
              {!busy && aiRationale.includes('follow course order') && (
                <p className="study-caption">{aiRationale}</p>
              )}
              <div className="study-row">
                <button onClick={() => void run('Regenerating…', () => build(c, groupingEngine))}>
                  Regenerate
                </button>
                <button
                  onClick={() =>
                    expand(
                      open.size === modules.length ? new Set() : new Set(modules.map((m) => m.id)),
                    )
                  }
                >
                  {open.size === modules.length ? 'Collapse All' : 'Edit Modules'}
                </button>
                <button onClick={() => exportCourse(c)}>Export course</button>
              </div>
              <div className="space-y-2">
                {modules.map((m, i) => (
                  <WorkspaceBranch
                    key={m.id}
                    title={m.title || 'Untitled Module'}
                    icon={<Folder size={17} strokeWidth={1.75} />}
                    expanded={open.has(m.id)}
                    onToggle={() => {
                      const a = new Set(open);
                      if (!a.delete(m.id)) a.add(m.id);
                      expand(a);
                    }}
                    rightSlot={
                      <span className="font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
                        {m.videoIds.length} {m.videoIds.length === 1 ? 'lesson' : 'lessons'}
                      </span>
                    }
                  >
                    <div className="mb-2 space-y-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                      <input
                        aria-label="Module title"
                        value={m.title}
                        onChange={(e) => modify(i, { title: e.target.value })}
                        className="h-9 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                      />
                      {m.summary && <p className="study-caption">{m.summary}</p>}
                      <textarea
                        aria-label="Objective"
                        placeholder="Learning objective"
                        value={m.objective ?? ''}
                        onChange={(e) => modify(i, { objective: e.target.value })}
                        className="w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] p-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                      />
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={!i}
                          onClick={() => move(i, -1)}
                          className="h-8 rounded-locus-sm border border-[var(--border-subtle)] px-2.5 text-[11px] font-medium"
                        >
                          ↑ Up
                        </button>
                        <button
                          type="button"
                          disabled={i === modules.length - 1}
                          onClick={() => move(i, 1)}
                          className="h-8 rounded-locus-sm border border-[var(--border-subtle)] px-2.5 text-[11px] font-medium"
                        >
                          ↓ Down
                        </button>
                        <button
                          type="button"
                          disabled={!i}
                          onClick={() => remove(i, true)}
                          className="h-8 rounded-locus-sm border border-[var(--border-subtle)] px-2.5 text-[11px] font-medium"
                        >
                          Merge with previous
                        </button>
                        <button
                          type="button"
                          disabled={m.videoIds.length < 2}
                          onClick={() => split(i)}
                          className="h-8 rounded-locus-sm border border-[var(--border-subtle)] px-2.5 text-[11px] font-medium"
                        >
                          Split
                        </button>
                        {confirmDeleteModuleIdx === i ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteModuleIdx(null);
                                remove(i);
                              }}
                              className="h-8 rounded-locus-sm border border-rose-500/40 bg-rose-500/15 px-2.5 text-[11px] font-semibold text-rose-600 [[data-mode=extra-dark]_&]:text-rose-300"
                            >
                              {batch ? 'Confirm Delete' : 'Confirm Remove'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteModuleIdx(null)}
                              className="h-8 rounded-locus-sm border border-[var(--border-subtle)] px-2 text-[11px] text-[var(--text-secondary)]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={modules.length === 1}
                            onClick={() => setConfirmDeleteModuleIdx(i)}
                            className="h-8 rounded-locus-sm border border-rose-500/30 px-2.5 text-[11px] font-medium text-rose-500 disabled:opacity-40"
                          >
                            Delete module
                          </button>
                        )}
                      </div>
                    </div>

                    {m.videoIds.map((id, j) => {
                      const l = byId.get(id)!;
                      const showHeading =
                        l.subtopic && l.subtopic !== byId.get(m.videoIds[j - 1])?.subtopic;
                      return (
                        <div key={id} className="space-y-1">
                          {showHeading ? (
                            <div className="px-2.5 pt-1 text-[11px] font-semibold text-[var(--text-muted)]">
                              {l.subtopic}
                            </div>
                          ) : null}
                          <div
                            className={treeBranchItemClass(
                              false,
                              'flex-wrap items-center gap-1.5 px-2.5 py-2',
                            )}
                          >
                            <input
                              className="h-8 w-full basis-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none sm:w-auto sm:min-w-[160px] sm:flex-1 sm:basis-auto"
                              aria-label="Lesson title"
                              value={l.title}
                              onChange={(e) => edit(l, { title: e.target.value })}
                            />
                            <button
                              type="button"
                              onClick={() => edit(l, { skip: !l.skip })}
                              className="h-8 rounded-locus-sm border border-[var(--border-subtle)] px-2.5 text-[11px] font-medium"
                            >
                              {l.skip ? 'Restore' : 'Skip'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const tag = tags[(tags.indexOf(l.tag) + 1) % 4];
                                edit(l, { tag, isHighYield: tag === 'exam-high-yield' });
                              }}
                              className="h-8 rounded-locus-sm border border-[var(--border-subtle)] px-2.5 text-[11px] font-medium"
                            >
                              {['Core', 'Exam Yield', 'Code Lab', 'Optional'][tags.indexOf(l.tag)]}
                            </button>
                            <select
                              className="h-8 w-28 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 text-[11px]"
                              aria-label="Move lesson"
                              value={m.id}
                              onChange={(e) =>
                                change(
                                  modules
                                    .map((x) => ({
                                      ...x,
                                      videoIds:
                                        x === m
                                          ? x.videoIds.filter((k) => k !== id)
                                          : x.id === e.target.value
                                            ? [...x.videoIds, id]
                                            : x.videoIds,
                                    }))
                                    .filter((x) => x.videoIds.length),
                                )
                              }
                            >
                              {modules.map((x) => (
                                <option key={x.id} value={x.id}>
                                  {x.title}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      );
                    })}
                  </WorkspaceBranch>
                ))}
              </div>
              <div className="sticky bottom-0 study-row bg-[var(--bg-surface)] py-2">
                <button onClick={() => show(false)}>Back</button>
                <button
                  disabled={
                    !c.deadline ||
                    c.budget < 20 ||
                    c.budget > 180 ||
                    !c.lessons.length ||
                    modules.some((m) => !m.title.trim()) ||
                    c.lessons.some((l) => !l.title.trim())
                  }
                  className="study-primary flex-1"
                  onClick={() =>
                    void run('Saving…', async () => {
                      if (!ws) throw Error('Choose a workspace first.');
                      const batchId = await saveCourse(c, ws, key, batch?.id);
                      if (customCoverUrl.trim()) {
                        useBatchStore.getState().setBatchGoalAndObjective(batchId, {
                          thumbnail_url: customCoverUrl.trim(),
                        });
                      }
                      if (!batch && source >= 2)
                        await useBatchStore
                          .getState()
                          .addManualRevisionItem({
                            workspaceIds: [ws],
                            title: 'Review ' + c.title,
                            excerpt: modules.map((m) => m.title).join(' · '),
                            deepLink: '/batches/' + batchId + '/roadmap',
                            sourceType: 'module_recall',
                          });
                      pushSmartToast('Course saved', 'success');
                      onClose();
                      await nav({ to: '/batches/$batchId/overview', params: { batchId } });
                    })
                  }
                >
                  {batch ? 'Save Course' : 'Create Course'} &amp; Open Course
                </button>
              </div>
            </>
          )}
        </fieldset>
        </div>
      </motion.div>
    </div>,
    document.body,
  );
}
