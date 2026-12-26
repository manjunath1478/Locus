import { useEffect } from 'react';
import { useQuoteStore } from '@/stores/useQuoteStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { computeGlobalStreak } from '@/lib/commandUtils';
import { bhagavadGitaCorpus } from '@/data/bhagavadGitaCorpus';
export function StudyQuote({ now }: { now: Date }) {
  const { currentQuote: q, enabled, refreshQuote, syncContext } = useQuoteStore();
  const workspaceName = useWorkspaceStore(
    (s) => s.workspaces[s.activeWorkspaceId]?.name ?? 'All Workspaces',
  );
  const { themeId, colorMode } = useThemeStore();
  const hour = now.getHours();
  useEffect(() => {
    const { lastSignals } = useQuoteStore.getState();
    if (!q || lastSignals?.hour !== hour || lastSignals.workspaceName !== workspaceName)
      syncContext({
        workspaceName,
        hour,
        themeId,
        colorMode,
        streakDays: computeGlobalStreak(useCommandStore.getState().focusSessions)
          .currentStreakDays,
      });
  }, [q, hour, workspaceName, syncContext, themeId, colorMode, enabled]);
  const verse = bhagavadGitaCorpus.find((v) => v.id === q?.id);
  return (
    <section className="study-ui study-face">
      <div className="study-head">
        <h3>Daily quote</h3>
        {enabled && <button onClick={() => refreshQuote()}>Next</button>}
      </div>
      {enabled && q ? (
        <>
          <blockquote className="text-lg leading-snug text-balance">“{q.text}”</blockquote>
          <small>{verse ? 'Bhagavad Gita ' + verse.id + ' · Paraphrase' : q.author}</small>
        </>
      ) : (
        <small>{enabled ? 'Finding a quote…' : 'Quotes are off'}</small>
      )}
    </section>
  );
}
