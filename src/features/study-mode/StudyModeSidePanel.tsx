import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { formatClockTime } from '@/lib/musicUtils';
import {
  STUDY_MODULE_MAP,
  STUDY_MODULES,
  type StudyModuleId,
} from '@/features/study-mode/studyModeUtils';
import type {
  StudyPanelBatchTarget,
  StudyPanelLibraryTarget,
} from '@/features/study-mode/StudySidePanelContext';
import { cn } from '@/lib/utils';

const MODULE_ROUTES: Record<StudyModuleId, string> = {
  batchify: '/batches',
  library: '/library',
  tools: '/tools',
  tasks: '/tasks',
  'ai-studio': '/ai-studio',
  music: '/music',
  revision: '/revision',
  analytics: '/analytics',
};

export interface StudyModeSidePanelProps {
  open: boolean;
  activeModule: StudyModuleId;
  allowedModules: StudyModuleId[];
  panelWidth: number;
  batchTarget: StudyPanelBatchTarget | null;
  libraryTarget: StudyPanelLibraryTarget | null;
  tasksSubView: 'tasks' | 'concept-board' | 'sticky-walls';
  toolTarget: string | undefined;
  onSelectModule: (moduleId: StudyModuleId) => void;
  onResizeWidth: (width: number) => void;
  onClose: () => void;
}

export function StudyModeSidePanel({
  open,
  activeModule,
  allowedModules,

  batchTarget,
  libraryTarget,
  tasksSubView,
  toolTarget,
  onSelectModule,

  onClose,
}: StudyModeSidePanelProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      setDropdownOpen(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (dropdownOpen) {
          setDropdownOpen(false);
        } else {
          onClose();
        }
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (dropdownRef.current && !dropdownRef.current.contains(target)) {
        setDropdownOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open, dropdownOpen, onClose]);

  const iframeSrc = useMemo(() => {
    const baseRoute = MODULE_ROUTES[activeModule];
    const params = new URLSearchParams({ embed: 'sidebar' });

    if (activeModule === 'batchify' && batchTarget?.batchId) {
      if (batchTarget.videoId) {
        params.set('v', batchTarget.videoId);
      }
      if (typeof batchTarget.timestampSec === 'number') {
        params.set('t', String(Math.floor(batchTarget.timestampSec)));
      }
      return `/batches/${encodeURIComponent(batchTarget.batchId)}?${params.toString()}`;
    }

    if (activeModule === 'library' && libraryTarget?.materialId) {
      params.set('materialId', libraryTarget.materialId);
      if (typeof libraryTarget.page === 'number') {
        params.set('page', String(libraryTarget.page));
      }
      return `/library?${params.toString()}`;
    }

    if (activeModule === 'tools') {
      params.set('tool', toolTarget ?? 'flashcards');
      return `/tools?${params.toString()}`;
    }

    if (activeModule === 'tasks' && tasksSubView === 'sticky-walls') {
      return `/sticky-walls?${params.toString()}`;
    }

    return `${baseRoute}?${params.toString()}`;
  }, [activeModule, batchTarget, libraryTarget, toolTarget, tasksSubView]);

  const [visited, remember] = useState<Partial<Record<StudyModuleId, string>>>({});
  useEffect(() => {
    if (open) remember((prev) => ({ ...prev, [activeModule]: iframeSrc }));
  }, [activeModule, iframeSrc, open]);

  if (!open) return null;

  const activeMeta = STUDY_MODULE_MAP[activeModule];
  const switcherOptions = STUDY_MODULES.filter((m) => allowedModules.includes(m.id));

  return (
    <>
      {/* Tablet / Mobile Overlay Backdrop */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className="fixed inset-0 z-30 bg-black/55 backdrop-blur-xs lg:hidden"
      />

      <aside
        data-testid="study-mode-side-panel"
        aria-label={`${activeMeta.label} side panel`}
        style={{ ['--panel-width' as string]: 'clamp(340px,38vw,480px)' }}
        className={cn(
          // Mobile (< 768px): Full-height bottom sheet
          'fixed inset-x-0 bottom-0 z-40 flex h-[100dvh] flex-col rounded-t-locus-lg border-t border-[var(--border-strong)] bg-[var(--bg-canvas)] shadow-2xl',
          // Tablet (768..1023px): Adaptive right-docked overlay drawer
          'md:inset-y-0 md:right-0 md:left-auto md:h-dvh md:w-[var(--panel-width)] md:rounded-none md:border-t-0 md:border-l',
          // Desktop (>= 1024px): full-height edge-docked push column
          'lg:relative lg:z-20 lg:h-dvh lg:w-[var(--panel-width)] lg:shrink-0 lg:shadow-none',
        )}
      >
        {/* Mobile Bottom Sheet Top Drag Handle */}
        <div className="flex justify-center pt-2.5 pb-1 md:hidden">
          <span className="h-1 w-10 rounded-full bg-[var(--border-strong)]" />
        </div>

        {/* Chrome-Style Panel Header */}
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
          {/* Left: Allowed-Module Dropdown Switcher */}
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <div ref={dropdownRef} className="relative min-w-0">
              <button
                type="button"
                data-testid="side-panel-module-switcher"
                onClick={() => setDropdownOpen((prev) => !prev)}
                aria-expanded={dropdownOpen}
                className="inline-flex min-h-[34px] max-w-full items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap transition hover:border-[var(--accent-border)]"
              >
                <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--accent-primary)]" />
                <span className="truncate">{activeMeta.label}</span>
                <ChevronDown
                  className={cn(
                    'h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform',
                    dropdownOpen && 'rotate-180',
                  )}
                  aria-hidden="true"
                />
              </button>

              {dropdownOpen ? (
                <div
                  data-testid="side-panel-module-menu"
                  className="absolute top-full left-0 z-50 mt-1.5 w-60 rounded-locus-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-1.5 shadow-2xl backdrop-blur-xl"
                >
                  {switcherOptions.map((mod) => {
                    const isActive = mod.id === activeModule;
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        data-testid={`side-panel-switch-${mod.id}`}
                        onClick={() => {
                          onSelectModule(mod.id);
                          setDropdownOpen(false);
                        }}
                        className={cn(
                          'flex w-full flex-col rounded-locus-sm px-3 py-2 text-left transition',
                          isActive
                            ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
                        )}
                      >
                        <span className="text-xs font-semibold">{mod.label}</span>
                        <span className="truncate text-[10px] text-[var(--text-muted)]">
                          {mod.description}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </div>

          {/* Right: Close Button */}
          <PanelTimer />
          <button
            type="button"
            data-testid="side-panel-close-btn"
            onClick={onClose}
            aria-label="Close side panel"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        {/* Real Same-Origin Iframe Viewport (Genuine Responsive Media Queries) */}
        <div className="relative min-h-0 flex-1 overflow-hidden bg-[var(--bg-canvas)]">
          {allowedModules
            .filter((k) => k === activeModule || visited[k])
            .map((k) => (
              <iframe
                key={k}
                hidden={k !== activeModule}
                data-testid="study-side-panel-iframe"
                src={k === activeModule ? iframeSrc : visited[k]}
                title={STUDY_MODULE_MAP[k].label}
                className={cn('h-full w-full border-0 bg-transparent')}
              />
            ))}
        </div>
      </aside>
    </>
  );
}
function PanelTimer() {
  const left = usePomodoroStore((s) => s.timeLeftSec);
  return <span className="shrink-0 text-sm tabular-nums">Focus · {formatClockTime(left)}</span>;
}
