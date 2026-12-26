import { create } from 'zustand';
import { pushSmartToast } from '@/components/ui/SmartToast';
import type { SessionDebriefSummary } from '@/features/study-mode/studyModeUtils';
import {
  clampCustomTimerMins,
  computeRemainingSeconds,
  getEffectiveModeMeta,
  POMODORO_MODE_MAP,
  type PomodoroModeId,
} from '@/lib/musicUtils';
import { showLocalNotification } from '@/lib/notifications';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { computeSessionOutcome, type SessionOutcome } from '@/lib/timerSession';
import { debouncedStorage } from '@/lib/storage/debouncedStorage';
import { safeJsonParse } from '@/lib/utils';
import { useAuthStore } from '@/stores/useAuthStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { useRetentionStore } from '@/stores/retentionStore';
import { usePlayerStore } from '@/stores/usePlayerStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { playThemeSfx } from '@/theme/sfx';
import type { FocusSession } from '@/types/database';

const LS_POMO_STATE = 'locus_pomo_state_v1';
const LS_POMO_OPEN = 'locus_pomo_open';
const LS_POMO_MIN = 'locus_pomo_minimized';

interface PersistedPomoState {
  focusLabel?: string | null;
  mode: PomodoroModeId;
  customDurationMins: number;
  timeLeftSec: number;
  isRunning: boolean;
  targetEndTimestamp: number | null;
  autoPauseVideo: boolean;
  completedSessions: number;
}

function loadInitialPomoState(): PersistedPomoState {
  const defaults: PersistedPomoState = {
    mode: 'pomodoro',
    customDurationMins: 25,
    timeLeftSec: POMODORO_MODE_MAP.pomodoro.durationSec,
    isRunning: false,
    targetEndTimestamp: null,
    autoPauseVideo: true,
    completedSessions: 0,
  };

  if (typeof window === 'undefined') {
    return defaults;
  }

  const saved = safeJsonParse<Partial<PersistedPomoState>>(
    window.localStorage.getItem(LS_POMO_STATE),
    {},
  );
  const mode: PomodoroModeId =
    saved.mode && saved.mode in POMODORO_MODE_MAP ? saved.mode : 'pomodoro';
  const customDurationMins = clampCustomTimerMins(
    typeof saved.customDurationMins === 'number' ? saved.customDurationMins : 25,
  );
  const meta = getEffectiveModeMeta(mode, customDurationMins);
  const maxSec = meta.durationSec;
  const autoPauseVideo =
    typeof saved.autoPauseVideo === 'boolean' ? saved.autoPauseVideo : true;
  const completedSessions =
    typeof saved.completedSessions === 'number' && saved.completedSessions >= 0
      ? Math.floor(saved.completedSessions)
      : 0;

  const focusLabel = typeof saved.focusLabel === 'string' ? saved.focusLabel : null;
  const isStopwatch = Boolean(meta.isStopwatch);
  if (isStopwatch) {
    if (saved.isRunning && typeof saved.targetEndTimestamp === 'number') {
      const elapsed = Math.max(0, Math.floor((Date.now() - saved.targetEndTimestamp) / 1000));
      return {
        mode,
        customDurationMins,
        timeLeftSec: elapsed,
        isRunning: true,
        targetEndTimestamp: saved.targetEndTimestamp,
        autoPauseVideo,
        completedSessions,
      };
    }
    const restoredElapsed =
      typeof saved.timeLeftSec === 'number' && saved.timeLeftSec >= 0
        ? Math.floor(saved.timeLeftSec)
        : 0;
    return {
      mode,
      customDurationMins,
      timeLeftSec: restoredElapsed,
      isRunning: false,
      targetEndTimestamp: null,
      autoPauseVideo,
      completedSessions,
    };
  }

  if (saved.isRunning && typeof saved.targetEndTimestamp === 'number') {
    const remaining = computeRemainingSeconds(
      saved.targetEndTimestamp,
      saved.timeLeftSec ?? maxSec,
      Date.now(),
    );
    if (remaining > 0) {
      return {
        mode,
        customDurationMins,
        timeLeftSec: remaining,
        focusLabel,
        isRunning: true,
        targetEndTimestamp: saved.targetEndTimestamp,
        autoPauseVideo,
        completedSessions,
      };
    }
    // Timer elapsed while page was closed — reset cleanly ready to start
    return {
      mode,
      customDurationMins,
      timeLeftSec: maxSec,
      isRunning: false,
      targetEndTimestamp: null,
      autoPauseVideo,
      completedSessions,
    };
  }

  const restoredLeft =
    typeof saved.timeLeftSec === 'number' &&
    saved.timeLeftSec > 0 &&
    saved.timeLeftSec <= maxSec
      ? Math.floor(saved.timeLeftSec)
      : maxSec;

  return {
    mode,
    customDurationMins,
    timeLeftSec: restoredLeft,
    focusLabel,
    isRunning: false,
    targetEndTimestamp: null,
    autoPauseVideo,
    completedSessions,
  };
}

