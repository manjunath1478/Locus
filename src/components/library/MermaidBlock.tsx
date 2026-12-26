import { useEffect, useId, useRef, useState } from 'react';
import { useThemeStore } from '@/stores/useThemeStore';
import DOMPurify from 'dompurify';
export function MermaidBlock({ code }: { code: string }) {
  const theme = useThemeStore((s) =>
    s.colorMode === 'extra-dark' ? 'dark' : 'default',
  );
  const [raw, toggle] = useState(false),
    [visible, show] = useState(false),
    [svg, render] = useState(''),
    [error, setError] = useState('');
  const host = useRef<HTMLDivElement>(null),
    id = useId().replace(/[^a-z0-9]/gi, '');
  useEffect(() => {
    const o = new IntersectionObserver(([entry]) => show(entry.isIntersecting));
    o.observe(host.current!);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    if (!visible || raw) return;
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const { default: m } = await import('mermaid');
        if (!live) return;
        m.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme,
          suppressErrorRendering: true,
        });
        await m.parse(code);
        const result = await m.render('diagram' + id + Date.now(), code);
        if (live) {
          render(
            DOMPurify.sanitize(result.svg, {
              USE_PROFILES: { svg: true, svgFilters: true },
              FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'object', 'embed'],
              FORBID_ATTR: ['onload', 'onerror', 'onclick', 'onmouseover', 'onfocus'],
            }),
          );
          setError('');
        }
      } catch {
        if (live) setError('Diagram incomplete. Check the Mermaid syntax.');
      }
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [code, theme, visible, raw, id]);
  return (
    <div
      contentEditable={false}
      className="my-2 min-h-12 max-w-full overflow-auto rounded-locus-sm border border-[var(--border-subtle)] p-3"
      ref={host}
    >
      <button
        className="mb-2 text-xs text-[var(--accent-primary)]"
        onClick={() => toggle(!raw)}
      >
        {raw ? 'Diagram' : 'Code'}
      </button>
      {raw ? (
        <pre>{code}</pre>
      ) : error ? (
        <p>{error}</p>
      ) : (
        <div dangerouslySetInnerHTML={{ __html: svg }} />
      )}
    </div>
  );
}
