import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { useBatchStore } from '@/stores/useBatchStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { pushSmartToast } from '@/components/ui/SmartToast';
type Share = { title: string; content: string; kind: string };
type Outline = {
  title: string;
  items: { title: string; durationSec: number; youtubeId: string | null }[];
}[];
function readRoadmap(content: string): Outline {
  const data = JSON.parse(content);
  if (
    !Array.isArray(data) ||
    !data.every(
      (g) =>
        typeof g?.title === 'string' &&
        Array.isArray(g.items) &&
        g.items.every(
          (v: Record<string, unknown>) =>
            typeof v?.title === 'string' &&
            Number.isFinite(v.durationSec) &&
            (!v.youtubeId || (typeof v.youtubeId === 'string' && /^[\w-]{11}$/.test(v.youtubeId))),
        ),
    )
  )
    throw Error('Invalid outline');
  return data;
}
export function ShareButton(props: Share) {
  const [url, set] = useState(''),
    [working, busy] = useState(false);
  useEffect(() => set(''), [props.title, props.content, props.kind]);
  return (
    <>
      <button
        type="button"
        className="study-chip no-print"
        disabled={working}
        onClick={async () => {
          busy(true);
          try {
            let link = url;
            if (!link) {
              const { data, error } = await supabase
                .from('study_shares')
                .insert(props)
                .select('id')
                .single();
              if (error) throw error;
              link = location.origin + '/?studyShare=' + data.id;
              set(link);
            }
            await navigator.clipboard.writeText(link);
            pushSmartToast('Read-only link copied');
          } catch {
            pushSmartToast('Check sign-in, sharing migration or clipboard permissions', 'info');
          } finally {
            busy(false);
          }
        }}
      >
        {url ? 'Copy link' : 'Share ' + props.kind}
      </button>
      {url && (
        <input
          aria-label="Share URL"
          readOnly
          value={url}
          onFocus={(e) => e.target.select()}
          className="max-w-40 text-xs"
        />
      )}
    </>
  );
}
function useShared(token: string) {
  const [data, set] = useState<Share>(),
    [error, fail] = useState('');
  useEffect(() => {
    if (!token) return;
    void (async () => {
      try {
        const res = await supabase.rpc('read_study_share', { token });
        const row = res.data?.[0];
        if (!row) throw Error();
        if (row.kind === 'Roadmap') readRoadmap(row.content);
        set(row);
      } catch {
        fail('This share is unavailable.');
      }
    })();
  }, [token]);
  return { data, error };
}
export function SharedPreview({ token }: { token: string }) {
  const { data, error } = useShared(token);
  return (
    <main className="h-dvh overflow-auto bg-[#f5f5f7] p-5 dark:bg-black">
      <article className="pulse-card mx-auto max-w-3xl">
        {data ? (
          <>
            <div className="pulse-label">LOCUS · {data.kind} · Read only</div>
            <h1 className="my-4 text-2xl font-semibold">{data.title}</h1>
            {data.kind === 'Roadmap' ? (
              readRoadmap(data.content).map((g, i) => (
                <section key={i} className="my-4">
                  <b>{g.title}</b>
                  {g.items.map((v, k) => (
                    <p key={k}>
                      {k + 1}. {v.title}
                    </p>
                  ))}
                </section>
              ))
            ) : (
              <div className="whitespace-pre-wrap">{data.content}</div>
            )}
            <button
              className="pulse-primary mt-5"
              onClick={() => {
                sessionStorage.setItem('cloneStudy', token);
                location.assign('/');
              }}
            >
              Clone to LOCUS
            </button>
          </>
        ) : (
          error || 'Loading preview…'
        )}
      </article>
    </main>
  );
}
export function CloneStudy() {
  const [token, change] = useState(() => sessionStorage.getItem('cloneStudy') ?? '');
  const { data, error } = useShared(token),
    [pending, set] = useState(false);
  const loaded = useBatchStore((s) => s.isLoaded),
    library = useLibraryStore((s) => s.isLoaded);
  const ws = useWorkspaceStore((s) =>
    s.activeWorkspaceId === 'all' ? s.workspaceOrder[0] : s.activeWorkspaceId,
  );
  function close() {
    sessionStorage.removeItem('cloneStudy');
    change('');
  }
  if (!token || !ws || !loaded || !library || (!data && !error)) return null;
  return (
    <div className="pulse-shade">
      <section className="pulse-card mastery">
        <h2>{error || data?.title}</h2>
        {data && (
          <button
            disabled={pending}
            onClick={async () => {
              set(true);
              try {
                if (data.kind === 'Roadmap') {
                  const groups = readRoadmap(data.content),
                    studioId = crypto.randomUUID();
                  const lectures = groups.flatMap((g) =>
                    g.items.map((v) => ({
                      title: v.title,
                      durationSec: v.durationSec,
                      youtubeId: v.youtubeId,
                      studioId: crypto.randomUUID(),
                    })),
                  );
                  const store = useBatchStore.getState();
                  await store.importBatches(
                    ws,
                    [{ studioId, title: data.title, channelTitle: 'Shared roadmap', lectures }],
                    'merge',
                  );
                  let i = 0;
                  store.setBatchCurriculum(studioId, {
                    modules: groups.map((g) => ({
                      id: crypto.randomUUID(),
                      title: g.title,
                      videoIds: g.items.map(() => lectures[i++].studioId),
                      recallPrompts: [],
                    })),
                  });
                } else
                  await useLibraryStore
                    .getState()
                    .createMarkdownNote({
                      workspaceIds: [ws],
                      title: data.title,
                      contentMd: '# ' + data.title + '\n\n' + data.content,
                      folderId: null,
                    });
                pushSmartToast('Cloned to your workspace');
                close();
              } catch {
                pushSmartToast('Unable to clone', 'info');
              } finally {
                set(false);
              }
            }}
          >
            Save a copy
          </button>
        )}{' '}
        <button onClick={close}>Cancel</button>
      </section>
    </div>
  );
}
