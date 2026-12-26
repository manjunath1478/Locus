import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  BookOpenCheck,
  CalendarClock,
  Check,
  ClipboardPaste,
  Copy,
  ExternalLink,
  FileUp,
  Layers,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  AppleButton,
  AppleCard,
  AppleDisclosure,
  AppleDropdown,
  AppleInput,
  AppleSheetModal,
  AppleSwitch,
  AppleTextarea,
} from '@/components/ui/apple';
import { pushSmartToast } from '@/components/ui/SmartToast';
import { commitUltraProMaxCoursePackage } from '@/lib/import/commitUltraProMaxImport';
import {
  buildUltraProMaxPromptWithContext,
  parseUltraProMaxImport,
  type UltraProMaxCoursePackage,
} from '@/lib/import/ultraProMaxImportPrompt';
import { useBatchStore } from '@/stores/useBatchStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

export interface UltraProMaxCourseImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported?: (batchId: string) => void;
}

const AI_TARGETS = [
  { id: 'chatgpt', label: 'ChatGPT', href: 'https://chatgpt.com/' },
  { id: 'claude', label: 'Claude', href: 'https://claude.ai/new' },
  { id: 'gemini', label: 'Gemini', href: 'https://gemini.google.com/app' },
] as const;

async function copyClipboardSafe(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fallback below
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(area);
      return copied;
    } catch {
      return false;
    }
  }
  return false;
}

function summarizePackage(pkg: UltraProMaxCoursePackage) {
  let lessons = 0;
  let formulas = 0;
  let traps = 0;
  let questions = 0;
  for (const mod of pkg.modules) {
    lessons += mod.lessons.length;
    for (const les of mod.lessons) {
      formulas += les.mustKnowFormulas.length;
      traps += les.commonExamTraps.length;
      questions += les.practiceQuestions.length;
    }
  }
  return { lessons, formulas, traps, questions };
}

/**
 * Modular Ultra-Pro-Max AI Course Import wizard.
 * Primary screen stays clean: 1-Click Copy Prompt + Paste JSON/Syllabus + Live Course Preview Card.
 * Rarely-used options live neatly inside `AppleDisclosure ("Advanced Import Options")`.
 */
