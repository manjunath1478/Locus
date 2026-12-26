import {
  lazy,
  Suspense,
  useEffect,
  useState,
  type ComponentType,
} from 'react';
import { motion } from 'framer-motion';
import { useNavigate, useSearch } from '@tanstack/react-router';
import {
  ArrowLeft,
  CheckCircle2,
  GitBranch,
  Layers,
  Loader2,
  PenTool,
  Sigma,
  Target,
  type LucideIcon,
} from 'lucide-react';
import { FlowButton } from '@/components/ui/FlowButton';
import { cn } from '@/lib/utils';
import { useThemeStore } from '@/stores/useThemeStore';

import { useUniverseStore } from '@/stores/useUniverseStore';

import { playThemeSfx } from '@/theme/sfx';
import type { ToolType } from '@/types/database';

const LazyWhiteboard = lazy(() => import('@/pages/tools/Whiteboard'));
const LazyFlashcards = lazy(() => import('@/pages/tools/Flashcards'));
const LazyQuizBuilder = lazy(() => import('@/pages/tools/QuizBuilder'));
const LazyMindMaps = lazy(() => import('@/pages/tools/MindMaps'));
const LazyGoals = lazy(() => import('@/pages/tools/Goals'));
const LazyFormulaSheets = lazy(() => import('@/pages/tools/FormulaSheets'));

interface ToolCatalogItem {
  id: ToolType;
  label: string;
  unit: string;
  icon: LucideIcon;
  Component: ComponentType;
}

const TOOL_CATALOG: readonly ToolCatalogItem[] = [
  {
    id: 'flashcards',
    label: 'Flashcards',
    unit: 'cards',
    icon: Layers,
    Component: LazyFlashcards,
  },
  {
    id: 'formulas',
    label: 'Formula Sheets',
    unit: 'sheets',
    icon: Sigma,
    Component: LazyFormulaSheets,
  },
  {
    id: 'quizzes',
    label: 'Quiz Builder',
    unit: 'quizzes',
    icon: CheckCircle2,
    Component: LazyQuizBuilder,
  },
  {
    id: 'goals',
    label: 'Goals',
    unit: 'goals',
    icon: Target,
    Component: LazyGoals,
  },
  {
    id: 'mindmaps',
    label: 'Mind Maps',
    unit: 'nodes',
    icon: GitBranch,
    Component: LazyMindMaps,
  },
  {
    id: 'whiteboard',
    label: 'Whiteboard',
    unit: 'strokes',
    icon: PenTool,
    Component: LazyWhiteboard,
  },
];

export interface ToolsPageProps {
  embeddedTool?: ToolType | null;
  embedded?: boolean;
}

export default function ToolsPage({ embeddedTool, embedded = false }: ToolsPageProps = {}) {
  const search = useSearch({ strict: false }) as { tool?: string };
  const navigate = useNavigate();
  const [localTool, setLocalTool] = useState<ToolType | null>(embeddedTool ?? null);
  useEffect(() => {
    if (embeddedTool !== undefined) setLocalTool(embeddedTool);
  }, [embeddedTool]);
  const activeToolId = embedded ? localTool : search.tool;
  function setActiveToolId(tool: ToolType | null) {
    if (embedded) setLocalTool(tool);
    else void navigate({ to: '/tools', replace: true, search: { tool: tool ?? undefined } });
  }

  const activeUniverse = useUniverseStore((s) => s.activeUniverse);

  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const sfxOn = useThemeStore((s) => s.sfxOn);

  const activeTool = TOOL_CATALOG.find((t) => t.id === activeToolId) ?? TOOL_CATALOG[0]!;
  const ActiveToolComponent = activeTool.Component;

  return (
    <div
      className={
        embedded ? 'mx-auto w-full space-y-5 px-3.5 pt-4 pb-8' : 'workspace-page space-y-6'
      }
    >
      {/* Minimal Header */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {!embedded ? (
            <FlowButton
              variant="ghost"
              size="sm"
              onClick={() => {
                if (window.history.state?.__TSR_index > 0) window.history.back();
                else void navigate({ to: activeUniverse === 'batchify' ? '/batches' : '/' });
                playThemeSfx(effectiveTheme, 'tap', sfxOn);
              }}
              aria-label="Back"
              leadingIcon={<ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />}
              className="w-9"
            />
          ) : null}
          <div className="flex items-baseline gap-3">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-3xl">
              {activeTool ? activeTool.label : 'Study tools'}
            </h1>
            <span className="text-xs text-[var(--text-muted)]">
              {activeUniverse === 'batchify' ? 'Batchify' : 'LOCUS'} &amp; Shared
            </span>
          </div>
        </div>
      </header>

      <nav aria-label="Switch study tool" className="flex flex-wrap gap-1.5 pb-1">
        {TOOL_CATALOG.map((tool) => {
          const Icon = tool.icon;
          const isActive = tool.id === activeTool.id;
          return (
            <motion.button
              key={tool.id}
              type="button"
              data-testid={`tool-tab-${tool.id}`}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => {
                setActiveToolId(tool.id);
                playThemeSfx(effectiveTheme, 'tap', sfxOn);
              }}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.95 }}
              className={cn(
                'inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-locus-sm border px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition',
                isActive
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)] shadow-[0_0_0_1px_var(--accent-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-glass)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{tool.label}</span>
            </motion.button>
          );
        })}
      </nav>
      <div className="relative min-w-0">
        <Suspense
          fallback={
            <div className="glass-card flex min-h-[420px] flex-col items-center justify-center rounded-locus-lg p-10 text-center opacity-80 ring-1 ring-[var(--border-subtle)]">
              <Loader2
                className="mx-auto mb-3 h-5 w-5 animate-spin text-[var(--accent-primary)]"
                aria-hidden="true"
              />
              <span className="text-sm text-[var(--text-muted)]">Loading {activeTool.label}...</span>
            </div>
          }
        >
          <div className={cn(
            'glass-card min-h-[420px] rounded-locus-lg overflow-hidden relative',
            'ring-1 ring-transparent transition-all duration-300',
            'hover:shadow-[0_20px_60px_color-mix(in_srgb,var(--accent-primary)_18%,transparent)]',
          )}>
            {ActiveToolComponent ? <ActiveToolComponent /> : null}
            {/* Accent glow ring on the active tool stage */}
            <div className="pointer-events-none absolute inset-0 rounded-locus-lg ring-1 ring-[var(--accent-primary)]/30 transition-opacity duration-300" aria-hidden="true" />
          </div>
        </Suspense>
      </div>
    </div>
  );
}
