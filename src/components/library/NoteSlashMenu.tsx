import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
export interface MenuItem {
  label: string;
  run: () => void;
}
export function NoteSlashMenu({
  items,
  x,
  y,
  index,
}: {
  items: MenuItem[];
  x: number;
  y: number;
  index: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    host.current?.children[index]?.scrollIntoView({ block: 'nearest' });
  }, [index]);
  if (!items.length) return null;
  return createPortal(
    <div
      role="listbox"
      ref={host}
      style={{
        left: Math.max(6, Math.min(innerWidth - 276, x)),
        top: Math.max(4, Math.min(innerHeight - 258, y + 6)),
      }}
      className="fixed z-[500] max-h-60 w-[268px] max-w-[95vw] overflow-y-auto rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 text-sm text-[var(--text-primary)] shadow-xl backdrop-blur"
    >
      {items.map((it, i) => (
        <button
          type="button"
          role="option"
          aria-selected={i === index}
          key={i}
          className="block w-full truncate rounded-locus-sm px-3 py-2 text-left hover:bg-[var(--accent-soft)] focus:outline-none aria-selected:bg-[var(--accent-soft)] aria-selected:text-[var(--accent-primary)]"
          onMouseDown={(e) => e.preventDefault()}
          onClick={it.run}
        >
          {it.label}
        </button>
      ))}
    </div>,
    document.body,
  );
}
