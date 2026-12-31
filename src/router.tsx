import { AISideDrawer } from '@/components/ai-drawer';
import { CloneStudy } from '@/components/power/StudyShare';
import {CelebrationEngine} from '@/components/celebrations/CelebrationEngine'
import {PowerLayer} from '@/components/power/PowerLayer'
import { lazy, Suspense, type ReactNode } from 'react';
import { SectionErrorBoundary } from '@/components/ui/SectionErrorBoundary';
import {
  createRootRoute,
  createRoute,
  createRouter,
  redirect,
  type ErrorComponentProps,
} from '@tanstack/react-router';
import { Loader2 } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';

const LazyLandingPage = lazy(() => import('@/pages/Landing'));
const LazyAuthPage = lazy(() => import('@/pages/Auth'));
const LazyDashboardPage = lazy(() => import('@/pages/Dashboard'));
const LazyBatchesPage = lazy(() => import('@/pages/Batches'));
const LazyDsaSheetsPage = lazy(() => import('@/pages/DsaSheetsPage'));
const LazyBatchPlayerPage = lazy(() => import('@/pages/BatchPlayer'));
const LazyBatchRoadmapPage = lazy(() => import('@/pages/BatchRoadmapPage'));
const LazyBatchCodeStudioPage = lazy(() => import('@/pages/BatchCodeStudioPage'));
const LazyGlobalCodeStudioPage = lazy(() => import('@/pages/GlobalCodeStudioPage'));
const LazyLibraryPage = lazy(() => import('@/pages/Library'));
const LazyRevisionQueuePage = lazy(() => import('@/pages/RevisionQueue'));
const LazyFocusPage = lazy(() => import('@/pages/Focus'));
const LazyStudyModePage = lazy(() => import('@/pages/StudyMode'));
const LazyMusicPage = lazy(() => import('@/pages/Music'));
const LazyTasksPage = lazy(() => import('@/pages/Tasks'));
const LazyStickyWallsPage = lazy(() => import('@/pages/StickyWalls'));
const LazyStudyPlannerPage = lazy(() => import('@/pages/StudyPlanner'));
const LazyHabitTrackerPage = lazy(() => import('@/pages/HabitTracker'));
const LazyAnalyticsPage = lazy(() => import('@/pages/Analytics'));
const LazyAIStudioPage = lazy(() => import('@/pages/AIStudio'));
const LazyToolsPage = lazy(() => import('@/pages/Tools'));
const LazySettingsPage = lazy(() => import('@/pages/Settings'));
const LazyNotificationsPage = lazy(() => import('@/pages/Notifications'));
const LazyThemeCreatorPage = lazy(() => import('@/pages/ThemeCreator'));
const LazyDeskDisplayPage = lazy(() => import('@/pages/DeskDisplay'));

function RouteSuspense({ children }: { children: ReactNode }) {
  return (
    <SectionErrorBoundary>
      <Suspense
        fallback={
          <div className="flex min-h-[50dvh] w-full items-center justify-center text-sm text-[var(--text-muted)]">
            <Loader2
              className="mr-2.5 h-4 w-4 animate-spin text-[var(--accent-primary)]"
              aria-hidden="true"
            />
            <span>Loading module...</span>
          </div>
        }
      >
        {children}
      </Suspense>
    </SectionErrorBoundary>
  );
}

function RootErrorFallback({ error }: ErrorComponentProps) {
  const message =
    error instanceof Error && error.message
      ? error.message
      : 'An unexpected hiccup interrupted this view.';
  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

  return (
    <main className="flex min-h-dvh w-full items-center justify-center bg-[var(--bg-canvas)] px-6 text-[var(--text-primary)]">
      <div className="glass-card max-w-md rounded-locus-lg p-7 text-center">
        <h1 className="font-display text-2xl font-semibold">
          {isOffline ? 'You’re offline right now' : 'This view hit a snag'}
        </h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          Your notes, courses, and streak are safely stored locally on this device. Reload to pick
          right back up, or jump to your Dashboard.
        </p>
        <p className="mt-2 line-clamp-2 font-mono text-xs text-[var(--text-muted)]">{message}</p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="locus-accent-btn inline-flex min-h-[44px] items-center justify-center rounded-locus-sm px-5 py-2.5 text-sm font-semibold"
          >
            Reload LOCUS
          </button>
          <a
            href="/"
            className="inline-flex min-h-[44px] items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-border)]"
          >
            Go to Dashboard
          </a>
        </div>
      </div>
    </main>
  );
}