function persistPomoState(state: PersistedPomoState): void {
  if (typeof window === 'undefined') return;
  debouncedStorage.setItem(LS_POMO_STATE, JSON.stringify(state));
}

function readBool(key: string, fallback: boolean): boolean {
  if (typeof window === 'undefined') return fallback;
  return safeJsonParse<boolean>(window.localStorage.getItem(key), fallback);
}

interface PomodoroStoreState {
  focusLabel: string | null;
  startPrepSprint: (title: string) => void;
  mode: PomodoroModeId;
  customDurationMins: number;
  timeLeftSec: number;
  isRunning: boolean;
  targetEndTimestamp: number | null;
  autoPauseVideo: boolean;
  completedSessions: number;
  lastMilestoneAt: number | null;
  recentSessions: FocusSession[];
  debriefSummary: SessionDebriefSummary | null;
  isWidgetOpen: boolean;
  isWidgetMinimized: boolean;

  // Actions
  setMode: (mode: PomodoroModeId) => void;
  setCustomTimer: (mins: number) => void;
  start: () => void;
  pause: () => void;
  toggleRun: () => void;
  reset: () => void;
  setAutoPauseVideo: (enabled: boolean) => void;
  toggleAutoPauseVideo: () => void;
  tick: () => void;
  completeCurrentSession: (options?: {
    manual?: boolean;
  }) => Promise<{ logged: boolean; outcome: SessionOutcome }>;
  openDebrief: (summary: SessionDebriefSummary) => void;
  clearDebrief: () => void;
  setWidgetOpen: (open: boolean) => void;
  setWidgetMinimized: (minimized: boolean) => void;
  toggleWidgetMinimized: () => void;
}

const initial = loadInitialPomoState();

