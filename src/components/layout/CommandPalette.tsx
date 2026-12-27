import {useStudyLinks} from '@/lib/studyLinks'
import {queueRequest} from '@/lib/lumi/commandRegistry'
import {useWindowManagerStore as stage,kinds,mobileTabs,names} from '@/stores/useWindowManagerStore'
import {useMedia,icons} from '@/components/stage/controls'
import {useSemanticSearch} from '@/hooks/useSemanticSearch'
import {useOrganizer} from '@/hooks/useOrganizer'
import { useDialogFocus } from '@/hooks/useDialogFocus';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import {
  ArrowRight,
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Clock,
  Compass,
  Film,
  Flame,
  FolderKanban,
  GitBranch,
  Headphones,
  Heart,
  Home,
  Layers,
  Monitor,
  Moon,
  Palette,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  Search,
  Settings,
  Sigma,
  Sliders,
  Sparkles,
  StickyNote,
  Sun,
  Target,
  Timer,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Youtube,
  type LucideIcon,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  filterAndRankCommands,
  parseCommandIntent,
  type CommandCategory,
  type SearchableCommandItem,
} from '@/lib/commandSearch';
import { pushSmartToast } from '@/components/ui/SmartToast';
import { formatSmartDuration } from '@/lib/durationFormat';
import { POMODORO_MODES } from '@/lib/musicUtils';
import { cn, safeJsonParse } from '@/lib/utils';
import { useBatchStore } from '@/stores/useBatchStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { useDeskBotStore } from '@/stores/useDeskBotStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { useMusicStore } from '@/stores/useMusicStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useUniverseStore } from '@/stores/useUniverseStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { playThemeSfx } from '@/theme/sfx';
import { STUDY_THEME_PACKS, SURFACE_FINISHES, THEME_PACKS } from '@/theme/iconRegistry';
import type { ToolType } from '@/types/database';

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

interface ActionableCommand extends SearchableCommandItem {
  icon: LucideIcon;
  accentColor?: string;
  onSelect: () => void;
}

const CATEGORY_ORDER: readonly CommandCategory[] = [
  'Quick Actions',
  'Stage & Layouts',
  'Navigation',
  'Study Tools',
  'Courses & Library',
  'Tasks',
  'Audio & Timer',
  'Workspaces',
  'Appearance',
];

const QUICK_FILTER_CHIPS: ReadonlyArray<{ label: string; query: string }> = [
  { label: 'All', query: '' },
  { label: 'Stage & Layouts', query: 'stage' },
  { label: 'Tools', query: 'tools' },
  { label: 'Timer', query: 'timer' },
  { label: 'Courses', query: 'courses' },
  { label: 'Library', query: 'pdf' },
  { label: 'Themes', query: 'theme' },
];

const RECENT_SEARCHES_KEY = 'locus_cmd_recent_searches_v1';

function readRecentSearches(): string[] {
  if (typeof window === 'undefined') return [];
  return safeJsonParse<string[]>(
    window.localStorage.getItem(RECENT_SEARCHES_KEY) ?? '[]',
    [],
  ).slice(0, 5);
}

