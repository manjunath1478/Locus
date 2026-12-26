import { useState } from 'react';
import { Download, Plus, Sparkles } from 'lucide-react';
import {
  SmartAiImportModal,
  type SmartImportCommitPayload,
} from '@/components/ui/SmartAiImportModal';
import { pushSmartToast } from '@/components/ui/SmartToast';
import { cn } from '@/lib/utils';
import { useThemeStore } from '@/stores/useThemeStore';
import { playThemeSfx } from '@/theme/sfx';
import {
  SMART_MODULE_META,
  type SmartImportModuleId,
} from '@/utils/smartImportParser';

export interface ImportExportActionsProps {
  moduleId: SmartImportModuleId;
  onCommitImport: (payload: SmartImportCommitPayload) => void | Promise<void>;
  /** Returns exported filename if download succeeded */
  onExport: () => string | void;
  exportTooltip?: string;
  /** Optional controlled open state so Empty-State buttons can trigger the same modal */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  activeCollectionName?: string;
  collectionUnitLabel?: string;
  className?: string;
}

export function ImportExportActions({
  moduleId,
  onCommitImport,
  onExport,
  exportTooltip,
  open: controlledOpen,
  onOpenChange,
  activeCollectionName,
  collectionUnitLabel,
  className,
}: ImportExportActionsProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const sfxOn = useThemeStore((s) => s.sfxOn);

  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) {
      setInternalOpen(next);
    }
    onOpenChange?.(next);
  };

  const meta = SMART_MODULE_META[moduleId];
  const tooltip = exportTooltip ?? meta.exportTooltip;

  const handleExportClick = () => {
    const filename = onExport();
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
    if (typeof filename === 'string' && filename) {
      pushSmartToast(`Exported ${filename}`, 'info');
    }
  };

  return (
    <>
      <div
        className={cn(
          'inline-flex shrink-0 items-center gap-1.5',
          className,
        )}
      >
        {/* Compact Accent-Tinted Glass Pill: [ SparklesIcon AI Import ] */}
        <button
          type="button"
          data-testid={`ai-import-trigger-${moduleId}`}
          onClick={() => {
            playThemeSfx(effectiveTheme, 'tap', sfxOn);
            setOpen(true);
          }}
          className="inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 text-xs font-semibold whitespace-nowrap text-[var(--accent-primary)] backdrop-blur-md transition hover:brightness-110 active:scale-[0.98] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>AI Import</span>
        </button>

        {/* Adjacent Compact Icon-Only Glass Export Button */}
        <button
          type="button"
          data-testid={`export-backup-trigger-${moduleId}`}
          onClick={handleExportClick}
          title={tooltip}
          aria-label={tooltip}
          className="inline-flex h-10 w-10 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-glass)] text-[var(--text-secondary)] backdrop-blur-md transition hover:border-[var(--accent-border)] hover:text-[var(--text-primary)] active:scale-[0.96] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <SmartAiImportModal
        open={isOpen}
        onClose={() => setOpen(false)}
        moduleId={moduleId}
        onCommitImport={onCommitImport}
        activeCollectionName={activeCollectionName}
        collectionUnitLabel={collectionUnitLabel}
      />
    </>
  );
}

export interface SmartModuleEmptyStateProps {
  title: string;
  description: string;
  manualLabel?: string;
  onCreateManual: () => void;
  onOpenAiImport: () => void;
  className?: string;
}

export function SmartModuleEmptyState({
  title,
  description,
  manualLabel = 'Create Manually',
  onCreateManual,
  onOpenAiImport,
  className,
}: SmartModuleEmptyStateProps) {
  return (
    <div
      data-testid="smart-module-empty-state"
      className={cn(
        'apple-grouped-surface mx-auto flex max-w-xl flex-col items-center justify-center rounded-locus-md px-6 py-12 text-center',
        className,
      )}
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-locus-sm bg-[var(--bg-pill-track)] text-[var(--accent-primary)]">
        <Sparkles className="h-5 w-5" aria-hidden="true" />
      </span>
      <h3 className="mt-4 font-display text-lg font-semibold tracking-tight text-[var(--text-primary)]">
        {title}
      </h3>
      <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[var(--text-muted)]">
        {description}
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={onCreateManual}
          className="locus-accent-btn inline-flex h-10 sm:h-9 items-center justify-center gap-1.5 rounded-locus-sm px-5 text-xs font-semibold whitespace-nowrap transition active:scale-[0.98]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{manualLabel}</span>
        </button>

        <button
          type="button"
          data-testid="empty-state-ai-import-btn"
          onClick={onOpenAiImport}
          className="inline-flex h-10 sm:h-9 items-center justify-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-4 text-xs font-medium whitespace-nowrap text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] active:scale-[0.98]"
        >
          <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
          <span>Import with AI</span>
        </button>
      </div>
    </div>
  );
}
