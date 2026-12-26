import { untilCancelled } from '@/lib/studyControls';
import { useEffect, useState, useRef } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { NoteMath } from '@/components/library/NoteRichRenderer';
import { useOfflineQuery } from '@/hooks/useOfflineQuery';
import { offlineDb } from '@/lib/dexie';
import { grade, cachedKit, recordResult, studyKit } from '@/lib/local-ai/studyKitGenerator';
import type { Lesson } from '@/lib/local-ai/course';
import { AiEngineBadge } from '@/components/ui/AiEngineBadge';
import { motion } from 'motion/react';
import {
  saveReplyToNotesStudio,
  pushReplyToFlashcards,
} from '@/features/ai-playground/locusBridge';
import { usePlayerStore } from '@/stores/usePlayerStore';
import { useToolsStore } from '@/stores/useToolsStore';
import { appendItemsToDexieCollection } from '@/lib/toolCollections';
import type { BatchVideo, VideoNote, Json } from '@/types/database';
type Props = { video: BatchVideo; notes: VideoNote[]; workspace: string; action?: string };
export function LectureStudyKitPanel({ video, notes, workspace, action }: Props) {
  const [flipped, flip] = useState<number>();
  const [loading, load] = useState(true);
  const [kit, setKit] = useState<Awaited<ReturnType<typeof studyKit>>>();
  const [message, notify] = useState('');
  const [answers, setAnswers] = useState<number[]>([]);
  const [ratings, rate] = useState<Record<number, boolean>>({});
  const [busy, setBusy] = useState(false);
  const nav = useNavigate(),
    batchId = video.batch_id;
  const bp = useOfflineQuery(() => offlineDb.courseBlueprints.get(batchId), [batchId]);
  const selected: number[] = JSON.parse(bp?.selectedArtifactsJson ?? '[1,2,3,4,5]');
  const controller = useRef<AbortController | null>(null);
  const [stage, setStage] = useState('');
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!stage) return;
    const timer = setInterval(() => setElapsed((prev) => prev + 1), 1000);
    return () => clearInterval(timer);
  }, [stage]);
  const ref = useRef<HTMLDivElement>(null);
  const start =
    (JSON.parse(bp?.phasesJson ?? '[]') as Lesson[]).find((l) => l.id === video.id)?.start ?? 0;
  useEffect(() => {
    let active = true;
    void cachedKit(batchId + ':' + video.id)
      .then((k) => {
        if (active) setKit(k);
      })
      .catch(() => {
        if (active) notify('Could not load this kit. Check browser storage.');
      })
      .finally(() => {
        if (active) load(false);
      });
    return () => {
      controller.current?.abort();
      active = false;
    };
  }, [video.id, batchId]);
  useEffect(() => {
    if (action && kit) {
      requestAnimationFrame(() => {
        ref.current
          ?.querySelector(
            '[data-part="' +
              (action === 'dpp' ? 'dpp' : action === 'code' ? 'code' : 'brief') +
              '"]',
          )
          ?.scrollIntoView({ block: 'center' });
      });
    }
  }, [kit, action]);
  async function save(run: () => Promise<unknown>, label: string) {
    setBusy(true);
    try {
      await run();
      notify(label);
    } catch (e) {
      if (!(e instanceof Error && e.name === 'AbortError')) notify(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function formulas() {
    if (!kit) return;
    const tools = useToolsStore.getState();
    const rows = kit.formulas.map((expression, i) => ({
      id: crypto.randomUUID(),
      subject: video.title,
      title: 'Formula ' + (i + 1),
      expression,
      note: kit.brief,
    }));
    const saved = tools.getToolPayload<{ formulas: Json[] }>(workspace, 'formulas', {
      formulas: [],
    });
    await tools.saveToolPayload(workspace, 'formulas', {
      formulas: [...(saved.formulas ?? []), ...rows],
    });
    await appendItemsToDexieCollection('formulas', workspace, 'formulas', rows);
  }
  return (
    <div className="study-panel study-stack" ref={ref}>
      <h2>Lecture study kit</h2>
      <AiEngineBadge meta={kit ? (kit.meta ?? null) : undefined} />
      {!kit && (
        <p className="study-caption">
          Study kits use the LOCUS AI gateway with this lecture and your notes as context.
        </p>
      )}
      <button
        className="study-primary"
        disabled={loading || busy}
        onClick={() =>
          void save(async () => {
            const job = new AbortController();
            controller.current = job;
            setElapsed(0);
            setStage('Building context…');
            const next = await untilCancelled(
              studyKit(video, notes, job.signal, (s) => {
                if (!job.signal.aborted) setStage(s);
              }),
              job.signal,
            ).finally(() => {
              setStage('');
              controller.current = null;
            });
            job.signal.throwIfAborted();
            setKit(next);
            setAnswers([]);
            rate({});
            flip(undefined);
          }, 'Kit saved on this device')
        }
      >
        {loading
          ? 'Checking saved kit…'
          : busy
            ? 'Working…'
            : kit
              ? 'Regenerate'
              : 'Generate Lecture Study Kit'}
      </button>
      {stage && (
        <div role="status" className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
          <span>
            {stage} {elapsed}s
          </span>
          <button
            type="button"
            onClick={() => controller.current?.abort()}
            className="h-7 rounded-locus-sm border border-rose-500/35 bg-rose-500/10 px-2.5 text-[11px] font-medium text-rose-600 hover:bg-rose-500/20 [[data-mode=extra-dark]_&]:text-rose-300"
          >
            Cancel
          </button>
        </div>
      )}
      {kit ? (
        <div className="study-stack" inert={busy}>
          {kit.meta?.source === 'deterministic-engine' && (
            <section className="study-panel" data-part="dpp">
              <h3>Template Mode (Offline)</h3>
              <p>{kit.meta.fallbackReason || 'AI unavailable'}</p>
              <a href="/settings#local-ai">Open LOCUS AI settings</a>
              <h3>Self-Check Prompts</h3>
              <p>What can you demonstrate after studying {video.title}?</p>
              {notes.slice(0, 3).map((n) => (
                <p key={n.id}>
                  At {n.timestamp_sec}s, what led you to write “{n.content_md.slice(0, 110)}”?
                </p>
              ))}
            </section>
          )}
          {(selected.includes(1) || action === 'brief' || !video.youtube_id) && (
            <section data-part="brief" className="study-stack">
              <h3>Concept brief</h3>
              <p className="whitespace-pre-line">{kit.brief}</p>
              {kit.formulas.map((f, i) => (
                <div key={i} className="overflow-x-auto">
                  <NoteMath latex={f} displayMode />
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="h-9 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-border)]"
                  onClick={() =>
                    void save(
                      () =>
                        saveReplyToNotesStudio(
                          workspace,
                          video.title,
                          kit.brief +
                            '\n' +
                            kit.formulas.map((f) => '$$' + f + '$$').join('\n'),
                        ),
                      'Saved to Library',
                    )
                  }
                >
                  Save to Library
                </button>
                {!!kit.formulas.length && (
                  <button
                    type="button"
                    className="h-9 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-border)]"
                    onClick={() => void save(formulas, 'Saved to Formula Sheets')}
                  >
                    Save formulas
                  </button>
                )}
              </div>
            </section>
          )}
          {!!kit.questions.length && (selected.includes(2) || action === 'dpp') && (
            <section data-part="dpp" className="study-stack">
              <h3>Daily practice · 3 questions</h3>
              {kit.questions.map((q, i) => (
                <section key={i} className="study-panel study-stack">
                  <h3>
                    {i + 1}. {q.question}
                  </h3>
                  {q.options.map((o, j) => (
                    <button
                      key={j}
                      aria-pressed={answers[i] === j}
                      onClick={() => {
                        const a = [...answers];
                        a[i] = j;
                        setAnswers(a);
                      }}
                    >
                      {o}
                    </button>
                  ))}
                  {answers[i] !== undefined && (
                    <p role="status">
                      {answers[i] === q.correct ? 'Correct. ' : 'Review this answer. '}
                      {q.explanation || q.options[q.correct]}
                    </p>
                  )}
                </section>
              ))}
              <button
                disabled={kit.questions.some((_, i) => answers[i] === undefined)}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const s = usePlayerStore.getState();
                    const score = await grade(
                      video,
                      kit,
                      answers,
                      Math.max(
                        start,
                        s.activeTrack?.videoId === video.id ? Math.floor(s.currentTime) : 0,
                      ),
                    );
                    notify(
                      score +
                        '% · ' +
                        (score === 100 ? 'Complete' : 'Misses added to Revision Queue'),
                    );
                    setAnswers([]);
                  } catch (e) {
                    notify(String(e));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Submit DPP
              </button>
            </section>
          )}
          {kit.cards.length > 0 && selected.includes(3) && (
            <>
              <h3>Flashcards</h3>
              {kit.cards.map((card, i) => (
                <section key={i} className="study-stack">
                  <button
                    className="min-h-24"
                    onClick={() => flip(flipped === i ? undefined : i)}
                  >
                    <motion.span
                      className="block"
                      key={String(flipped === i)}
                      initial={{ rotateX: 75 }}
                      animate={{ rotateX: 0 }}
                    >
                      {flipped === i ? card.back : card.front}
                    </motion.span>
                    <span className="study-caption">Flip card</span>
                  </button>
                  <div className="study-row">
                    {[false, true].map((good) => (
                      <button
                        key={String(good)}
                        aria-pressed={ratings[i] === good}
                        onClick={() => {
                          const next = { ...ratings, [i]: good };
                          rate(next);
                          const values = Object.values(next);
                          void recordResult(video, {
                            flashcardAccuracy: Math.round(
                              (100 * values.filter(Boolean).length) / values.length,
                            ),
                          });
                        }}
                      >
                        {good ? 'Recalled' : 'Retry'}
                      </button>
                    ))}
                  </div>
                </section>
              ))}
              <button
                onClick={() =>
                  void save(
                    () =>
                      pushReplyToFlashcards(
                        workspace,
                        kit.cards.map((x) => 'Q: ' + x.front + '\nA: ' + x.back).join('\n\n'),
                        video.title,
                      ),
                    'Synced to Flashcards',
                  )
                }
              >
                Sync to Flashcards
              </button>
            </>
          )}
          {selected.includes(4) && kit.code && (
            <section data-part="code">
              <h3>Code challenge</h3>
              <p>{kit.code.prompt}</p>
              <button
                onClick={() =>
                  void nav({
                    to: '/batches/$batchId/studio',
                    params: { batchId },
                    search: { v: video.id, challenge: true },
                  })
                }
              >
                Launch challenge · {kit.code.tests.length} tests
              </button>
            </section>
          )}
          {action === 'code' && !kit.code && (
            <p data-part="code">No coding challenge in this kit.</p>
          )}
          {selected.includes(5) && (
            <Flowchart
              source={kit.diagram}
              copy={() =>
                void save(() => navigator.clipboard.writeText(kit.diagram), 'Mermaid copied')
              }
            />
          )}
        </div>
      ) : null}
      <p role="status">{message}</p>
    </div>
  );
}
function Flowchart({ source, copy }: { source: string; copy: () => void }) {
  const names = new Map<string, string>();
  const edges: [string, string][] = [];
  for (const line of source.split(/[;\n]/)) {
    const chain = line
      .replace(/^\s*(?:graph|flowchart)\s+\w+/, '')
      .split(/\s*-->\s*/)
      .map((part) => {
        const m = /^\s*([\w-]+)(?:\[([^\]]+)\])?/.exec(part);
        if (m?.[2]) names.set(m[1], m[2].replace(/"/g, ''));
        return m?.[1];
      });
    for (let j = 1; j < chain.length; j++)
      if (chain[j - 1] && chain[j]) edges.push([chain[j - 1]!, chain[j]!]);
  }
  return (
    <section className="study-stack">
      <h3>Concept flow</h3>
      {edges.length ? (
        edges.map(([a, b], i) => (
          <div
            key={i}
            className="flex max-[1100px]:flex-col flex-wrap items-center justify-center gap-2 text-center"
          >
            <span className="min-w-[140px] max-w-[220px] break-words">{names.get(a) ?? a}</span>
            <span className="max-[1100px]:rotate-90">→</span>
            <span className="min-w-[140px] max-w-[220px] break-words">{names.get(b) ?? b}</span>
          </div>
        ))
      ) : (
        <p>Preview unavailable for this diagram.</p>
      )}
      <button
        type="button"
        onClick={copy}
        className="h-9 self-start rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-border)]"
      >
        Copy Mermaid
      </button>
    </section>
  );
}