function writeRecentSearches(entries: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      RECENT_SEARCHES_KEY,
      JSON.stringify(entries.slice(0, 5)),
    );
  } catch {
    // ignore quota errors
  }
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [recentSearches, setRecentSearches] = useState<string[]>(() =>
    readRecentSearches(),
  );
  const [selectedIndex, setSelectedIndex] = useState(0);
  const dialog = useDialogFocus(open);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const workspaceOrder = useWorkspaceStore((s) => s.workspaceOrder);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const setActiveWorkspace = useWorkspaceStore((s) => s.setActiveWorkspace);

  const activeUniverse = useUniverseStore((s) => s.activeUniverse);
  const switchUniverse = useUniverseStore((s) => s.switchUniverse);

  const batches = useBatchStore((s) => s.batches);
  const batchOrder = useBatchStore((s) => s.batchOrder);

  const materialsById = useLibraryStore((s) => s.materialsById);
  const materialOrder = useLibraryStore((s) => s.materialOrder);
  const setActiveMaterialId = useLibraryStore((s) => s.setActiveMaterialId);

  const tasksById = useCommandStore((s) => s.tasksById);
  const taskOrder = useCommandStore((s) => s.taskOrder);
  const createTask = useCommandStore((s) => s.createTask);

  const pomoIsRunning = usePomodoroStore((s) => s.isRunning);
  const setPomoMode = usePomodoroStore((s) => s.setMode);
  const setCustomTimer = usePomodoroStore((s) => s.setCustomTimer);
  const togglePomoRun = usePomodoroStore((s) => s.toggleRun);
  const startPomo = usePomodoroStore((s) => s.start);
  const resetPomo = usePomodoroStore((s) => s.reset);

  const isMusicPlaying = useMusicStore((s) => s.isPlaying);
  const tracksById = useMusicStore((s) => s.tracksById);
  const trackOrder = useMusicStore((s) => s.trackOrder);
  const toggleMusicPlay = useMusicStore((s) => s.togglePlay);
  const selectTrack = useMusicStore((s) => s.selectTrack);

  const colorMode = useThemeStore((s) => s.colorMode);
  const motionMode = useThemeStore((s) => s.motionMode);
  const setColorMode = useThemeStore((s) => s.setColorMode);
  const switchThemeWithIris = useThemeStore((s) => s.switchThemeWithIris);
  const setSurfaceFinish = useThemeStore((s) => s.setSurfaceFinish);
  const sfxOn = useThemeStore((s) => s.sfxOn);
  const pomodoroAlertsEnabled = useThemeStore((s) => s.pomodoroAlertsEnabled);
  const setPomodoroAlertsEnabled = useThemeStore((s) => s.setPomodoroAlertsEnabled);
  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);

  const recordSearch = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 5);
      writeRecentSearches(next);
      return next;
    });
  };

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      const id = window.setTimeout(() => inputRef.current?.focus(), 20);
      return () => window.clearTimeout(id);
    }
  }, [open]);

  const navigateWithUniverse = (
    to: string,
    targetUniverse?: 'studyvibe' | 'batchify',
    search?: Record<string, string>,
  ) => {
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
    if (targetUniverse && targetUniverse !== activeUniverse) {
      switchUniverse({
        currentPathname: pathname,
        explicitTarget: targetUniverse,
        navigateTo: () => {
          void navigate({ to: to as '/', search: search as never });
        },
      });
    } else {
      void navigate({ to: to as '/', search: search as never });
    }
    onClose();
  };

  const large=useMedia('(min-width:768px)')
  const macros=stage(s=>s.savedPresets)
  const targets=useStudyLinks(open)
  const allCommands = useMemo<ActionableCommand[]>(() => {
    const items: ActionableCommand[] = [];
    const addStage=(label:string,action:()=>void,icon:LucideIcon=FolderKanban)=>items.push({id:'stage-'+label,label,category:'Stage & Layouts',subtitle:large?'Stage & Layouts':'Quick Bottom Sheet',keywords:['stage','layout','panel','window'],priority:15,icon,onSelect:()=>{action();onClose()}})
    const manager=stage.getState()
    for(const kind of large?kinds:mobileTabs){
      addStage(kind==='lumi'?'Ask LUMI':kind==='flashcards'?'Quick Flashcards':'Quick '+names[kind],()=>manager.openSidePanel(kind),icons[kind])
      if(large){
        addStage('Float '+names[kind],()=>manager.openFloatingWindow(kind),icons[kind])
        addStage('Split Screen · '+names[kind],()=>manager.openSplitScreen(kind),icons[kind])
      }
    }
    if(large){
      for(const p of macros){
       addStage(p.name,()=>manager.applyWorkspacePreset(p.id))
       if(p.custom)addStage('Delete setup · '+p.name,()=>manager.deleteCustomPreset(p.id))
      }
      addStage('Close Split',manager.closeSplitScreen)
      addStage('Toggle Side Panel',manager.toggleSidePanel)
    }

    // 1. Core Navigation (both universes — auto-switches seamlessly!)
    const navEntries: Array<{
      id: string;
      label: string;
      subtitle: string;
      to: string;
      universe?: 'studyvibe' | 'batchify';
      icon: LucideIcon;
      keywords: string[];
      badge?: string;
      priority: number;
    }> = [
      {
        id: 'nav-home',
        label: 'Home Dashboard',
        subtitle: 'Daily focus ring, mission tasks, streak & continue learning',
        to: '/',
        universe: 'studyvibe',
        icon: Home,
        keywords: ['dashboard', 'home', 'overview', 'studyvibe', 'start'],
        badge: 'StudyVibe',
        priority: 25,
      },
      {
        id: 'nav-focus',
        label: 'Focus & Study Mode Studio',
        subtitle: 'Chronometer, 15m / 25m / 50m / 1h / 1h 30m sprints & ambient backdrops',
        to: '/study',
        universe: 'studyvibe',
        icon: Timer,
        keywords: ['focus', 'pomodoro', 'timer', 'countdown', 'deep work', 'streak', 'study'],
        badge: 'StudyVibe',
        priority: 24,
      },
      {
        id: 'nav-study-mode',
        label: 'Cinema Study Mode',
        subtitle: 'Full-viewport distraction-free focus clock & ambient backdrops',
        to: '/study',
        icon: Film,
        keywords: ['cinema', 'study mode', 'fullscreen', 'zen', 'strict', 'clock'],
        badge: 'Immersive',
        priority: 23,
      },
      {
        id: 'nav-desk-display',
        label: 'Open StandBy Mode',
        subtitle: 'Fullscreen StandBy Hub, 3-Dial Photo Frame, 3D Flip Clock & E-Ink Paper',
        to: '/standby',
        icon: Monitor,
        keywords: ['standby', 'desk', 'display', 'flip', 'clock', 'eink', 'photo frame', 'oled'],
        badge: 'StandBy',
        priority: 25,
      },
      {
        id: 'nav-batches',
        label: 'Courses & Video Batches',
        subtitle: 'YouTube playlists, custom video player, chapters & lecture notes',
        to: '/batches',
        universe: 'batchify',
        icon: Youtube,
        keywords: ['batches', 'courses', 'batchify', 'youtube', 'lectures', 'video', 'playlist'],
        badge: 'Batchify',
        priority: 24,
      },
      {
        id: 'nav-library',
        label: 'Library & PDF Studio',
        subtitle: 'PDF viewer, highlights, floating reader, markdown notes & exports',
        to: '/library',
        icon: BookOpen,
        keywords: ['library', 'pdf', 'notes', 'documents', 'reader', 'upload', 'highlights'],
        badge: 'Shared',
        priority: 22,
      },
      {
        id: 'nav-tasks',
        label: 'Tasks & Kanban Board',
        subtitle: 'Priorities, Kanban columns, deadlines & AI task import/export',
        to: '/tasks',
        universe: 'studyvibe',
        icon: CheckSquare,
        keywords: ['tasks', 'todo', 'kanban', 'checklist', 'mission', 'import', 'export'],
        badge: 'StudyVibe',
        priority: 22,
      },
      {
        id: 'nav-sticky-walls',
        label: 'Sticky Walls',
        subtitle: 'Freeform visual sticky-note boards with handwriting fonts',
        to: '/sticky-walls',
        universe: 'studyvibe',
        icon: StickyNote,
        keywords: ['sticky', 'notes', 'wall', 'board', 'postit', 'brainstorm'],
        badge: 'StudyVibe',
        priority: 19,
      },
      {
        id: 'nav-ai-studio',
        label: 'AI Study Playground',
        subtitle: 'Chat with AI tutors, explain lectures, generate quizzes & notes',
        to: '/ai-studio',
        universe: 'batchify',
        icon: Sparkles,
        keywords: ['ai', 'tutor', 'chat', 'playground', 'assistant', 'batchify'],
        badge: 'Batchify',
        priority: 21,
      },
      {
        id: 'nav-revision',
        label: 'Spaced Revision Queue',
        subtitle: 'Review flagged lecture timestamps, PDF highlights & exam drills',
        to: '/revision',
        universe: 'batchify',
        icon: Flame,
        keywords: ['revision', 'spaced repetition', 'review', 'exam', 'due', 'memory'],
        badge: 'Batchify',
        priority: 20,
      },
      {
        id: 'nav-music',
        label: 'Focus Music & Ambient Mixer',
        subtitle: 'Lofi playlists, rain, fireplace, café & brown noise mixer',
        to: '/music',
        icon: Headphones,
        keywords: ['music', 'audio', 'ambient', 'lofi', 'soundscape', 'rain', 'mixer'],
        badge: 'Shared',
        priority: 20,
      },
      {
        id: 'nav-planner',
        label: 'Study Planner',
        subtitle: 'Time-blocked daily timeline, checklists, rollover tray & Study Mode bridge',
        to: '/planner',
        universe: 'studyvibe',
        icon: Flame,
        keywords: ['planner', 'schedule', 'timetable', 'timeblock', 'routines', 'calendar'],
        badge: 'StudyVibe',
        priority: 21,
      },
      {
        id: 'nav-habits',
        label: 'Habit Tracker',
        subtitle: 'Binary & quantitative rituals, 1-day streak freeze & 90-day heatmap',
        to: '/habits',
        universe: 'studyvibe',
        icon: Flame,
        keywords: ['habits', 'rituals', 'streak', 'freeze', 'heatmap', 'consistency'],
        badge: 'StudyVibe',
        priority: 21,
      },
      {
        id: 'nav-tools',
        label: 'Study Tools Hub',
        subtitle: 'Flashcards, Quizzes, Mind Maps, Formulas, Whiteboard & Goals',
        to: '/tools',
        icon: Wrench,
        keywords: ['tools', 'utilities', 'flashcards', 'quiz', 'mindmap', 'whiteboard', 'formulas'],
        badge: 'Shared',
        priority: 21,
      },
      {
        id: 'nav-analytics',
        label: 'Analytics & Focus Insights',
        subtitle: 'Daily goals, workspace hour breakdown, 7-day trend & streaks',
        to: '/analytics',
        icon: BarChart3,
        keywords: ['analytics', 'stats', 'charts', 'hours', 'progress', 'report', 'goal'],
        badge: 'Shared',
        priority: 19,
      },
      {
        id: 'nav-notifications',
        label: 'Notifications',
        subtitle: 'Activity log, study reminders, and sync alerts',
        to: '/notifications',
        icon: Bell,
        keywords: ['notifications', 'alerts', 'updates', 'bell', 'inbox', 'activity'],
        badge: 'Shared',
        priority: 19,
      },
      {
        id: 'nav-settings',
        label: 'Settings, Themes & Backup',
        subtitle: 'Visual themes, dark/light mode, sound effects, daily goal & data',
        to: '/settings',
        icon: Settings,
        keywords: ['settings', 'preferences', 'themes', 'profile', 'backup', 'speed', 'goal'],
        badge: 'System',
        priority: 18,
      },
    ];

    for (const entry of navEntries) {
      items.push({
        id: entry.id,
        label: entry.label,
        subtitle: entry.subtitle,
        category: 'Navigation',
        keywords: entry.keywords,
        badge: entry.badge,
        priority: entry.priority,
        icon: entry.icon,
        onSelect: () => navigateWithUniverse(entry.to, entry.universe),
      });
    }

    // 2. All 7 Study Tools (direct deep-links)
    const toolEntries: Array<{
      id: ToolType;
      label: string;
      subtitle: string;
      icon: LucideIcon;
      keywords: string[];
    }> = [
      {
        id: 'flashcards',
        label: 'Flashcards Deck',
        subtitle: 'Active recall cards with flip review and AI deck import',
        icon: Layers,
        keywords: ['flashcards', 'cards', 'active recall', 'memorize', 'tools'],
      },
      {
        id: 'quizzes',
        label: 'Quiz Builder',
        subtitle: 'Practice multiple-choice quizzes with instant scoring',
        icon: CheckCircle2,
        keywords: ['quiz', 'test', 'mcq', 'practice', 'exam', 'tools'],
      },
      {
        id: 'mindmaps',
        label: 'Mind Maps',
        subtitle: 'Visual concept trees and topic connection maps',
        icon: GitBranch,
        keywords: ['mindmap', 'diagram', 'graph', 'concepts', 'tree', 'tools'],
      },
      {
        id: 'planner',
        label: 'Study Planner',
        subtitle: 'Time-blocked daily and weekly study schedule',
        icon: CalendarDays,
        keywords: ['planner', 'schedule', 'timetable', 'calendar', 'blocks', 'tools'],
      },
      {
        id: 'formulas',
        label: 'Formula Sheets',
        subtitle: 'Math, physics & CS equations organized by subject',
        icon: Sigma,
        keywords: ['formulas', 'equations', 'cheat sheet', 'math', 'physics', 'tools'],
      },
      {
        id: 'whiteboard',
        label: 'Infinite Whiteboard',
        subtitle: 'Sketch diagrams, derivations, and freehand solutions',
        icon: PenTool,
        keywords: ['whiteboard', 'draw', 'sketch', 'canvas', 'pen', 'tools'],
      },
      {
        id: 'goals',
        label: 'Study Goals & Milestones',
        subtitle: 'Track exam targets, milestones, and completion progress',
        icon: Target,
        keywords: ['goals', 'milestones', 'targets', 'okrs', 'tools'],
      },
      {
        id: 'habits',
        label: 'Habit & Ritual Tracker',
        subtitle: 'Daily study rituals, streaks, and 28-day consistency grid',
        icon: Flame,
        keywords: ['habits', 'rituals', 'streaks', 'daily', 'consistency', 'tools'],
      },
    ];

    for (const tool of toolEntries) {
      items.push({
        id: `tool-${tool.id}`,
        label: tool.label,
        subtitle: tool.subtitle,
        category: 'Study Tools',
        keywords: tool.keywords,
        badge: 'Tool',
        priority: 16,
        icon: tool.icon,
        onSelect: () => navigateWithUniverse('/tools', undefined, { tool: tool.id }),
      });
    }

    // 3. Instant Quick Actions
    items.push(
      {
        id: 'action-toggle-timer',
        label: pomoIsRunning ? 'Pause Focus Timer' : 'Resume / Start Focus Timer',
        subtitle: pomoIsRunning
          ? 'Pause the currently running countdown'
          : 'Start your active focus timer immediately',
        category: 'Quick Actions',
        keywords: ['start', 'pause', 'timer', 'focus', 'pomodoro', 'play'],
        badge: pomoIsRunning ? 'Running' : 'Ready',
        priority: 26,
        icon: pomoIsRunning ? Pause : Play,
        onSelect: () => {
          togglePomoRun();
          playThemeSfx(effectiveTheme, 'tap', sfxOn);
          onClose();
        },
      },
      {
        id: 'action-reset-timer',
        label: 'Reset Focus Timer',
        subtitle: 'Restore active timer back to full duration',
        category: 'Quick Actions',
        keywords: ['reset', 'restart', 'timer', 'pomodoro', 'focus'],
        priority: 12,
        icon: RotateCcw,
        onSelect: () => {
          resetPomo();
          playThemeSfx(effectiveTheme, 'tap', sfxOn);
          onClose();
        },
      },
      {
        id: 'action-summon-lumi',
        label: 'Open Global Companion',
        subtitle: 'Breathe & Reset, Low-Energy Micro-Sprint, Exam Grounding & Reflection',
        category: 'Quick Actions',
        keywords: ['companion', 'lumi', 'breathe', 'reset', 'stressed', 'tired', 'emotional', 'overwhelmed', 'grounding'],
        badge: 'Companion',
        priority: 24,
        icon: Heart,
        onSelect: () => {
          useDeskBotStore.getState().setModalOpen(true);
          onClose();
        },
      },
      {
        id: 'action-toggle-music',
        label: isMusicPlaying ? 'Pause Focus Music' : 'Play Focus Music',
        subtitle: 'Control your active study soundtrack from anywhere',
        category: 'Quick Actions',
        keywords: ['music', 'audio', 'play', 'pause', 'sound', 'lofi'],
        badge: isMusicPlaying ? 'Playing' : 'Paused',
        priority: 20,
        icon: isMusicPlaying ? Pause : Headphones,
        onSelect: () => {
          toggleMusicPlay();
          playThemeSfx(effectiveTheme, 'tap', sfxOn);
          onClose();
        },
      },
      {
        id: 'action-switch-universe',
        label:
          activeUniverse === 'batchify'
            ? 'Switch Universe to StudyVibe'
            : 'Switch Universe to Batchify',
        subtitle:
          activeUniverse === 'batchify'
            ? 'Return to Home, Focus, Tasks, and Study Tools'
            : 'Jump to Video Courses, YouTube Playlists, Revision & AI Studio',
        category: 'Quick Actions',
        keywords: ['universe', 'switch', 'batchify', 'studyvibe', 'mode'],
        badge: activeUniverse === 'batchify' ? 'StudyVibe' : 'Batchify',
        priority: 21,
        icon: Compass,
        onSelect: () => {
          const next = activeUniverse === 'batchify' ? 'studyvibe' : 'batchify';
          navigateWithUniverse(next === 'batchify' ? '/batches' : '/', next);
        },
      },
      {
        id: 'action-toggle-color-mode',
        label: colorMode === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode',
        subtitle:
          colorMode === 'light'
            ? 'Enable deep obsidian cinema surfaces'
            : 'Enable crisp daylight reading surfaces',
        category: 'Appearance',
        keywords: ['dark', 'light', 'mode', 'appearance', 'brightness', 'theme'],
        badge: colorMode === 'light' ? 'Dark' : 'Light',
        priority: 18,
        icon: colorMode === 'light' ? Moon : Sun,
        onSelect: () => {
          setColorMode(colorMode === 'light' ? 'extra-dark' : 'light');
          playThemeSfx(effectiveTheme, 'tap', sfxOn);
          onClose();
        },
      },
      {
        id: 'action-toggle-sfx',
        label: pomodoroAlertsEnabled
          ? 'Mute Timer & Schedule Chimes'
          : 'Enable Timer & Schedule Chimes',
        subtitle: 'Control Pomodoro completion and scheduled block start chimes (UI clicks are always silent)',
        category: 'Audio & Timer',
        keywords: ['sound', 'chime', 'timer', 'mute', 'alert', 'audio'],
        badge: pomodoroAlertsEnabled ? 'On' : 'Off',
        priority: 10,
        icon: pomodoroAlertsEnabled ? VolumeX : Volume2,
        onSelect: () => {
          setPomodoroAlertsEnabled(!pomodoroAlertsEnabled);
          onClose();
        },
      },
    );

    // 4. All Pomodoro / Focus Presets (with dynamic hours/minutes labels!)
    for (const preset of POMODORO_MODES) {
      const durationText = formatSmartDuration(preset.durationMins);
      items.push({
        id: `timer-preset-${preset.id}`,
        label: `Start ${durationText} · ${preset.label}`,
        subtitle: preset.isBreak
          ? `Take a restorative ${durationText} break`
          : `Begin a ${durationText} focused study sprint right now`,
        category: 'Audio & Timer',
        keywords: [
          'timer',
          'pomodoro',
          'focus',
          'start',
          durationText,
          `${preset.durationMins}m`,
          preset.label,
          preset.durationMins >= 60 ? 'hour' : 'minutes',
        ],
        badge: durationText,
        priority: 15,
        icon: Timer,
        onSelect: () => {
          setPomoMode(preset.id);
          startPomo();
          playThemeSfx(effectiveTheme, 'tap', sfxOn);
          onClose();
        },
      });
    }

    // 5. Courses / Batches (Live User Content)
    for (const id of batchOrder) {
      const batch = batches[id];
      if (!batch) continue;
      items.push({
        id: `batch-${batch.id}`,
        label: batch.title,
        subtitle: batch.channel_title || 'Course Playlist',
        category: 'Courses & Library',
        keywords: ['course', 'batch', 'video', 'lecture', 'playlist', batch.channel_title ?? ''],
        badge: 'Course',
        priority: 11,
        icon: Youtube,
        onSelect: () => navigateWithUniverse(`/batches/${batch.id}`, 'batchify'),
      });
    }

    // 6. Library PDFs & Notes (Live User Content)
    for (const id of materialOrder) {
      const mat = materialsById[id];
      if (!mat) continue;
      items.push({
        id: `mat-${mat.id}`,
        label: mat.title,
        subtitle: mat.file_type === 'pdf' ? 'PDF Document in Library' : 'Study Note in Library',
        category: 'Courses & Library',
        keywords: ['library', 'pdf', 'note', 'document', 'read', mat.file_type],
        badge: mat.file_type === 'pdf' ? 'PDF' : 'Note',
        priority: 10,
        icon: BookOpen,
        onSelect: () => {
          setActiveMaterialId(mat.id);
          navigateWithUniverse('/library');
        },
      });
    }

    // 7. Open Tasks (Live User Content)
    for (const id of taskOrder) {
      const task = tasksById[id];
      if (!task || task.is_done) continue;
      items.push({
        id: `task-${task.id}`,
        label: task.title,
        subtitle: `Open task · ${task.priority} priority`,
        category: 'Tasks',
        keywords: ['task', 'todo', task.priority],
        badge: task.priority,
        priority: 9,
        icon: CheckSquare,
        onSelect: () => navigateWithUniverse('/tasks', 'studyvibe'),
      });
    }

    // 8. Focus Tracks / Soundscapes
    for (const id of trackOrder.slice(0, 8)) {
      const track = tracksById[id];
      if (!track) continue;
      items.push({
        id: `track-${track.id}`,
        label: `Play: ${track.title}`,
        subtitle: track.artist || 'Focus Soundtrack',
        category: 'Audio & Timer',
        keywords: ['music', 'track', 'play', 'soundscape', track.artist ?? ''],
        badge: 'Track',
        priority: 7,
        icon: Headphones,
        onSelect: () => {
          selectTrack(track.id, true);
          playThemeSfx(effectiveTheme, 'tap', sfxOn);
          onClose();
        },
      });
    }

    // 9. Workspaces
    items.push({
      id: 'ws-all',
      label: 'All Workspaces',
      subtitle: 'Show courses, tasks, and notes across every workspace',
      category: 'Workspaces',
      keywords: ['workspace', 'all', 'filter', 'global'],
      badge: 'Scope',
      priority: 13,
      icon: FolderKanban,
      onSelect: () => {
        setActiveWorkspace('all');
        playThemeSfx(effectiveTheme, 'tap', sfxOn);
        onClose();
      },
    });
    for (const id of workspaceOrder) {
      const ws = workspaces[id];
      if (!ws) continue;
      items.push({
        id: `ws-${ws.id}`,
        label: `Workspace: ${ws.name}`,
        subtitle: 'Switch active workspace scope',
        category: 'Workspaces',
        keywords: ['workspace', 'scope', 'switch', ws.name],
        accentColor: ws.badge_color,
        priority: 12,
        icon: FolderKanban,
        onSelect: () => {
          setActiveWorkspace(ws.id);
          playThemeSfx(effectiveTheme, 'tap', sfxOn);
          onClose();
        },
      });
    }

    // 10. Visual Themes & Surface Finishes
    for (const theme of [...STUDY_THEME_PACKS, ...THEME_PACKS]) {
      items.push({
        id: `theme-${theme.id}`,
        label: `Theme: ${theme.label}`,
        subtitle: theme.subtitle,
        category: 'Appearance',
        keywords: ['theme', 'color', 'skin', 'palette', theme.label, theme.subtitle],
        accentColor: theme.swatchPrimary,
        priority: 8,
        icon: Palette,
        onSelect: () => {
          switchThemeWithIris(theme.id);
          onClose();
        },
      });
    }

    for (const finish of SURFACE_FINISHES) {
      items.push({
        id: `finish-${finish.id}`,
        label: `Surface: ${finish.label}`,
        subtitle: finish.description,
        category: 'Appearance',
        keywords: ['surface', 'glass', 'finish', 'minimalist', 'liquid', 'frosted', finish.label],
        priority: 6,
        icon: Sliders,
        onSelect: () => {
          setSurfaceFinish(finish.id);
          playThemeSfx(effectiveTheme, 'tap', sfxOn);
          onClose();
        },
      });
    }

    for(const t of targets.links)if(t.kind!=='Note')items.push({id:t.id,label:t.title,category:'Courses & Library',badge:t.kind,subtitle:t.search?.slice(0,80),keywords:[t.kind,t.search??''],priority:7,icon:BookOpen,onSelect:()=>{targets.open(t);onClose()}})
    for(const label of ['Start 25 min timer','Pause timer','Open Batchify','Run code','Open notes','Dark mode','Light mode'])items.push({id:'jarvis-'+label,label:'Jarvis · '+label,keywords:['jarvis','lumi',label],category:'Quick Actions',icon:Timer,onSelect:()=>{onClose();queueRequest(label);useDeskBotStore.getState().setModalOpen(true)}})
    return items;
  }, [targets.links,large,macros,
    activeUniverse,
    batches,
    batchOrder,
    colorMode,
    effectiveTheme,
    isMusicPlaying,
    materialOrder,
    materialsById,
    pomoIsRunning,
    pomodoroAlertsEnabled,
    sfxOn,
    taskOrder,
    tasksById,
    trackOrder,
    tracksById,
    workspaceOrder,
    workspaces,
  ]);

  const parsedIntent = useMemo(() => parseCommandIntent(query), [query]);

  const organizer = useOrganizer(
    parsedIntent?.type === 'create-task' ? parsedIntent.title : '',
  );
  const executeIntent = useMemo(() => {
    if (!parsedIntent) return null;
    return () => {
      recordSearch(query);
      if (parsedIntent.type === 'start-focus') {
        setCustomTimer(parsedIntent.minutes);
        startPomo();
        pushSmartToast(
          `Started ${formatSmartDuration(parsedIntent.minutes)} Focus Sprint`,
          'success',
        );
        onClose();
        return;
      }
      if (parsedIntent.type === 'create-task') {
        const wsId =
          activeWorkspaceId !== 'all'
            ? activeWorkspaceId
            : workspaceOrder[0] ?? 'ws-exam';
        void createTask({
          workspaceId: wsId,
          title: parsedIntent.title,
          priority: 'medium',
          ...organizer.choice,
          dueAt: new Date().toISOString(),
        });
        pushSmartToast(`Added task "${parsedIntent.title}"`, 'success');
        onClose();
        return;
      }
      if (parsedIntent.type === 'open-standby') {
        navigateWithUniverse('/standby');
        return;
      }
      if (parsedIntent.type === 'play-track') {
        const q = parsedIntent.query.toLowerCase();
        const matchId = trackOrder.find((id) => {
          const t = tracksById[id];
          return (
            t &&
            (t.title.toLowerCase().includes(q) ||
              (t.artist ?? '').toLowerCase().includes(q))
          );
        });
        if (matchId) {
          selectTrack(matchId, true);
          pushSmartToast(
            `Playing "${tracksById[matchId]?.title ?? parsedIntent.query}"`,
            'info',
          );
          onClose();
        } else {
          navigateWithUniverse('/music');
        }
        return;
      }
      if (parsedIntent.type === 'open-library') {
        navigateWithUniverse('/library');
      }
    };
  }, [
    organizer.choice,
    parsedIntent,
    query,
    activeWorkspaceId,
    workspaceOrder,
    trackOrder,
    tracksById,
  ]);

  const continueStudyingItems = useMemo(() => {
    const out: ActionableCommand[] = [];
    const latestBatchId = batchOrder[0];
    if (latestBatchId && batches[latestBatchId]) {
      const b = batches[latestBatchId];
      out.push({
        id: `resume-batch-${b.id}`,
        label: b.title,
        subtitle: 'Continue course lectures',
        category: 'Courses & Library',
        keywords: [],
        badge: 'Course',
        icon: Youtube,
        onSelect: () => navigateWithUniverse(`/batches/${b.id}`, 'batchify'),
      });
    }
    for (const id of materialOrder.slice(0, 2)) {
      const mat = materialsById[id];
      if (!mat) continue;
      out.push({
        id: `resume-mat-${mat.id}`,
        label: mat.title,
        subtitle: mat.file_type === 'pdf' ? 'Continue reading PDF' : 'Continue editing Note',
        category: 'Courses & Library',
        keywords: [],
        badge: mat.file_type === 'pdf' ? 'PDF' : 'Note',
        icon: BookOpen,
        onSelect: () => {
          setActiveMaterialId(mat.id);
          navigateWithUniverse('/library');
        },
      });
    }
    return out;
  }, [batchOrder, batches, materialOrder, materialsById]);

  const semantic = useSemanticSearch(open ? query : '', activeWorkspaceId);
  const rankedResults = useMemo(() => {
    const results = filterAndRankCommands(allCommands, query, 48);
    const state = useBatchStore.getState();
    for (const row of semantic) {
      const material = materialsById[row.sourceId];
      const lecture =
        row.sourceType === 'lecture'
          ? Object.values(state.videosByBatch)
              .flat()
              .find((v) => v.id === row.sourceId)
          : undefined;
      const revision =
        row.sourceType === 'task'
          ? state.revisionQueue.find((r) => r.id === row.sourceId)
          : undefined;
      const label = (material ?? lecture ?? revision)?.title;
      if (!label || results.some((r) => r.label === label)) continue;
      results.push({
        id: row.id,
        label,
        icon: BookOpen,
        badge: 'Related',
        subtitle: row.textPreview.slice(0, 94),
        category: 'Courses & Library',
        keywords: [],
        onSelect: () => {
          if (material) {
            setActiveMaterialId(material.id);
            navigateWithUniverse('/library');
          } else if (lecture)
            navigateWithUniverse('/batches/' + lecture.batch_id, 'batchify', {
              v: lecture.id,
            });
          else navigateWithUniverse('/revision');
        },
      });
    }
    return results;
  }, [allCommands, query, semantic, materialsById]);

  // Group results in a stable order while preserving keyboard index order
  const groupedResults = useMemo(() => {
    const groups: Array<{
      category: CommandCategory;
      items: Array<{ cmd: ActionableCommand; flatIndex: number }>;
    }> = [];
    const byCategory = new Map<CommandCategory, ActionableCommand[]>();
    for (const cmd of rankedResults) {
      const arr = byCategory.get(cmd.category) ?? [];
      arr.push(cmd);
      byCategory.set(cmd.category, arr);
    }

    let flatIdx = 0;
    for (const cat of CATEGORY_ORDER) {
      const catItems = byCategory.get(cat);
      if (!catItems || catItems.length === 0) continue;
      groups.push({
        category: cat,
        items: catItems.map((cmd) => ({ cmd, flatIndex: flatIdx++ })),
      });
    }
    return groups;
  }, [rankedResults]);

  const flatVisibleCommands = useMemo(
    () => groupedResults.flatMap((g) => g.items.map((x) => x.cmd)),
    [groupedResults],
  );

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  // Keyboard navigation: Escape, ArrowUp, ArrowDown, Enter
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setSelectedIndex((prev) =>
          flatVisibleCommands.length > 0
            ? (prev + 1) % flatVisibleCommands.length
            : 0,
        );
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setSelectedIndex((prev) =>
          flatVisibleCommands.length > 0
            ? (prev - 1 + flatVisibleCommands.length) % flatVisibleCommands.length
            : 0,
        );
        return;
      }
      if (event.key === 'Enter' && event.target === inputRef.current) {
        if (parsedIntent && executeIntent && selectedIndex === 0) {
          event.preventDefault();
          executeIntent();
          return;
        }
        const target = flatVisibleCommands[selectedIndex];
        if (target) {
          event.preventDefault();
          recordSearch(query);
          target.onSelect();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, flatVisibleCommands, selectedIndex, parsedIntent, executeIntent, query]);

  // Keep active keyboard-selected row visible in scrollable container
  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `[data-cmd-index="${selectedIndex}"]`,
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [open, selectedIndex]);

  const modal = (
    <AnimatePresence>
      {open ? (
        <div
          ref={dialog}
          role="dialog"
          aria-modal="true"
          aria-label="Universal App Search"
          data-testid="command-palette-dialog"
          className="fixed inset-0 z-[85] flex items-start justify-center px-3 pt-[8dvh] sm:px-6 sm:pt-[11dvh]"
        >
          <motion.button
            type="button"
            tabIndex={-1}
            aria-label="Close search"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/55"
          />

          <motion.div
            initial={motionMode === 'minimal' ? { opacity: 1 } : { opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={motionMode === 'minimal' ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: motionMode === 'minimal' ? 0 : 0.16 }}
            className="liquid-glass relative z-10 flex max-h-[78dvh] w-full max-w-2xl flex-col overflow-hidden rounded-locus-lg"
          >
            {/* Search Input Header */}
            <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
              <Search
                className="h-4.5 w-4.5 shrink-0 text-[var(--accent-primary)]"
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                type="text"
                data-testid="command-palette-input"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder='Try "focus 45", "add task revise OS", "standby", "play rain", or search...'
                className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--bg-pill-track)] text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close search modal"
                className="hidden rounded-full border border-[var(--border-subtle)] px-2.5 py-1 font-mono text-[10px] text-[var(--text-muted)] transition hover:text-[var(--text-primary)] sm:inline-flex"
              >
                ESC
              </button>
            </div>

            {/* Quick Category Filter Chips */}
            <div className="no-scrollbar flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-[var(--border-subtle)] px-4 py-2.5">
              {QUICK_FILTER_CHIPS.map((chip) => {
                const active = query.trim().toLowerCase() === chip.query;
                return (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => {
                      setQuery(chip.query);
                      inputRef.current?.focus();
                    }}
                    className={cn(
                      'shrink-0 rounded-full border px-3 py-1 text-[11px] font-medium transition',
                      active
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            {/* Grouped Results */}
            <div
              ref={listRef}
              className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-3.5 sm:px-4"
            >
              {organizer.chip}
              {/* Instant Natural-Language Intent Card */}
              {parsedIntent && executeIntent ? (
                <section aria-label="Instant action">
                  <p className="px-3 pb-1.5 text-[11px] font-semibold tracking-wider text-[var(--accent-primary)] uppercase">
                    Instant Action
                  </p>
                  <button
                    type="button"
                    data-testid="cmd-instant-intent-btn"
                    onClick={executeIntent}
                    className="flex w-full items-center justify-between gap-3 rounded-locus-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-3 text-left transition hover:brightness-105"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-locus-sm bg-[var(--accent-primary)] text-[var(--accent-contrast,#ffffff)]">
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-[var(--text-primary)]">
                          {parsedIntent.label}
                        </span>
                        <span className="block truncate text-xs text-[var(--text-secondary)]">
                          Press Enter to execute immediately
                        </span>
                      </span>
                    </span>
                    <kbd className="rounded-locus-xs border border-[var(--accent-border)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-primary)]">
                      ↵ Run
                    </kbd>
                  </button>
                </section>
              ) : null}

              {/* Zero Dead-End Empty State: Recent Searches + Continue Studying */}
              {!query.trim() && recentSearches.length > 0 ? (
                <section aria-label="Recent searches">
                  <div className="flex items-center justify-between px-3 pb-1.5">
                    <p className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                      Recent Searches
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setRecentSearches([]);
                        writeRecentSearches([]);
                      }}
                      className="text-[10.5px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 px-2">
                    {recentSearches.map((recent) => (
                      <button
                        key={recent}
                        type="button"
                        onClick={() => {
                          setQuery(recent);
                          inputRef.current?.focus();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 py-1 text-xs text-[var(--text-secondary)] transition hover:border-[var(--accent-border)] hover:text-[var(--text-primary)]"
                      >
                        <Clock className="h-3 w-3 text-[var(--text-muted)]" aria-hidden="true" />
                        <span>{recent}</span>
                      </button>
                    ))}
                  </div>
                </section>
              ) : null}

              {!query.trim() && continueStudyingItems.length > 0 ? (
                <section aria-label="Continue studying">
                  <p className="px-3 pb-1.5 text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                    Continue Studying
                  </p>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                    {continueStudyingItems.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={item.onSelect}
                          className="flex items-center gap-2.5 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-left transition hover:border-[var(--accent-border)] hover:bg-[var(--bg-pill-track)]"
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-locus-sm bg-[var(--bg-pill-track)] text-[var(--accent-primary)]">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-xs font-semibold text-[var(--text-primary)]">
                              {item.label}
                            </span>
                            <span className="block truncate text-[10.5px] text-[var(--text-muted)]">
                              {item.subtitle}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ) : null}

              {groupedResults.map((group) => (
                <section key={group.category} aria-label={group.category}>
                  <p className="px-3 pb-1.5 text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                    {group.category}
                  </p>
                  <div className="space-y-1">
                    {group.items.map(({ cmd, flatIndex }) => {
                      const Icon = cmd.icon;
                      const isSelected = flatIndex === selectedIndex;
                      return (
                        <button
                          key={cmd.id}
                          type="button"
                          data-cmd-index={flatIndex}
                          data-testid={`cmd-result-${cmd.id}`}
                          onMouseEnter={() => setSelectedIndex(flatIndex)}
                          onClick={() => {
                            recordSearch(query);
                            cmd.onSelect();
                          }}
                          className={cn(
                            'flex w-full items-center justify-between gap-3 rounded-locus-md px-3.5 py-2.5 text-left transition-colors',
                            isSelected
                              ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-3">
                            <span
                              className={cn(
                                'flex h-9 w-9 shrink-0 items-center justify-center rounded-locus-sm border',
                                isSelected
                                  ? 'border-[var(--accent-border)] bg-[var(--bg-canvas)]/70 text-[var(--accent-primary)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)]',
                              )}
                            >
                              {cmd.accentColor ? (
                                <span
                                  className="h-3.5 w-3.5 rounded-full"
                                  style={{ backgroundColor: cmd.accentColor }}
                                />
                              ) : (
                                <Icon className="h-4 w-4" aria-hidden="true" />
                              )}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-medium text-[var(--text-primary)]">
                                {cmd.label}
                              </span>
                              {cmd.subtitle ? (
                                <span className="block truncate text-xs text-[var(--text-muted)]">
                                  {cmd.subtitle}
                                </span>
                              ) : null}
                            </span>
                          </span>

                          <span className="flex shrink-0 items-center gap-2">
                            {cmd.badge ? (
                              <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 py-0.5 font-mono text-[10px] font-medium text-[var(--text-muted)]">
                                {cmd.badge}
                              </span>
                            ) : null}
                            <ArrowRight
                              className={cn(
                                'h-3.5 w-3.5 transition-transform',
                                isSelected
                                  ? 'translate-x-0.5 text-[var(--accent-primary)]'
                                  : 'text-[var(--text-muted)]/60',
                              )}
                              aria-hidden="true"
                            />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}

              {flatVisibleCommands.length === 0 && !parsedIntent ? (
                <div className="py-10 text-center">
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    No matching features or items for &ldquo;{query}&rdquo;
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Try searching &ldquo;flashcards&rdquo;, &ldquo;batches&rdquo;, &ldquo;1h&rdquo;, &ldquo;pdf&rdquo;, &ldquo;dark mode&rdquo;, or &ldquo;music&rdquo;.
                  </p>
                </div>
              ) : null}
            </div>

            {/* Keyboard Hints Footer */}
            <div className="hidden items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/40 px-5 py-2.5 text-[11px] text-[var(--text-muted)] sm:flex">
              <div className="flex items-center gap-3">
                <span>
                  <kbd className="rounded-locus-xs border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[10px]">
                    ↑↓
                  </kbd>{' '}
                  Navigate
                </span>
                <span>
                  <kbd className="rounded-locus-xs border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[10px]">
                    ↵
                  </kbd>{' '}
                  Open
                </span>
              </div>
              <span className="font-mono text-[10px] tabular-nums">
                {flatVisibleCommands.length} options indexed
              </span>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );

  if (typeof document === 'undefined') {
    return modal;
  }
  return createPortal(modal, document.body);
}
