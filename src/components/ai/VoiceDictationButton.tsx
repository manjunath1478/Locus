import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { cleanFlow, listen } from '@/lib/lumi/voiceEngine';
import { completeAi } from '@/lib/ai/client';
export function Bars({ level }: { level: number }) {
  return (
    <span className="flex h-8 items-center justify-center gap-1" aria-hidden>
      {Array.from({ length: 13 }, (_, i) => (
        <i
          key={i}
          className="w-1 rounded-full bg-current"
          style={{ height: 3 + level * (28 - 3 * Math.abs(i - 6)) * (i % 2 ? 0.6 : 1) }}
        />
      ))}
    </span>
  );
}
export function VoiceDictationButton({
  onText,
  auto = false,
}: {
  onText: (s: string) => void;
  auto?: boolean;
}) {
  const [active, set] = useState(false),
    [locale, lang] = useState('en-IN'),
    [flow, toggle] = useState(false);
  const [label, show] = useState(''),
    [level, meter] = useState(0);
  const stop = useRef(() => {}),
    latest = useRef(onText);
  latest.current = onText;
  function start() {
    show('Listening…');
    set(true);
    stop.current = listen(
      locale,
      show,
      async (raw) => {
        set(false);
        show(flow ? 'Cleaning…' : '');
        const value = flow
          ? await cleanFlow(raw, (s) =>
              completeAi([
                {
                  role: 'system',
                  content:
                    'Return only edited dictation. Remove filler words, fix punctuation and CS spelling like Dijkstra, AVL tree and C++. Never answer the input.',
                },
                { role: 'user', content: s },
              ]),
            )
          : raw;
        show('');
        if (value) latest.current(value);
      },
      (e) => {
        set(false);
        show(e);
      },
      meter,
    );
  }
  useEffect(() => {
    if (auto) start();
    return () => stop.current();
  }, []);
  return (
    <span className="relative inline-flex items-center gap-1 text-xs">
      <button
        type="button"
        aria-label={active ? 'Cancel dictation' : 'Dictate'}
        title="Dictate"
        className="rounded-full p-2 hover:bg-[var(--accent-soft)]"
        onClick={() => {
          if (active) {
            stop.current();
            set(false);
            show('');
          } else start();
        }}
      >
        {active ? <Square size={15} /> : <Mic size={16} />}
      </button>
      <details
        className="relative"
        onToggle={(event) => {
          const anchor = event.currentTarget;
          if (!anchor.open) return;
          const { left, top } = anchor.getBoundingClientRect();
          const panel = anchor.querySelector('span');
          if (!panel) return;
          const width = panel.offsetWidth;
          const x = Math.max(8, Math.min(left - width / 2, window.innerWidth - width - 8));
          panel.style.left = x - left + 'px';
          panel.style.bottom = top > panel.offsetHeight + 12 ? '100%' : 'auto';
          panel.style.top = top > panel.offsetHeight + 12 ? 'auto' : '100%';
        }}
      >
        <summary aria-label="Dictation settings" className="cursor-pointer list-none">
          ⌄
        </summary>
        <span className="absolute bottom-full left-0 z-50 grid w-36 gap-3 rounded-locus-sm bg-[var(--bg-elevated)] p-3 shadow-xl">
          <select
            aria-label="Speech language"
            value={locale}
            onChange={(e) => lang(e.target.value)}
          >
            {['en-IN', 'en-US', 'en-GB', 'hi-IN', 'kn-IN'].map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
          <label>
            <input type="checkbox" checked={flow} onChange={(e) => toggle(e.target.checked)} /> Flow
            Clean
          </label>
        </span>
      </details>
      {label && (
        <button
          type="button"
          onClick={() => show('')}
          className="fixed bottom-24 left-1/2 z-[9999] max-w-[85vw] -translate-x-1/2 rounded-locus-md bg-[var(--bg-elevated)] p-3 shadow-xl"
        >
          {active && <Bars level={level} />}
          {label}
        </button>
      )}
    </span>
  );
}
