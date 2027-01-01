import { CompanionHub } from './CompanionHub';
import { ActionCard } from './ActionCard';
import { companionModes, useLumiPreferencesStore as usePrefs } from '@/stores/lumiPreferencesStore';
import { LumiVoiceCallView } from './LumiVoiceCallView';
import { sentences } from '@/lib/lumi/voiceEngine';
import { previewAction, type Preview } from '@/lib/lumi/automation';
import { LiquidGlassSurface } from '@/components/ui/LiquidGlassSurface';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import {
  AlertTriangle,
  ArrowUp,
  AudioLines,
  Check,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Mic,
  Settings,
  RefreshCw,
  ShieldAlert,
  Square,
  X,
} from 'lucide-react';
import { StreamingMarkdown } from '@/components/ai/chat/StreamingMessage';
import { type Pose } from '@/components/lumi/LumiAvatar';
import { LumiAvatarStage } from '@/components/lumi/avatars/LumiAvatarStage';
import { useLumiPresenceStore } from '@/stores/useLumiPresenceStore';
import { LumiCustomizerDrawer } from '@/components/lumi/LumiCustomizerDrawer';
import { TinyAsrFirstRunBanner } from '@/components/lumi/TinyAsrFirstRunBanner';
import {
  createExecutionContext,
  executeLumiActions,
  type ActionFeedStep,
  type PlannedLumiAction,
} from '@/lib/lumi/actionRegistry';
import { parseTier1Command, type LumiDisambiguationPrompt } from '@/lib/lumi/commandEngine';
import { takeRequest } from '@/lib/lumi/commandRegistry';
import { prepareRoute } from '@/lib/lumi/navigation';
import { runTier2Assistant } from '@/lib/lumi/tier2Client';
import {
  cancelVoice,
  listen,
  speakCascade,
} from '@/lib/lumi/voiceEngine';
import { cn } from '@/lib/utils';
import {
  getAuraMeta,
  getVoiceLanguageMeta,
  useLumiPreferencesStore,
} from '@/stores/lumiPreferencesStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { usePlayerStore } from '@/stores/usePlayerStore';

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  steps?: ActionFeedStep[];
  automationPlan?: Preview;
  confirmAction?: PlannedLumiAction;
  pendingRemainingActions?: PlannedLumiAction[];
  confirmResolved?: 'confirmed' | 'cancelled';
  disambiguation?: LumiDisambiguationPrompt;
  undoAction?: {
    label: string;
    viewRoute?: string;
    onUndo: () => Promise<void> | void;
    undone?: boolean;
  };
  isError?: boolean;
}

type LumiRuntimeState = 'ready' | 'listening' | 'thinking' | 'acting' | 'speaking' | 'offline';

function getDynamicRouteChips(pathname: string, hasTrack: boolean): string[] {
  if (pathname.startsWith('/batches') && hasTrack) {
    return ['Play next lecture', 'Bookmark timestamp', 'Start 50m study session'];
  }
  if (pathname.startsWith('/batches')) {
    return ['Play next lecture', 'Open Code Studio', 'Start 25m focus timer'];
  }
  if (pathname.startsWith('/habits')) {
    return ["Check off today's habits", 'Show streaks', 'Add new habit'];
  }
  if (pathname.startsWith('/tasks')) {
    return ['Reschedule overdue tasks', 'Auto-schedule tasks', 'Open Planner'];
  }
  if (pathname.startsWith('/planner')) {
    return ['Auto-schedule tasks', 'Add study block', 'Start 25m focus timer'];
  }
  if (pathname.startsWith('/focus')) {
    return ['Toggle Zen mode', 'Play monsoon rain', 'Start 50m focus timer'];
  }
  if (pathname.startsWith('/sticky-walls')) {
    return ['Add yellow sticky Review formulas', 'Open Tasks', 'Open Library'];
  }
  if (pathname.startsWith('/library')) {
    return ['Add note Key formulas', 'Open Revision Queue', 'Open Batchify'];
  }
  if (pathname.startsWith('/code-studio')) {
    return ['Run code', 'Open Code Studio in C++', 'Start 25m focus timer'];
  }
  if (pathname.startsWith('/revision')) {
    return ['Start Feynman recall', 'Open Batchify', 'Start 25m focus timer'];
  }
  return ['Open Batchify', 'Start 25m focus timer', 'Open Tasks'];
}

export interface LumiPopoverProps {
  open: boolean;
  onClose: () => void;
}

