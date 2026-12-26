import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardPaste,
  Copy,
  ExternalLink,
  FileUp,
  Layers,
  Sparkles,
  Timer,
  UploadCloud,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { pushSmartToast } from '@/components/ui/SmartToast';
import { cn } from '@/lib/utils';
import { useThemeStore } from '@/stores/useThemeStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { EASE_SCREENPLAY } from '@/theme/motion';
import { playThemeSfx } from '@/theme/sfx';
import {
  buildAutoFixPrompt,
  buildSmartImportPrompt,
  parseSmartImportInput,
  SMART_MODULE_META,
  VALID_DAYS,
  type ParsedModuleData,
  type SmartImportModuleId,
} from '@/utils/smartImportParser';

export type ImportMergeMode = 'merge' | 'replace';

export type ImportCollectionTarget = 'current' | 'new';

export interface SmartImportCommitPayload {
  data: ParsedModuleData;
  selectedIndices: number[];
  targetWorkspaceId: string;
  targetWorkspaceName: string;
  mode: ImportMergeMode;
  importedCount: number;
  collectionTarget?: ImportCollectionTarget;
  newCollectionName?: string;
}

export interface SmartAiImportModalProps {
  open: boolean;
  onClose: () => void;
  moduleId: SmartImportModuleId;
  onCommitImport: (payload: SmartImportCommitPayload) => void | Promise<void>;
  activeCollectionName?: string;
  collectionUnitLabel?: string;
}

const AI_QUICK_LINKS = [
  { id: 'chatgpt', label: 'ChatGPT', href: 'https://chatgpt.com/' },
  { id: 'claude', label: 'Claude', href: 'https://claude.ai/new' },
] as const;

const STEP_LABELS = [
  { num: 1 as const, label: 'Copy Prompt', shortLabel: 'Prompt' },
  { num: 2 as const, label: 'Upload / Paste', shortLabel: 'Paste' },
  { num: 3 as const, label: 'Preview & Save', shortLabel: 'Preview' },
];

const PRIORITY_DOT: Record<string, string> = {
  critical: '#F43F5E',
  high: '#F59E0B',
  medium: '#06B6D4',
  low: '#94A3B8',
};

