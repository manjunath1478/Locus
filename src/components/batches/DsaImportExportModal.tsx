import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileUp, Upload, X } from 'lucide-react';
import {
  parseDsaSheetImport,
  type DsaProblem,
  type DsaSheetPreset,
} from '@/data/dsaSheetsCatalog';
import { cn } from '@/lib/utils';
import type { DsaProblemProgress } from '@/stores/useDsaSheetStore';

interface DsaImportExportModalProps {
  open: boolean;
  activeSheet: DsaSheetPreset;
  activeProblems: DsaProblem[];
  progressByProblemId: Record<string, DsaProblemProgress>;
  onClose: () => void;
  onImportSheet: (sheet: DsaSheetPreset, problems: DsaProblem[]) => void;
}

const SAMPLE_CSV = `title,module,difficulty,pattern,leetcodeSlug,youtubeUrl
Two Sum,Arrays,Easy,Hashing,two-sum,https://youtu.be/UXDSeD9mN-k
Koko Eating Bananas,Binary Search,Medium,BS on Answers,koko-eating-bananas,https://youtu.be/qyfekrNni90`;

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function DsaImportExportModal({
  open,
  activeSheet,
  activeProblems,
  progressByProblemId,
  onClose,
  onImportSheet,
}: DsaImportExportModalProps) {
  const [tab, setTab] = useState<'import' | 'export'>('import');
  const [format, setFormat] = useState<'csv' | 'json'>('csv');
  const [sheetTitle, setSheetTitle] = useState('');
  const [rawText, setRawText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const preview = useMemo(() => {
    if (!rawText.trim()) return null;
    return parseDsaSheetImport(rawText, sheetTitle || 'Custom DSA Sheet', format);
  }, [rawText, sheetTitle, format]);

  if (!open) return null;

  const handleFilePick = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    const isJson = file.name.toLowerCase().endsWith('.json') || text.trim().startsWith('[') || text.trim().startsWith('{');
    setFormat(isJson ? 'json' : 'csv');
    if (!sheetTitle.trim()) {
      setSheetTitle(file.name.replace(/\.(json|csv)$/i, ''));
    }
    setRawText(text);
    setError(null);
  };

  const handleConfirmImport = () => {
    const parsed = parseDsaSheetImport(rawText, sheetTitle, format);
    if (parsed.error || !parsed.result) {
      setError(parsed.error ?? 'Failed to parse sheet.');
      return;
    }
    onImportSheet(parsed.result.sheet, parsed.result.problems);
    setRawText('');
    setSheetTitle('');
    setError(null);
    onClose();
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      sheet: {
        id: activeSheet.id,
        title: activeSheet.title,
      },
      problems: activeProblems.map((p) => ({
        ...p,
        progress: progressByProblemId[p.id] ?? null,
      })),
    };
    triggerDownload(
      `${activeSheet.id}-locus-progress.json`,
      JSON.stringify(payload, null, 2),
      'application/json',
    );
  };

  const handleExportCsv = () => {
    const headers = [
      'title',
      'module',
      'difficulty',
      'pattern',
      'solved',
      'revisit',
      'revisionCount',
      'leetcodeSlug',
      'youtubeId',
      'optimalTc',
      'optimalSc',
    ];
    const modTitleById = Object.fromEntries(activeSheet.modules.map((m) => [m.id, m.title]));
    const rows = activeProblems.map((p) => {
      const prog = progressByProblemId[p.id];
      return [
        p.title,
        modTitleById[p.moduleId] ?? p.moduleId,
        p.difficulty,
        p.pattern,
        prog?.solved ? 'true' : 'false',
        prog?.revisit ? 'true' : 'false',
        String(prog?.revisionCount ?? 0),
        p.leetcodeSlug ?? '',
        p.youtubeId ?? '',
        prog?.notes?.optimalTc ?? '',
        prog?.notes?.optimalSc ?? '',
      ]
        .map(escapeCsvCell)
        .join(',');
    });
    triggerDownload(
      `${activeSheet.id}-locus-progress.csv`,
      [headers.join(','), ...rows].join('\n'),
      'text/csv;charset=utf-8',
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Import or export DSA sheets"
      data-testid="dsa-import-export-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex w-full max-w-2xl flex-col overflow-hidden rounded-locus-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Import / Export DSA Sheets
            </h2>
            <div className="inline-flex rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-0.5">
              {(['import', 'export'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={cn(
                    'rounded-locus-xs px-2.5 py-1 text-[11px] font-semibold capitalize transition',
                    tab === t
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close import export modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {tab === 'import' ? (
          <div className="space-y-4 p-5">
            <p className="text-xs text-[var(--text-secondary)]">
              Import any full 495-problem sheet, company-wise sheet, or college lab list via CSV or JSON.
              Matching LeetCode slugs share progress automatically with Striver&apos;s A2Z &amp; Blind 75.
            </p>

            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <input
                type="text"
                value={sheetTitle}
                onChange={(e) => setSheetTitle(e.target.value)}
                placeholder="Sheet Name (e.g., Full A2Z 495, Amazon Top 50)"
                className="h-9 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
              <div className="flex items-center gap-2">
                <div className="inline-flex h-9 items-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-0.5">
                  {(['csv', 'json'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setFormat(fmt)}
                      className={cn(
                        'h-full rounded-locus-xs px-2.5 text-[11px] font-semibold uppercase',
                        format === fmt
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)]',
                      )}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.json,text/csv,application/json"
                  className="hidden"
                  onChange={(e) => void handleFilePick(e.target.files?.[0] ?? null)}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]"
                >
                  <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>File</span>
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">
                  Paste {format.toUpperCase()} rows
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setFormat('csv');
                    setSheetTitle('Sample DSA Sprint');
                    setRawText(SAMPLE_CSV);
                    setError(null);
                  }}
                  className="text-[11px] font-medium text-[var(--accent-primary)] hover:underline"
                >
                  Load sample CSV
                </button>
              </div>
              <textarea
                rows={7}
                value={rawText}
                onChange={(e) => {
                  setRawText(e.target.value);
                  setError(null);
                }}
                placeholder={
                  format === 'csv'
                    ? 'title,module,difficulty,pattern,leetcodeSlug,youtubeUrl\nTwo Sum,Arrays,Easy,Hashing,two-sum,https://youtu.be/UXDSeD9mN-k'
                    : '[{"title":"Two Sum","module":"Arrays","difficulty":"Easy","pattern":"Hashing","leetcodeSlug":"two-sum"}]'
                }
                className="w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3 font-mono text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            {error || preview?.error ? (
              <p className="rounded-locus-sm border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 [[data-mode=extra-dark]_&]:text-rose-300">
                {error ?? preview?.error}
              </p>
            ) : preview?.result ? (
              <p className="rounded-locus-sm border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-300">
                Ready to import <strong>{preview.result.problems.length} problems</strong> across{' '}
                <strong>{preview.result.sheet.modules.length} modules</strong>.
              </p>
            ) : null}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-9 rounded-full border border-[var(--border-subtle)] px-4 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                disabled={!rawText.trim()}
                data-testid="dsa-confirm-import-btn"
                className="locus-accent-btn inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Import Sheet</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 p-5">
            <p className="text-xs text-[var(--text-secondary)]">
              Export <strong>{activeSheet.title}</strong> ({activeProblems.length} problems) with your
              solved flags, revision counts, and Brute/Better/Optimal notes.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleExportJson}
                className="flex flex-col items-start gap-1.5 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-left transition hover:border-[var(--accent-primary)]"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <Download className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
                  <span>Full Backup (.json)</span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Includes full Brute/Better/Optimal notes, revision counts, and links.
                </p>
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                className="flex flex-col items-start gap-1.5 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-left transition hover:border-[var(--accent-primary)]"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <Download className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                  <span>Spreadsheet (.csv)</span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Clean tabular export compatible with Excel, Google Sheets, and re-import.
                </p>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