export function LumiPopover({ open, onClose }: LumiPopoverProps) {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const owner = useAuthStore((s) => s.user?.id ?? 'local-user');
  const activeTrack = usePlayerStore((s) => s.activeTrack);

  const displayName = useLumiPreferencesStore((s) => s.displayName);
  const aura = useLumiPreferencesStore((s) => s.aura);
  const voiceLanguage = useLumiPreferencesStore((s) => s.voiceLanguage);
  const speechRate = useLumiPreferencesStore((s) => s.speechRate);
  const autoSpeakReplies = useLumiPreferencesStore((s) => s.autoSpeakReplies);
  const preferredVoiceUri = useLumiPreferencesStore((s) => s.preferredVoiceUri);

  const auraMeta = getAuraMeta(aura);
  const langMeta = getVoiceLanguageMeta(voiceLanguage);

  const defaults = usePrefs();
  const [mode, setMode] = useState(defaults.defaultMode),
    [privateMode, setPrivate] = useState(defaults.privateVent),
    [fatigue, nudge] = useState(false);
  const [viewMode, setViewMode] = useState<'chat' | 'customizer'>('chat');
  const [engine, setEngine] = useState('');
  const [liveVoiceCall, setLiveVoiceCall] = useState(false);
  const [dictatingInline, setDictatingInline] = useState(false);
  const [runtimeState, setRuntimeState] = useState<LumiRuntimeState>('ready');
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState('');
  const [streamPreview, setStreamPreview] = useState('');
  const [liveSteps, setLiveSteps] = useState<ActionFeedStep[]>([]);
  const [audioLevel, setAudioLevel] = useState(0);
  const [offlineRetryPrompt, setOfflineRetryPrompt] = useState<string | null>(null);

  const panelRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const abortRef = useRef<AbortController | null>(null);
  const stopListenRef = useRef<(() => void) | null>(null);
  const sendRef = useRef<(text: string, opts?: { fromVoice?: boolean }) => Promise<void>>(
    async () => {},
  );
  const liveVoiceCallRef = useRef(liveVoiceCall);
  liveVoiceCallRef.current = liveVoiceCall;
  const idleVoiceState = useCallback(
    () => (liveVoiceCallRef.current ? 'listening' : 'ready'),
    [],
  );

  // Position popover safely beneath TopHud trigger without clipping
  useLayoutEffect(() => {
    if (!open) return;
    const anchor = document.querySelector('[aria-label="Open Lumi"]');
    function position() {
      const el = panelRef.current;
      if (!el) return;
      const r = anchor?.getBoundingClientRect();
      const top = Math.max(12, (r?.bottom || 52) + 8);
      el.style.top = `${top}px`;
      el.style.maxHeight = `min(78dvh, 640px, calc(100dvh - ${top + 14}px))`;
      el.style.left = `${Math.max(
        10,
        Math.min(
          window.innerWidth - el.offsetWidth - 10,
          (r?.right || window.innerWidth) - el.offsetWidth,
        ),
      )}px`;
    }
    position();
    window.addEventListener('resize', position);
    return () => window.removeEventListener('resize', position);
  }, [open, pathname, viewMode]);

  const stopAllAudioAndListening = useCallback(() => {
    stopListenRef.current?.();
    stopListenRef.current = null;
    cancelVoice(abortRef.current);
    abortRef.current = null;
    setAudioLevel(0);
    setDictatingInline(false);
  }, []);

  useEffect(() => {
    if (!open) {
      if (mode !== defaults.defaultMode || (privateMode && mode === 'Support')) {
        setTurns([]);
        setInput('');
        setOfflineRetryPrompt(null);
        setStreamPreview('');
      }
      setMode(defaults.defaultMode);
      setPrivate(defaults.privateVent);
      stopAllAudioAndListening();
      setLiveVoiceCall(false);
      setRuntimeState('ready');
      setViewMode('chat');
      return;
    }

    const receivePending = () => {
      const queued = takeRequest();
      if (queued) void sendRef.current(queued, { fromVoice: false });
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    receivePending();
    window.addEventListener('lumi-request', receivePending);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('lumi-request', receivePending);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, stopAllAudioAndListening]);

  useEffect(() => {
    useLumiPresenceStore
      .getState()
      .setAiState(
        runtimeState === 'thinking' || runtimeState === 'acting'
          ? 'ai_thinking'
          : runtimeState === 'speaking'
            ? 'ai_speaking'
            : null,
      );
    return () => {
      useLumiPresenceStore.getState().setAiState(null);
    };
  }, [runtimeState]);

  useEffect(() => {
    const onVoiceLaunch = () => {
      setLiveVoiceCall(true);
      setViewMode('chat');
      setRuntimeState('listening');
    };
    window.addEventListener('locus:lumi-voice-launch', onVoiceLaunch);
    return () => window.removeEventListener('locus:lumi-voice-launch', onVoiceLaunch);
  }, []);

  useEffect(() => {
    return () => {
      stopAllAudioAndListening();
    };
  }, [stopAllAudioAndListening]);

  useEffect(() => {
    if (!stickToBottomRef.current) return;
    const raf = window.requestAnimationFrame(() => {
      const node = scrollRef.current;
      if (node && stickToBottomRef.current) {
        node.scrollTop = node.scrollHeight;
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [turns.length, streamPreview, liveSteps, viewMode]);

  const speakResponse = useCallback(
    (displayText: string, ttsText?: string, spokenFallback?: string, forceVoice = false) => {
      const shouldSpeak = forceVoice || liveVoiceCall || autoSpeakReplies;
      if (!shouldSpeak) return;
      setEngine('');
      setRuntimeState('speaking');
      void speakCascade({
        displayText,
        ttsText,
        spokenFallbackText: spokenFallback,
        langKey: voiceLanguage,
        rate: speechRate,
        preferredVoiceUri,
        cancelExisting: true,
        onEngine: setEngine,
        onEnd: () => {
          setRuntimeState((prev) => (prev === 'speaking' ? idleVoiceState() : prev));
        },
      });
    },
    [liveVoiceCall, autoSpeakReplies, voiceLanguage, speechRate, preferredVoiceUri, idleVoiceState],
  );

  const navigateHref = useCallback(
    async (href: string) => {
      prepareRoute(href);
      await navigate({ href });
    },
    [navigate],
  );

  const runActionBatch = useCallback(
    async (planned: PlannedLumiAction[], assistantTurnId: string, allowDestructive = false) => {
      setRuntimeState('acting');
      setLiveSteps([]);
      const ctx = createExecutionContext(navigateHref);
      const report = await executeLumiActions(planned, ctx, {
        allowDestructive,
        confirmMutations: !allowDestructive,
        onStepUpdate: (steps) => setLiveSteps(steps),
      });
      setLiveSteps([]);

      setTurns((prev) =>
        prev.map((t) =>
          t.id === assistantTurnId
            ? {
                ...t,
                steps: report.steps,
                confirmAction: report.pendingConfirmAction,
                pendingRemainingActions: report.pendingRemainingActions,
                undoAction:
                  report.mutatedSummary && report.undoAll
                    ? {
                        label: report.steps.length > 1 ? 'Undo all' : 'Undo',
                        viewRoute: report.viewRoute,
                        onUndo: report.undoAll,
                      }
                    : undefined,
              }
            : t,
        ),
      );
      return report;
    },
    [navigateHref],
  );

  const handleConfirmDestructive = useCallback(
    async (turn: ChatTurn, approved: boolean) => {
      if (!turn.confirmAction) return;
      if (!approved) {
        setTurns((prev) =>
          prev.map((t) =>
            t.id === turn.id
              ? {
                  ...t,
                  confirmResolved: 'cancelled',
                  content: 'Cancelled — nothing was changed.',
                }
              : t,
          ),
        );
        setRuntimeState(idleVoiceState());
        if (liveVoiceCall) {
          speakResponse('Cancelled — nothing was changed.', undefined, undefined, true);
        }
        return;
      }

      setTurns((prev) =>
        prev.map((t) => (t.id === turn.id ? { ...t, confirmResolved: 'confirmed' } : t)),
      );
      const batchToRun = [turn.confirmAction, ...(turn.pendingRemainingActions ?? [])];
      const report = await runActionBatch(batchToRun, turn.id, true);
      const failed = report.steps.filter((s) => s.status === 'failed');
      const summary = failed.length
        ? `Could not complete: ${failed[0].detail}`
        : report.mutatedSummary || 'Done.';
      setTurns((prev) =>
        prev.map((t) =>
          t.id === turn.id ? { ...t, content: summary, isError: failed.length > 0 } : t,
        ),
      );
      setRuntimeState(idleVoiceState());
      speakResponse(summary, undefined, undefined, liveVoiceCall);
    },
    [idleVoiceState, liveVoiceCall, runActionBatch, speakResponse],
  );

  const handleSend = useCallback(
    async (rawText: string, opts: { fromVoice?: boolean } = {}) => {
      const text = rawText.trim();
      if (!text) return;

      stopAllAudioAndListening();
      setOfflineRetryPrompt(null);

      const pendingTurn = [...turns]
        .reverse()
        .find((t) => t.role === 'assistant' && t.confirmAction && !t.confirmResolved);
      if (pendingTurn?.confirmAction) {
        const norm = text.toLowerCase().replace(/[.!?,]/g, '').trim();
        const isApprove = /^(yes|yeah|yep|confirm|do it|go ahead|proceed|ok|okay|sure|haan|ha|houdu|apply|create it|save it)$/i.test(norm);
        const isCancel = /^(no|nope|cancel|stop|dont|don't|nahi|beda|abort|never mind|skip)$/i.test(norm);
        if (isApprove || isCancel) {
          setInput('');
          await handleConfirmDestructive(pendingTurn, isApprove);
          return;
        }
        setTurns((prev) =>
          prev.map((t) => (t.id === pendingTurn.id ? { ...t, confirmResolved: 'cancelled' } : t)),
        );
      }

      const controller = new AbortController();
      abortRef.current = controller;

      const userTurn: ChatTurn = {
        id: `u-${Date.now().toString(36)}`,
        role: 'user',
        content: text,
      };
      const assistantId = `a-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;

      setInput('');
      setStreamPreview('');
      setTurns((prev) => [...prev, userTurn]);

      const tier1 = parseTier1Command(text, voiceLanguage);

      // Ignore filler-only micro-utterances on voice calls (e.g. "um", "uh")
      if (opts.fromVoice && !tier1.matched && !tier1.needsReasoning) {
        setTurns((prev) => prev.filter((t) => t.id !== userTurn.id));
        if (abortRef.current === controller) abortRef.current = null;
        setRuntimeState(idleVoiceState());
        return;
      }

      // Ambiguous entity match -> show 1-tap disambiguation chips instead of guessing
      if (mode === 'Co-Pilot' && tier1.matched && tier1.disambiguation) {
        setTurns((prev) => [
          ...prev,
          {
            id: assistantId,
            role: 'assistant',
            content: tier1.displayReply,
            disambiguation: tier1.disambiguation,
          },
        ]);
        if (abortRef.current === controller) abortRef.current = null;
        speakResponse(tier1.displayReply, tier1.ttsText, tier1.spokenReply, Boolean(opts.fromVoice));
        setRuntimeState((prev) => (prev === 'speaking' ? 'speaking' : idleVoiceState()));
        return;
      }

      if (mode === 'Co-Pilot' && tier1.matched && tier1.actions.length > 0) {
        setTurns((prev) => [
          ...prev,
          { id: assistantId, role: 'assistant', content: tier1.displayReply },
        ]);
        const report = await runActionBatch(tier1.actions, assistantId, false);
        if (controller.signal.aborted) return;

        const failedSteps = report.steps.filter((s) => s.status === 'failed');
        let finalDisplay = tier1.displayReply;
        let finalSpoken = tier1.spokenReply;
        let finalTts = tier1.ttsText;

        if (report.pendingConfirmAction) {
          const summary = report.pendingConfirmSummary || report.pendingConfirmAction.label || 'make this change';
          finalDisplay = `Confirm: ${summary}? Say "Yes" to proceed or "Cancel".`;
          finalSpoken = finalDisplay;
          finalTts = finalDisplay;
        } else if (failedSteps.length > 0) {
          finalDisplay =
            report.partialFailureSummary ??
            `Could not complete: ${failedSteps.map((s) => s.detail || s.label).join('; ')}`;
          finalSpoken = finalDisplay;
          finalTts = finalDisplay;
        } else {
          window.dispatchEvent(new CustomEvent('lumi-pose', { detail: 'celebrating' }));
        }

        setTurns((prev) =>
          prev.map((t) =>
            t.id === assistantId
              ? {
                  ...t,
                  content: finalDisplay,
                  isError: failedSteps.length > 0,
                }
              : t,
          ),
        );

        if (abortRef.current === controller) abortRef.current = null;
        if (failedSteps.length === 0) {
          speakResponse(finalDisplay, finalTts, finalSpoken, Boolean(opts.fromVoice));
          setRuntimeState((prev) => (prev === 'speaking' ? 'speaking' : idleVoiceState()));
        } else {
          setRuntimeState(idleVoiceState());
        }
        return;
      }

      // Check Lumi smart workspace automations (reschedule overdue, exam plan, notes -> flashcards, brain dump, capture note)
      setRuntimeState('thinking');
      try {
        const automationPlan = await previewAction(text, controller.signal);
        if (controller.signal.aborted) return;
        if (automationPlan) {
          setTurns((prev) => [
            ...prev,
            {
              id: assistantId,
              role: 'assistant',
              content: `Here is your plan for "${automationPlan.title}". Review and click Apply to save it.`,
              automationPlan,
            },
          ]);
          setRuntimeState(idleVoiceState());
          if (abortRef.current === controller) abortRef.current = null;
          return;
        }
      } catch (autoErr) {
        if (controller.signal.aborted) return;
        const msg = autoErr instanceof Error ? autoErr.message : 'Could not prepare this automation.';
        setTurns((prev) => [
          ...prev,
          { id: assistantId, role: 'assistant', content: msg, isError: true },
        ]);
        setRuntimeState(idleVoiceState());
        if (abortRef.current === controller) abortRef.current = null;
        return;
      }

      // Tier 2: Conversation-aware & screen-aware assistant
      try {
        const historyPayload = [...turns.slice(-9), userTurn].map((t) => ({
          role: t.role,
          content: t.content,
        }));
        let visibleSoFar = '',
          queue = Promise.resolve(),
          queued = false;
        const feed = sentences((sentence) => {
          queued = true;
          queue = queue.then(async () => {
            if (controller.signal.aborted) return;
            setRuntimeState('speaking');
            await speakCascade({
              displayText: sentence,
              langKey: voiceLanguage,
              rate: speechRate,
              cancelExisting: false,
              onEngine: setEngine,
            });
          });
        });
        const tier2 = await runTier2Assistant({
          owner,
          companion: mode,
          history: historyPayload,
          voiceLanguage,
          voiceMode: Boolean(opts.fromVoice || liveVoiceCall),
          signal: controller.signal,
          onToken: (visible) => {
            if (controller.signal.aborted) return;
            setStreamPreview(visible);
            if (liveVoiceCall && visible.startsWith(visibleSoFar)) {
              feed(visible.slice(visibleSoFar.length));
              visibleSoFar = visible;
            }
          },
        });

        if (controller.signal.aborted) return;
        setStreamPreview('');

        const replyText = tier2.reply?.trim() || 'Got it — ready for your next question.';
        const assistantTurn: ChatTurn = {
          id: assistantId,
          role: 'assistant',
          content: replyText,
        };
        setTurns((prev) => [...prev, assistantTurn]);

        if (mode === 'Co-Pilot' && tier2.actions.length > 0) {
          const report = await runActionBatch(tier2.actions, assistantId, false);
          if (controller.signal.aborted) return;
          if (report.pendingConfirmAction) {
            const summary = report.pendingConfirmSummary || report.pendingConfirmAction.label || 'make this change';
            const confirmPrompt = `Confirm: ${summary}? Say "Yes" to proceed or "Cancel".`;
            setTurns((prev) =>
              prev.map((t) => (t.id === assistantId ? { ...t, content: confirmPrompt } : t)),
            );
            speakResponse(confirmPrompt, confirmPrompt, confirmPrompt, Boolean(opts.fromVoice || liveVoiceCall));
            setRuntimeState((prev) => (prev === 'speaking' ? 'speaking' : idleVoiceState()));
            return;
          }
          const failed = report.steps.filter((s) => s.status === 'failed');
          if (failed.length > 0) {
            const honestMsg = `${tier2.reply ? `${tier2.reply} ` : ''}(${failed
              .map((f) => f.detail || f.label)
              .join('; ')})`;
            setTurns((prev) =>
              prev.map((t) => (t.id === assistantId ? { ...t, content: honestMsg } : t)),
            );
            setRuntimeState('ready');
            speakResponse(honestMsg, undefined, undefined, Boolean(opts.fromVoice));
            return;
          }
        }

        if (queued) {
          feed(
            replyText.startsWith(visibleSoFar) ? replyText.slice(visibleSoFar.length) : '',
            true,
          );
          await queue;
          if (!controller.signal.aborted) setRuntimeState(idleVoiceState());
          return;
        }
        speakResponse(replyText, tier2.ttsText, tier2.spokenFallback, Boolean(opts.fromVoice));
        setRuntimeState((prev) => (prev === 'speaking' ? 'speaking' : idleVoiceState()));
      } catch (err) {
        if (controller.signal.aborted) return;
        cancelVoice(controller);
        setStreamPreview('');
        const rawMsg = err instanceof Error ? err.message : 'Something went wrong.';
        const isNetwork = /offline|failed to fetch|network|unreachable/i.test(rawMsg);
        if (isNetwork) {
          setOfflineRetryPrompt(text);
          setRuntimeState('offline');
          // Remove redundant empty assistant bubble if network failed; show clean inline retry banner
        } else {
          setTurns((prev) => [
            ...prev,
            { id: assistantId, role: 'assistant', content: rawMsg, isError: true },
          ]);
          setRuntimeState('ready');
        }
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
      }
    },
    [
      stopAllAudioAndListening,
      voiceLanguage,
      runActionBatch,
      speakResponse,
      turns,
      owner,
      liveVoiceCall,
      speechRate,
      mode,
    ],
  );

  sendRef.current = handleSend;
  const [ambient, setAmbient] = useState<{ text: string; submit: boolean }>();
  useEffect(() => {
    const receive = (e: Event) => {
      stopAllAudioAndListening();
      setRuntimeState('ready');
      setViewMode('chat');
      setLiveVoiceCall(false);
      setMode('Co-Pilot');
      if (mode !== 'Co-Pilot') {
        setTurns([]);
        setStreamPreview('');
        setOfflineRetryPrompt(null);
        setInput('');
      }
      setAmbient((e as CustomEvent).detail);
    };
    window.addEventListener('ambient-lumi', receive);
    return () => window.removeEventListener('ambient-lumi', receive);
  }, [mode, stopAllAudioAndListening]);
  useEffect(() => {
    if (!open || !ambient) return;
    setAmbient(undefined);
    if (ambient.submit) void sendRef.current(ambient.text);
    else setInput(ambient.text);
  }, [open, ambient]);

  // Inline dictation inside text composer (stays in chat view — never hijacks into Voice screen)
  const handleToggleInlineDictation = () => {
    if (dictatingInline) {
      stopAllAudioAndListening();
      setRuntimeState('ready');
      return;
    }
    stopAllAudioAndListening();
    setViewMode('chat');
    setDictatingInline(true);
    setRuntimeState('listening');

    const baseInput = input.trim();
    stopListenRef.current = listen(
      langMeta.sttLang,
      (partial) => {
        setInput(baseInput ? `${baseInput} ${partial}` : partial);
      },
      (finalText) => {
        stopListenRef.current = null;
        setAudioLevel(0);
        setDictatingInline(false);
        setRuntimeState('ready');
        const combined = baseInput ? `${baseInput} ${finalText}`.trim() : finalText.trim();
        if (combined) setInput(combined);
      },
      () => {
        stopListenRef.current = null;
        setAudioLevel(0);
        setDictatingInline(false);
        setRuntimeState('ready');
      },
      setAudioLevel,
      undefined,
      1100,
    );
  };

  const startLiveVoiceCall = () => {
    stopAllAudioAndListening();
    setEngine('');
    setStreamPreview('');
    setLiveVoiceCall(true);
    setViewMode('chat');
    setRuntimeState('listening');
  };



  if (!open || typeof document === 'undefined') return null;

  const avatarPose: Pose =
    runtimeState === 'listening'
      ? 'listening'
      : runtimeState === 'thinking'
        ? 'thinking'
        : runtimeState === 'acting'
          ? 'acting'
          : runtimeState === 'speaking'
            ? 'speaking'
            : 'idle';

  const statusLabel =
    runtimeState === 'listening'
      ? 'Listening'
      : runtimeState === 'thinking'
        ? 'Thinking'
        : runtimeState === 'acting'
          ? 'Acting'
          : runtimeState === 'speaking'
            ? 'Speaking'
            : runtimeState === 'offline'
              ? 'Offline'
              : 'Ready';

  const chips = getDynamicRouteChips(pathname, Boolean(activeTrack));
  const latestAssistant = [...turns].reverse().find((t) => t.role === 'assistant');

  return createPortal(
    <>
      <div
        aria-hidden="true"
        data-testid="lumi-backdrop"
        onClick={onClose}
        className={cn(
          'fixed inset-0 z-[10000] transition-opacity duration-200',
          liveVoiceCall
            ? 'bg-black/60 backdrop-blur-md'
            : 'bg-black/25 backdrop-blur-[2px]',
        )}
      />
      <LiquidGlassSurface
        activeGlow={['speaking', 'thinking', 'listening'].includes(runtimeState) || audioLevel > 0.1}
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={`${displayName} Co-Pilot`}
        data-testid="lumi-popover"
        data-mode-name={mode}
        className={cn(
          'fixed z-[10001] flex max-h-[calc(100dvh-24px)] w-[min(410px,calc(100vw-20px))] flex-col gap-2.5 overflow-hidden rounded-locus-lg p-3.5 text-[13px] text-[var(--text-primary)]',
          liveVoiceCall
            ? '!bg-[#FDFCF8] dark:!bg-[#090A0E]'
            : '!bg-[#FDFCF8]/95 dark:!bg-[#0B0C10]/95',
        )}
        style={{
          boxShadow: `0 24px 60px -12px rgba(0,0,0,0.55), 0 0 0 1px ${auraMeta.soft}`,
        }}
      >
      {/* Decluttered Header */}
      <header className="flex items-center gap-2 border-b border-slate-200/80 pb-2.5 dark:border-white/[0.08]">
        <div className="shrink-0">
          <LumiAvatarStage
            size="sm"
            auraId={fatigue ? 'golden-rim' : undefined}
            eventOverride={
              avatarPose === 'thinking'
                ? 'ai_thinking'
                : avatarPose === 'speaking'
                  ? 'ai_speaking'
                  : undefined
            }
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="shrink-0 whitespace-nowrap font-display text-sm font-semibold text-[var(--text-primary)]">
              {displayName}
            </span>
            <span
              data-testid="lumi-state-badge"
              className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
              style={{
                backgroundColor:
                  runtimeState === 'offline' ? 'rgba(245, 158, 11, 0.16)' : auraMeta.soft,
                color: 'var(--text-primary)',
              }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{
                  backgroundColor: runtimeState === 'offline' ? '#F59E0B' : auraMeta.primary,
                }}
              />
              {statusLabel}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {/* Header Hands-Free Live Voice Call Button */}
          <button
            type="button"
            data-testid="lumi-live-voice-btn"
            aria-pressed={liveVoiceCall}
            aria-label={liveVoiceCall ? 'Exit live voice call' : 'Start live voice call'}
            title="Hands-free Live Voice Call"
            onClick={() => {
              if (liveVoiceCall) {
                stopAllAudioAndListening();
                setLiveVoiceCall(false);
                setRuntimeState('ready');
              } else {
                startLiveVoiceCall();
              }
            }}
            className={cn(
              'inline-flex h-7 w-7 items-center justify-center rounded-full border transition outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
              liveVoiceCall
                ? 'border-transparent text-white'
                : 'border-slate-200/80 text-[var(--text-secondary)] hover:text-[var(--text-primary)] dark:border-white/[0.08]',
            )}
            style={liveVoiceCall ? { backgroundColor: auraMeta.primary } : undefined}
          >
            <AudioLines className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {/* Customize Toggle */}
          <button
            type="button"
            data-testid="lumi-customize-btn"
            aria-pressed={viewMode === 'customizer'}
            onClick={() => {
              if (liveVoiceCall) {
                stopAllAudioAndListening();
                setLiveVoiceCall(false);
                setRuntimeState('ready');
              }
              setViewMode((m) => (m === 'customizer' ? 'chat' : 'customizer'));
            }}
            title="Settings"
            className={cn(
              'inline-flex h-7 w-7 items-center justify-center rounded-full border transition outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
              viewMode === 'customizer'
                ? 'border-[var(--lumi-aura-primary)] bg-[var(--lumi-aura-soft)] text-[var(--text-primary)]'
                : 'border-slate-200/80 text-[var(--text-secondary)] hover:text-[var(--text-primary)] dark:border-white/[0.08]',
            )}
          >
            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            aria-label="Close Lumi"
            data-testid="lumi-close-btn"
            onClick={onClose}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* First-run TinyASR ~32 MB primary offline voice setup */}
      {viewMode === 'chat' && <TinyAsrFirstRunBanner compact={liveVoiceCall} />}

      {/* Subtle Offline Retry Banner (replaces raw "Failed to fetch") */}
      {offlineRetryPrompt && viewMode === 'chat' && (
        <div
          data-testid="lumi-offline-banner"
          className="flex items-center justify-between gap-2 rounded-locus-sm border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-200"
        >
          <span>You appear to be offline — study controls still work</span>
          <button
            type="button"
            data-testid="lumi-offline-retry-btn"
            onClick={() => void handleSend(offlineRetryPrompt, { fromVoice: liveVoiceCall })}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10.5px] font-semibold hover:bg-amber-500/30 outline-none focus-visible:ring-1 focus-visible:ring-amber-400"
          >
            <RefreshCw className="h-2.5 w-2.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {viewMode === 'chat' && !liveVoiceCall && (
        <nav className="lumi-tabs">
          {companionModes.map((m) => (
            <button
              key={m}
              aria-pressed={mode === m}
              onClick={() => {
                if (m === mode) return;
                stopAllAudioAndListening();
                setRuntimeState('ready');
                setTurns([]);
                setInput('');
                setStreamPreview('');
                setOfflineRetryPrompt(null);
                setLiveSteps([]);
                setMode(m);
              }}
            >
              {m}
            </button>
          ))}
        </nav>
      )}
      {/* Body */}
      {viewMode === 'customizer' ? (
        <LumiCustomizerDrawer
          onBack={() => setViewMode('chat')}
          onTestVoice={() =>
            speakResponse(
              voiceLanguage === 'hinglish'
                ? `Hey bro, main ${displayName} hoon! Chalo padhai start karte hain.`
                : voiceLanguage === 'kanglish'
                  ? `Hey bro, naanu ${displayName}! Ready to lock in and study.`
                  : voiceLanguage === 'hi'
                    ? `नमस्ते, मैं ${displayName} हूँ। चलिए पढ़ाई शुरू करते हैं!`
                    : voiceLanguage === 'kn'
                      ? `ನಮಸ್ಕಾರ, ನಾನು ${displayName}. ಓದಲು ಶುರು ಮಾಡೋಣ!`
                      : `Hey, I'm ${displayName}! Ready to lock in and get things done.`,
              undefined,
              undefined,
              true,
            )
          }
        />
      ) : liveVoiceCall ? (
        <LumiVoiceCallView
          state={runtimeState}
          pose={avatarPose}
          engine={engine}
          caption={streamPreview || latestAssistant?.content || ''}
          liveSteps={liveSteps.length > 0 ? liveSteps : latestAssistant?.steps}
          onUndoLast={
            latestAssistant?.undoAction && !latestAssistant.undoAction.undone
              ? () => {
                  void latestAssistant.undoAction?.onUndo();
                }
              : undefined
          }
          send={(value) => void sendRef.current(value, { fromVoice: true })}
          interrupt={() => {
            stopAllAudioAndListening();
            setRuntimeState('listening');
          }}
          listen={() => setRuntimeState('listening')}
          end={() => {
            stopAllAudioAndListening();
            setRuntimeState('ready');
            setLiveVoiceCall(false);
          }}
        />
      ) : (
        <div
          ref={scrollRef}
          data-testid="lumi-chat-log"
          aria-live="polite"
          onScroll={(e) => {
            const node = e.currentTarget;
            stickToBottomRef.current =
              node.scrollHeight - node.scrollTop - node.clientHeight < 64;
          }}
          className="min-h-[210px] flex-1 space-y-2.5 overflow-y-auto [overflow-anchor:none] px-0.5 py-1"
        >
          <CompanionHub
            mode={mode}
            nudge={nudge}
            privateMode={privateMode}
            toggle={() => setPrivate(!privateMode)}
            send={(value) => void handleSend(value)}
          />
          {mode === 'Co-Pilot' && turns.length === 0 && (
            <div className="flex h-full min-h-[190px] flex-col items-center justify-center gap-2.5 text-center">
              <LumiAvatarStage size="md" interactive={false} />
              <div>
                <p className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  What are we tackling right now?
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  Ask anything, run automations, or command LOCUS.
                </p>
              </div>
              <div className="mt-1 flex flex-wrap justify-center gap-1.5">
                {[
                  { label: 'Reschedule overdue tasks', cmd: 'Reschedule overdue tasks' },
                  { label: 'Exam week plan', cmd: 'Plan my exam study schedule' },
                  { label: 'Notes to Flashcards', cmd: 'Turn my notes into flashcards' },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    data-testid="lumi-automation-chip"
                    onClick={() => void handleSend(item.cmd, { fromVoice: false })}
                    className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-primary)] transition hover:brightness-105"
                  >
                    ✦ {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {turns.map((turn) => (
            <div key={turn.id} className="space-y-1.5">
              <div
                className={cn(
                  'max-w-[88%] rounded-locus-md px-3 py-2 text-[13px] leading-relaxed',
                  turn.role === 'user'
                    ? 'ml-auto w-fit text-white'
                    : turn.isError
                      ? 'border border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                      : 'bg-[#F5F5F7] text-[#0F172A] dark:bg-[#141519] dark:text-[#F5F5F7]',
                )}
                style={turn.role === 'user' ? { backgroundColor: auraMeta.primary } : undefined}
              >
                {turn.role === 'assistant' ? (
                  <StreamingMarkdown content={turn.content} />
                ) : (
                  turn.content
                )}
              </div>

              {turn.automationPlan && (
                <ActionCard plan={turn.automationPlan} />
              )}

              {/* Never duplicate an already-shown error bubble inside ActionFeed */}
              {turn.steps && turn.steps.length > 0 && !turn.isError && (
                <ActionFeedList
                  steps={turn.steps}
                  auraPrimary={auraMeta.primary}
                  onJump={(path) => void navigateHref(path)}
                />
              )}

              {turn.disambiguation && turn.disambiguation.options.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5" data-testid="lumi-disambiguation-chips">
                  {turn.disambiguation.options.map((opt) => (
                    <button
                      key={opt.command}
                      type="button"
                      onClick={() => void handleSend(opt.command)}
                      className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}

              {turn.undoAction && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {turn.undoAction.viewRoute && (
                    <button
                      type="button"
                      onClick={() => void navigateHref(turn.undoAction!.viewRoute!)}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
                    >
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      <span>View</span>
                    </button>
                  )}
                  {turn.undoAction.undone ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)]">
                      <Check className="h-3 w-3 text-emerald-500" aria-hidden="true" />
                      <span>Reverted</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        await turn.undoAction?.onUndo();
                        setTurns((prev) =>
                          prev.map((item) =>
                            item.id === turn.id && item.undoAction
                              ? { ...item, undoAction: { ...item.undoAction, undone: true } }
                              : item,
                          ),
                        );
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-primary)] transition hover:opacity-90"
                    >
                      <span>{turn.undoAction.label}</span>
                    </button>
                  )}
                </div>
              )}

              {turn.confirmAction && !turn.confirmResolved && (
                <ConfirmCard
                  action={turn.confirmAction}
                  auraPrimary={auraMeta.primary}
                  onDecision={(ok) => void handleConfirmDestructive(turn, ok)}
                />
              )}
            </div>
          ))}

          {liveSteps.length > 0 && (
            <ActionFeedList
              steps={liveSteps}
              auraPrimary={auraMeta.primary}
              onJump={(path) => void navigateHref(path)}
            />
          )}

          {runtimeState === 'thinking' && (
            <div className="rounded-locus-md bg-[#F5F5F7] px-3 py-2 text-[13px] text-[#0F172A] dark:bg-[#141519] dark:text-[#F5F5F7]">
              {streamPreview ? (
                <StreamingMarkdown content={streamPreview} />
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Thinking…</span>
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {liveVoiceCall && latestAssistant?.confirmAction && !latestAssistant.confirmResolved && (
        <ConfirmCard
          action={latestAssistant.confirmAction}
          auraPrimary={auraMeta.primary}
          onDecision={(value) => void handleConfirmDestructive(latestAssistant, value)}
        />
      )}
      {/* Footer */}
      {viewMode === 'chat' && !liveVoiceCall && (
        <footer className="space-y-2 border-t border-slate-200/80 pt-2 dark:border-white/[0.08]">
          {/* 3 Uniform Hairline Context-Aware Chips */}
          <div className="flex flex-wrap gap-1.5">
            {mode === 'Co-Pilot' &&
              chips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  data-testid="lumi-route-chip"
                  onClick={() => void handleSend(chip, { fromVoice: false })}
                  className="rounded-full border border-slate-200/80 bg-[#F5F5F7] px-2.5 py-1 text-[11px] font-medium text-[#0F172A] transition hover:border-slate-300 dark:border-white/[0.08] dark:bg-[#141519] dark:text-[#F5F5F7] dark:hover:border-white/20 outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
                >
                  {chip}
                </button>
              ))}
          </div>

          {/* Sleek Input Pill with Inline Dictation Mic */}
          <form
            className="flex items-center gap-1.5 rounded-locus-md border border-slate-200/80 bg-[#F5F5F7] p-1.5 dark:border-white/[0.08] dark:bg-[#141519]"
            onSubmit={(e) => {
              e.preventDefault();
              if (runtimeState === 'thinking' || runtimeState === 'acting') {
                stopAllAudioAndListening();
                setRuntimeState('ready');
              } else {
                void handleSend(input, { fromVoice: false });
              }
            }}
          >
            <input
              data-testid="lumi-text-input"
              className="min-w-0 flex-1 bg-transparent px-2.5 py-1 text-[13px] text-[#0F172A] placeholder:text-[#526071] outline-none dark:text-[#F5F5F7] dark:placeholder:text-[#8E8E93]"
              placeholder={
                dictatingInline ? 'Listening into input…' : `Ask ${displayName} or command LOCUS…`
              }
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />

            {/* Inline STT Dictation Mic (stays in chat view) */}
            <button
              type="button"
              data-testid="lumi-voice-orb"
              aria-label={dictatingInline ? 'Stop dictation' : 'Dictate into input'}
              title={dictatingInline ? 'Stop dictation' : 'Dictate to text box'}
              onClick={handleToggleInlineDictation}
              className={cn(
                'relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-transform hover:scale-105 active:scale-95 outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
                dictatingInline
                  ? 'text-white'
                  : 'border border-slate-200/80 bg-white text-[#0F172A] dark:border-white/[0.08] dark:bg-[#0B0C10] dark:text-[#F5F5F7]',
              )}
              style={
                dictatingInline
                  ? {
                      backgroundColor: auraMeta.primary,
                      boxShadow: `0 0 0 3px ${auraMeta.soft}`,
                    }
                  : undefined
              }
            >
              {dictatingInline ? (
                <Square className="h-3 w-3 fill-current" aria-hidden="true" />
              ) : (
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            <button
              type="submit"
              data-testid="lumi-send-btn"
              aria-label={runtimeState === 'thinking' ? 'Stop' : 'Send'}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white transition hover:opacity-90 outline-none focus-visible:ring-1 focus-visible:ring-white"
              style={{ backgroundColor: auraMeta.primary }}
            >
              {runtimeState === 'thinking' ? (
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </form>
        </footer>
      )}
      </LiquidGlassSurface>
    </>,
    document.body,
  );
}

function ActionFeedList({
  steps,
  auraPrimary,
  onJump,
}: {
  steps: ActionFeedStep[];
  auraPrimary: string;
  onJump: (path: string) => void;
}) {
  return (
    <div
      data-testid="lumi-action-feed"
      className="w-full space-y-1 rounded-locus-md border border-slate-200/80 bg-[#F5F5F7]/80 p-2 text-[11.5px] dark:border-white/[0.08] dark:bg-[#141519]/90"
    >
      {steps.map((step) => (
        <div key={step.id} className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            {step.status === 'running' || step.status === 'pending' ? (
              <Loader2
                className="h-3.5 w-3.5 shrink-0 animate-spin"
                style={{ color: auraPrimary }}
                aria-hidden="true"
              />
            ) : step.status === 'verified' ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
            ) : step.status === 'needs_confirm' ? (
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-500" aria-hidden="true" />
            )}
            <span
              className={cn(
                'truncate font-medium',
                step.status === 'failed'
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-[var(--text-primary)]',
              )}
            >
              {step.status === 'running' ? `${step.label}…` : step.detail || step.label}
            </span>
          </div>

          {step.status === 'verified' && step.targetPath && (
            <button
              type="button"
              onClick={() => onJump(step.targetPath!)}
              className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-slate-200/80 px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] dark:border-white/[0.08] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
            >
              <span>Jump</span>
              <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

function ConfirmCard({
  action,
  auraPrimary,
  onDecision,
}: {
  action: PlannedLumiAction;
  auraPrimary: string;
  onDecision: (approved: boolean) => void;
}) {
  return (
    <div
      data-testid="lumi-confirm-card"
      className="flex w-full items-center justify-between gap-2 rounded-locus-md border border-amber-500/35 bg-amber-500/10 p-2.5 text-xs"
    >
      <div className="min-w-0">
        <p className="font-semibold text-[var(--text-primary)]">Confirm action</p>
        <p className="truncate text-[11px] text-[var(--text-secondary)]">
          {action.label || action.actionId}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          data-testid="lumi-confirm-yes"
          onClick={() => onDecision(true)}
          className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold text-white outline-none focus-visible:ring-1 focus-visible:ring-white"
          style={{ backgroundColor: auraPrimary }}
        >
          <Check className="h-3 w-3" aria-hidden="true" />
          <span>Confirm</span>
        </button>
        <button
          type="button"
          data-testid="lumi-confirm-no"
          onClick={() => onDecision(false)}
          className="rounded-full border border-slate-200/80 bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] dark:border-white/[0.08] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