function RootNotFoundFallback() {
  return (
    <main className="flex min-h-[70dvh] w-full items-center justify-center px-6 text-[var(--text-primary)]">
      <div className="glass-card max-w-md rounded-locus-lg p-7 text-center">
        <h1 className="font-display text-2xl font-semibold">Page not found</h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          This link doesn&apos;t exist in your LOCUS workspace. Return to your study dashboard
          to continue.
        </p>
        <a
          href="/"
          className="locus-accent-btn mt-5 inline-flex min-h-[44px] items-center justify-center rounded-locus-sm px-5 py-2.5 text-sm font-semibold"
        >
          Go to Dashboard
        </a>
      </div>
    </main>
  );
}

const rootRoute = createRootRoute({
  component: () => (
    <>
      <AppShell />
      <CelebrationEngine />
      <PowerLayer />
      <CloneStudy />
      <AISideDrawer />
    </>
  ),
  errorComponent: RootErrorFallback,
  notFoundComponent: RootNotFoundFallback,
});

const welcomeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/welcome',
  component: function WelcomeRouteView() {
    return (
      <RouteSuspense>
        <LazyLandingPage />
      </RouteSuspense>
    );
  },
});

const authRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/auth',
  component: function AuthRouteView() {
    return (
      <RouteSuspense>
        <LazyAuthPage />
      </RouteSuspense>
    );
  },
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: function DashboardRouteView() {
    return (
      <RouteSuspense>
        <LazyDashboardPage />
      </RouteSuspense>
    );
  },
});

const CourseOverview = lazy(() => import('@/pages/CourseOverview'));
const courseOverviewRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/batches/$batchId/overview',
  component: () => (
    <Suspense fallback={<p>Loading course…</p>}>
      <CourseOverview />
    </Suspense>
  ),
});
const batchesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/batches',
  component: function BatchesRouteView() {
    return (
      <RouteSuspense>
        <LazyBatchesPage />
      </RouteSuspense>
    );
  },
});

interface DsaSheetsSearch {
  sheet?: string;
  problem?: string;
}

const dsaSheetsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/batches/sheets',
  validateSearch: (search: Record<string, unknown>): DsaSheetsSearch => ({
    sheet:
      typeof search.sheet === 'string' && search.sheet.trim().length > 0
        ? search.sheet.trim()
        : undefined,
    problem:
      typeof search.problem === 'string' && search.problem.trim().length > 0
        ? search.problem.trim()
        : undefined,
  }),
  component: function DsaSheetsRouteView() {
    return (
      <RouteSuspense>
        <LazyDsaSheetsPage />
      </RouteSuspense>
    );
  },
});

interface BatchDetailSearch {
  kit?: string;
  v?: string;
  t?: number;
  autoplay?: boolean;
}

const batchDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/batches/$batchId',
  validateSearch: (search: Record<string, unknown>): BatchDetailSearch => {
    const rawV = search.v;
    const rawT = search.t;
    const parsedT =
      rawT !== undefined && rawT !== '' && Number.isFinite(Number(rawT))
        ? Math.max(0, Math.floor(Number(rawT)))
        : undefined;
    return {
      v: typeof rawV === 'string' && rawV.trim().length > 0 ? rawV : undefined,
      t: parsedT,
      kit: typeof search.kit === 'string' ? search.kit : undefined,
      autoplay:
        search.autoplay === true || search.autoplay === '1' || search.autoplay === 1
          ? true
          : undefined,
    };
  },
  component: function BatchDetailRouteView() {
    return (
      <RouteSuspense>
        <LazyBatchPlayerPage />
      </RouteSuspense>
    );
  },
});

interface BatchStudioSearch {
  challenge?: boolean;
  v?: string;
}

const batchRoadmapRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/batches/$batchId/roadmap',
  component: function BatchRoadmapRouteView() {
    return (
      <RouteSuspense>
        <LazyBatchRoadmapPage />
      </RouteSuspense>
    );
  },
});

const batchCodeStudioRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/batches/$batchId/studio',
  validateSearch: (search: Record<string, unknown>): BatchStudioSearch => {
    const rawV = search.v;
    return {
      challenge: search.challenge === true || search.challenge === 'true',
      v: typeof rawV === 'string' && rawV.trim().length > 0 ? rawV : undefined,
    };
  },
  component: function BatchCodeStudioRouteView() {
    return (
      <RouteSuspense>
        <LazyBatchCodeStudioPage />
      </RouteSuspense>
    );
  },
});

interface GlobalCodeStudioSearch {
  batchId?: string;
  v?: string;
}

const globalCodeStudioRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/code-studio',
  validateSearch: (search: Record<string, unknown>): GlobalCodeStudioSearch => {
    const rawBatchId = search.batchId;
    const rawV = search.v;
    return {
      batchId:
        typeof rawBatchId === 'string' && rawBatchId.trim().length > 0
          ? rawBatchId.trim()
          : undefined,
      v: typeof rawV === 'string' && rawV.trim().length > 0 ? rawV : undefined,
    };
  },
  component: function GlobalCodeStudioRouteView() {
    return (
      <RouteSuspense>
        <LazyGlobalCodeStudioPage />
      </RouteSuspense>
    );
  },
});

interface LibrarySearch {
  materialId?: string;
  page?: number;
}

const libraryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/library',
  validateSearch: (search: Record<string, unknown>): LibrarySearch => {
    const rawId = search.materialId;
    const rawPage = search.page;
    const parsedPage =
      rawPage !== undefined && rawPage !== '' && Number.isFinite(Number(rawPage))
        ? Math.max(1, Math.floor(Number(rawPage)))
        : undefined;
    return {
      materialId: typeof rawId === 'string' && rawId.trim().length > 0 ? rawId : undefined,
      page: parsedPage,
    };
  },
  component: function LibraryRouteView() {
    return (
      <RouteSuspense>
        <LazyLibraryPage />
      </RouteSuspense>
    );
  },
});

const revisionRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/revision',
  component: function RevisionRouteView() {
    return (
      <RouteSuspense>
        <LazyRevisionQueuePage />
      </RouteSuspense>
    );
  },
});

const focusRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/focus',
  component: function FocusRouteView() {
    return (
      <RouteSuspense>
        <LazyFocusPage />
      </RouteSuspense>
    );
  },
});

export interface StudyRouteSearch {
  intention?: string;
  duration?: number;
}

function validateStudyRouteSearch(search: Record<string, unknown>): StudyRouteSearch {
  const rawIntention = search.intention;
  const rawDuration = search.duration;
  const parsedDuration =
    rawDuration !== undefined &&
    rawDuration !== '' &&
    Number.isFinite(Number(rawDuration)) &&
    Number(rawDuration) >= 1
      ? Math.floor(Number(rawDuration))
      : undefined;
  return {
    intention:
      typeof rawIntention === 'string' && rawIntention.trim().length > 0
        ? rawIntention.trim()
        : undefined,
    duration: parsedDuration,
  };
}

const studyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/study',
  validateSearch: validateStudyRouteSearch,
  component: function StudyModeRouteView() {
    return (
      <RouteSuspense>
        <LazyStudyModePage />
      </RouteSuspense>
    );
  },
});

const studyModeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/study-mode',
  validateSearch: validateStudyRouteSearch,
  component: function StudyModeProRouteView() {
    return (
      <RouteSuspense>
        <LazyStudyModePage />
      </RouteSuspense>
    );
  },
});

const musicRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/music',
  component: function MusicRouteView() {
    return (
      <RouteSuspense>
        <LazyMusicPage />
      </RouteSuspense>
    );
  },
});

const tasksRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/tasks',
  component: function TasksRouteView() {
    return (
      <RouteSuspense>
        <LazyTasksPage />
      </RouteSuspense>
    );
  },
});

const stickyWallsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/sticky-walls',
  component: function StickyWallsRouteView() {
    return (
      <RouteSuspense>
        <LazyStickyWallsPage />
      </RouteSuspense>
    );
  },
});

const plannerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/planner',
  validateSearch: (search: Record<string, unknown>): { date?: string; add?: boolean } => ({
    date:
      typeof search.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(search.date)
        ? search.date
        : undefined,
    add: search.add === true || undefined,
  }),
  component: function StudyPlannerRouteView() {
    return (
      <RouteSuspense>
        <LazyStudyPlannerPage />
      </RouteSuspense>
    );
  },
});

const habitsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/habits',
  component: function HabitTrackerRouteView() {
    return (
      <RouteSuspense>
        <LazyHabitTrackerPage />
      </RouteSuspense>
    );
  },
});

const analyticsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/analytics',
  component: function AnalyticsRouteView() {
    return (
      <RouteSuspense>
        <LazyAnalyticsPage />
      </RouteSuspense>
    );
  },
});

interface AiStudioSearch {
  prompt?: string;
  studyAction?: string;
}

const aiStudioRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/ai-studio',
  validateSearch: (search: Record<string, unknown>): AiStudioSearch => {
    const rawPrompt = search.prompt;
    const rawAction = search.studyAction;
    return {
      prompt:
        typeof rawPrompt === 'string' && rawPrompt.trim().length > 0
          ? rawPrompt.trim()
          : undefined,
      studyAction:
        typeof rawAction === 'string' && rawAction.trim().length > 0
          ? rawAction.trim()
          : undefined,
    };
  },
  component: function AIStudioRouteView() {
    return (
      <RouteSuspense>
        <LazyAIStudioPage />
      </RouteSuspense>
    );
  },
});

const VALID_TOOLS = new Set([
  'whiteboard',
  'flashcards',
  'quizzes',
  'mindmaps',
  'goals',
  'formulas',
]);

interface ToolsSearch {
  tool?: string;
}

const toolsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/tools',
  validateSearch: (search: Record<string, unknown>): ToolsSearch => {
    const rawTool = search.tool;
    return {
      tool: typeof rawTool === 'string' && VALID_TOOLS.has(rawTool) ? rawTool : undefined,
    };
  },
  component: function ToolsRouteView() {
    return (
      <RouteSuspense>
        <LazyToolsPage />
      </RouteSuspense>
    );
  },
});

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings',
  component: function SettingsRouteView() {
    return (
      <RouteSuspense>
        <LazySettingsPage />
      </RouteSuspense>
    );
  },
});

const notificationsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/notifications',
  component: function NotificationsRouteView() {
    return (
      <RouteSuspense>
        <LazyNotificationsPage />
      </RouteSuspense>
    );
  },
});

const themeCreatorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/themes/create',
  validateSearch: (search: Record<string, unknown>): { edit?: string } => ({
    edit: typeof search.edit === 'string' ? search.edit : undefined,
  }),
  component: function ThemeCreatorRouteView() {
    return (
      <RouteSuspense>
        <LazyThemeCreatorPage />
      </RouteSuspense>
    );
  },
});

const standbyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/standby',
  component: function StandByRouteView() {
    return (
      <RouteSuspense>
        <LazyDeskDisplayPage />
      </RouteSuspense>
    );
  },
});

const deskDisplayRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/desk-display',
  beforeLoad: () => {
    throw redirect({ to: '/standby', replace: true });
  },
  component: function DeskDisplayRouteView() {
    return (
      <RouteSuspense>
        <LazyDeskDisplayPage />
      </RouteSuspense>
    );
  },
});

const dashboardAliasRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/dashboard',
  beforeLoad: () => {
    throw redirect({ to: '/', replace: true });
  },
});

const globalCodeStudioAliasRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/code',
  beforeLoad: () => {
    throw redirect({ to: '/code-studio', replace: true });
  },
});

const aiAliasRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/ai',
  beforeLoad: () => {
    throw redirect({ to: '/ai-studio', replace: true });
  },
});

const routeTree = rootRoute.addChildren([
  welcomeRoute,
  authRoute,
  indexRoute,
  dashboardAliasRoute,
  batchesRoute,
  dsaSheetsRoute,
  courseOverviewRoute,
  batchDetailRoute,
  batchRoadmapRoute,
  batchCodeStudioRoute,
  globalCodeStudioRoute,
  globalCodeStudioAliasRoute,
  libraryRoute,
  revisionRoute,
  focusRoute,
  studyRoute,
  studyModeRoute,
  musicRoute,
  tasksRoute,
  stickyWallsRoute,
  plannerRoute,
  habitsRoute,
  analyticsRoute,
  aiStudioRoute,
  aiAliasRoute,
  toolsRoute,
  settingsRoute,
  notificationsRoute,
  themeCreatorRoute,
  standbyRoute,
  deskDisplayRoute,
]);

export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  defaultNotFoundComponent: RootNotFoundFallback,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
