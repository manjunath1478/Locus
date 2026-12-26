import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Command,
  FileCode2,
  Keyboard,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  detectShortcutConflict,
  formatChordForDisplay,
  normalizeKeyEventToChord,
  STUDIO_SHORTCUT_DEFINITIONS,
  type ShortcutConflictCheck,
  type StudioShortcutId,
  type StudioShortcutMap,
} from '@/lib/codeStudioShortcuts';
import {
  fuzzyMatchScore,
  rankQuickOpenFiles,
} from '@/lib/codeStudioWorkbench';
import { cn } from '@/lib/utils';

export interface StudioPaletteCommand {
  id: string;
  label: string;
  category: string;
  shortcutId?: StudioShortcutId;
  keywords?: string;
  run: () => void;
}

export interface StudioCommandOverlayProps {
  mode: 'palette' | 'quick-open';
  commands: readonly StudioPaletteCommand[];
  filePaths: readonly string[];
  recentFiles: readonly string[];
  shortcuts: StudioShortcutMap;
  onSelectFile: (path: string, line?: number | null) => void;
  onClose: () => void;
}

export function StudioCommandOverlay({
  mode,
  commands,
  filePaths,
  recentFiles,
  shortcuts,
  onSelectFile,
  onClose,
}: StudioCommandOverlayProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, [mode]);

  const rankedCommands = useMemo(() => {
    if (mode !== 'palette') return [];
    const q = query.trim();
    return commands
      .map((cmd) => {
        const haystack = `${cmd.category} ${cmd.label} ${cmd.keywords ?? ''}`;
        const score = q ? fuzzyMatchScore(q, haystack) : 1;
        return { cmd, score };
      })
      .filter((item) => item.score >= 0)
      .sort((a, b) => b.score - a.score)
      .map((item) => item.cmd);
  }, [commands, mode, query]);

  const rankedFiles = useMemo(() => {
    if (mode !== 'quick-open') return [];
    return rankQuickOpenFiles(filePaths, query, recentFiles);
  }, [filePaths, mode, query, recentFiles]);

  const itemCount =
    mode === 'palette' ? rankedCommands.length : rankedFiles.length;

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, mode]);

  const executeSelection = (idx: number) => {
    if (mode === 'palette') {
      const cmd = rankedCommands[idx];
      if (!cmd) return;
      onClose();
      cmd.run();
    } else {
      const file = rankedFiles[idx];
      if (!file) return;
      onClose();
      onSelectFile(file.path, file.targetLine);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'palette' ? 'Command Palette' : 'Quick Open File'}
      data-testid={
        mode === 'palette'
          ? 'studio-command-palette-overlay'
          : 'studio-quick-open-overlay'
      }
      onClick={onClose}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
        }
      }}
      className="locus-overlay-safe fixed inset-0 z-[70] flex items-start justify-center bg-black/55 px-3 pt-16 backdrop-blur-[2px] sm:pt-20"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-locus-sm border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
      >
        <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5">
          {mode === 'palette' ? (
            <Command
              className="h-4 w-4 shrink-0 text-[var(--accent-primary)]"
              aria-hidden="true"
            />
          ) : (
            <Search
              className="h-4 w-4 shrink-0 text-[var(--accent-primary)]"
              aria-hidden="true"
            />
          )}
          <input
            ref={inputRef}
            type="text"
            data-testid="studio-overlay-search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (itemCount > 0) {
                  setSelectedIndex((prev) => (prev + 1) % itemCount);
                }
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (itemCount > 0) {
                  setSelectedIndex((prev) => (prev - 1 + itemCount) % itemCount);
                }
              } else if (e.key === 'Enter') {
                e.preventDefault();
                executeSelection(selectedIndex);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder={
              mode === 'palette'
                ? 'Type a command (e.g. Split Vertical, Format, Terminal, Shortcuts)...'
                : 'Jump to workspace file (supports path:line, e.g. main.js:12)...'
            }
            className="min-w-0 flex-1 bg-transparent font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close overlay"
            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-72 overflow-y-auto p-1.5">
          {mode === 'palette' ? (
            rankedCommands.length > 0 ? (
              rankedCommands.map((cmd, idx) => {
                const isSelected = idx === selectedIndex;
                const chord = cmd.shortcutId ? shortcuts[cmd.shortcutId] : null;
                return (
                  <button
                    key={cmd.id}
                    type="button"
                    data-testid={`studio-palette-cmd-${cmd.id}`}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => executeSelection(idx)}
                    className={cn(
                      'flex w-full items-center justify-between gap-3 rounded-locus-sm px-2.5 py-2 text-left text-xs transition',
                      isSelected
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]',
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                        {cmd.category}
                      </span>
                      <span className="truncate font-medium">{cmd.label}</span>
                    </div>
                    {chord ? (
                      <kbd className="shrink-0 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                        {formatChordForDisplay(chord)}
                      </kbd>
                    ) : null}
                  </button>
                );
              })
            ) : (
              <p className="px-3 py-6 text-center text-xs text-[var(--text-muted)]">
                No matching commands.
              </p>
            )
          ) : rankedFiles.length > 0 ? (
            rankedFiles.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={item.path}
                  type="button"
                  data-testid={`studio-quick-open-file-${item.path}`}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => executeSelection(idx)}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-locus-sm px-2.5 py-2 text-left font-mono text-xs transition',
                    isSelected
                      ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-primary)]'
                      : 'text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]',
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <FileCode2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.path}</span>
                  </span>
                  {item.targetLine ? (
                    <span className="shrink-0 text-[10px] tabular-nums text-[var(--text-muted)]">
                      :{item.targetLine}
                    </span>
                  ) : null}
                </button>
              );
            })
          ) : (
            <p className="px-3 py-6 text-center text-xs text-[var(--text-muted)]">
              No workspace files match "{query}".
            </p>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 font-mono text-[10px] text-[var(--text-muted)]">
          <span>↑↓ Navigate · Enter Select · Esc Close</span>
          <span className="tabular-nums">{itemCount} results</span>
        </div>
      </div>
    </div>
  );
}