export function UltraProMaxCourseImportModal({
  open,
  onClose,
  onImported,
}: UltraProMaxCourseImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const workspaceOrder = useWorkspaceStore((s) => s.workspaceOrder);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);

  const batches = useBatchStore((s) => s.batches);
  const batchOrder = useBatchStore((s) => s.batchOrder);

  const defaultWsId = useMemo(() => {
    if (activeWorkspaceId !== 'all' && workspaces[activeWorkspaceId]) {
      return activeWorkspaceId;
    }
    return workspaceOrder[0] ?? 'ws-exam';
  }, [activeWorkspaceId, workspaces, workspaceOrder]);

  const [topicContext, setTopicContext] = useState('');
  const [rawJson, setRawJson] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [committing, setCommitting] = useState(false);

  // Rarely-used advanced options tucked cleanly into AppleDisclosure
  const [targetWorkspaceId, setTargetWorkspaceId] = useState(defaultWsId);
  const [autoCreateRevisionItems, setAutoCreateRevisionItems] = useState(true);
  const [importStarterFlashcards, setImportStarterFlashcards] = useState(true);
  const [saveMasterStudyGuide, setSaveMasterStudyGuide] = useState(true);
  const [customTargetExamDate, setCustomTargetExamDate] = useState('');
  const [mergeIntoBatchId, setMergeIntoBatchId] = useState<string>('new');

  useEffect(() => {
    if (open) {
      setTargetWorkspaceId(defaultWsId);
      setCopiedPrompt(false);
    }
  }, [open, defaultWsId]);

  const promptText = useMemo(
    () => buildUltraProMaxPromptWithContext(topicContext),
    [topicContext],
  );

  const parseResult = useMemo(() => {
    if (!rawJson.trim()) return null;
    return parseUltraProMaxImport(rawJson);
  }, [rawJson]);

  const parsedPackage = parseResult?.ok ? parseResult.data : null;
  const stats = useMemo(
    () => (parsedPackage ? summarizePackage(parsedPackage) : null),
    [parsedPackage],
  );

  const workspaceOptions = useMemo(
    () =>
      workspaceOrder
        .map((id) => workspaces[id])
        .filter((ws): ws is NonNullable<typeof ws> => Boolean(ws))
        .map((ws) => ({ value: ws.id, label: ws.name })),
    [workspaceOrder, workspaces],
  );

  const mergeCourseOptions = useMemo(
    () => [
      { value: 'new', label: 'Create New Course' },
      ...batchOrder
        .map((id) => batches[id])
        .filter((b): b is NonNullable<typeof b> => Boolean(b))
        .map((b) => ({ value: b.id, label: `Merge into: ${b.title}` })),
    ],
    [batchOrder, batches],
  );

  const handleCopyPrompt = async () => {
    const ok = await copyClipboardSafe(promptText);
    if (ok) {
      setCopiedPrompt(true);
      pushSmartToast(
        'Ultra-Pro-Max prompt copied — paste into ChatGPT, Claude, or Gemini, then paste JSON below.',
        'success',
      );
      window.setTimeout(() => setCopiedPrompt(false), 2400);
    }
  };

  const handlePasteClipboard = async () => {
    if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) return;
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setRawJson(text);
      }
    } catch {
      pushSmartToast('Clipboard access blocked — press Ctrl+V inside the JSON box.', 'info');
    }
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      setRawJson(text);
    } catch {
      pushSmartToast('Unable to read file — try pasting the JSON directly.', 'error');
    }
  };

  const handleCommit = async () => {
    if (!parsedPackage || committing) return;
    setCommitting(true);
    try {
      const result = await commitUltraProMaxCoursePackage({
        pkg: parsedPackage,
        workspaceId: targetWorkspaceId,
        autoCreateRevisionItems,
        importStarterFlashcards,
        saveMasterStudyGuide,
        customTargetExamDate,
        mergeIntoBatchId: mergeIntoBatchId === 'new' ? null : mergeIntoBatchId,
      });
      setRawJson('');
      onClose();
      onImported?.(result.batchId);
    } finally {
      setCommitting(false);
    }
  };

  const estimatedDays = parsedPackage
    ? Math.max(
        1,
        Math.ceil(
          (parsedPackage.estimatedTotalHours * 60) /
            Math.max(15, parsedPackage.recommendedDailyMinutes),
        ),
      )
    : 0;

  return (
    <AppleSheetModal
      open={open}
      onClose={() => !committing && onClose()}
      title="Ultra-Pro-Max AI Course Import"
      subtitle="Turn any syllabus, playlist, or topic into structured modules, KaTeX formulas, starter flashcards & spaced repetition."
      size="lg"
      testId="ultra-pro-max-import-modal"
      footer={
        <div className="flex items-center justify-end gap-2">
          <AppleButton
            variant="ghost"
            size="md"
            disabled={committing}
            onClick={onClose}
          >
            Cancel
          </AppleButton>
          <AppleButton
            variant="primary"
            size="md"
            loading={committing}
            disabled={!parsedPackage || committing}
            data-testid="ultra-import-commit-btn"
            leftIcon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
            onClick={() => void handleCommit()}
          >
            {mergeIntoBatchId === 'new' ? 'Import Course Package' : 'Merge Into Course'}
          </AppleButton>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Step 1: 1-Click Copy Ultra-Pro-Max Prompt */}
        <AppleCard surface="inset" padding="md" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-locus-xs bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  1. Copy Ultra-Pro-Max Prompt
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Zero hallucinated YouTube URLs · Valid KaTeX formulas · Starter flashcards &amp; revision milestones
                </p>
              </div>
            </div>

            <AppleButton
              variant={copiedPrompt ? 'tonal' : 'primary'}
              size="sm"
              data-testid="ultra-import-copy-prompt-btn"
              leftIcon={
                copiedPrompt ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )
              }
              onClick={() => void handleCopyPrompt()}
            >
              {copiedPrompt ? 'Prompt Copied' : 'Copy Ultra-Pro-Max Prompt'}
            </AppleButton>
          </div>

          <AppleInput
            id="ultra-import-topic-input"
            label="Optional Course Topic, Syllabus Excerpt, or Real Playlist URLs"
            placeholder="e.g., Operating Systems GATE 2026 + https://youtube.com/playlist?list=..."
            value={topicContext}
            onChange={(e) => setTopicContext(e.target.value)}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <span className="text-[11px] text-[var(--text-muted)]">
              Copy &amp; launch external AI:
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {AI_TARGETS.map((target) => (
                <a
                  key={target.id}
                  href={target.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => void handleCopyPrompt()}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-border)]"
                >
                  <span>{target.label}</span>
                  <ExternalLink className="h-3 w-3 opacity-65" aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
        </AppleCard>

        {/* Step 2: Paste JSON / URL / Syllabus */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="ultra-import-json-textarea"
              className="text-xs font-semibold text-[var(--text-primary)]"
            >
              2. Paste AI JSON Output
            </label>
            <div className="flex items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.txt,.md"
                onChange={(e) => void handleFileUpload(e)}
                className="sr-only"
              />
              <AppleButton
                variant="tonal"
                size="sm"
                leftIcon={<FileUp className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => fileInputRef.current?.click()}
              >
                Upload File
              </AppleButton>
              <AppleButton
                variant="tonal"
                size="sm"
                leftIcon={<ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => void handlePasteClipboard()}
              >
                Paste Clipboard
              </AppleButton>
              {rawJson.trim() ? (
                <AppleButton
                  variant="ghost"
                  size="sm"
                  onClick={() => setRawJson('')}
                >
                  Clear
                </AppleButton>
              ) : null}
            </div>
          </div>

          <AppleTextarea
            id="ultra-import-json-textarea"
            data-testid="ultra-import-json-textarea"
            rows={6}
            value={rawJson}
            onChange={(e) => setRawJson(e.target.value)}
            placeholder='Paste the JSON returned by your AI here (markdown ```json fences & trailing commas are handled automatically)...'
            className="font-mono text-xs leading-relaxed"
            error={parseResult && !parseResult.ok ? parseResult.error : undefined}
          />
        </div>

        {/* Live Course Preview Card */}
        {parsedPackage && stats ? (
          <AppleCard
            surface="solid"
            padding="md"
            className="space-y-3 border-[var(--accent-border)]"
            data-testid="ultra-import-preview-card"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--accent-primary)]">
                    {parsedPackage.subject}
                  </span>
                  <span className="rounded-full border border-[var(--border-subtle)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--text-secondary)]">
                    {parsedPackage.difficulty}
                  </span>
                </div>
                <h4 className="mt-1.5 text-base font-semibold tracking-tight text-[var(--text-primary)]">
                  {parsedPackage.title}
                </h4>
                {parsedPackage.examWeightageSummary ? (
                  <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {parsedPackage.examWeightageSummary}
                  </p>
                ) : null}
              </div>

              <div className="shrink-0 text-right font-mono text-[11px] text-[var(--text-muted)]">
                <div>{parsedPackage.estimatedTotalHours}h total</div>
                <div>
                  {parsedPackage.recommendedDailyMinutes}m/day · ~{estimatedDays}d
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 py-2">
                <div className="flex items-center gap-1 text-[10.5px] text-[var(--text-muted)]">
                  <Layers className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
                  <span>Modules</span>
                </div>
                <div className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                  {parsedPackage.modules.length}
                </div>
              </div>
              <div className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 py-2">
                <div className="flex items-center gap-1 text-[10.5px] text-[var(--text-muted)]">
                  <BookOpenCheck className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
                  <span>Lessons</span>
                </div>
                <div className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                  {stats.lessons}
                </div>
              </div>
              <div className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 py-2">
                <div className="flex items-center gap-1 text-[10.5px] text-[var(--text-muted)]">
                  <Sparkles className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
                  <span>Starter Cards</span>
                </div>
                <div className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                  {parsedPackage.starterFlashcards.length}
                </div>
              </div>
              <div className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 py-2">
                <div className="flex items-center gap-1 text-[10.5px] text-[var(--text-muted)]">
                  <CalendarClock className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
                  <span>Revision Stops</span>
                </div>
                <div className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                  {parsedPackage.revisionMilestones.length}
                </div>
              </div>
            </div>

            {parsedPackage.warnings.length > 0 ? (
              <div className="flex items-start gap-2 rounded-locus-sm border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{parsedPackage.warnings[0]}</span>
              </div>
            ) : null}

            <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
              {parsedPackage.modules.map((mod, idx) => (
                <div
                  key={`${mod.moduleTitle}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs"
                >
                  <span className="truncate font-medium text-[var(--text-primary)]">
                    {idx + 1}. {mod.moduleTitle}
                  </span>
                  <span className="shrink-0 font-mono text-[10.5px] text-[var(--text-muted)]">
                    {mod.lessons.length} lessons · {mod.examPriority}
                  </span>
                </div>
              ))}
            </div>
          </AppleCard>
        ) : null}

        {/* Rarely-Used Options Tucked Inside AppleDisclosure */}
        <AppleDisclosure
          title="Advanced Import Options"
          subtitle="Flashcards, Revision Radar sync, target exam date, workspace & course merge"
          variant="card"
          testId="ultra-import-advanced-disclosure"
        >
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  Target Workspace
                </span>
                <AppleDropdown
                  options={workspaceOptions}
                  value={targetWorkspaceId}
                  onChange={setTargetWorkspaceId}
                  ariaLabel="Target workspace"
                  fullWidth
                />
              </div>

              <AppleInput
                id="ultra-import-target-date"
                type="date"
                label="Custom Target Exam Date"
                value={customTargetExamDate}
                onChange={(e) => setCustomTargetExamDate(e.target.value)}
              />
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                Course Destination
              </span>
              <AppleDropdown
                options={mergeCourseOptions}
                value={mergeIntoBatchId}
                onChange={setMergeIntoBatchId}
                ariaLabel="Merge into existing course"
                fullWidth
              />
            </div>

            <div className="space-y-2.5 pt-1">
              <AppleSwitch
                checked={autoCreateRevisionItems}
                onChange={setAutoCreateRevisionItems}
                label="Auto-create Revision Radar items"
                description="Schedule Day 1 / Day 3 / Day 7 / Day 14 milestones into Revision Queue"
                testId="ultra-import-revision-switch"
              />
              <AppleSwitch
                checked={importStarterFlashcards}
                onChange={setImportStarterFlashcards}
                label="Import starter Flashcards"
                description="Create an active-recall deck linked to this course"
                testId="ultra-import-flashcards-switch"
              />
              <AppleSwitch
                checked={saveMasterStudyGuide}
                onChange={setSaveMasterStudyGuide}
                label="Save Master Study Guide to Library Notes"
                description="Bundle all KaTeX formulas, exam traps, and practice Q&A into one Library note"
              />
            </div>
          </div>
        </AppleDisclosure>
      </div>
    </AppleSheetModal>
  );
}
