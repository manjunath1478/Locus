import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, FileCode2, FileText, Link2 } from 'lucide-react';
import { pushSmartToast } from '@/components/ui/SmartToast';
import {
  exportBatchesJson,
  exportBatchesMarkdown,
  exportBatchesUrlList,
  type BatchExportEntry,
} from '@/lib/batchExport';
import { cn } from '@/lib/utils';
import { useThemeStore } from '@/stores/useThemeStore';
import { playThemeSfx } from '@/theme/sfx';

export interface PlaylistExportMenuProps {
  entries: BatchExportEntry[];
  scopeName: string;
  label?: string;
  compact?: boolean;
  className?: string;
}

export function PlaylistExportMenu({
  entries,
  scopeName,
  label = 'Export',
  compact = false,
  className,
}: PlaylistExportMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const sfxOn = useThemeStore((s) => s.sfxOn);

  const totalVideos = entries.reduce((sum, e) => sum + e.videos.length, 0);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (ev: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(ev.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const runExport = (format: 'json' | 'md' | 'urls') => {
    if (entries.length === 0) return;
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
    let filename = '';
    if (format === 'json') {
      filename = exportBatchesJson(scopeName, entries);
    } else if (format === 'md') {
      filename = exportBatchesMarkdown(scopeName, entries);
    } else {
      filename = exportBatchesUrlList(scopeName, entries);
    }
    setOpen(false);
    if (filename) {
      pushSmartToast(
        `Exported ${totalVideos} ${totalVideos === 1 ? 'lecture' : 'lectures'} (${filename})`,
        'info',
      );
    }
  };

  return (
    <div ref={containerRef} className={cn('relative inline-flex shrink-0 whitespace-nowrap', className)}>
      <button
        type="button"
        disabled={entries.length === 0}
        aria-expanded={open}
        aria-haspopup="menu"
        data-testid="playlist-export-menu-trigger"
        onClick={() => {
          playThemeSfx(effectiveTheme, 'tap', sfxOn);
          setOpen((prev) => !prev);
        }}
        className={cn(
          'inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-glass)] px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-[var(--text-secondary)] backdrop-blur-md transition hover:border-[var(--accent-border)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]',
          compact && 'px-2.5',
        )}
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
        <ChevronDown
          className={cn(
            'h-3 w-3 shrink-0 transition-transform duration-150',
            open && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Playlist export formats"
          className="glass-card !absolute top-[calc(100%+6px)] right-0 z-50 w-56 rounded-locus-md border border-[var(--border-strong)] p-1.5 shadow-2xl sm:right-0 sm:left-auto"
        >
          <div className="px-2.5 py-1.5 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
            Full export · {totalVideos} {totalVideos === 1 ? 'video' : 'videos'}
          </div>

          <button
            type="button"
            role="menuitem"
            data-testid="export-playlist-json"
            onClick={() => runExport('json')}
            className="flex w-full items-center gap-2.5 rounded-locus-sm px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-pill-track)]"
          >
            <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>JSON Backup (.json)</span>
          </button>

          <button
            type="button"
            role="menuitem"
            data-testid="export-playlist-md"
            onClick={() => runExport('md')}
            className="flex w-full items-center gap-2.5 rounded-locus-sm px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-pill-track)]"
          >
            <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>Syllabus Markdown (.md)</span>
          </button>

          <button
            type="button"
            role="menuitem"
            data-testid="export-playlist-urls"
            onClick={() => runExport('urls')}
            className="flex w-full items-center gap-2.5 rounded-locus-sm px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-pill-track)]"
          >
            <Link2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>YouTube URL List (.txt)</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
