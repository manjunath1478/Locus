import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Copy,
  ExternalLink,
  Layers,
  Sparkles,
  X,
} from 'lucide-react';
import { pushSmartToast } from '@/components/ui/SmartToast';
import {
  buildSmartCurriculumAiPrompt,
  parseSmartCurriculumJson,
  type BatchModule,
  type LectureTag,
} from '@/lib/batchifyEngine';
import { cn } from '@/lib/utils';
import { useBatchStore } from '@/stores/useBatchStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { playThemeSfx } from '@/theme/sfx';
import type { Batch, BatchVideo } from '@/types/database';

export interface SmartCurriculumModalProps {
  open: boolean;
  onClose: () => void;
  batch: Batch | null;
  videos: BatchVideo[];
  onManualImport?: () => void;
}

const AI_QUICK_LINKS = [
  { id: 'chatgpt', label: 'ChatGPT', href: 'https://chatgpt.com/' },
  { id: 'claude', label: 'Claude', href: 'https://claude.ai/new' },
] as const;

async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
  return false;
}

import {CourseStudio} from './CourseStudio'
export function SmartCurriculumModal(props:SmartCurriculumModalProps){
 const [manual,setManual]=useState(false)
 if(!props.open)return null
 const onClose=()=>{setManual(false);props.onClose()}
 return manual?<ManualCurriculum {...props} onClose={onClose}/>:<CourseStudio {...props} manual={()=>{if(props.batch)setManual(true);else props.onManualImport?.()}}/>
}
function ManualCurriculum({
  open,
  onClose,
  batch,
  videos,
}: SmartCurriculumModalProps) {
  const setBatchCurriculum = useBatchStore((s) => s.setBatchCurriculum);
  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const sfxOn = useThemeStore((s) => s.sfxOn);

  const [step, setStep] = useState<1 | 2>(1);
  const [rawJson, setRawJson] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  // Editable preview draft state populated whenever valid JSON is parsed
  const [draftObjective, setDraftObjective] = useState('');
  const [draftTargetDays, setDraftTargetDays] = useState<string>('');
  const [draftModules, setDraftModules] = useState<BatchModule[]>([]);
  const [draftTagsByVideoId, setDraftTagsByVideoId] = useState<Record<string, LectureTag>>({});
  const [expandedModuleId, setExpandedModuleId] = useState<string | null>(null);

  const videoTitleById = useMemo(
    () => new Map(videos.map((v) => [v.id, v.title])),
    [videos],
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setRawJson('');
    setCopiedPrompt(false);
    setDraftObjective('');
    setDraftTargetDays('');
    setDraftModules([]);
    setDraftTagsByVideoId({});
    setExpandedModuleId(null);
  }, [open, batch?.id]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const promptText = useMemo(() => {
    if (!batch) return '';
    return buildSmartCurriculumAiPrompt({
      courseTitle: batch.title,
      channelTitle: batch.channel_title,
      lectures: videos.map((v) => ({ title: v.title })),
    });
  }, [batch, videos]);

  const parsed = useMemo(() => {
    if (!rawJson.trim()) return null;
    return parseSmartCurriculumJson(rawJson, videos);
  }, [rawJson, videos]);

  useEffect(() => {
    if (parsed && parsed.ok) {
      setDraftObjective(parsed.objective ?? batch?.objective ?? '');
      setDraftTargetDays(parsed.targetDays ? String(parsed.targetDays) : '');
      setDraftModules(parsed.modules);
      setDraftTagsByVideoId(parsed.tagsByVideoId);
      setExpandedModuleId(parsed.modules[0]?.id ?? null);
    } else {
      setDraftModules([]);
      setDraftTagsByVideoId({});
    }
  }, [parsed, batch?.objective]);

  if (!open || !batch || typeof document === 'undefined') return null;

  const handleCopyPrompt = async () => {
    const ok = await copyText(promptText);
    if (ok) {
      setCopiedPrompt(true);
      playThemeSfx(effectiveTheme, 'complete', sfxOn);
      window.setTimeout(() => setCopiedPrompt(false), 2200);
    }
  };

  const handlePasteClipboard = async () => {
    if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) return;
    try {
      const txt = await navigator.clipboard.readText();
      if (txt.trim()) setRawJson(txt);
    } catch {
      // ignore permission denial
    }
  };

  const handleApply = () => {
    if (!parsed || !parsed.ok) return;
    const modulesToApply = draftModules.length > 0 ? draftModules : parsed.modules;
    const numericDays = Number(draftTargetDays);
    const targetDateIso =
      Number.isFinite(numericDays) && numericDays > 0
        ? new Date(Date.now() + Math.min(365, Math.round(numericDays)) * 86_400_000)
            .toISOString()
            .slice(0, 10)
        : undefined;
    setBatchCurriculum(batch.id, {
      objective: draftObjective.trim() || batch.objective || undefined,
      targetDateIso,
      modules: modulesToApply,
      tagsByVideoId: draftTagsByVideoId,
    });
    playThemeSfx(effectiveTheme, 'complete', sfxOn);
    pushSmartToast(
      `Organized "${batch.title}" into ${modulesToApply.length} study modules.`,
      'success',
    );
    onClose();
  };

  const updateDraftModule = (modId: string, patch: Partial<BatchModule>) => {
    setDraftModules((prev) =>
      prev.map((m) => (m.id === modId ? { ...m, ...patch } : m)),
    );
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="smart-curriculum-title"
      data-testid="smart-curriculum-modal"
      className="fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-4"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-black/60 backdrop-blur-md"
      />

      <div className="locus-overlay-safe relative z-10 flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-locus-lg border border-[var(--border-strong)] text-[var(--text-primary)] shadow-2xl sm:max-w-2xl sm:rounded-locus-lg">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="smart-curriculum-title"
                className="font-display text-base font-semibold tracking-tight"
              >
                AI Smart Curriculum Builder
              </h2>
              <p className="truncate text-xs text-[var(--text-muted)]">
                {batch.title} · {videos.length} lectures
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close curriculum modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid shrink-0 grid-cols-2 gap-2 border-b border-[var(--border-subtle)] px-5 py-2.5">
          <button
            type="button"
            onClick={() => setStep(1)}
            className={cn(
              'flex items-center justify-center gap-2 rounded-locus-sm border px-3 py-1.5 text-xs font-semibold transition',
              step === 1
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-muted)]',
            )}
          >
            <span>1. Copy Syllabus Prompt</span>
          </button>
          <button
            type="button"
            onClick={() => setStep(2)}
            className={cn(
              'flex items-center justify-center gap-2 rounded-locus-sm border px-3 py-1.5 text-xs font-semibold transition',
              step === 2
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-muted)]',
            )}
          >
            <span>2. Paste, Edit &amp; Apply</span>
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {step === 1 ? (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Copy this prompt into ChatGPT or Claude to group your {videos.length} lectures into structured modules with learning objectives, prerequisites, 30-second recall questions, and exam-yield tags.
              </p>

              <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3.5 font-mono text-[11px] leading-relaxed text-[var(--text-secondary)]">
                {promptText}
              </pre>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="curriculum-copy-prompt-btn"
                  onClick={() => void handleCopyPrompt()}
                  className={cn(
                    'inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-locus-sm px-4 text-xs font-semibold transition',
                    copiedPrompt
                      ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-300'
                      : 'locus-accent-btn',
                  )}
                >
                  {copiedPrompt ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copied Prompt</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy Prompt</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  data-testid="curriculum-next-step-btn"
                  onClick={() => setStep(2)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-locus-sm border border-[var(--border-strong)] bg-[var(--bg-pill-track)] px-4 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-border)]"
                >
                  <span>Next: Paste JSON</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3.5 py-2">
                <span className="text-[11px] text-[var(--text-muted)]">
                  Copy &amp; open free assistant:
                </span>
                <div className="flex items-center gap-1.5">
                  {AI_QUICK_LINKS.map((ai) => (
                    <a
                      key={ai.id}
                      href={ai.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => void handleCopyPrompt()}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-border)]"
                    >
                      <span>{ai.label}</span>
                      <ExternalLink className="h-3 w-3 opacity-70" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="curriculum-json-paste"
                  className="text-xs font-medium text-[var(--text-secondary)]"
                >
                  Paste JSON curriculum response
                </label>
                <button
                  type="button"
                  onClick={() => void handlePasteClipboard()}
                  className="inline-flex items-center gap-1 rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-primary)]"
                >
                  <ClipboardPaste className="h-3 w-3" aria-hidden="true" />
                  <span>Paste Clipboard</span>
                </button>
              </div>

              <textarea
                id="curriculum-json-paste"
                data-testid="curriculum-json-input"
                rows={5}
                value={rawJson}
                onChange={(e) => setRawJson(e.target.value)}
                placeholder='{"objective":"...","targetDays":14,"modules":[...]}'
                className="w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />

              {parsed ? (
                parsed.ok ? (
                  <div
                    data-testid="curriculum-preview-card"
                    className="space-y-3 rounded-locus-md border border-emerald-500/35 bg-emerald-500/8 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-300">
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>{draftModules.length} Modules Ready (Editable Preview)</span>
                      </span>
                      <span className="font-mono text-[11px] tabular-nums">
                        {parsed.validation.assignedByJsonCount}/{parsed.validation.totalCourseLectures} mapped
                        {Object.keys(draftTagsByVideoId).length > 0
                          ? ` · ${Object.keys(draftTagsByVideoId).length} tagged`
                          : ''}
                        {draftTargetDays ? ` · ${draftTargetDays}d pace` : ''}
                      </span>
                    </div>

                    {/* Editable Course Objective + Target Days */}
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                      <div className="sm:col-span-3">
                        <label
                          htmlFor="curriculum-draft-objective"
                          className="mb-1 block font-mono text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase"
                        >
                          Course Objective
                        </label>
                        <input
                          id="curriculum-draft-objective"
                          type="text"
                          value={draftObjective}
                          onChange={(e) => setDraftObjective(e.target.value)}
                          placeholder="Editable course learning objective..."
                          className="h-8 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="curriculum-draft-days"
                          className="mb-1 block font-mono text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase"
                        >
                          Target Days
                        </label>
                        <input
                          id="curriculum-draft-days"
                          type="number"
                          min={1}
                          max={365}
                          value={draftTargetDays}
                          onChange={(e) => setDraftTargetDays(e.target.value)}
                          placeholder="e.g. 14"
                          className="h-8 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 font-mono text-xs tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Validation & Diff Warnings (Duplicate / Unknown / Omitted / Ignored Tags) */}
                    {parsed.validation.duplicateReferences.length > 0 ||
                    parsed.validation.unknownReferences.length > 0 ||
                    parsed.validation.omittedVideoIds.length > 0 ||
                    parsed.validation.ignoredTags.length > 0 ? (
                      <div
                        data-testid="curriculum-validation-warnings"
                        className="space-y-1.5 rounded-locus-sm border border-amber-500/35 bg-amber-500/10 p-2.5 text-[11px] text-amber-800 [[data-mode=extra-dark]_&]:text-amber-200"
                      >
                        <div className="flex items-center gap-1.5 font-semibold">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>Validation Review (Zero Lectures Will Be Dropped)</span>
                        </div>
                        {parsed.validation.omittedVideoIds.length > 0 ? (
                          <p>
                            <strong>{parsed.validation.omittedVideoIds.length} omitted</strong> from JSON — safely appended to the final module:{' '}
                            {parsed.validation.omittedTitles.slice(0, 3).join(', ')}
                            {parsed.validation.omittedTitles.length > 3
                              ? ` (+${parsed.validation.omittedTitles.length - 3} more)`
                              : ''}
                          </p>
                        ) : null}
                        {parsed.validation.duplicateReferences.length > 0 ? (
                          <p>
                            <strong>{parsed.validation.duplicateReferences.length} duplicate</strong> reference(s) deduplicated:{' '}
                            {parsed.validation.duplicateReferences.slice(0, 3).join(', ')}
                          </p>
                        ) : null}
                        {parsed.validation.unknownReferences.length > 0 ? (
                          <p>
                            <strong>{parsed.validation.unknownReferences.length} unknown</strong> index/ID(s) ignored:{' '}
                            {parsed.validation.unknownReferences.slice(0, 4).join(', ')}
                          </p>
                        ) : null}
                        {parsed.validation.ignoredTags.length > 0 ? (
                          <p>
                            <strong>{parsed.validation.ignoredTags.length} invalid tag(s)</strong> skipped:{' '}
                            {parsed.validation.ignoredTags.slice(0, 3).join(', ')}
                          </p>
                        ) : null}
                      </div>
                    ) : null}

                    {/* Editable Proposed Modules List */}
                    <ul className="space-y-2">
                      {draftModules.map((mod) => {
                        const isExpanded = expandedModuleId === mod.id;
                        return (
                          <li
                            key={mod.id}
                            className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-xs"
                          >
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedModuleId(isExpanded ? null : mod.id)
                                }
                                aria-label={`Toggle details for ${mod.title}`}
                                className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                              </button>
                              <Layers className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
                              <input
                                type="text"
                                aria-label={`Title for module ${mod.title}`}
                                value={mod.title}
                                onChange={(e) =>
                                  updateDraftModule(mod.id, { title: e.target.value })
                                }
                                className="h-7 min-w-0 flex-1 rounded-locus-xs border border-transparent bg-transparent px-1.5 font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:bg-[var(--bg-input)] focus:outline-none"
                              />
                              <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                                {mod.videoIds.length} lec · {mod.recallPrompts.length} recall
                              </span>
                            </div>

                            {isExpanded ? (
                              <div className="mt-2 space-y-2 border-t border-[var(--border-subtle)] pt-2 pl-8">
                                <input
                                  type="text"
                                  value={mod.objective ?? ''}
                                  onChange={(e) =>
                                    updateDraftModule(mod.id, {
                                      objective: e.target.value,
                                    })
                                  }
                                  placeholder="Module objective..."
                                  className="h-7 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                                />
                                <input
                                  type="text"
                                  value={(mod.prerequisites ?? []).join(', ')}
                                  onChange={(e) =>
                                    updateDraftModule(mod.id, {
                                      prerequisites: e.target.value
                                        .split(',')
                                        .map((s) => s.trim())
                                        .filter(Boolean),
                                    })
                                  }
                                  placeholder="Prerequisites (comma-separated)..."
                                  className="h-7 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                                />
                                <div className="space-y-1">
                                  {mod.videoIds.map((vid) => (
                                    <div
                                      key={vid}
                                      className="flex items-center justify-between gap-2 text-[11px]"
                                    >
                                      <span className="min-w-0 flex-1 truncate text-[var(--text-secondary)]">
                                        {videoTitleById.get(vid) ?? vid}
                                      </span>
                                      <select
                                        aria-label={`Preview tag for ${videoTitleById.get(vid) ?? vid}`}
                                        value={draftTagsByVideoId[vid] ?? ''}
                                        onChange={(e) => {
                                          const val = e.target.value as LectureTag | '';
                                          setDraftTagsByVideoId((prev) => {
                                            const next = { ...prev };
                                            if (!val) {
                                              delete next[vid];
                                            } else {
                                              next[vid] = val;
                                            }
                                            return next;
                                          });
                                        }}
                                        className="h-6 rounded border border-[var(--border-subtle)] bg-[var(--bg-input)] px-1.5 text-[10px] text-[var(--text-secondary)] focus:outline-none"
                                      >
                                        <option value="">No Tag</option>
                                        <option value="core">Core</option>
                                        <option value="code-lab">Code Lab</option>
                                        <option value="exam-high-yield">Exam Yield</option>
                                        <option value="optional">Optional</option>
                                      </select>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>

                    <p className="text-[10px] text-[var(--text-muted)]">
                      Original playlist order is preserved — you can restore it anytime from Roadmap or BatchPlayer.
                    </p>
                  </div>
                ) : (
                  <div className="flex items-start gap-2 rounded-locus-sm border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-700 [[data-mode=extra-dark]_&]:text-amber-300">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{parsed.error}</span>
                  </div>
                )
              ) : null}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-5 py-3">
          {step === 2 ? (
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1.5 rounded-locus-sm px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back</span>
            </button>
          ) : (
            <span className="text-[11px] text-[var(--text-muted)]">
              0-cost local JSON parser
            </span>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-locus-sm px-3 py-2 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Cancel
            </button>
            {step === 2 ? (
              <button
                type="button"
                data-testid="curriculum-apply-btn"
                disabled={!parsed || !parsed.ok}
                onClick={handleApply}
                className="locus-accent-btn inline-flex min-h-[38px] items-center gap-1.5 rounded-locus-sm px-4 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Apply Curriculum</span>
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