export interface StudioShortcutsModalProps {
  shortcuts: StudioShortcutMap;
  onUpdateBinding: (id: StudioShortcutId, chord: string) => void;
  onResetDefaults: () => void;
  onClose: () => void;
}

export function StudioShortcutsModal({
  shortcuts,
  onUpdateBinding,
  onResetDefaults,
  onClose,
}: StudioShortcutsModalProps) {
  const [recordingId, setRecordingId] = useState<StudioShortcutId | null>(null);
  const [conflict, setConflict] = useState<{
    id: StudioShortcutId;
    chord: string;
    check: ShortcutConflictCheck;
  } | null>(null);

  useEffect(() => {
    if (!recordingId) return;
    const handleCapture = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setRecordingId(null);
        setConflict(null);
        return;
      }
      const chord = normalizeKeyEventToChord(e);
      if (!chord) return;
      const check = detectShortcutConflict(recordingId, chord, shortcuts);
      if (check.kind !== 'none') {
        setConflict({ id: recordingId, chord, check });
        return;
      }
      onUpdateBinding(recordingId, chord);
      setRecordingId(null);
      setConflict(null);
    };
    window.addEventListener('keydown', handleCapture, true);
    return () => window.removeEventListener('keydown', handleCapture, true);
  }, [recordingId, shortcuts, onUpdateBinding]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Configure Code Studio Keyboard Shortcuts"
      data-testid="studio-shortcuts-modal"
      onClick={onClose}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape' && !recordingId) {
          e.preventDefault();
          onClose();
        }
      }}
      className="locus-overlay-safe fixed inset-0 z-[75] flex items-center justify-center bg-black/60 p-3 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[82dvh] w-full max-w-2xl flex-col overflow-hidden rounded-locus-sm border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3">
          <div className="flex items-center gap-2">
            <Keyboard
              className="h-4 w-4 text-[var(--accent-primary)]"
              aria-hidden="true"
            />
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Code Studio Keyboard Shortcuts
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Conflict-guarded against browser chords (Ctrl/Cmd+P, W, T) and Batchify Player keys (Shift+S, Space, J/K/L).
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="studio-shortcuts-reset-btn"
              onClick={() => {
                onResetDefaults();
                setRecordingId(null);
                setConflict(null);
              }}
              className="inline-flex h-7 items-center gap-1 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11px] font-medium text-[var(--text-secondary)] whitespace-nowrap hover:text-[var(--text-primary)]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Reset Defaults</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close shortcuts dialog"
              className="rounded-locus-xs p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {conflict ? (
          <div
            role="alert"
            data-testid="studio-shortcut-conflict-banner"
            className="flex items-start gap-2 border-b border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-800 [[data-mode=extra-dark]_&]:text-amber-200"
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              <strong>{formatChordForDisplay(conflict.chord)}</strong> rejected:{' '}
              {conflict.check.message}
            </span>
          </div>
        ) : null}

        <div className="min-h-0 flex-1 divide-y divide-[var(--border-subtle)] overflow-y-auto px-4">
          {STUDIO_SHORTCUT_DEFINITIONS.map((def) => {
            const isRecording = recordingId === def.id;
            const currentChord = shortcuts[def.id];
            return (
              <div
                key={def.id}
                className="flex items-center justify-between gap-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[var(--text-primary)]">
                    {def.label}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {def.description}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid={`studio-shortcut-bind-${def.id}`}
                  onClick={() => {
                    setConflict(null);
                    setRecordingId(isRecording ? null : def.id);
                  }}
                  className={cn(
                    'inline-flex h-8 min-w-[118px] shrink-0 items-center justify-center gap-1.5 rounded-locus-sm border px-2.5 font-mono text-[11px] font-medium transition whitespace-nowrap',
                    isRecording
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-strong)]',
                  )}
                >
                  {isRecording ? (
                    <span>Press keys…</span>
                  ) : (
                    <>
                      <span>{formatChordForDisplay(currentChord)}</span>
                      {currentChord !== def.defaultChord ? (
                        <Check className="h-3 w-3 text-emerald-500" aria-hidden="true" />
                      ) : null}
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 font-mono text-[10px] text-[var(--text-muted)]">
          Click any shortcut to record a new combination. Press Esc to cancel recording.
        </div>
      </div>
    </div>
  );
}
