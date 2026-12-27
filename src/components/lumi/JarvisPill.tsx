import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from '@tanstack/react-router';
import { pushLumiActionToast } from '@/components/lumi/LumiActionToast';
import { createExecutionContext, executeLumiActions } from '@/lib/lumi/actionRegistry';
import { parseTier1Command } from '@/lib/lumi/commandEngine';
import { queueRequest } from '@/lib/lumi/commandRegistry';
import { prepareRoute } from '@/lib/lumi/navigation';
import { speakLocalized } from '@/lib/lumi/voiceEngine';
import { useLumiPreferencesStore } from '@/stores/lumiPreferencesStore';
import { useDeskBotStore } from '@/stores/useDeskBotStore';
import { VoiceDictationButton } from '../ai/VoiceDictationButton';

export function JarvisPill() {
  const [open, setOpen] = useState(false);
  const [text, write] = useState('');
  const [notice, show] = useState('');
  const navigate = useNavigate();

  const voiceLanguage = useLumiPreferencesStore((s) => s.voiceLanguage);
  const speechRate = useLumiPreferencesStore((s) => s.speechRate);
  const autoSpeakReplies = useLumiPreferencesStore((s) => s.autoSpeakReplies);
  const preferredVoiceUri = useLumiPreferencesStore((s) => s.preferredVoiceUri);

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.altKey && e.code === 'Space') {
        e.preventDefault();
        e.stopPropagation();
        setOpen((v) => !v);
        show('');
      }
      if (e.key === 'Escape') setOpen(false);
    }
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, []);

  useEffect(() => {
    if (notice) {
      const t = window.setTimeout(() => show(''), 3800);
      return () => window.clearTimeout(t);
    }
  }, [notice]);

  async function submit(s: string) {
    if (!s.trim()) return;
    setOpen(false);
    write('');

    const parsed = parseTier1Command(s, voiceLanguage);
    if (parsed.matched && parsed.actions.length > 0 && !parsed.actions.some((a) => a.actionId.includes('delete') || a.actionId.includes('archive'))) {
      const ctx = createExecutionContext(async (href) => {
        prepareRoute(href);
        await navigate({ href });
      });
      const report = await executeLumiActions(parsed.actions, ctx);
      const failed = report.steps.find((st) => st.status === 'failed');
      const msg = failed ? failed.detail || 'Could not complete' : parsed.displayReply;
      show(msg);
      if (report.mutatedSummary && report.undoAll) {
        pushLumiActionToast({
          message: report.mutatedSummary,
          viewRoute: report.viewRoute,
          highlightId: report.highlightId,
          onUndo: report.undoAll,
        });
      }
      if (!failed && autoSpeakReplies) {
        speakLocalized(parsed.displayReply, parsed.spokenReply, voiceLanguage, speechRate, preferredVoiceUri);
      }
      return;
    }

    queueRequest(s);
    useDeskBotStore.getState().setModalOpen(true);
  }

  if (!open && !notice) return null;

  return createPortal(
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit(text);
      }}
      className="fixed bottom-24 left-1/2 z-[11000] flex max-w-[94vw] -translate-x-1/2 items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 py-3 text-sm text-[var(--text-primary)] shadow-2xl"
    >
      {open ? (
        <>
          <input
            autoFocus
            className="min-w-0 bg-transparent outline-none"
            placeholder="Command Lumi…"
            value={text}
            onChange={(e) => write(e.target.value)}
          />
          <VoiceDictationButton auto onText={(v) => void submit(v)} />
          <button
            type="submit"
            className="inline-flex min-h-[32px] min-w-[44px] items-center justify-center rounded-full bg-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--accent-primary)] outline-none transition hover:brightness-105 active:scale-95 focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
          >
            Go
          </button>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => setOpen(false)}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-base leading-none text-[var(--text-muted)] outline-none transition hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)] active:scale-95 focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
          >
            ×
          </button>
        </>
      ) : (
        notice
      )}
    </form>,
    document.body,
  );
}