export const usePomodoroStore = create<PomodoroStoreState>((set, get) => ({
  focusLabel: initial.focusLabel ?? null,
  startPrepSprint: (focusLabel) => {
    get().setMode('pomodoro');
    set({ focusLabel });
    get().start();
  },
  mode: initial.mode,
  customDurationMins: initial.customDurationMins,
  timeLeftSec: initial.timeLeftSec,
  isRunning: initial.isRunning,
  targetEndTimestamp: initial.targetEndTimestamp,
  autoPauseVideo: initial.autoPauseVideo,
  completedSessions: initial.completedSessions,
  lastMilestoneAt: null,
  recentSessions: [],
  debriefSummary: null,
  isWidgetOpen: readBool(LS_POMO_OPEN, true),
  isWidgetMinimized: readBool(LS_POMO_MIN, true),

  setMode: (mode) => {
    const s = get();
    const durationSec = getEffectiveModeMeta(mode, s.customDurationMins).durationSec;
    const next: PersistedPomoState = {
      mode,
      customDurationMins: s.customDurationMins,
      timeLeftSec: durationSec,
      isRunning: false,
      targetEndTimestamp: null,
      autoPauseVideo: s.autoPauseVideo,
      completedSessions: s.completedSessions,
    };
    persistPomoState(next);
    set({
      focusLabel: null,
      mode,
      timeLeftSec: durationSec,
      isRunning: false,
      targetEndTimestamp: null,
    });
  },

  setCustomTimer: (mins) => {
    const s = get();
    const clamped = clampCustomTimerMins(mins);
    const durationSec = clamped * 60;
    const next: PersistedPomoState = {
      mode: 'custom',
      customDurationMins: clamped,
      timeLeftSec: durationSec,
      isRunning: false,
      targetEndTimestamp: null,
      autoPauseVideo: s.autoPauseVideo,
      completedSessions: s.completedSessions,
    };
    persistPomoState(next);
    set({
      focusLabel: null,
      mode: 'custom',
      customDurationMins: clamped,
      timeLeftSec: durationSec,
      isRunning: false,
      targetEndTimestamp: null,
    });
  },

  start: () => {
    const s = get();
    if (s.isRunning) return;
    const meta = getEffectiveModeMeta(s.mode, s.customDurationMins);
    const isStopwatch = Boolean(meta.isStopwatch);
    if (isStopwatch) {
      const startEpoch = Date.now() - Math.max(0, s.timeLeftSec) * 1000;
      const next: PersistedPomoState = {
        mode: s.mode,
        customDurationMins: s.customDurationMins,
        timeLeftSec: Math.max(0, s.timeLeftSec),
        isRunning: true,
        targetEndTimestamp: startEpoch,
        autoPauseVideo: s.autoPauseVideo,
        completedSessions: s.completedSessions,
      };
      persistPomoState(next);
      set({
        timeLeftSec: Math.max(0, s.timeLeftSec),
        isRunning: true,
        targetEndTimestamp: startEpoch,
      });
      return;
    }

    const seconds = s.timeLeftSec > 0 ? s.timeLeftSec : meta.durationSec;
    const targetEndTimestamp = Date.now() + seconds * 1000;
    const next: PersistedPomoState = {
      mode: s.mode,
      customDurationMins: s.customDurationMins,
      focusLabel: s.focusLabel,
      timeLeftSec: seconds,
      isRunning: true,
      targetEndTimestamp,
      autoPauseVideo: s.autoPauseVideo,
      completedSessions: s.completedSessions,
    };
    persistPomoState(next);
    set({
      timeLeftSec: seconds,
      isRunning: true,
      targetEndTimestamp,
    });
  },

  pause: () => {
    const s = get();
    if (!s.isRunning) return;
    const isStopwatch = Boolean(getEffectiveModeMeta(s.mode, s.customDurationMins).isStopwatch);
    const nextSec =
      isStopwatch && s.targetEndTimestamp !== null
        ? Math.max(0, Math.floor((Date.now() - s.targetEndTimestamp) / 1000))
        : computeRemainingSeconds(s.targetEndTimestamp, s.timeLeftSec, Date.now());
    const next: PersistedPomoState = {
      mode: s.mode,
      customDurationMins: s.customDurationMins,
      focusLabel: s.focusLabel,
      timeLeftSec: nextSec,
      isRunning: false,
      targetEndTimestamp: null,
      autoPauseVideo: s.autoPauseVideo,
      completedSessions: s.completedSessions,
    };
    persistPomoState(next);
    set({
      timeLeftSec: nextSec,
      isRunning: false,
      targetEndTimestamp: null,
    });
  },

  toggleRun: () => {
    if (get().isRunning) {
      get().pause();
    } else {
      get().start();
    }
  },

  reset: () => {
    const s = get();
    const durationSec = getEffectiveModeMeta(s.mode, s.customDurationMins).durationSec;
    const next: PersistedPomoState = {
      mode: s.mode,
      customDurationMins: s.customDurationMins,
      timeLeftSec: durationSec,
      isRunning: false,
      targetEndTimestamp: null,
      autoPauseVideo: s.autoPauseVideo,
      completedSessions: s.completedSessions,
    };
    persistPomoState(next);
    set({
      focusLabel: null,
      timeLeftSec: durationSec,
      isRunning: false,
      targetEndTimestamp: null,
    });
  },

  setAutoPauseVideo: (autoPauseVideo) => {
    const s = get();
    persistPomoState({
      mode: s.mode,
      customDurationMins: s.customDurationMins,
      focusLabel: s.focusLabel,
      timeLeftSec: s.timeLeftSec,
      isRunning: s.isRunning,
      targetEndTimestamp: s.targetEndTimestamp,
      autoPauseVideo,
      completedSessions: s.completedSessions,
    });
    set({ autoPauseVideo });
  },

  toggleAutoPauseVideo: () => {
    get().setAutoPauseVideo(!get().autoPauseVideo);
  },

  tick: () => {
    const s = get();
    if (!s.isRunning || s.targetEndTimestamp === null) {
      return;
    }

    const isStopwatch = Boolean(POMODORO_MODE_MAP[s.mode].isStopwatch);
    if (isStopwatch) {
      const elapsed = Math.max(0, Math.floor((Date.now() - s.targetEndTimestamp) / 1000));
      if (elapsed !== s.timeLeftSec) {
        set({ timeLeftSec: elapsed });
      }
      return;
    }

    const remaining = computeRemainingSeconds(s.targetEndTimestamp, s.timeLeftSec, Date.now());

    if (remaining <= 0) {
      void get().completeCurrentSession();
      return;
    }

    if (remaining !== s.timeLeftSec) {
      set({ timeLeftSec: remaining });
    }
  },

  completeCurrentSession: async (options) => {
    const s = get();
    const meta = getEffectiveModeMeta(s.mode, s.customDurationMins);
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    const isNaturalCompletion = !options?.manual;

    const currentSec =
      s.isRunning && s.targetEndTimestamp !== null
        ? meta.isStopwatch
          ? Math.max(0, Math.floor((nowMs - s.targetEndTimestamp) / 1000))
          : computeRemainingSeconds(s.targetEndTimestamp, s.timeLeftSec, nowMs)
        : s.timeLeftSec;

    const outcome = computeSessionOutcome({
      mode: s.mode,
      timeLeftSec: currentSec,
      isNaturalCompletion,
      overrideDurationSec: s.mode === 'custom' ? meta.durationSec : undefined,
    });

    const nextResetSec = meta.durationSec;

    // Discard short focus sprints (< 60s) cleanly — NO focus_sessions insert, NO streak bump
    if (!outcome.isBreak && !outcome.shouldLog) {
      persistPomoState({
        mode: s.mode,
        customDurationMins: s.customDurationMins,
        timeLeftSec: nextResetSec,
        isRunning: false,
        targetEndTimestamp: null,
        autoPauseVideo: s.autoPauseVideo,
        completedSessions: s.completedSessions,
      });
      set({
        focusLabel: null,
        timeLeftSec: nextResetSec,
        isRunning: false,
        targetEndTimestamp: null,
      });
      pushSmartToast('Session under 1 min — not logged', 'info');
      return { logged: false, outcome };
    }

    const elapsedMins = outcome.durationMins;

    // 1. Connect to Phase 3: pause active lecture player when a focus sprint completes
    if (s.autoPauseVideo && !meta.isBreak) {
      usePlayerStore
        .getState()
        .pauseForPomodoro(
          `${meta.label} (${elapsedMins}m) complete — lecture paused for your break.`,
        );
    }

    // 2. Connect to Phase 2: theme-matched milestone SFX
    const themeState = useThemeStore.getState();
    const effectiveTheme = themeState.themeOverride ?? themeState.themeId;
    playThemeSfx(effectiveTheme, 'milestone', themeState.sfxOn);

    // 3. Emit milestone event for ceremonial halo (natural completion or Study Mode)
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('locus:milestone', {
          detail: {
            kind: 'pomodoro',
            mode: s.mode,
            durationMins: elapsedMins,
            plannedMins: outcome.plannedMins,
            completedFully: outcome.completedFully,
            completedAt: nowIso,
            manual: Boolean(options?.manual),
          },
        }),
      );
    }

    const isStudyRoute =
      typeof window !== 'undefined' &&
      (window.location.pathname === '/study' || window.location.pathname === '/study-mode');

    const willShowGlobalDebrief =
      !meta.isBreak && outcome.shouldLog && Boolean(options?.manual) && !isStudyRoute;

    if (!outcome.isBreak && !outcome.completedFully && !willShowGlobalDebrief) {
      pushSmartToast(outcome.summaryLabel, 'info');
    }

    // Local notification for natural completion (or Pomodoro alert if enabled)
    if (isNaturalCompletion && themeState.notificationsEnabled) {
      void showLocalNotification(meta.isBreak ? 'Break Complete' : `${meta.label} Complete`, {
        body: meta.isBreak
          ? 'Time to jump back into your next focus sprint.'
          : `${elapsedMins}m logged. Ready for a short break?`,
        url: '/study',
        tag: 'locus-pomodoro-complete',
      });
    }

    // 4. Tag focus session with activeWorkspaceId and active batchId
    const wsState = useWorkspaceStore.getState();
    const activeWorkspaceId = wsState.activeWorkspaceId;
    const workspaceId =
      activeWorkspaceId && activeWorkspaceId !== 'all' ? activeWorkspaceId : null;
    const workspaceName = workspaceId
      ? (wsState.workspaces[workspaceId]?.name ?? 'Focus Workspace')
      : 'All Workspaces';
    const cmdState = useCommandStore.getState();
    const activeTask = cmdState.taskOrder
      .map((id) => cmdState.tasksById[id])
      .find(
        (t) =>
          Boolean(t && !t.is_done) &&
          (activeWorkspaceId === 'all' || t?.workspace_id === activeWorkspaceId),
      );
    const activeBatchId = usePlayerStore.getState().activeTrack?.batchId ?? null;
    const { user, isDemoMode } = useAuthStore.getState();

    const sessionRow: FocusSession = {
      id: crypto.randomUUID(),
      user_id: user?.id ?? 'guest',
      workspace_id: workspaceId,
      mode: s.mode,
      duration_mins: elapsedMins,
      actual_seconds: outcome.actualElapsedSec,
      completed_fully: outcome.completedFully,
      batch_id: activeBatchId,
      completed_at: nowIso,
      created_at: nowIso,
      updated_at: nowIso,
    };

    const nextCompleted = meta.isBreak ? s.completedSessions : s.completedSessions + 1;

    persistPomoState({
      mode: s.mode,
      customDurationMins: s.customDurationMins,
      timeLeftSec: nextResetSec,
      isRunning: false,
      targetEndTimestamp: null,
      autoPauseVideo: s.autoPauseVideo,
      completedSessions: nextCompleted,
    });

    const globalDebrief: SessionDebriefSummary | null = willShowGlobalDebrief
      ? {
          workspaceName,
          intentionTitle: s.focusLabel ?? activeTask?.title ?? 'Deep Focus Session',
          modeLabel: s.mode === 'custom' ? `Custom (${meta.durationMins}m)` : meta.label,
          focusedMinutes: outcome.durationMins,
          plannedMinutes: outcome.plannedMins,
          completedFully: outcome.completedFully,
          summaryLabel: outcome.summaryLabel,
          integrityPercent: 100,
          tabSwitches: 0,
          completedAtIso: nowIso,
          modeId: s.mode,
        }
      : null;

    set((prev) => ({
      timeLeftSec: nextResetSec,
      focusLabel: null,
      isRunning: false,
      targetEndTimestamp: null,
      completedSessions: nextCompleted,
      lastMilestoneAt: nowMs,
      debriefSummary: globalDebrief ?? prev.debriefSummary,
      recentSessions: meta.isBreak
        ? prev.recentSessions
        : [sessionRow, ...prev.recentSessions].slice(0, 30),
    }));

    if (!meta.isBreak) {
      cmdState.recordFocusSession(sessionRow);
      if (outcome.durationMins > 0) {
        useRetentionStore.getState().recordStudyActivity({
          kind: 'focus',
          amount: Math.max(1, outcome.durationMins),
        });
      }
    }

    // 5. Persist completed focus sprint to Supabase `focus_sessions`
    if (!meta.isBreak && user && !isDemoMode && isSupabaseConfigured) {
      try {
        await supabase.from('focus_sessions').insert({
          id: sessionRow.id,
          user_id: user.id,
          workspace_id: sessionRow.workspace_id,
          mode: sessionRow.mode,
          duration_mins: sessionRow.duration_mins,
          actual_seconds: sessionRow.actual_seconds,
          completed_fully: sessionRow.completed_fully,
          batch_id: sessionRow.batch_id,
          completed_at: sessionRow.completed_at,
        });
      } catch {
        // Keep optimistic local session log if offline
      }
    }

    return { logged: !meta.isBreak, outcome };
  },

  openDebrief: (debriefSummary) => set({ debriefSummary }),
  clearDebrief: () => set({ debriefSummary: null }),

  setWidgetOpen: (isWidgetOpen) => {
    set({ isWidgetOpen });
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(LS_POMO_OPEN, JSON.stringify(isWidgetOpen));
    }
  },

  setWidgetMinimized: (isWidgetMinimized) => {
    set({ isWidgetMinimized });
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(LS_POMO_MIN, JSON.stringify(isWidgetMinimized));
    }
  },

  toggleWidgetMinimized: () => {
    get().setWidgetMinimized(!get().isWidgetMinimized);
  },
}));
