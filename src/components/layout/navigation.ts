import {
  AudioLines, BookOpen, CalendarDays, ChartNoAxesColumnIncreasing,
  CircleCheck, Code2, Palette, Compass, Focus, GraduationCap, Home,
  LibraryBig, ListChecks, Monitor, PanelsTopLeft, RotateCcw, Settings2,
  Sparkles, StickyNote, Timer, type LucideIcon,
} from 'lucide-react';

export const navigationGroups = [
  { name: 'Workspace', entries: [
    { to: '/', label: 'Home', icon: Home },
    { to: '/planner', label: 'Planner', icon: CalendarDays },
    { to: '/tasks', label: 'Tasks', icon: ListChecks },
    { to: '/library', label: 'Library', icon: LibraryBig },
    { to: '/sticky-walls', label: 'Sticky Walls', icon: StickyNote },
  ] },
  { name: 'Study', entries: [
    { to: '/focus', label: 'Focus', icon: Timer },
    { to: '/study', label: 'Study Mode', icon: Focus },
    { to: '/habits', label: 'Habits', icon: CircleCheck },
    { to: '/analytics', label: 'Study Analytics', icon: ChartNoAxesColumnIncreasing },
    { to: '/revision', label: 'Revision', icon: RotateCcw },
  ] },
  { name: 'Studio', entries: [
    { to: '/batches', label: 'Batchify', icon: GraduationCap },
    { to: '/code-studio', label: 'Code Studio', icon: Code2 },
    { to: '/ai-studio', label: 'AI Playground', icon: Sparkles },
    { to: '/tools', label: 'Study Tools', icon: PanelsTopLeft },
    { to: '/music', label: 'Music', icon: AudioLines },
    { to: '/standby', label: 'StandBy', icon: Monitor },
  ] },
] as const;

export const settingsItem = { to: '/settings', label: 'Settings', icon: Settings2 } as const;
export type NavigationItem = (typeof navigationGroups)[number]['entries'][number] | typeof settingsItem;
export const destinations: NavigationItem[] = [...navigationGroups.flatMap(group => [...group.entries] as NavigationItem[]), settingsItem];
export const mobileItems = ['/', '/tasks', '/focus', '/library'].map(path => destinations.find(item => item.to === path)!);

export function activeNavigationPath(path: string) {
  if (path.startsWith('/batches/') && path.endsWith('/studio')) return '/code-studio';
  if (path.startsWith('/batches/')) return '/batches';
  if (path.startsWith('/themes/')) return '/settings';
  if (path === '/study-mode') return '/study';
  return path;
}

export function pageContext(path: string): { label: string; icon: LucideIcon } {
  if (path.endsWith('/roadmap')) return { label: 'Course roadmap', icon: Compass };
  if (path === '/themes/create') return { label: 'Theme editor', icon: Palette };
  if (/^\/batches\/[^/]+$/.test(path)) return { label: 'Course player', icon: BookOpen };
  return destinations.find(item => item.to === activeNavigationPath(path)) ?? navigationGroups[0].entries[0];
}
