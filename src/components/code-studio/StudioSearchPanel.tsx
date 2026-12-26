import { useMemo, useRef, useState } from 'react';
import { AlertCircle, FileCode2, Search, X } from 'lucide-react';
import { searchWorkspaceFiles } from '@/lib/codeStudioWorkbench';
import type { CodeStudioFile } from '@/lib/codeStudioWorkspace';
import { cn } from '@/lib/utils';

export interface StudioSearchPanelProps {
  files: Record<string, CodeStudioFile>;
  onJumpToMatch: (path: string, line: number, column: number) => void;
  focusSeq?: number;
}

export function StudioSearchPanel({
  files,
  onJumpToMatch,
}: StudioSearchPanelProps) {
  const [query, setQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const result = useMemo(
    () =>
      searchWorkspaceFiles(files, query, {
        caseSensitive,
        wholeWord,
        useRegex,
      }),
    [files, query, caseSensitive, wholeWord, useRegex],
  );

  return (
    <div
      data-testid="studio-search-panel"
      className="flex min-h-0 flex-1 flex-col p-2 text-xs"
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
          Search Files
        </span>
        {query ? (
          <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
            {result.totalMatches} hit{result.totalMatches === 1 ? '' : 's'}
            {result.truncated ? '+' : ''}
          </span>
        ) : null}
      </div>

      <div className="mb-1.5 flex items-center gap-1 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 focus-within:border-[var(--accent-primary)]">
        <Search className="h-3 w-3 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          data-testid="studio-cross-file-search-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
          placeholder="Search workspace..."
          className="h-7 min-w-0 flex-1 bg-transparent font-mono text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
        />
        {query ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* Match Option Toggles */}
      <div className="mb-2 flex items-center gap-1">
        {(
          [
            {
              id: 'case',
              label: 'Aa',
              title: 'Match Case',
              active: caseSensitive,
              toggle: () => setCaseSensitive((p) => !p),
            },
            {
              id: 'word',
              label: 'W',
              title: 'Match Whole Word',
              active: wholeWord,
              toggle: () => setWholeWord((p) => !p),
            },
            {
              id: 'regex',
              label: '.*',
              title: 'Use Regular Expression',
              active: useRegex,
              toggle: () => setUseRegex((p) => !p),
            },
          ] as const
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            data-testid={`studio-search-opt-${opt.id}`}
            title={opt.title}
            aria-pressed={opt.active}
            onClick={opt.toggle}
            className={cn(
              'h-6 rounded border px-2 font-mono text-[10px] font-semibold transition',
              opt.active
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            )}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {result.error ? (
        <div
          role="alert"
          data-testid="studio-search-regex-error"
          className="mb-2 flex items-start gap-1.5 rounded-locus-xs border border-rose-500/35 bg-rose-500/10 p-2 text-[11px] text-rose-600 [[data-mode=extra-dark]_&]:text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{result.error}</span>
        </div>
      ) : null}

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
        {!query ? (
          <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
            Search across all files in this workspace. Click any result to jump straight to that line and column.
          </p>
        ) : result.groups.length === 0 && !result.error ? (
          <p className="text-[11px] text-[var(--text-muted)]">
            No matches found for "{query}".
          </p>
        ) : (
          result.groups.map((group) => (
            <div key={group.path} className="space-y-0.5">
              <div className="flex items-center justify-between gap-1 px-1 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-secondary)]">
                <span className="flex min-w-0 items-center gap-1 truncate">
                  <FileCode2 className="h-3 w-3 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
                  <span className="truncate">{group.path}</span>
                </span>
                <span className="shrink-0 tabular-nums text-[var(--text-muted)]">
                  {group.hits.length}
                </span>
              </div>
              {group.hits.map((hit, idx) => {
                const start = Math.max(0, hit.column - 1);
                const before = hit.lineText.slice(Math.max(0, start - 18), start);
                const matched = hit.lineText.slice(start, start + hit.matchLength);
                const after = hit.lineText.slice(
                  start + hit.matchLength,
                  start + hit.matchLength + 36,
                );
                return (
                  <button
                    key={`${hit.path}:${hit.line}:${hit.column}:${idx}`}
                    type="button"
                    data-testid={`studio-search-hit-${hit.path}-${hit.line}`}
                    onClick={() => onJumpToMatch(hit.path, hit.line, hit.column)}
                    className="flex w-full items-baseline gap-1.5 rounded-locus-xs px-1.5 py-1 text-left font-mono text-[10px] text-[var(--text-secondary)] transition hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
                  >
                    <span className="shrink-0 tabular-nums text-[var(--text-muted)]">
                      {hit.line}:{hit.column}
                    </span>
                    <span className="min-w-0 flex-1 truncate">
                      {before}
                      <mark className="rounded bg-[var(--accent-soft)] px-0.5 font-semibold text-[var(--accent-primary)]">
                        {matched}
                      </mark>
                      {after}
                    </span>
                  </button>
                );
              })}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
