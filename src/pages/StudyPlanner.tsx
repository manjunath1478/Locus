import { useDialogFocus } from '@/hooks/useDialogFocus';
import { useSearch } from '@tanstack/react-router';
import { validRange } from '@/lib/qaRules';
import { TopHudLiveClock } from '@/components/layout/TopHudPopovers';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { pushSmartToast } from '@/components/ui/SmartToast';
import { useNavigate } from '@tanstack/react-router';
import {
  AlertTriangle,
  Bell,
  BellOff,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Flame,
  Pause,
  Play,
  Plus,
  Repeat,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { FlowButton } from '@/components/ui/FlowButton';
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';
import { AppleDropdown } from '@/components/ui/apple';
import { AIToolsTriggerButton } from '@/components/ai-drawer';
import { shiftIsoDate } from '@/lib/habitUtils';
import { hashSubjectToken, SUBJECT_COLOR_PALETTES } from '@/lib/subjectColorDna';
import { useCommandStore } from '@/stores/useCommandStore';
import {
  buildMonSunWeekStrip,
  computeScheduleDurationMins,
  doesScheduleBlockOccurOnDate,
  formatMinutesTo12h,
  formatRecurrenceSummary,
  formatScheduleDuration,
  makeOccurrenceKey,
  resolveBlockStatusForDate,
  SCHEDULE_WEEK_DAYS,
  sumScheduledFocusMinutes,
  toLocalIsoFromDate,
  type ScheduleBlock,
  type ScheduleBlockStatus,
  type ScheduleDayOfWeek,
  type ScheduleRecurrenceKind,
} from '@/lib/scheduleUtils';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/useAuthStore';
import { useCountdownStore } from '@/stores/useCountdownStore';
import { useScheduleStore, type CreateScheduleBlockInput } from '@/stores/useScheduleStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { playThemeSfx } from '@/theme/sfx';

const STATUS_BADGE_STYLES: Record<ScheduleBlockStatus, { label: string; className: string }> = {
  scheduled: {
    label: 'Scheduled',
    className:
      'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)]',
  },
  live: {
    label: 'Live',
    className:
      'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-300',
  },
  paused: {
    label: 'Paused',
    className:
      'border-amber-500/40 bg-amber-500/12 text-amber-700 [[data-mode=extra-dark]_&]:text-amber-300',
  },
  ended: {
    label: 'Ended',
    className:
      'border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/65 text-[var(--text-muted)]',
  },
};

interface ScheduleFormState {
  title: string;
  subjectTag: string;
  workspaceId: string;
  recurrence: ScheduleRecurrenceKind;
  date: string;
  daysOfWeek: ScheduleDayOfWeek[];
  startTime: string;
  endTime: string;
  linkedCountdownId: string;
  alarmChime: boolean;
  autoEnterStudyMode: boolean;
}

function buildInitialForm(
  selectedDate: string,
  defaultWorkspaceId: string,
  editing: ScheduleBlock | null,
): ScheduleFormState {
  if (editing) {
    return {
      title: editing.title,
      subjectTag: editing.subjectTag,
      workspaceId: editing.workspaceId ?? '',
      recurrence: editing.recurrence,
      date: editing.date,
      daysOfWeek:
        editing.daysOfWeek.length > 0
          ? [...editing.daysOfWeek]
          : ([1, 2, 3, 4, 5] as ScheduleDayOfWeek[]),
      startTime: editing.startTime,
      endTime: editing.endTime,
      linkedCountdownId: editing.linkedCountdownId ?? '',
      alarmChime: editing.alarmChime,
      autoEnterStudyMode: editing.autoEnterStudyMode,
    };
  }
  return {
    title: '',
    subjectTag: 'Deep Focus',
    workspaceId: defaultWorkspaceId,
    recurrence: 'recurring',
    date: selectedDate,
    daysOfWeek: [1, 2, 3, 4, 5],
    startTime: '09:00',
    endTime: '10:30',
    linkedCountdownId: '',
    alarmChime: true,
    autoEnterStudyMode: true,
  };
}

export function StudyPlannerPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const isDemoMode = useAuthStore((s) => s.isDemoMode);

  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const workspaceOrder = useWorkspaceStore((s) => s.workspaceOrder);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);

  const countdowns = useCountdownStore((s) => s.items);
  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const sfxOn = useThemeStore((s) => s.sfxOn);

  const hydrated = useScheduleStore((s) => s.hydrated);
  const blocks = useScheduleStore((s) => s.blocks);
  const statusByOccurrence = useScheduleStore((s) => s.statusByOccurrence);
  const activeStreak = useScheduleStore((s) => s.activeStreak);
  const hydrateForUser = useScheduleStore((s) => s.hydrateForUser);
  const addBlock = useScheduleStore((s) => s.addBlock);
  const updateBlock = useScheduleStore((s) => s.updateBlock);
  const deleteBlock = useScheduleStore((s) => s.deleteBlock);
  const setOccurrenceStatus = useScheduleStore((s) => s.setOccurrenceStatus);

  const todayIso = toLocalIsoFromDate(new Date());
  const agendaSearch = useSearch({ strict: false }) as { date?: string; add?: boolean };
  const selectedIso = useScheduleStore((s) => s.selectedDateIso);
  const setSelectedIso = useScheduleStore((s) => s.setSelectedDateIso);
  useEffect(() => {
    if (!agendaSearch.date) return;
    setSelectedIso(agendaSearch.date);
    if (agendaSearch.add) {
      setForm({
        ...buildInitialForm(
          agendaSearch.date,
          activeWorkspaceId === 'all' ? '' : activeWorkspaceId,
          null,
        ),
        recurrence: 'one-time',
      });
      setEditingBlock(null);
      setFormError(null);
      setModalOpen(true);
    }
  }, [agendaSearch.date, agendaSearch.add, activeWorkspaceId, setSelectedIso]);
  const [modalOpen, setModalOpen] = useState(false);
  const [showMoreModalOptions, setShowMoreModalOptions] = useState(false);
  const [editingBlock, setEditingBlock] = useState<ScheduleBlock | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pauseConfirmBlock, setPauseConfirmBlock] = useState<ScheduleBlock | null>(null);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [nowMinutes, setNowMinutes] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });
  const pauseDialogRef = useDialogFocus(Boolean(pauseConfirmBlock));
  const { requestDelete, dialogProps } = useDeleteConfirmation();
  const tasksById = useCommandStore((s) => s.tasksById);
  const taskOrder = useCommandStore((s) => s.taskOrder);

  useEffect(() => {
    const iv = window.setInterval(() => {
      const d = new Date();
      setNowMinutes(d.getHours() * 60 + d.getMinutes());
    }, 60_000);
    return () => window.clearInterval(iv);
  }, []);

  const unscheduledTasks = useMemo(
    () =>
      taskOrder
        .map((id) => tasksById[id])
        .filter((t): t is NonNullable<typeof t> => Boolean(t && !t.is_done))
        .slice(0, 10),
    [taskOrder, tasksById],
  );

  const [form, setForm] = useState<ScheduleFormState>(() =>
    buildInitialForm(todayIso, activeWorkspaceId === 'all' ? '' : activeWorkspaceId, null),
  );

  useEffect(() => {
    if (!hydrated) {
      hydrateForUser(user?.id ?? 'guest', isDemoMode);
    }
  }, [hydrated, user?.id, isDemoMode, hydrateForUser]);

  const weekStrip = useMemo(
    () => buildMonSunWeekStrip(selectedIso, todayIso),
    [selectedIso, todayIso],
  );

  const scopedBlocks = useMemo(() => {
    if (activeWorkspaceId === 'all') return blocks;
    return blocks.filter((b) => !b.workspaceId || b.workspaceId === activeWorkspaceId);
  }, [blocks, activeWorkspaceId]);

  const selectedDayBlocks = useMemo(() => {
    return scopedBlocks
      .filter((b) => doesScheduleBlockOccurOnDate(b, selectedIso))
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [scopedBlocks, selectedIso]);

  const todayTotalMins = useMemo(
    () => sumScheduledFocusMinutes(scopedBlocks, selectedIso),
    [scopedBlocks, selectedIso],
  );

  const countdownById = useMemo(() => {
    const map: Record<string, (typeof countdowns)[number]> = {};
    for (const c of countdowns) {
      map[c.id] = c;
    }
    return map;
  }, [countdowns]);

  const openNewModal = () => {
    setEditingBlock(null);
    setFormError(null);
    setShowMoreModalOptions(false);
    setForm(
      buildInitialForm(selectedIso, activeWorkspaceId === 'all' ? '' : activeWorkspaceId, null),
    );
    setModalOpen(true);
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
  };

  const openEditModal = (block: ScheduleBlock) => {
    setEditingBlock(block);
    setFormError(null);
    setShowMoreModalOptions(false);
    setForm(
      buildInitialForm(
        selectedIso,
        activeWorkspaceId === 'all' ? '' : activeWorkspaceId,
        block,
      ),
    );
    setModalOpen(true);
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
  };

  const toggleDayOfWeek = (day: ScheduleDayOfWeek) => {
    setForm((prev) => {
      const exists = prev.daysOfWeek.includes(day);
      const next = exists
        ? prev.daysOfWeek.filter((d) => d !== day)
        : [...prev.daysOfWeek, day];
      return { ...prev, daysOfWeek: next };
    });
  };

  const handleSaveSchedule = (e: FormEvent) => {
    e.preventDefault();
    if (!validRange(form.startTime, form.endTime)) {
      setFormError('End time must be after start time.');
      return;
    }
    const trimmedTitle = form.title.trim();
    if (!trimmedTitle) {
      setFormError('Enter a clear title for your focus block.');
      return;
    }
    if (form.recurrence === 'recurring' && form.daysOfWeek.length === 0) {
      setFormError('Choose at least one day of the week.');
      return;
    }

    const payload: CreateScheduleBlockInput = {
      title: trimmedTitle,
      workspaceId: form.workspaceId || null,
      subjectTag:
        form.subjectTag.trim() ||
        (form.workspaceId && workspaces[form.workspaceId]?.name) ||
        'Focus',
      recurrence: form.recurrence,
      date: form.date || selectedIso,
      daysOfWeek: form.daysOfWeek,
      startTime: form.startTime,
      endTime: form.endTime,
      linkedCountdownId: form.linkedCountdownId || null,
      alarmChime: form.alarmChime,
      autoEnterStudyMode: form.autoEnterStudyMode,
    };

    if (editingBlock) {
      updateBlock(editingBlock.id, payload);
      pushSmartToast(`Updated "${trimmedTitle}"`, 'success');
    } else {
      addBlock(payload);
      pushSmartToast(`Scheduled "${trimmedTitle}"`, 'success');
    }

    setModalOpen(false);
    setEditingBlock(null);
    playThemeSfx(effectiveTheme, 'complete', sfxOn);
  };

  const launchFocusBlock = (block: ScheduleBlock, forceStudyMode = false) => {
    setOccurrenceStatus(block.id, selectedIso, 'live');
    playThemeSfx(effectiveTheme, 'tap', sfxOn);

    if (forceStudyMode || block.autoEnterStudyMode) {
      const duration = computeScheduleDurationMins(block.startTime, block.endTime);
      void navigate({
        to: '/study',
        search: {
          intention: block.title,
          duration,
        },
      });
    }
  };

  const launchFocusSanctuary = (block: ScheduleBlock) => {
    const mins = computeScheduleDurationMins(block.startTime, block.endTime);
    setOccurrenceStatus(block.id, selectedIso, 'live');
    void navigate({
      to: '/focus',
      search: {
        title: block.title,
        subject: block.subjectTag,
        mins,
      } as Record<string, unknown>,
    });
  };

  const handleConfirmPauseAnyway = () => {
    if (!pauseConfirmBlock) return;
    setOccurrenceStatus(pauseConfirmBlock.id, selectedIso, 'paused', {
      resetStreak: true,
    });
    setPauseConfirmBlock(null);
    playThemeSfx(effectiveTheme, 'tap', sfxOn);
  };

  const selectedDateFormatted = useMemo(() => {
    const [y, m, d] = selectedIso.split('-').map(Number);
    const dt = new Date(y || 2026, (m || 1) - 1, d || 1);
    return dt.toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    });
  }, [selectedIso]);

  const draftDurationMins = computeScheduleDurationMins(form.startTime, form.endTime);

  return (
    <div data-testid="study-planner-page" className="workspace-page">
      {/* Calm Regain-Inspired Summary Header */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
            Planner
          </p>
          <h1 className="font-display mt-1 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            {selectedDateFormatted}
          </h1>
          <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
            <span
              data-testid="planner-today-hours"
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 py-1 font-mono text-xs font-medium tabular-nums text-[var(--text-primary)]"
            >
              <Clock className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
              <span>
                {todayTotalMins > 0
                  ? `${formatScheduleDuration(todayTotalMins)} / 8h`
                  : 'No blocks scheduled'}
              </span>
            </span>

            {/* Daily Capacity Ring (Anti-Burnout 8h Guard) */}
            {(() => {
              const ratio = Math.min(1, todayTotalMins / 480);
              const overbooked = todayTotalMins > 480;
              const r = 9;
              const c = 2 * Math.PI * r;
              return (
                <span
                  data-testid="planner-capacity-ring"
                  title={overbooked ? 'Heavy day — consider moving 1 block' : `${Math.round(ratio * 100)}% of 8h capacity`}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium',
                    overbooked
                      ? 'border-amber-500/40 bg-amber-500/12 text-amber-700 [[data-mode=extra-dark]_&]:text-amber-300'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)]',
                  )}
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4 -rotate-90" aria-hidden="true">
                    <circle cx="12" cy="12" r={r} fill="none" stroke="var(--border-strong)" strokeWidth="2.5" />
                    <circle
                      cx="12"
                      cy="12"
                      r={r}
                      fill="none"
                      stroke={overbooked ? '#F59E0B' : 'var(--accent-primary)'}
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeDasharray={c}
                      strokeDashoffset={c * (1 - ratio)}
                    />
                  </svg>
                  <span>{overbooked ? 'Heavy day — consider moving 1 block' : `${Math.round(ratio * 100)}% capacity`}</span>
                </span>
              );
            })()}

            <span
              data-testid="planner-schedule-streak"
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 font-mono text-xs font-semibold tabular-nums text-amber-700 [[data-mode=extra-dark]_&]:text-amber-300"
            >
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{activeStreak}d schedule streak</span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <TopHudLiveClock compact />
          {unscheduledTasks.length > 0 && (
            <button
              type="button"
              data-testid="planner-inbox-toggle"
              onClick={() => setInboxOpen((v) => !v)}
              className="inline-flex h-9 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
            >
              <span>Inbox ({unscheduledTasks.length})</span>
            </button>
          )}
          <AIToolsTriggerButton
            toolId="task-study-plan"
            testId="planner-ai-tools-btn"
          />
          <FlowButton
            variant="accent"
            size="sm"
            data-testid="planner-new-schedule-btn"
            onClick={openNewModal}
            className="shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Focus Schedule</span>
          </FlowButton>
        </div>
      </header>

      <div className="planner-agenda">
        {/* Top Horizontal Mon–Sun Day-Strip Selector */}
        <section
          aria-label="Weekly schedule day selector"
          className="mt-6 border-y border-[var(--border-subtle)] py-3.5"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous week"
                onClick={() => setSelectedIso(shiftIsoDate(selectedIso, -7))}
                className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] transition-all hover:scale-105 hover:text-[var(--text-primary)] active:scale-95"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Next week"
                onClick={() => setSelectedIso(shiftIsoDate(selectedIso, 7))}
                className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] transition-all hover:scale-105 hover:text-[var(--text-primary)] active:scale-95"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {selectedIso !== todayIso ? (
              <FlowButton
                variant="ghost"
                size="sm"
                onClick={() => setSelectedIso(todayIso)}
                className="px-3 py-1 text-[11px] font-semibold"
              >
                Today
              </FlowButton>
            ) : (
              <span className="text-[11px] font-medium text-[var(--text-muted)]">
                This Week
              </span>
            )}
          </div>

          <div data-testid="planner-week-strip" className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {weekStrip.map((day) => {
              const isSelected = day.isoDate === selectedIso;
              const dayCount = scopedBlocks.filter((b) =>
                doesScheduleBlockOccurOnDate(b, day.isoDate),
              ).length;

              return (
                <motion.button
                  key={day.isoDate}
                  type="button"
                  data-testid={`planner-day-${day.shortLabel.toLowerCase()}`}
                  aria-pressed={isSelected}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => {
                    setSelectedIso(day.isoDate);
                    playThemeSfx(effectiveTheme, 'tap', sfxOn);
                  }}
                  className={cn(
                    'flex flex-col items-center justify-center rounded-locus-md border py-2.5 transition-colors',
                    isSelected
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-sm'
                      : 'border-transparent bg-[var(--bg-pill-track)]/60 text-[var(--text-secondary)] hover:border-[var(--border-subtle)] hover:text-[var(--text-primary)]',
                  )}
                >
                  <span className="text-[11px] font-medium opacity-75">{day.shortLabel}</span>
                  <span
                    className={cn(
                      'mt-1 font-mono text-sm font-semibold tabular-nums',
                      day.isToday && !isSelected && 'text-[var(--accent-primary)]',
                    )}
                  >
                    {day.dayNumber}
                  </span>
                  <span aria-hidden="true" className="mt-1.5 flex h-1.5 items-center gap-0.5">
                    {dayCount > 0 ? (
                      Array.from({ length: Math.min(3, dayCount) }).map((_, i) => (
                        <span
                          key={i}
                          className={cn(
                            'h-1.5 w-1.5 rounded-full',
                            isSelected
                              ? 'bg-[var(--accent-primary)]'
                              : 'bg-[var(--text-muted)]/70',
                          )}
                        />
                      ))
                    ) : (
                      <span className="h-1 w-1 rounded-full bg-transparent" />
                    )}
                  </span>
                </motion.button>
              );
            })}
          </div>
        </section>

        {/* Collapsible Unscheduled Task Inbox */}
        {inboxOpen && unscheduledTasks.length > 0 ? (
          <section
            aria-label="Unscheduled task inbox"
            data-testid="planner-task-inbox"
            className="mt-4 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 p-4"
          >
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                Unscheduled Task Inbox · Drag or 1-Tap Schedule
              </h2>
              <button
                type="button"
                onClick={() => setInboxOpen(false)}
                className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Close
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {unscheduledTasks.map((t) => (
                <div
                  key={t.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/plain', t.title);
                  }}
                  className="inline-flex items-center gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 py-1.5 text-xs"
                >
                  <span className="max-w-[200px] truncate font-medium text-[var(--text-primary)]">
                    {t.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const startH = Math.min(22, Math.max(8, Math.floor(nowMinutes / 60) + 1));
                      const startTime = `${String(startH).padStart(2, '0')}:00`;
                      const endTime = `${String(Math.min(23, startH + 1)).padStart(2, '0')}:00`;
                      addBlock({
                        title: t.title,
                        workspaceId: activeWorkspaceId === 'all' ? 'ws-exam' : activeWorkspaceId,
                        subjectTag: 'Task Sprint',
                        recurrence: 'one-time',
                        date: selectedIso,
                        daysOfWeek: [],
                        startTime,
                        endTime,
                        linkedCountdownId: null,
                        alarmChime: false,
                        autoEnterStudyMode: false,
                      });
                      pushSmartToast(`Scheduled "${t.title}" at ${startTime}`, 'success');
                    }}
                    className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-primary)] hover:brightness-105"
                  >
                    + Schedule
                  </button>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {/* Live Glowing "Now" Laser Line */}
        {selectedIso === todayIso && (
          <div
            data-testid="planner-now-indicator"
            className="mt-5 flex items-center gap-2"
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--accent-primary)] shadow-[0_0_10px_var(--accent-primary)]" />
            <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-primary)]">
              NOW · {formatMinutesTo12h(`${String(Math.floor(nowMinutes / 60)).padStart(2, '0')}:${String(nowMinutes % 60).padStart(2, '0')}`)}
            </span>
            <div className="h-px flex-1 bg-gradient-to-r from-[var(--accent-primary)]/70 via-[var(--accent-primary)]/30 to-transparent" />
          </div>
        )}

        {/* Chronological Focus Block Timeline */}
        <section
          aria-label="Scheduled focus blocks"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const droppedTitle = e.dataTransfer.getData('text/plain')?.trim();
            if (!droppedTitle) return;
            const startH = Math.min(22, Math.max(8, Math.floor(nowMinutes / 60) + 1));
            addBlock({
              title: droppedTitle,
              workspaceId: activeWorkspaceId === 'all' ? 'ws-exam' : activeWorkspaceId,
              subjectTag: 'Task Sprint',
              recurrence: 'one-time',
              date: selectedIso,
              daysOfWeek: [],
              startTime: `${String(startH).padStart(2, '0')}:00`,
              endTime: `${String(Math.min(23, startH + 1)).padStart(2, '0')}:00`,
              linkedCountdownId: null,
              alarmChime: false,
              autoEnterStudyMode: false,
            });
            pushSmartToast(`Scheduled "${droppedTitle}"`, 'success');
          }}
          className="mt-4 space-y-2.5"
        >
          {selectedDayBlocks.length === 0 ? (
            <div
              data-testid="planner-empty-state"
              className="flex flex-col items-center justify-center rounded-locus-md border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/40 px-6 py-14 text-center"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--accent-primary)]">
                <Calendar className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="font-display mt-4 text-lg font-semibold text-[var(--text-primary)]">
                Open Focus Window
              </h2>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--text-muted)]">
                Schedule a recurring or one-time focus block with gentle start chimes and
                instant Study Mode lock-in.
              </p>
              <FlowButton
                variant="accent"
                size="sm"
                type="button"
                onClick={openNewModal}
                className="mt-5 min-w-fit"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>New Focus Schedule</span>
              </FlowButton>
            </div>
          ) : (
            selectedDayBlocks.map((block) => {
              const occKey = makeOccurrenceKey(block.id, selectedIso);
              const status = resolveBlockStatusForDate(
                block,
                selectedIso,
                statusByOccurrence[occKey],
              );
              const statusMeta = STATUS_BADGE_STYLES[status];
              const durationMins = computeScheduleDurationMins(block.startTime, block.endTime);
              const linkedGoal = block.linkedCountdownId
                ? countdownById[block.linkedCountdownId]
                : null;

              return (
                <motion.article
                  key={block.id}
                  data-testid={`schedule-block-${block.id}`}
                  data-lumi-id={block.id}
                  data-status={status}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.98 }}
                  style={{
                    borderLeftWidth: 4,
                    borderLeftColor:
                      SUBJECT_COLOR_PALETTES[hashSubjectToken(block.subjectTag || block.title)].dotHex,
                  }}
                  className={cn(
                    'apple-grouped-surface rounded-locus-md border p-4 transition sm:p-5',
                    status === 'live'
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]/45 ring-1 ring-[var(--accent-primary)]/20'
                      : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
                  )}
                >
                  <div className="flex flex-col justify-between gap-3">
                    {/* Left: Time Window & Title */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                          {formatMinutesTo12h(block.startTime)} –{' '}
                          {formatMinutesTo12h(block.endTime)}
                        </span>
                        <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                          ({formatScheduleDuration(durationMins)})
                        </span>

                        <span
                          data-testid={`schedule-status-${block.id}`}
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase',
                            statusMeta.className,
                          )}
                        >
                          {status === 'live' ? (
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          ) : null}
                          <span>{statusMeta.label}</span>
                        </span>
                      </div>

                      <h2 className="mt-1.5 text-base font-semibold tracking-tight text-[var(--text-primary)]">
                        {block.title}
                      </h2>

                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                        <span className="rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2 py-0.5 font-medium">
                          {block.subjectTag}
                        </span>

                        <span className="inline-flex items-center gap-1 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/70 px-2 py-0.5 text-[var(--text-muted)]">
                          <Repeat className="h-3 w-3" aria-hidden="true" />
                          <span>{formatRecurrenceSummary(block)}</span>
                        </span>

                        {linkedGoal ? (
                          <span className="inline-flex items-center gap-1 rounded-locus-xs border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 font-medium text-[var(--accent-primary)]">
                            <Target className="h-3 w-3" aria-hidden="true" />
                            <span className="max-w-[140px] truncate">{linkedGoal.title}</span>
                          </span>
                        ) : null}

                        <span
                          title={
                            block.alarmChime ? 'Start alarm chime enabled' : 'Start alarm muted'
                          }
                          className="inline-flex items-center gap-1 text-[var(--text-muted)]"
                        >
                          {block.alarmChime ? (
                            <Bell className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <BellOff className="h-3 w-3" aria-hidden="true" />
                          )}
                        </span>
                      </div>
                    </div>

                    {/* Anchored Card Actions */}
                    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {status === 'live' ? (
                          <>
                            <button
                              type="button"
                              data-testid={`schedule-pause-${block.id}`}
                              onClick={() => setPauseConfirmBlock(block)}
                              className="inline-flex h-9 items-center gap-1.5 rounded-locus-sm border border-amber-500/40 bg-amber-500/12 px-3.5 text-xs font-semibold text-amber-700 transition hover:bg-amber-500/20 [[data-mode=extra-dark]_&]:text-amber-300"
                            >
                              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Pause</span>
                            </button>

                            <button
                              type="button"
                              data-testid={`schedule-complete-${block.id}`}
                              onClick={() => {
                                setOccurrenceStatus(block.id, selectedIso, 'ended');
                                playThemeSfx(effectiveTheme, 'complete', sfxOn);
                              }}
                              className="inline-flex h-9 items-center gap-1.5 rounded-locus-sm border border-emerald-500/40 bg-emerald-500/15 px-3.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/25 [[data-mode=extra-dark]_&]:text-emerald-300"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Complete</span>
                            </button>
                          </>
                        ) : status === 'paused' ? (
                          <>
                            <FlowButton
                              variant="accent"
                              size="sm"
                              data-testid={`schedule-resume-${block.id}`}
                              onClick={() => launchFocusBlock(block, false)}
                              className="h-9"
                            >
                              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                              <span>Resume</span>
                            </FlowButton>
                            <button
                              type="button"
                              data-testid={`schedule-complete-${block.id}`}
                              onClick={() => {
                                setOccurrenceStatus(block.id, selectedIso, 'ended');
                                playThemeSfx(effectiveTheme, 'complete', sfxOn);
                              }}
                              className="inline-flex h-9 items-center gap-1.5 rounded-locus-sm border border-emerald-500/40 bg-emerald-500/15 px-3.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/25 [[data-mode=extra-dark]_&]:text-emerald-300"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Complete</span>
                            </button>
                          </>
                        ) : status === 'ended' ? (
                          <button
                            type="button"
                            onClick={() => launchFocusBlock(block, true)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3.5 text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                          >
                            <Play className="h-3 w-3" aria-hidden="true" />
                            <span>Run Again</span>
                          </button>
                        ) : (
                          <>
                            <FlowButton
                              variant="accent"
                              size="sm"
                              data-testid={`schedule-start-${block.id}`}
                              onClick={() => launchFocusSanctuary(block)}
                              className="h-9"
                            >
                              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                              <span>Focus</span>
                            </FlowButton>
                            <button
                              type="button"
                              onClick={() => launchFocusBlock(block, true)}
                              className="inline-flex h-9 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            >
                              <span>Study Mode</span>
                            </button>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={`Edit ${block.title}`}
                          onClick={() => openEditModal(block)}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>

                        <button
                          type="button"
                          aria-label={`Delete ${block.title}`}
                          onClick={() =>
                            requestDelete({
                              title: 'Delete study block?',
                              description: `Remove "${block.title}" (${block.startTime}–${block.endTime}) from your schedule?`,
                              confirmLabel: 'Delete Block',
                              onConfirm: () => {
                                const snapshot = block;
                                deleteBlock(block.id);
                                playThemeSfx(effectiveTheme, 'tap', sfxOn);
                                pushSmartToast(`Removed "${snapshot.title}"`, 'info', {
                                  durationMs: 5000,
                                  actionLabel: 'Undo',
                                  onAction: () => {
                                    addBlock({
                                      title: snapshot.title,
                                      workspaceId: snapshot.workspaceId,
                                      subjectTag: snapshot.subjectTag,
                                      recurrence: snapshot.recurrence,
                                      date: snapshot.date,
                                      daysOfWeek: snapshot.daysOfWeek,
                                      startTime: snapshot.startTime,
                                      endTime: snapshot.endTime,
                                      linkedCountdownId: snapshot.linkedCountdownId,
                                      alarmChime: snapshot.alarmChime,
                                      autoEnterStudyMode: snapshot.autoEnterStudyMode,
                                    });
                                  },
                                });
                              },
                            })
                          }
                          className="inline-flex h-9 w-9 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-muted)] transition hover:border-rose-500/35 hover:bg-rose-500/10 hover:text-rose-600 [[data-mode=extra-dark]_&]:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                </motion.article>
              );
            })
          )}
        </section>
      </div>
      {/* "+ New Schedule" Modal (.locus-overlay-safe) */}
      <AnimatePresence>
        {modalOpen ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          >
            <motion.div
              role="dialog"
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.preventDefault();
                  setModalOpen(false);
                }
                if (event.key !== 'Tab') return;
                const controls = Array.from(
                  event.currentTarget.querySelectorAll<HTMLElement>(
                    'input,select,textarea,button,[href],[tabindex]',
                  ),
                ).filter(
                  (el) =>
                    el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length,
                );
                const first = controls[0],
                  last = controls.at(-1);
                if (event.target === (event.shiftKey ? first : last)) {
                  event.preventDefault();
                  (event.shiftKey ? last : first)?.focus();
                }
              }}
              aria-modal="true"
              aria-labelledby="new-schedule-modal-title"
              data-testid="new-schedule-modal"
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="locus-overlay-safe max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-locus-lg p-5 sm:p-6"
            >
              <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
                <h2
                  id="new-schedule-modal-title"
                  className="font-display text-lg font-semibold text-[var(--text-primary)]"
                >
                  {editingBlock ? 'Edit Focus Schedule' : 'New Focus Schedule'}
                  <span className="ml-2 text-sm">
                    {new Date((form.date || selectedIso) + 'T12:00').toLocaleDateString(
                      undefined,
                      { weekday: 'short', month: 'short', day: 'numeric' },
                    )}
                  </span>
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="Close schedule modal"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleSaveSchedule} className="mt-4 space-y-4">
                {/* Primary: Block Title */}
                <div>
                  <label
                    htmlFor="schedule-title-input"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Block Title
                  </label>
                  <input
                    id="schedule-title-input"
                    data-testid="schedule-title-input"
                    type="text"
                    autoFocus
                    value={form.title}
                    onChange={(e) => {
                      setForm((prev) => ({ ...prev, title: e.target.value }));
                      if (formError) setFormError(null);
                    }}
                    placeholder="e.g., Physics Numericals Sprint"
                    className="mt-1.5 min-h-[42px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                  {formError ? (
                    <p
                      role="alert"
                      className="mt-1 text-xs font-medium text-rose-600 [[data-mode=extra-dark]_&]:text-rose-400"
                    >
                      {formError}
                    </p>
                  ) : null}
                </div>

                {/* Primary: Time Slot & Auto-Computed Duration */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="schedule-start-input"
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Start Time
                    </label>
                    <input
                      id="schedule-start-input"
                      type="time"
                      value={form.startTime}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          startTime: e.target.value,
                        }))
                      }
                      className="mt-1.5 min-h-[40px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="schedule-end-input"
                        className="block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        End Time
                      </label>
                      <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--accent-primary)]">
                        {validRange(form.startTime, form.endTime) ? (
                          formatScheduleDuration(draftDurationMins)
                        ) : (
                          <span role="alert" className="text-rose-500">
                            End time must be after start time
                          </span>
                        )}
                      </span>
                    </div>
                    <input
                      id="schedule-end-input"
                      type="time"
                      value={form.endTime}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          endTime: e.target.value,
                        }))
                      }
                      className="mt-1.5 min-h-[40px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Collapsed Secondary Options Accordion */}
                <div className="border-t border-[var(--border-subtle)] pt-3">
                  <button
                    type="button"
                    aria-expanded={showMoreModalOptions}
                    data-testid="schedule-more-options-toggle"
                    onClick={() => setShowMoreModalOptions((prev) => !prev)}
                    className="flex w-full items-center justify-between rounded-locus-sm px-1 py-1 text-left text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                  >
                    <span>
                      More options{' '}
                      <span className="text-[var(--text-muted)]">
                        ({form.recurrence === 'recurring' ? 'Recurring' : 'One-time'} ·{' '}
                        {form.subjectTag || 'Focus'})
                      </span>
                    </span>
                    <ChevronDown
                      className={cn(
                        'h-4 w-4 text-[var(--text-muted)] transition-transform duration-150',
                        showMoreModalOptions && 'rotate-180',
                      )}
                      aria-hidden="true"
                    />
                  </button>

                  {showMoreModalOptions ? (
                    <div className="mt-3 space-y-4 pt-1">
                      {/* One-Time vs Recurring Toggle */}
                      <div>
                        <span className="block text-xs font-medium text-[var(--text-secondary)]">
                          Schedule Type
                        </span>
                        <div className="mt-1.5 grid grid-cols-2 gap-2">
                          {(
                            [
                              { id: 'recurring', label: 'Recurring Weekly' },
                              { id: 'one-time', label: 'One-Time' },
                            ] as const
                          ).map((opt) => (
                            <motion.button
                              key={opt.id}
                              type="button"
                              data-testid={`schedule-type-${opt.id}`}
                              whileHover={{ scale: 1.02 }}
                              whileTap={{ scale: 0.98 }}
                              onClick={() =>
                                setForm((prev) => ({ ...prev, recurrence: opt.id }))
                              }
                              className={cn(
                                'min-h-[38px] rounded-locus-sm border px-3 text-xs font-semibold transition-colors',
                                form.recurrence === opt.id
                                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)] shadow-sm'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                              )}
                            >
                              {opt.label}
                            </motion.button>
                          ))}
                        </div>
                      </div>

                      {/* Day Selector (Recurring) OR Specific Date (One-Time) */}
                      {form.recurrence === 'recurring' ? (
                        <div>
                          <span className="block text-xs font-medium text-[var(--text-secondary)]">
                            Repeat On
                          </span>
                          <div className="mt-1.5 grid grid-cols-7 gap-1.5">
                            {SCHEDULE_WEEK_DAYS.map((d) => {
                              const selected = form.daysOfWeek.includes(d.day);
                              return (
                                <motion.button
                                  key={d.day}
                                  type="button"
                                  aria-pressed={selected}
                                  whileHover={{ scale: 1.05 }}
                                  whileTap={{ scale: 0.95 }}
                                  onClick={() => toggleDayOfWeek(d.day)}
                                  className={cn(
                                    'min-h-[36px] rounded-locus-sm border text-[11px] font-semibold transition-colors',
                                    selected
                                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)] shadow-sm'
                                      : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                                  )}
                                >
                                  {d.short}
                                </motion.button>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <div>
                          <label
                            htmlFor="schedule-date-input"
                            className="block text-xs font-medium text-[var(--text-secondary)]"
                          >
                            Date
                          </label>
                          <input
                            id="schedule-date-input"
                            type="date"
                            value={form.date}
                            onChange={(e) =>
                              setForm((prev) => ({ ...prev, date: e.target.value }))
                            }
                            className="mt-1.5 min-h-[40px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                          />
                        </div>
                      )}

                      {/* Subject Tag & Workspace */}
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="schedule-subject-input"
                            className="block text-xs font-medium text-[var(--text-secondary)]"
                          >
                            Subject Tag
                          </label>
                          <input
                            id="schedule-subject-input"
                            type="text"
                            value={form.subjectTag}
                            onChange={(e) =>
                              setForm((prev) => ({
                                ...prev,
                                subjectTag: e.target.value,
                              }))
                            }
                            placeholder="e.g., Mathematics"
                            className="mt-1.5 min-h-[40px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                          />
                        </div>

                        <div>
                          <span className="block text-xs font-medium text-[var(--text-secondary)]">
                            Workspace
                          </span>
                          <div className="mt-1.5">
                            <AppleDropdown<string>
                              size="md"
                              fullWidth
                              ariaLabel="Workspace"
                              value={form.workspaceId}
                              onChange={(val) =>
                                setForm((prev) => ({
                                  ...prev,
                                  workspaceId: val,
                                }))
                              }
                              options={[
                                { value: '', label: 'All Workspaces' },
                                ...workspaceOrder
                                  .map((wsId) => workspaces[wsId])
                                  .filter((ws): ws is NonNullable<typeof ws> => Boolean(ws))
                                  .map((ws) => ({ value: ws.id, label: ws.name })),
                              ]}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Optional Linked Exam Goal / Countdown */}
                      {countdowns.length > 0 ? (
                        <div>
                          <span className="block text-xs font-medium text-[var(--text-secondary)]">
                            Linked Exam Goal (Optional)
                          </span>
                          <div className="mt-1.5">
                            <AppleDropdown<string>
                              size="md"
                              fullWidth
                              ariaLabel="Linked Exam Goal"
                              value={form.linkedCountdownId}
                              onChange={(val) =>
                                setForm((prev) => ({
                                  ...prev,
                                  linkedCountdownId: val,
                                }))
                              }
                              options={[
                                { value: '', label: 'None' },
                                ...countdowns.map((cd) => ({
                                  value: cd.id,
                                  label: cd.title,
                                })),
                              ]}
                            />
                          </div>
                        </div>
                      ) : null}

                      {/* Toggles: Start Alarm Chime & Auto-Enter Cinematic Study Mode */}
                      <div className="space-y-2 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/70 p-3">
                        <label className="flex cursor-pointer items-center justify-between gap-3">
                          <div>
                            <p className="text-xs font-semibold text-[var(--text-primary)]">
                              Start Alarm Chime
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              Play a gentle chime when this block is ready to begin
                            </p>
                          </div>
                          <input
                            type="checkbox"
                            checked={form.alarmChime}
                            onChange={(e) =>
                              setForm((prev) => ({
                                ...prev,
                                alarmChime: e.target.checked,
                              }))
                            }
                            className="h-4 w-4 accent-[var(--accent-primary)]"
                          />
                        </label>

                        <div className="h-px bg-[var(--border-subtle)]" />

                        <label className="flex cursor-pointer items-center justify-between gap-3">
                          <div>
                            <p className="text-xs font-semibold text-[var(--text-primary)]">
                              Auto-Enter Cinematic Study Mode
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              Launch lock-in stage directly when starting this block
                            </p>
                          </div>
                          <input
                            type="checkbox"
                            checked={form.autoEnterStudyMode}
                            onChange={(e) =>
                              setForm((prev) => ({
                                ...prev,
                                autoEnterStudyMode: e.target.checked,
                              }))
                            }
                            className="h-4 w-4 accent-[var(--accent-primary)]"
                          />
                        </label>
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* Footer Actions */}
                <div className="flex items-center justify-end gap-2 pt-2">
                  <FlowButton
                    variant="ghost"
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="min-h-[40px] rounded-full px-4"
                  >
                    Cancel
                  </FlowButton>
                  <FlowButton
                    variant="accent"
                    type="submit"
                    data-testid="schedule-save-submit"
                    className="min-h-[40px] rounded-full px-5"
                  >
                    {editingBlock ? 'Save Changes' : 'Create Focus Schedule'}
                  </FlowButton>
                </div>
              </form>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Streak-Reset Warning Confirmation Dialog Before Pausing a Live Block */}
      <AnimatePresence>
        {pauseConfirmBlock ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPauseConfirmBlock(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          >
            <motion.div
              ref={pauseDialogRef}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setPauseConfirmBlock(null);
              }}
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="streak-reset-dialog-title"
              data-testid="schedule-streak-reset-dialog"
              initial={{ opacity: 0, scale: 0.95, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 4 }}
              onClick={(e) => e.stopPropagation()}
              className="locus-overlay-safe max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-locus-lg p-6"
            >
              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-locus-md border border-amber-500/35 bg-amber-500/12 text-amber-600 [[data-mode=extra-dark]_&]:text-amber-300">
                  <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2
                    id="streak-reset-dialog-title"
                    className="font-display text-lg font-semibold text-[var(--text-primary)]"
                  >
                    Pause Scheduled Focus Early?
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    Pausing{' '}
                    <span className="font-semibold text-[var(--text-primary)]">
                      {pauseConfirmBlock.title}
                    </span>{' '}
                    before completion will reset your active{' '}
                    <span className="font-mono font-semibold text-amber-600 [[data-mode=extra-dark]_&]:text-amber-300">
                      {activeStreak}-day
                    </span>{' '}
                    schedule streak.
                  </p>
                </div>
              </div>

              <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-end">
                <FlowButton
                  variant="accent"
                  data-testid="schedule-keep-focusing-btn"
                  onClick={() => setPauseConfirmBlock(null)}
                  className="min-h-[40px] rounded-full px-5"
                >
                  Keep Focusing
                </FlowButton>
                <FlowButton
                  variant="ghost"
                  data-testid="schedule-pause-anyway-btn"
                  onClick={handleConfirmPauseAnyway}
                  className="min-h-[40px] rounded-full px-4"
                >
                  Pause Anyway
                </FlowButton>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
      <ConfirmDeleteDialog {...dialogProps} />
    </div>
  );
}

export default StudyPlannerPage;
