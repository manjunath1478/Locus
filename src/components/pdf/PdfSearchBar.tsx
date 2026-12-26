import { useEffect, useRef } from 'react';
import { ChevronDown, ChevronUp, Loader2, Search, X } from 'lucide-react';

export interface PdfSearchBarProps {
  query: string;
  onQueryChange: (q: string) => void;
  totalMatches: number;
  activeIndex: number; // 0-based
  searching?: boolean;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
}

export function PdfSearchBar({
  query,
  onQueryChange,
  totalMatches,
  activeIndex,
  searching = false,
  onPrev,
  onNext,
  onClose,
}: PdfSearchBarProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const displayCount =
    totalMatches > 0 ? `${activeIndex + 1} / ${totalMatches}` : query.trim() ? '0 / 0' : '';

  return (
    <div
      role="search"
      aria-label="Search inside PDF"
      data-testid="pdf-search-bar"
      className="flex items-center gap-1.5 rounded-locus-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-1.5 shadow-xl backdrop-blur-xl"
    >
      <Search className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          } else if (e.key === 'Enter') {
            e.preventDefault();
            if (e.shiftKey) onPrev();
            else onNext();
          }
        }}
        placeholder="Find in PDF..."
        data-testid="pdf-search-input"
        className="w-36 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none sm:w-48"
      />

      {searching ? (
        <Loader2
          className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--accent-primary)]"
          aria-hidden="true"
        />
      ) : displayCount ? (
        <span
          data-testid="pdf-search-count"
          className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-muted)]"
        >
          {displayCount}
        </span>
      ) : null}

      <div className="flex items-center gap-0.5 border-l border-[var(--border-subtle)] pl-1">
        <button
          type="button"
          onClick={onPrev}
          disabled={totalMatches === 0}
          aria-label="Previous match"
          title="Previous match (Shift+Enter)"
          className="inline-flex h-7 w-7 items-center justify-center rounded-locus-sm text-[var(--text-secondary)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)] disabled:opacity-35"
        >
          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={totalMatches === 0}
          aria-label="Next match"
          title="Next match (Enter)"
          className="inline-flex h-7 w-7 items-center justify-center rounded-locus-sm text-[var(--text-secondary)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)] disabled:opacity-35"
        >
          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close search"
          data-testid="pdf-search-close"
          className="inline-flex h-7 w-7 items-center justify-center rounded-locus-sm text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
