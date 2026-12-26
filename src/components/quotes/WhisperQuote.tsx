import { useEffect, useLayoutEffect, useMemo, useState, type FormEvent } from 'react';
import { offlineDb } from '@/lib/dexie';
import { bhagavadGitaCorpus } from '@/data/bhagavadGitaCorpus';
import { useOfflineQuery } from '@/hooks/useOfflineQuery';
import { nearestExam } from '@/lib/studyContext';
import { recordFeedback } from '@/lib/quoteEngine';
import { getTimePeriod } from '@/lib/quoteUtils';
import { warmQuoteSearch } from '@/lib/quoteContext';
import { useCountdownStore } from '@/stores/useCountdownStore';
import { textTask } from '@/lib/local-ai/aiRouter';
import { Sparkles, Check, Copy, Heart, Pin, Plus, RotateCw, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { computeGlobalStreak } from '@/lib/commandUtils';
import { cleanQuoteDisplayText } from '@/lib/quoteUtils';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/useAuthStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { useQuoteStore } from '@/stores/useQuoteStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

export interface WhisperQuoteProps {
  variant: 'home' | 'focus';
  hidden?: boolean;
  alwaysShowActions?: boolean;
  className?: string;
}

export function WhisperQuote({
  variant,
  hidden = false,
  alwaysShowActions = false,
  className,
}: WhisperQuoteProps) {
  const user = useAuthStore((s) => s.user);
  const isAnonymous = useAuthStore((s) => s.isAnonymous);
  const isDemoMode = useAuthStore((s) => s.isDemoMode);

  const colorMode = useThemeStore((s) => s.colorMode);
  const motionMode = useThemeStore((s) => s.motionMode);
  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);

  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const workspaceOrder = useWorkspaceStore((s) => s.workspaceOrder);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);

  const focusSessions = useCommandStore((s) => s.focusSessions);
  const focusMode = usePomodoroStore((s) => s.mode);

  const enabled = useQuoteStore((s) => s.enabled);
  const currentQuote = useQuoteStore((s) => s.currentQuote);
  const favoriteHashes = useQuoteStore((s) => s.favoriteHashes);
  const syncContext = useQuoteStore((s) => s.syncContext);
  const refreshQuote = useQuoteStore((s) => s.refreshQuote);
  const toggleFavoriteQuote = useQuoteStore((s) => s.toggleFavoriteQuote);
  const addCustomQuote = useQuoteStore((s) => s.addCustomQuote);
  const pinQuoteToStickyWall = useQuoteStore((s) => s.pinQuoteToStickyWall);

  const [touchExpanded, setTouchExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [customText, setCustomText] = useState('');
  const [customAuthor, setCustomAuthor] = useState('');

  const hour = new Date().getHours();
  const streak = useMemo(() => computeGlobalStreak(focusSessions), [focusSessions]);

  const workspaceName =
    activeWorkspaceId === 'all'
      ? 'All Workspaces'
      : (workspaces[activeWorkspaceId]?.name ?? 'Exam');

  const targetWorkspaceId =
    activeWorkspaceId !== 'all' ? activeWorkspaceId : (workspaceOrder[0] ?? 'ws-exam');

  const userId = user?.id || 'guest_default';
  const isGuestSession = isAnonymous || isDemoMode || !user;

  const dailyGoalMins = useThemeStore((s) => s.dailyGoalMins);
  const custom = useThemeStore((s) =>
    s.customThemes.find((t) => t.id === s.activeCustomThemeId),
  );
  const tasks = useCommandStore((s) => s.tasksById);
  const exams = useCountdownStore((s) => s.items);
  const recent = useOfflineQuery(
    () =>
      offlineDb.lumiCheckIns
        .where('id')
        .startsWith(userId + ':')
        .sortBy('createdAt'),
    [userId],
  );
  const [reflection, reflect] = useState('');
  const payload = useMemo(() => {
    const last = recent?.at(-1);
    return {
      timeBucket: getTimePeriod(hour).periodKey,
      isWeekend: [0, 6].includes(new Date().getDay()),
      workspace: workspaceName,
      themeId: effectiveTheme,
      customTheme:
        effectiveTheme === 'custom' && custom
          ? { name: custom.name, greeting: custom.greeting }
          : undefined,
      studyStats: {
        streakDays: streak.currentStreakDays,
        todayFocusMins: streak.todayMinutes,
        dailyGoalMins,
        openTaskCount: Object.values(tasks).filter(
          (t) =>
            !t.is_done && (activeWorkspaceId === 'all' || activeWorkspaceId === t.workspace_id),
        ).length,
        nearestExamDaysLeft: nearestExam(activeWorkspaceId)?.days ?? null,
      },
      lumiContext: last ? { moodTag: last.moodTag, topicSummary: last.topicSummary } : null,
    };
  }, [
    hour,
    workspaceName,
    effectiveTheme,
    custom,
    streak,
    dailyGoalMins,
    tasks,
    activeWorkspaceId,
    exams,
    recent,
  ]);
  useEffect(() => {
    if (enabled) void warmQuoteSearch(payload).catch(() => {});
  }, [enabled, payload]);
  const reflectionKey = JSON.stringify([currentQuote?.hash, payload]);
  const [requested, setRequested] = useState('');
  const [prefetched, cache] = useState({ key: '', text: '' });
  useEffect(() => {
    reflect('');
    const manual = requested === reflectionKey;
    if (manual && prefetched.key === reflectionKey && prefetched.text) {
      reflect(prefetched.text);
      return;
    }
    if (!currentQuote || !enabled || !manual) return;
    const controller = new AbortController();
    void textTask({
      taskName: 'Daily reflection',
      systemPrompt:
        'Offer one short study action inspired by the supplied text and today’s context. Never quote or generate scripture, verses or citations.',
      userPrompt: JSON.stringify({ text: currentQuote.text, payload }),
      signal: controller.signal,
      temperature: 0.65,
      maxTokens: 120,
      fallbackFn: () =>
        manual
          ? 'Choose one small action in ' +
            workspaceName +
            ' for the next five minutes. You have logged ' +
            streak.todayMinutes +
            ' minutes today.'
          : '',
    }).then((t) => {
      if (!controller.signal.aborted) {
        if (manual) reflect(t);
        else if (t) cache({ key: reflectionKey, text: t });
      }
    });
    return () => controller.abort();
  }, [
    requested,
    currentQuote,
    enabled,
    payload,
    workspaceName,
    streak.todayMinutes,
    reflectionKey,
  ]);
  const verse = bhagavadGitaCorpus.find((v) => v.id === currentQuote?.id);
  const signals = useMemo(
    () => ({
      hour,
      colorMode,
      workspaceName,
      payload,
      themeId: effectiveTheme,
      streakDays: streak.currentStreakDays,
      focusMode: variant === 'focus' ? focusMode : undefined,
    }),
    [
      hour,
      colorMode,
      workspaceName,
      payload,
      effectiveTheme,
      streak.currentStreakDays,
      variant,
      focusMode,
    ],
  );

  useLayoutEffect(() => {
    syncContext(signals);
  }, [syncContext, signals]);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(t);
  }, [copied]);

  useEffect(() => {
    if (!pinned) return;
    const t = setTimeout(() => setPinned(false), 2200);
    return () => clearTimeout(t);
  }, [pinned]);

  if (!enabled || !currentQuote) {
    return null;
  }

  const isFavorite = favoriteHashes.includes(currentQuote.hash);
  const reduceMotion = motionMode === 'minimal';

  const handleRefresh = () => {
    setCopied(false);
    setPinned(false);
    refreshQuote(signals);
  };

  const handlePin = () => {
    pinQuoteToStickyWall({
      quote: currentQuote,
      userId,
      workspaceId: targetWorkspaceId,
      isGuestSession,
    });
    setPinned(true);
  };

  const displayQuoteText = cleanQuoteDisplayText(currentQuote.text);

  const handleCopy = async () => {
    const formatted = `“${displayQuoteText}” — ${currentQuote.author}`;
    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
    } catch {
      // Clipboard API unavailable in restricted context
    }
  };

  const handleCreateCustom = (e: FormEvent) => {
    e.preventDefault();
    const created = addCustomQuote(customText, customAuthor);
    if (created) {
      setCustomText('');
      setCustomAuthor('');
      setComposerOpen(false);
    }
  };

  const isFocusVariant = variant === 'focus';
  const showActionsPersistently =
    (!isFocusVariant && alwaysShowActions) || touchExpanded || copied || pinned || composerOpen;

  if (variant === 'home')
    return (
      <aside data-testid="whisper-quote-home" className="max-w-3xl px-5 py-4 text-white">
        <blockquote className="font-display text-lg leading-snug text-balance md:text-xl">
          “{displayQuoteText}”
        </blockquote>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          <cite>— {currentQuote.author}</cite>
          <button
            data-testid="whisper-quote-refresh-btn"
            className="inline-flex items-center gap-1"
            onClick={handleRefresh}
          >
            <RotateCw size={13} /> Refresh
          </button>
          <details>
            <summary className="cursor-pointer">Source</summary>
            {currentQuote.contextLabel || currentQuote.author}
            {verse && <p lang="sa">{verse.sanskrit}</p>}
          </details>
          <button onClick={() => toggleFavoriteQuote(currentQuote.hash)}>
            {isFavorite ? 'Saved ✓' : 'Save'}
          </button>
        </div>
      </aside>
    );
  return (
    <aside
      data-testid={`whisper-quote-${variant}`}
      aria-label="Daily focus quote"
      aria-hidden={hidden || undefined}
      onClick={(e) => {
        e.stopPropagation();
        if (!hidden && !composerOpen) {
          setTouchExpanded((prev) => !prev);
        }
      }}
      className={cn(
        'group relative select-text transition-opacity duration-300',
        isFocusVariant
          ? 'mx-auto w-full max-w-xl border-0 bg-transparent p-0 text-center shadow-none'
          : 'w-full border-t border-[var(--border-subtle)]/70 bg-transparent px-1 pt-5 pb-2',
        hidden ? 'pointer-events-none opacity-0 select-none' : 'opacity-100',
        className,
      )}
    >
      <div className={cn(!isFocusVariant && 'relative z-10')}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={currentQuote.hash}
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 1 } : { opacity: 0, y: -4 }}
            transition={{ duration: reduceMotion ? 0 : 0.24, ease: 'easeOut' }}
          >
            <blockquote
              data-testid="whisper-quote-text"
              className={cn(
                'font-sticky-lora italic text-[var(--text-secondary)]',
                isFocusVariant
                  ? 'line-clamp-3 text-[16px] leading-[1.6] tracking-[0.01em] text-[var(--text-primary)] [text-shadow:0_2px_18px_rgba(0,0,0,0.45)] sm:text-[18px]'
                  : 'line-clamp-3 text-[14.5px] leading-[1.6] sm:text-[15.5px]',
              )}
            >
              “{displayQuoteText}”
            </blockquote>

            <div
              className={cn(
                'mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5',
                isFocusVariant ? 'justify-center' : 'mt-3 justify-between',
              )}
            >
              {/* Attribution + Subtle Category Tag (Home Card only) */}
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-[var(--text-muted)]">
                <span
                  data-testid="whisper-quote-author"
                  className={cn(
                    'font-medium tracking-[0.02em] text-[var(--text-secondary)]',
                    isFocusVariant && 'text-xs [text-shadow:0_1px_12px_rgba(0,0,0,0.45)]',
                  )}
                >
                  — {currentQuote.author}
                </span>
                {!isFocusVariant ? (
                  <span
                    data-testid="whisper-quote-context"
                    className="rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-1.5 py-0.5 text-[10.5px] font-medium tracking-wide text-[var(--text-muted)]"
                  >
                    {currentQuote.contextLabel}
                  </span>
                ) : null}
              </div>

              {/* Clean Hover/Focus-Revealed Controls */}
              <div
                onClick={(e) => e.stopPropagation()}
                className={cn(
                  'flex shrink-0 items-center gap-0.5 transition-opacity duration-200',
                  showActionsPersistently
                    ? 'opacity-100'
                    : isFocusVariant
                      ? 'opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 focus-visible:opacity-100'
                      : 'opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 focus-visible:opacity-100',
                )}
              >
                <button
                  type="button"
                  data-testid="whisper-quote-favorite-btn"
                  onClick={() => toggleFavoriteQuote(currentQuote.hash)}
                  aria-label={isFavorite ? 'Remove favorite quote' : 'Favorite quote'}
                  aria-pressed={isFavorite}
                  title={isFavorite ? 'Favorited' : 'Favorite'}
                  tabIndex={hidden ? -1 : 0}
                  className={cn(
                    'inline-flex h-7 w-7 items-center justify-center transition focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]',
                    isFocusVariant
                      ? cn(
                          'bg-transparent hover:scale-110',
                          isFavorite
                            ? 'text-rose-500'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                        )
                      : cn(
                          'rounded-locus-sm',
                          isFavorite
                            ? 'bg-rose-500/12 text-rose-500'
                            : 'text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
                        ),
                  )}
                >
                  <Heart
                    className={cn('h-3.5 w-3.5', isFavorite && 'fill-current')}
                    aria-hidden="true"
                  />
                </button>

                <button
                  type="button"
                  data-testid="whisper-quote-copy-btn"
                  onClick={() => void handleCopy()}
                  aria-label="Copy quote"
                  title={copied ? 'Copied' : 'Copy quote'}
                  tabIndex={hidden ? -1 : 0}
                  className={cn(
                    'inline-flex h-7 w-7 items-center justify-center transition focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]',
                    isFocusVariant
                      ? cn(
                          'bg-transparent hover:scale-110',
                          copied
                            ? 'text-[var(--accent-primary)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                        )
                      : cn(
                          'rounded-locus-sm',
                          copied
                            ? 'text-[var(--accent-primary)]'
                            : 'text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
                        ),
                  )}
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  data-testid="whisper-quote-pin-btn"
                  onClick={handlePin}
                  aria-label="Pin quote to Sticky Wall"
                  title={pinned ? 'Pinned to Sticky Wall' : 'Pin to Sticky Wall'}
                  tabIndex={hidden ? -1 : 0}
                  className={cn(
                    'inline-flex h-7 w-7 items-center justify-center transition focus:outline-none',
                    isFocusVariant
                      ? cn(
                          'bg-transparent hover:scale-110',
                          pinned
                            ? 'text-[var(--accent-primary)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                        )
                      : cn(
                          'rounded-locus-sm',
                          pinned
                            ? 'text-[var(--accent-primary)]'
                            : 'text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
                        ),
                  )}
                >
                  {pinned ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  data-testid="whisper-quote-refresh-btn"
                  onClick={handleRefresh}
                  aria-label="Next quote"
                  title="Next quote"
                  tabIndex={hidden ? -1 : 0}
                  className={cn(
                    'inline-flex h-7 w-7 items-center justify-center text-[var(--text-muted)] transition hover:text-[var(--text-primary)] focus:outline-none',
                    isFocusVariant
                      ? 'bg-transparent hover:scale-110'
                      : 'rounded-locus-sm hover:bg-[var(--bg-pill-track)]',
                  )}
                >
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                {!isFocusVariant ? (
                  <button
                    type="button"
                    data-testid="whisper-quote-add-custom-btn"
                    onClick={() => setComposerOpen((v) => !v)}
                    aria-label="Add custom quote"
                    title="Add personal quote"
                    tabIndex={hidden ? -1 : 0}
                    className={cn(
                      'inline-flex h-7 w-7 items-center justify-center rounded-locus-sm transition focus:outline-none',
                      composerOpen
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'text-[var(--text-muted)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {composerOpen ? (
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                ) : null}
              </div>
            </div>
      <div className="flex flex-wrap gap-3 text-xs text-[var(--text-secondary)]">
        <button
          type="button"
          className="inline-flex h-8 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-border)]"
          onClick={() => setRequested(reflectionKey)}
        >
          <Sparkles size={13} className="text-[var(--accent-primary)]" />
          <span>Reflect for my day</span>
        </button>
        <button
          type="button"
          className="inline-flex h-8 items-center rounded-locus-sm px-2.5 text-xs font-medium text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]"
          onClick={() => {
            recordFeedback(currentQuote.hash, 'dismissed');
            handleRefresh();
          }}
        >
          Dismiss
        </button>
        {verse && (
          <details className="w-full sm:w-auto">
            <summary className="inline-flex h-8 cursor-pointer items-center rounded-locus-sm px-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
              Original verse
            </summary>
            <p lang="sa" className="whitespace-pre-line py-2 text-base">
              {verse.sanskrit}
            </p>
            <span className="text-xs text-[var(--text-muted)]">{verse.transliteration}</span>
          </details>
        )}
      </div>
      {requested === reflectionKey && (
        <div
          className="mt-2.5 space-y-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-3.5 py-2.5 text-sm leading-relaxed text-[var(--text-primary)]"
          role="status"
        >
          {reflection
            ? reflection
                .replace(/\\n/g, '\n')
                .split(/\n+/)
                .map((line, i) => {
                  const clean = line
                    .replace(/^[-*•]\s*/, '')
                    .replace(/\*\*(.*?)\*\*/g, '$1')
                    .replace(/\$\\text\{([^}]*)\}\$/g, '$1')
                    .replace(/\\propto/g, '∝')
                    .replace(/\$([^$]+)\$/g, '$1')
                    .trim();
                  if (!clean) return null;
                  return (
                    <p key={i} className="text-xs leading-relaxed sm:text-sm">
                      {clean}
                    </p>
                  );
                })
            : 'Reflecting…'}
        </div>
      )}
          </motion.div>
        </AnimatePresence>

        {/* Inline Personal Quote Composer */}
        <AnimatePresence initial={false}>
          {composerOpen && !isFocusVariant ? (
            <motion.form
              key="custom-quote-composer"
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleCreateCustom}
              initial={reduceMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={reduceMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.16 }}
              className="mt-3 overflow-hidden border-t border-[var(--border-subtle)] pt-3"
            >
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={customText}
                  onChange={(e) => setCustomText(e.target.value)}
                  placeholder="Write a personal study mantra or quote..."
                  aria-label="Custom quote text"
                  className="h-9 flex-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
                <input
                  type="text"
                  value={customAuthor}
                  onChange={(e) => setCustomAuthor(e.target.value)}
                  placeholder="Author (optional)"
                  aria-label="Custom quote author"
                  className="h-9 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none sm:w-40"
                />
                <button
                  type="submit"
                  disabled={!customText.trim()}
                  className="locus-accent-btn h-9 shrink-0 rounded-locus-sm px-3.5 text-xs font-semibold disabled:opacity-45"
                >
                  Save Quote
                </button>
              </div>
            </motion.form>
          ) : null}
        </AnimatePresence>
      </div>
    </aside>
  );
}