async function copyTextSafe(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall back to execCommand below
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

export function SmartAiImportModal({
  open,
  onClose,
  moduleId,
  onCommitImport,
  activeCollectionName,
  collectionUnitLabel = 'File',
}: SmartAiImportModalProps) {
  const meta = SMART_MODULE_META[moduleId];

  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const workspaceOrder = useWorkspaceStore((s) => s.workspaceOrder);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);

  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const sfxOn = useThemeStore((s) => s.sfxOn);
  const motionMode = useThemeStore((s) => s.motionMode);

  const defaultTargetWsId = useMemo(() => {
    if (activeWorkspaceId !== 'all' && workspaces[activeWorkspaceId]) {
      return activeWorkspaceId;
    }
    return workspaceOrder[0] ?? 'ws-exam';
  }, [activeWorkspaceId, workspaces, workspaceOrder]);

  // Wizard state
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [direction, setDirection] = useState<1 | -1>(1);

  // Step 1: Friendly Prompt Builder
  const [topic, setTopic] = useState('');
  const [count, setCount] = useState<number>(meta.defaultCount);
  const [excerpt, setExcerpt] = useState('');
  const [showPromptAccordion, setShowPromptAccordion] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [launchedProvider, setLaunchedProvider] = useState<string | null>(null);

  // Step 2: Paste-first Tabs (Paste AI Reply default | Upload File)
  const [step2Tab, setStep2Tab] = useState<'paste' | 'upload'>('paste');
  const [rawInput, setRawInput] = useState('');
  const [droppedFileName, setDroppedFileName] = useState<string | null>(null);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [copiedAutoFix, setCopiedAutoFix] = useState(false);
  const [clipboardError, setClipboardError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Step 3: Selective Preview & Save
  const [selectedSet, setSelectedSet] = useState<Set<number>>(new Set());
  const [targetWorkspaceId, setTargetWorkspaceId] = useState<string>(defaultTargetWsId);
  const [mergeMode, setMergeMode] = useState<ImportMergeMode>('merge');
  const [collectionTarget, setCollectionTarget] = useState<ImportCollectionTarget>('current');
  const [newCollectionName, setNewCollectionName] = useState('');
  const [isCommitting, setIsCommitting] = useState(false);

  // Reset modal cleanly on open
  useEffect(() => {
    if (!open) return;
    setStep(1);
    setDirection(1);
    setCount(meta.defaultCount);
    setShowPromptAccordion(false);
    setCopiedPrompt(false);
    setLaunchedProvider(null);
    setStep2Tab('paste');
    setRawInput('');
    setDroppedFileName(null);
    setImageDataUrl(null);
    setCopiedAutoFix(false);
    setClipboardError(null);
    setTargetWorkspaceId(defaultTargetWsId);
    setMergeMode('merge');
    setCollectionTarget('current');
    setNewCollectionName('');
    setIsCommitting(false);
  }, [open, meta.defaultCount, defaultTargetWsId]);

  // Escape key & body scroll lock
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  const targetWorkspaceName =
    workspaces[targetWorkspaceId]?.name ?? 'Active Workspace';

  const generatedPrompt = useMemo(
    () =>
      buildSmartImportPrompt({
        moduleId,
        topic,
        count,
        excerpt,
        workspaceName: targetWorkspaceName,
      }),
    [moduleId, topic, count, excerpt, targetWorkspaceName],
  );

  // Live auto-repair + validation for Step 2
  const parseResult = useMemo(() => {
    if (!rawInput.trim() && !imageDataUrl) return null;
    return parseSmartImportInput(moduleId, rawInput, {
      fileName: droppedFileName ?? undefined,
      imageDataUrl,
    });
  }, [moduleId, rawInput, droppedFileName, imageDataUrl]);

  // Keep selective checklist initialized and suggest a collection name when parsed data changes
  useEffect(() => {
    if (!parseResult || !parseResult.ok) {
      setSelectedSet(new Set());
      return;
    }
    const d = parseResult.data;
    const total = d.moduleId === 'whiteboard' ? d.itemCount : d.items.length;
    setSelectedSet(new Set(Array.from({ length: total }, (_, idx) => idx)));

    let suggested = topic.trim();
    if (!suggested) {
      if (d.moduleId === 'quizzes') suggested = d.quiz.title;
      else if (d.moduleId === 'flashcards') suggested = d.items[0]?.deck ?? '';
      else if (d.moduleId === 'formulas') suggested = d.items[0]?.subject ?? '';
      else if (d.moduleId === 'mindmaps') {
        suggested = (d.items.find((n) => n.parentId === null) ?? d.items[0])?.label ?? '';
      } else if (d.moduleId === 'whiteboard') suggested = d.diagram.title;
      else if (d.moduleId === 'planner') suggested = d.items[0]?.subject ? `${d.items[0].subject} Plan` : '';
    }
    setNewCollectionName(
      suggested || `AI ${collectionUnitLabel}`,
    );
  }, [parseResult, topic, collectionUnitLabel]);

  const goToStep = (next: 1 | 2 | 3) => {
    setDirection(next > step ? 1 : -1);
    setStep(next);
  };

  const handleCopyPrompt = async (providerLabel?: string) => {
    await copyTextSafe(generatedPrompt);
    playThemeSfx(effectiveTheme, 'complete', sfxOn);
    setCopiedPrompt(true);
    if (providerLabel) {
      setLaunchedProvider(providerLabel);
      window.setTimeout(() => setLaunchedProvider(null), 2600);
    }
    window.setTimeout(() => setCopiedPrompt(false), 2600);
  };

  const handlePasteClipboard = async () => {
    setClipboardError(null);
    if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) {
      setClipboardError('Clipboard paste is restricted here — press Ctrl/Cmd+V in the box below.');
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setClipboardError('Your clipboard is empty. Copy the AI reply first.');
        return;
      }
      setImageDataUrl(null);
      setDroppedFileName(null);
      setRawInput(text);
      playThemeSfx(effectiveTheme, 'tap', sfxOn);
    } catch {
      setClipboardError('Browser blocked 1-tap clipboard read — press Ctrl/Cmd+V inside the box below.');
    }
  };

  const handleReadFile = (file: File | undefined) => {
    if (!file) return;
    setClipboardError(null);
    setDroppedFileName(file.name);

    if (file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(file.name)) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setImageDataUrl(reader.result);
          setRawInput('');
          playThemeSfx(effectiveTheme, 'tap', sfxOn);
        }
      };
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageDataUrl(null);
        setRawInput(reader.result);
        playThemeSfx(effectiveTheme, 'tap', sfxOn);
      }
    };
    reader.readAsText(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    handleReadFile(file);
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    handleReadFile(e.target.files?.[0]);
    e.target.value = '';
  };

  const handleCopyAutoFix = async () => {
    if (!parseResult || parseResult.ok) return;
    const repair = buildAutoFixPrompt(moduleId, parseResult.error, rawInput);
    await copyTextSafe(repair);
    playThemeSfx(effectiveTheme, 'complete', sfxOn);
    setCopiedAutoFix(true);
    window.setTimeout(() => setCopiedAutoFix(false), 2600);
  };

  const toggleIndex = (idx: number) => {
    setSelectedSet((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const selectableCount =
    parseResult && parseResult.ok
      ? parseResult.data.moduleId === 'whiteboard' || parseResult.data.moduleId === 'mindmaps'
        ? parseResult.count
        : selectedSet.size
      : 0;

  const handleCommit = async () => {
    if (!parseResult || !parseResult.ok || selectableCount === 0 || isCommitting) return;
    setIsCommitting(true);
    try {
      const selectedIndices = Array.from(selectedSet).sort((a, b) => a - b);
      const effectiveCollectionTarget = activeCollectionName ? collectionTarget : undefined;
      const trimmedNewName = newCollectionName.trim() || `AI ${collectionUnitLabel}`;
      await onCommitImport({
        data: parseResult.data,
        selectedIndices,
        targetWorkspaceId,
        targetWorkspaceName,
        mode: effectiveCollectionTarget === 'new' ? 'replace' : mergeMode,
        importedCount: selectableCount,
        collectionTarget: effectiveCollectionTarget,
        newCollectionName: effectiveCollectionTarget === 'new' ? trimmedNewName : undefined,
      });
      playThemeSfx(effectiveTheme, 'complete', sfxOn);
      const label =
        selectableCount === 1 ? meta.singular : meta.plural;
      const destNote =
        effectiveCollectionTarget === 'new'
          ? ` as "${trimmedNewName}"`
          : ` to ${targetWorkspaceName}`;
      pushSmartToast(`Imported ${selectableCount} ${label}${destNote}`, 'success');
      onClose();
    } finally {
      setIsCommitting(false);
    }
  };

  if (!open || typeof document === 'undefined') return null;

  const slideOffset = motionMode === 'minimal' ? 0 : direction * 26;
  const slideDuration = motionMode === 'minimal' ? 0.08 : 0.22;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="smart-ai-import-title"
      data-testid="smart-ai-import-modal"
      className="fixed inset-0 z-[80] flex items-end justify-center md:items-center md:p-4"
    >
      {/* Optical Backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-black/55 transition-opacity"
      />

      {/* Responsive Container: Mobile Bottom Sheet (< 768px) / Desktop Centered Glass Modal (>= 768px) */}
      <motion.div
        initial={motionMode === 'minimal' ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={motionMode === 'minimal' ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.98 }}
        transition={{ duration: motionMode === 'minimal' ? 0.08 : 0.24, ease: EASE_SCREENPLAY }}
        className="liquid-glass relative z-10 flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-locus-lg pb-[env(safe-area-inset-bottom)] text-[var(--text-primary)] md:max-h-[86dvh] md:max-w-2xl md:rounded-locus-lg md:pb-0"
      >
        {/* Mobile Grab Handle */}
        <div className="flex justify-center pt-2.5 pb-1 md:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-[var(--border-strong)]" />
        </div>

        {/* Modal Header + Visual 3-Step Horizontal Stepper */}
        <div className="shrink-0 border-b border-[var(--border-subtle)] px-5 pt-3 pb-4 sm:px-6 md:pt-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2
                  id="smart-ai-import-title"
                  className="font-display text-base font-semibold tracking-tight text-[var(--text-primary)] sm:text-lg"
                >
                  Generate {meta.name} with Any AI
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  100% free &amp; private · Works with ChatGPT, Claude, or local backups
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI Import modal"
              data-testid="smart-ai-import-close"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* 3-Step Horizontal Stepper */}
          <nav
            aria-label="Import steps"
            className="mt-4 grid grid-cols-3 gap-2"
          >
            {STEP_LABELS.map((s) => {
              const isCurrent = step === s.num;
              const isDone = step > s.num;
              const canJump =
                s.num === 1 ||
                s.num === 2 ||
                (s.num === 3 && Boolean(parseResult?.ok));

              return (
                <button
                  key={s.num}
                  type="button"
                  disabled={!canJump}
                  onClick={() => canJump && goToStep(s.num)}
                  data-testid={`smart-import-step-${s.num}`}
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded-locus-sm border px-2 py-2 text-left text-[11px] font-medium transition sm:justify-start sm:gap-2 sm:px-2.5 sm:text-xs',
                    isCurrent
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : isDone
                        ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-400'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-muted)]',
                    !canJump && 'cursor-not-allowed opacity-55',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold',
                      isCurrent
                        ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                        : isDone
                          ? 'bg-emerald-500 text-white'
                          : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]',
                    )}
                  >
                    {isDone ? <Check className="h-3 w-3" aria-hidden="true" /> : s.num}
                  </span>
                  <span className="sm:hidden">{s.shortLabel}</span>
                  <span className="hidden truncate sm:inline">{s.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Scrollable Step Content */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">
          {step === 1 ? (
            <motion.div
              key="step-1"
              initial={{ opacity: 0, x: slideOffset }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: slideDuration, ease: EASE_SCREENPLAY }}
              className="space-y-4"
            >
                {/* Friendly Module-Specific Inputs */}
                <div className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="smart-import-topic"
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      {meta.topicLabel}
                    </label>
                    <input
                      id="smart-import-topic"
                      data-testid="smart-import-topic-input"
                      type="text"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      placeholder={meta.topicPlaceholder}
                      className="mt-1.5 min-h-[42px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>

                  {meta.countOptions ? (
                    <div>
                      <span className="block text-xs font-medium text-[var(--text-secondary)]">
                        {meta.countLabel}
                      </span>
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        {meta.countOptions.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setCount(opt)}
                            className={cn(
                              'min-h-[36px] min-w-[54px] shrink-0 rounded-locus-sm border px-3.5 font-mono text-xs font-semibold tabular-nums whitespace-nowrap transition',
                              count === opt
                                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                            )}
                          >
                            {moduleId === 'batches' && opt === 0
                              ? 'All Videos (Full Playlist)'
                              : opt}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <div>
                    <label
                      htmlFor="smart-import-excerpt"
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Syllabus / Notes Excerpt{' '}
                      <span className="font-normal text-[var(--text-muted)]">(optional)</span>
                    </label>
                    <textarea
                      id="smart-import-excerpt"
                      rows={2}
                      value={excerpt}
                      onChange={(e) => setExcerpt(e.target.value)}
                      placeholder={meta.excerptPlaceholder}
                      className="mt-1.5 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Collapsible "View Generated Prompt" Accordion */}
                <div className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]">
                  <button
                    type="button"
                    aria-expanded={showPromptAccordion}
                    onClick={() => setShowPromptAccordion((v) => !v)}
                    className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                  >
                    <span>View Generated Prompt</span>
                    <ChevronDown
                      className={cn(
                        'h-4 w-4 transition-transform duration-200',
                        showPromptAccordion && 'rotate-180',
                      )}
                      aria-hidden="true"
                    />
                  </button>
                  {showPromptAccordion ? (
                    <div className="border-t border-[var(--border-subtle)] p-3.5">
                      <pre className="max-h-44 overflow-auto whitespace-pre-wrap rounded-locus-sm bg-[var(--bg-input)] p-3 font-mono text-[11px] leading-relaxed text-[var(--text-secondary)]">
                        {generatedPrompt}
                      </pre>
                    </div>
                  ) : null}
                </div>

                {/* Primary Action Row */}
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    data-testid="smart-import-copy-prompt-btn"
                    onClick={() => void handleCopyPrompt()}
                    className={cn(
                      'inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-locus-sm px-4 text-sm font-semibold transition active:scale-[0.98]',
                      copiedPrompt
                        ? 'border border-emerald-500/45 bg-emerald-500/15 text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-300'
                        : 'locus-accent-btn',
                    )}
                  >
                    {copiedPrompt ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>✓ Copied to Clipboard</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" aria-hidden="true" />
                        <span>Copy Prompt</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    data-testid="smart-import-next-step2-btn"
                    onClick={() => goToStep(2)}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-locus-sm border border-[var(--border-strong)] bg-[var(--bg-pill-track)] px-4 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)]"
                  >
                    <span>Next: Paste Result</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                {/* Subtle Quick-Launch AI Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/70 px-3.5 py-2.5">
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">
                    {launchedProvider
                      ? `Prompt copied — paste directly in ${launchedProvider}`
                      : 'Quick-launch & auto-copy prompt:'}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {AI_QUICK_LINKS.map((ai) => (
                      <a
                        key={ai.id}
                        href={ai.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => void handleCopyPrompt(ai.label)}
                        className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)]"
                      >
                        <span>{ai.label}</span>
                        <ExternalLink className="h-3 w-3 opacity-75" aria-hidden="true" />
                      </a>
                    ))}
                  </div>
                </div>
              </motion.div>
            ) : step === 2 ? (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, x: slideOffset }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: slideDuration, ease: EASE_SCREENPLAY }}
                className="space-y-4"
              >
                {/* Primary 2-Tab Switcher: Paste AI Reply (Default Active) | Upload File */}
                <div
                  role="tablist"
                  aria-label="Import input method"
                  className="grid grid-cols-2 gap-1.5 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    id="smart-import-tab-paste"
                    data-testid="smart-import-tab-paste"
                    aria-selected={step2Tab === 'paste'}
                    onClick={() => setStep2Tab('paste')}
                    className={cn(
                      'inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-locus-sm px-3 text-xs font-semibold whitespace-nowrap transition',
                      step2Tab === 'paste'
                        ? 'border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <ClipboardPaste className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Paste AI Reply</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    id="smart-import-tab-upload"
                    data-testid="smart-import-tab-upload"
                    aria-selected={step2Tab === 'upload'}
                    onClick={() => setStep2Tab('upload')}
                    className={cn(
                      'inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-locus-sm px-3 text-xs font-semibold whitespace-nowrap transition',
                      step2Tab === 'upload'
                        ? 'border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <UploadCloud className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">Upload File ({meta.acceptedLabel})</span>
                  </button>
                </div>

                {step2Tab === 'paste' ? (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="smart-import-paste-area"
                        className="text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Paste a full reply from ChatGPT or Claude
                      </label>
                      <button
                        type="button"
                        data-testid="smart-import-paste-clipboard-btn"
                        onClick={() => void handlePasteClipboard()}
                        className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 text-xs font-semibold whitespace-nowrap text-[var(--accent-primary)] transition hover:brightness-110"
                      >
                        <ClipboardPaste className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Paste from Clipboard</span>
                      </button>
                    </div>

                    <textarea
                      id="smart-import-paste-area"
                      data-testid="smart-import-textarea"
                      rows={8}
                      value={rawInput}
                      onChange={(e) => {
                        setImageDataUrl(null);
                        setDroppedFileName(null);
                        setClipboardError(null);
                        setRawInput(e.target.value);
                      }}
                      placeholder="Paste JSON, Markdown, numbered lists, Q:/A: cards, or YouTube playlist items here — intro text and code fences are cleaned automatically..."
                      className="w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3 font-mono text-xs text-[var(--text-primary)] placeholder:font-sans placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />

                    {clipboardError ? (
                      <p className="text-[11px] font-medium text-amber-700 [[data-mode=extra-dark]_&]:text-amber-300">{clipboardError}</p>
                    ) : null}
                  </div>
                ) : (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    className={cn(
                      'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-locus-md border-2 border-dashed px-4 py-8 text-center transition',
                      isDragging
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-strong)] bg-[var(--bg-pill-track)]/75 hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)]/50',
                    )}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={meta.acceptedExtensions}
                      onChange={handleFileInput}
                      className="hidden"
                    />
                    <span className="flex h-10 w-10 items-center justify-center rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                      {droppedFileName ? (
                        <FileUp className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <UploadCloud className="h-5 w-5" aria-hidden="true" />
                      )}
                    </span>
                    {droppedFileName ? (
                      <div>
                        <p className="text-xs font-semibold text-[var(--text-primary)]">
                          Loaded: {droppedFileName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          Click or drop another file to replace
                        </p>
                      </div>
                    ) : (
                      <div>
                        <p className="text-xs font-semibold text-[var(--text-primary)]">
                          Drag &amp; drop {meta.acceptedLabel} here, or click to browse
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          Supports LOCUS backups, AI JSON exports, Markdown, and text files
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Live Validation Status Pill */}
                {parseResult ? (
                  parseResult.ok ? (
                    <div
                      role="status"
                      data-testid="smart-import-valid-pill"
                      className="flex flex-wrap items-center justify-between gap-2 rounded-locus-sm border border-emerald-500/35 bg-emerald-500/12 px-3.5 py-2.5 text-xs text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-300"
                    >
                      <span className="inline-flex items-center gap-2 font-semibold">
                        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>
                          ✓ Ready! {parseResult.data.summaryLabel} extracted
                        </span>
                      </span>
                      {parseResult.repaired ? (
                        <span className="rounded-locus-xs bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium">
                          Auto-cleaned
                        </span>
                      ) : null}
                    </div>
                  ) : (
                    <div
                      role="alert"
                      data-testid="smart-import-error-alert"
                      className="space-y-2.5 rounded-locus-sm border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs"
                    >
                      <div className="flex items-start gap-2.5 text-amber-700 [[data-mode=extra-dark]_&]:text-amber-300">
                        <AlertTriangle
                          className="mt-0.5 h-4 w-4 shrink-0"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold">{parseResult.error}</p>
                          <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                            {parseResult.missingHint}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid="smart-import-autofix-btn"
                        onClick={() => void handleCopyAutoFix()}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-locus-sm border border-amber-500/40 bg-amber-500/15 px-3 text-xs font-semibold text-amber-800 [[data-mode=extra-dark]_&]:text-amber-200 transition hover:bg-amber-500/25"
                      >
                        {copiedAutoFix ? (
                          <>
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Auto-Fix Prompt Copied — Paste into AI</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copy Auto-Fix Prompt</span>
                          </>
                        )}
                      </button>
                    </div>
                  )
                ) : null}
              </motion.div>
            ) : (
              <motion.div
                key="step-3"
                initial={{ opacity: 0, x: slideOffset }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: slideDuration, ease: EASE_SCREENPLAY }}
                className="space-y-4"
              >
                {parseResult && parseResult.ok ? (
                  <VisualModulePreview
                    data={parseResult.data}
                    selectedSet={selectedSet}
                    onToggleIndex={toggleIndex}
                    onSelectAll={() => {
                      const total =
                        parseResult.data.moduleId === 'whiteboard'
                          ? parseResult.data.itemCount
                          : parseResult.data.items.length;
                      setSelectedSet(new Set(Array.from({ length: total }, (_, i) => i)));
                    }}
                    onClearAll={() => setSelectedSet(new Set())}
                  />
                ) : null}

                {/* Target Collection Destination (for multi-file Tools) */}
                {activeCollectionName ? (
                  <div className="space-y-2.5 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/75 p-3.5">
                    <span className="block text-[11px] font-medium text-[var(--text-muted)]">
                      Save Destination
                    </span>
                    <div
                      role="radiogroup"
                      aria-label="Destination file"
                      className="grid grid-cols-1 gap-2 sm:grid-cols-2"
                    >
                      <button
                        type="button"
                        role="radio"
                        data-testid="smart-import-dest-current"
                        aria-checked={collectionTarget === 'current'}
                        onClick={() => setCollectionTarget('current')}
                        className={cn(
                          'flex min-h-[38px] items-center justify-center rounded-locus-sm border px-3 text-xs font-medium transition',
                          collectionTarget === 'current'
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                        )}
                      >
                        <span className="truncate">Add to current file ({activeCollectionName})</span>
                      </button>
                      <button
                        type="button"
                        role="radio"
                        data-testid="smart-import-dest-new"
                        aria-checked={collectionTarget === 'new'}
                        onClick={() => setCollectionTarget('new')}
                        className={cn(
                          'flex min-h-[38px] items-center justify-center rounded-locus-sm border px-3 text-xs font-medium transition',
                          collectionTarget === 'new'
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                        )}
                      >
                        Create as new file
                      </button>
                    </div>

                    {collectionTarget === 'new' ? (
                      <div>
                        <label
                          htmlFor="smart-import-new-collection-name"
                          className="block text-[11px] font-medium text-[var(--text-muted)]"
                        >
                          New {collectionUnitLabel} Name
                        </label>
                        <input
                          id="smart-import-new-collection-name"
                          data-testid="smart-import-new-collection-input"
                          type="text"
                          value={newCollectionName}
                          onChange={(e) => setNewCollectionName(e.target.value)}
                          placeholder={`e.g., Imported ${collectionUnitLabel}`}
                          className="mt-1 min-h-[38px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                        />
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {/* Target Workspace & Merge/Replace Controls */}
                <div
                  className={cn(
                    'grid grid-cols-1 gap-3 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/75 p-3.5',
                    (!activeCollectionName || collectionTarget === 'current') && 'sm:grid-cols-2',
                  )}
                >
                  <div>
                    <label
                      htmlFor="smart-import-workspace"
                      className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]"
                    >
                      <Layers className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                      <span>Target Workspace</span>
                    </label>
                    <select
                      id="smart-import-workspace"
                      data-testid="smart-import-workspace-select"
                      value={targetWorkspaceId}
                      onChange={(e) => setTargetWorkspaceId(e.target.value)}
                      className="mt-1.5 min-h-[38px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    >
                      {workspaceOrder.map((wsId) => {
                        const ws = workspaces[wsId];
                        if (!ws) return null;
                        return (
                          <option key={wsId} value={wsId}>
                            {ws.name}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {!activeCollectionName || collectionTarget === 'current' ? (
                    <div>
                      <span className="block text-[11px] font-medium text-[var(--text-muted)]">
                        Import Strategy
                      </span>
                      <div
                        role="radiogroup"
                        aria-label="Import merge or replace"
                        className="mt-1.5 grid grid-cols-2 gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] p-1"
                      >
                        <button
                          type="button"
                          role="radio"
                          aria-checked={mergeMode === 'merge'}
                          onClick={() => setMergeMode('merge')}
                          className={cn(
                            'min-h-[30px] rounded-locus-sm px-2 text-xs font-medium transition',
                            mergeMode === 'merge'
                              ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                          )}
                        >
                          Merge
                        </button>
                        <button
                          type="button"
                          role="radio"
                          data-testid="smart-import-mode-replace"
                          aria-checked={mergeMode === 'replace'}
                          onClick={() => setMergeMode('replace')}
                          className={cn(
                            'min-h-[30px] rounded-locus-sm px-2 text-xs font-medium transition',
                            mergeMode === 'replace'
                              ? 'bg-rose-500/15 text-rose-600 [[data-mode=extra-dark]_&]:text-rose-400'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                          )}
                        >
                          Replace
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </motion.div>
            )}
        </div>

        {/* Sticky Bottom CTA Bar (respects safe-area-inset-bottom on mobile) */}
        <div className="shrink-0 border-t border-[var(--border-subtle)] bg-[color-mix(in_srgb,var(--bg-canvas)_95%,transparent)] px-5 pt-3 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:px-6 md:pb-4">
          {step === 1 ? (
            <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <span>Step 1 of 3 · Zero API keys required</span>
              <button
                type="button"
                onClick={() => goToStep(2)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-locus-sm px-3 font-semibold text-[var(--accent-primary)] transition hover:bg-[var(--accent-soft)]"
              >
                <span>Already have a file or reply?</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : step === 2 ? (
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => goToStep(1)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3.5 text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back</span>
              </button>

              <button
                type="button"
                data-testid="smart-import-preview-btn"
                disabled={!parseResult?.ok}
                onClick={() => goToStep(3)}
                className="locus-accent-btn inline-flex min-h-[42px] items-center gap-1.5 rounded-locus-sm px-5 text-xs font-semibold whitespace-nowrap transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <span>Preview &amp; Import</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => goToStep(2)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3.5 text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back</span>
              </button>

              <button
                type="button"
                data-testid="smart-import-commit-btn"
                disabled={selectableCount === 0 || isCommitting}
                onClick={() => void handleCommit()}
                className="locus-accent-btn inline-flex min-h-[44px] items-center gap-2 rounded-locus-sm px-5 text-sm font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isCommitting
                    ? 'Saving...'
                    : `Import ${selectableCount} ${selectableCount === 1 ? meta.singular : meta.plural}`}
                </span>
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </div>,
    document.body,
  );
}

/* ==================== Step 3 Dedicated Visual Previews (No Raw JSON!) ==================== */

function SelectionHeader({
  title,
  selected,
  total,
  onSelectAll,
  onClearAll,
}: {
  title: string;
  selected: number;
  total: number;
  onSelectAll: () => void;
  onClearAll: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
          {title}
        </h3>
        <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[var(--accent-primary)]">
          {selected} / {total}
        </span>
      </div>
      <div className="flex items-center gap-2 text-[11px]">
        <button
          type="button"
          onClick={onSelectAll}
          className="font-medium text-[var(--accent-primary)] hover:underline"
        >
          Select all
        </button>
        <span className="text-[var(--border-strong)]">·</span>
        <button
          type="button"
          onClick={onClearAll}
          className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          Clear
        </button>
      </div>
    </div>
  );
}

function VisualModulePreview({
  data,
  selectedSet,
  onToggleIndex,
  onSelectAll,
  onClearAll,
}: {
  data: ParsedModuleData;
  selectedSet: Set<number>;
  onToggleIndex: (idx: number) => void;
  onSelectAll: () => void;
  onClearAll: () => void;
}) {
  switch (data.moduleId) {
    case 'flashcards': {
      return (
        <div className="space-y-3" data-testid="preview-flashcards">
          <SelectionHeader
            title="Flashcard Deck Preview"
            selected={selectedSet.size}
            total={data.items.length}
            onSelectAll={onSelectAll}
            onClearAll={onClearAll}
          />
          <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
            {data.items.map((card, idx) => {
              const checked = selectedSet.has(idx);
              return (
                <label
                  key={card.id}
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-locus-md border p-3 transition',
                    checked
                      ? 'border-[var(--accent-border)] bg-[var(--bg-pill-track)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/40 opacity-55',
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleIndex(idx)}
                    className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent-primary)]"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-locus-xs bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-primary)]">
                        {card.deck}
                      </span>
                      <span className="font-mono text-[10px] text-[var(--text-muted)]">
                        Card #{idx + 1}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      {card.front}
                    </p>
                    <p className="line-clamp-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      {card.back}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      );
    }

    case 'quizzes': {
      const sample = data.items[0];
      const mins = Math.max(1, Math.round(data.quiz.timeLimitSec / 60));
      return (
        <div className="space-y-3" data-testid="preview-quizzes">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-locus-md border border-[var(--accent-border)] bg-[var(--accent-soft)]/60 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-semibold text-[var(--text-primary)]">
                {data.quiz.title}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {data.items.length} multiple-choice {data.items.length === 1 ? 'question' : 'questions'} ready for timed practice
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--bg-elevated)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--accent-primary)]">
              <Timer className="h-3.5 w-3.5" aria-hidden="true" />
              {mins} min
            </span>
          </div>

          {sample ? (
            <div className="rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-3.5">
              <p className="text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                Sample Question Preview
              </p>
              <p className="mt-1 text-xs font-semibold text-[var(--text-primary)]">
                1. {sample.prompt}
              </p>
              <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {sample.options.map((opt, oIdx) => (
                  <div
                    key={oIdx}
                    className={cn(
                      'rounded-locus-sm border px-2.5 py-1.5 text-[11px]',
                      oIdx === sample.correctIndex
                        ? 'border-emerald-500/40 bg-emerald-500/15 font-semibold text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-300'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)]',
                    )}
                  >
                    <span className="mr-1 font-mono">
                      {String.fromCharCode(65 + oIdx)}.
                    </span>
                    {opt}
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <SelectionHeader
            title="Select Questions to Import"
            selected={selectedSet.size}
            total={data.items.length}
            onSelectAll={onSelectAll}
            onClearAll={onClearAll}
          />
          <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
            {data.items.map((q, idx) => {
              const checked = selectedSet.has(idx);
              return (
                <label
                  key={q.id}
                  className={cn(
                    'flex cursor-pointer items-center gap-2.5 rounded-locus-sm border px-3 py-2 text-xs transition',
                    checked
                      ? 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)]/50 opacity-50',
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleIndex(idx)}
                    className="h-3.5 w-3.5 shrink-0 accent-[var(--accent-primary)]"
                  />
                  <span className="truncate flex-1">
                    {idx + 1}. {q.prompt}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] font-medium text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-400">
                    Ans: {String.fromCharCode(65 + q.correctIndex)}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      );
    }

    case 'mindmaps': {
      const nodeMap = new Map(data.items.map((n) => [n.id, n]));
      const root = data.items.find((n) => n.parentId === null) ?? data.items[0];
      const branchCount = Math.max(0, data.items.length - 1);
      return (
        <div className="space-y-3" data-testid="preview-mindmaps">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Mind Map Tree Preview
            </h3>
            <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent-primary)]">
              1 Root · {branchCount} {branchCount === 1 ? 'Branch' : 'Branches'}
            </span>
          </div>

          <div className="overflow-hidden rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-2">
            <svg
              viewBox="0 0 780 430"
              className="h-52 w-full"
              role="img"
              aria-label={`Mind map preview rooted at ${root?.label ?? 'Root'} with ${branchCount} connected nodes`}
            >
              {data.items.map((node) => {
                if (!node.parentId) return null;
                const parent = nodeMap.get(node.parentId);
                if (!parent) return null;
                const midX = (parent.x + node.x) / 2;
                return (
                  <path
                    key={`e-${node.id}`}
                    d={`M ${parent.x} ${parent.y} C ${midX} ${parent.y}, ${midX} ${node.y}, ${node.x} ${node.y}`}
                    fill="none"
                    stroke="var(--accent-primary)"
                    strokeOpacity={0.6}
                    strokeWidth={2.5}
                  />
                );
              })}

              {data.items.map((node) => {
                const isRoot = node.parentId === null;
                const shortLabel =
                  node.label.length > 20 ? `${node.label.slice(0, 19)}…` : node.label;
                const pillW = Math.max(88, Math.min(185, shortLabel.length * 7.8 + 26));
                return (
                  <g key={node.id} transform={`translate(${node.x}, ${node.y})`}>
                    <rect
                      x={-pillW / 2}
                      y={-17}
                      width={pillW}
                      height={34}
                      rx={14}
                      fill={isRoot ? 'var(--accent-primary)' : 'var(--bg-canvas)'}
                      stroke="var(--accent-primary)"
                      strokeWidth={isRoot ? 0 : 1.5}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={12}
                      fontWeight={600}
                      fill={isRoot ? 'var(--accent-contrast)' : 'var(--text-primary)'}
                    >
                      {shortLabel}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      );
    }

    case 'planner': {
      return (
        <div className="space-y-3" data-testid="preview-planner">
          <SelectionHeader
            title="Mon–Sun Weekly Schedule Preview"
            selected={selectedSet.size}
            total={data.items.length}
            onSelectAll={onSelectAll}
            onClearAll={onClearAll}
          />
          {/* Compact Mon–Sun Pill Summary */}
          <div className="grid grid-cols-7 gap-1.5">
            {VALID_DAYS.map((day) => {
              const countForDay = data.items.filter(
                (b, idx) => b.day === day && selectedSet.has(idx),
              ).length;
              return (
                <div
                  key={day}
                  className={cn(
                    'flex flex-col items-center rounded-locus-sm border py-2 text-center',
                    countForDay > 0
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] opacity-60',
                  )}
                >
                  <span className="text-[10px] font-semibold text-[var(--text-secondary)]">
                    {day}
                  </span>
                  <span className="mt-0.5 font-mono text-xs font-bold text-[var(--text-primary)]">
                    {countForDay}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
            {data.items.map((block, idx) => {
              const checked = selectedSet.has(idx);
              return (
                <label
                  key={block.id}
                  className={cn(
                    'flex cursor-pointer items-center gap-2.5 rounded-locus-sm border px-3 py-2 text-xs transition',
                    checked
                      ? 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)]'
                      : 'border-[var(--border-subtle)]/50 opacity-50',
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleIndex(idx)}
                    className="h-3.5 w-3.5 shrink-0 accent-[var(--accent-primary)]"
                  />
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: block.color }}
                  />
                  <span className="w-9 shrink-0 font-mono text-[11px] font-semibold text-[var(--accent-primary)]">
                    {block.day}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">
                    {block.startTime}–{block.endTime}
                  </span>
                  <span className="truncate font-medium text-[var(--text-primary)]">
                    {block.subject}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      );
    }

    case 'formulas': {
      return (
        <div className="space-y-3" data-testid="preview-formulas">
          <SelectionHeader
            title="Formula Cards Preview"
            selected={selectedSet.size}
            total={data.items.length}
            onSelectAll={onSelectAll}
            onClearAll={onClearAll}
          />
          <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
            {data.items.map((f, idx) => {
              const checked = selectedSet.has(idx);
              return (
                <label
                  key={f.id}
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-locus-md border p-3 transition',
                    checked
                      ? 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)]'
                      : 'border-[var(--border-subtle)]/50 opacity-50',
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleIndex(idx)}
                    className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent-primary)]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {f.title}
                      </span>
                      <span className="text-[10px] text-[var(--text-muted)]">
                        {f.subject}
                      </span>
                    </div>
                    <div className="mt-1.5 overflow-x-auto rounded-locus-sm bg-[var(--bg-input)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--accent-primary)]">
                      {f.expression}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      );
    }

    case 'whiteboard': {
      const { diagram } = data;
      const boxMap = new Map(diagram.boxes.map((b) => [b.id, b]));
      return (
        <div className="space-y-3" data-testid="preview-whiteboard">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              {diagram.title}
            </h3>
            <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent-primary)]">
              {data.summaryLabel}
            </span>
          </div>

          <div className="overflow-hidden rounded-locus-md border border-[var(--border-subtle)] bg-[#090D16]">
            {diagram.backgroundImage ? (
              <img
                src={diagram.backgroundImage}
                alt={diagram.title}
                className="mx-auto max-h-56 w-full object-contain"
              />
            ) : (
              <svg viewBox="0 0 900 460" className="h-52 w-full">
                {diagram.arrows.map((arrow, idx) => {
                  const from = boxMap.get(arrow.from);
                  const to = boxMap.get(arrow.to);
                  if (!from || !to) return null;
                  const x1 = (from.x + from.width / 2) * 900;
                  const y1 = (from.y + from.height / 2) * 460;
                  const x2 = (to.x + to.width / 2) * 900;
                  const y2 = (to.y + to.height / 2) * 460;
                  return (
                    <line
                      key={`arr-${idx}`}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="#94A3B8"
                      strokeWidth={2.5}
                      strokeDasharray="6 4"
                    />
                  );
                })}
                {diagram.boxes.map((box) => (
                  <g key={box.id}>
                    <rect
                      x={box.x * 900}
                      y={box.y * 460}
                      width={box.width * 900}
                      height={box.height * 460}
                      rx={14}
                      fill={`${box.color}28`}
                      stroke={box.color}
                      strokeWidth={2.5}
                    />
                    <text
                      x={(box.x + box.width / 2) * 900}
                      y={(box.y + box.height / 2) * 460}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#F8FAFC"
                      fontSize={16}
                      fontWeight={600}
                    >
                      {box.label}
                    </text>
                  </g>
                ))}
                {diagram.strokes.map((s) => (
                  <polyline
                    key={s.id}
                    fill="none"
                    stroke={s.mode === 'eraser' ? '#090D16' : s.color}
                    strokeWidth={s.width}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={s.points.map((p) => `${p.x * 900},${p.y * 460}`).join(' ')}
                  />
                ))}
              </svg>
            )}
          </div>
        </div>
      );
    }

    case 'tasks': {
      return (
        <div className="space-y-3" data-testid="preview-tasks">
          <SelectionHeader
            title="Tasks & Deadlines Preview"
            selected={selectedSet.size}
            total={data.items.length}
            onSelectAll={onSelectAll}
            onClearAll={onClearAll}
          />
          <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
            {data.items.map((task, idx) => {
              const checked = selectedSet.has(idx);
              return (
                <label
                  key={task.id}
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-locus-md border p-3 transition',
                    checked
                      ? 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)]'
                      : 'border-[var(--border-subtle)]/50 opacity-50',
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleIndex(idx)}
                    className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent-primary)]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: PRIORITY_DOT[task.priority] ?? '#06B6D4' }}
                      />
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {task.title}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                      <span className="capitalize">{task.priority}</span>
                      {task.dueAt ? (
                        <>
                          <span>·</span>
                          <span className="font-mono">
                            Due {new Date(task.dueAt).toLocaleDateString()}
                          </span>
                        </>
                      ) : null}
                    </div>
                    {task.notes ? (
                      <p className="mt-1 line-clamp-1 text-[11px] text-[var(--text-secondary)]">
                        {task.notes}
                      </p>
                    ) : null}
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      );
    }

    case 'notes': {
      return (
        <div className="space-y-3" data-testid="preview-notes">
          <SelectionHeader
            title="OriginOS Notes Studio Preview"
            selected={selectedSet.size}
            total={data.items.length}
            onSelectAll={onSelectAll}
            onClearAll={onClearAll}
          />
          <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
            {data.items.map((note, idx) => {
              const checked = selectedSet.has(idx);
              const snippet = note.contentMd
                .replace(/^<!--\s*locus-note-meta:[\s\S]*?-->\s*/m, '')
                .replace(/^#+\s*/gm, '')
                .replace(/==(?:yellow:|mint:|sky:|pink:)?([^=]+)==/g, '$1')
                .replace(/\*\*|~~|`|<\/?u>/gi, '')
                .replace(/\s+/g, ' ')
                .trim();
              return (
                <label
                  key={note.id}
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-locus-md border p-3 transition',
                    checked
                      ? 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)]'
                      : 'border-[var(--border-subtle)]/50 opacity-50',
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleIndex(idx)}
                    className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent-primary)]"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      {note.title}
                    </p>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      {snippet}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      );
    }

    case 'revision': {
      return (
        <div className="space-y-3" data-testid="preview-revision">
          <SelectionHeader
            title="Exam Revision Checkpoints Preview"
            selected={selectedSet.size}
            total={data.items.length}
            onSelectAll={onSelectAll}
            onClearAll={onClearAll}
          />
          <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
            {data.items.map((item, idx) => {
              const checked = selectedSet.has(idx);
              return (
                <label
                  key={item.id}
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-locus-md border p-3 transition',
                    checked
                      ? 'border-[var(--accent-border)] bg-[var(--bg-pill-track)]'
                      : 'border-[var(--border-subtle)]/50 opacity-50',
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleIndex(idx)}
                    className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent-primary)]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {item.title}
                      </span>
                      <span
                        className="rounded-locus-xs px-1.5 py-0.5 text-[10px] font-semibold capitalize"
                        style={{
                          color: PRIORITY_DOT[item.priority] ?? '#06B6D4',
                          backgroundColor: `${PRIORITY_DOT[item.priority] ?? '#06B6D4'}1A`,
                        }}
                      >
                        {item.priority}
                      </span>
                    </div>
                    {item.excerpt ? (
                      <p className="mt-1 line-clamp-2 text-[11px] text-[var(--text-secondary)]">
                        {item.excerpt}
                      </p>
                    ) : null}
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      );
    }

    case 'batches': {
      return (
        <div className="space-y-3" data-testid="preview-batches">
          <SelectionHeader
            title="Batchify Course Cohorts Preview"
            selected={selectedSet.size}
            total={data.items.length}
            onSelectAll={onSelectAll}
            onClearAll={onClearAll}
          />
          <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
            {data.items.map((batch, idx) => {
              const checked = selectedSet.has(idx);
              return (
                <label
                  key={batch.id}
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-locus-md border p-3 transition',
                    checked
                      ? 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)]'
                      : 'border-[var(--border-subtle)]/50 opacity-50',
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleIndex(idx)}
                    className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent-primary)]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {batch.title}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-[var(--accent-primary)]">
                        {batch.lectures.length}{' '}
                        {batch.lectures.length === 1 ? 'lecture' : 'lectures'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {batch.channelTitle}
                    </p>
                    <ol className="mt-1.5 max-h-28 space-y-0.5 overflow-y-auto pr-1 text-[11px] text-[var(--text-secondary)]">
                      {batch.lectures.map((l, lIdx) => (
                        <li key={lIdx} className="truncate">
                          <span className="mr-1 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                            {lIdx + 1}.
                          </span>
                          {l.title}
                        </li>
                      ))}
                    </ol>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      );
    }
  }
}
