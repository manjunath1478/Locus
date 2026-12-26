import { useNavigate } from '@tanstack/react-router';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { findBacklinksForNote } from '@/lib/noteStudioUtils';
import type { Material } from '@/types/database';
export function NoteBacklinksPanel({ note }: { note: Material }) {
  const all = useLibraryStore((s) => s.materialsById),
    navigate = useNavigate();
  const links = findBacklinksForNote(note, Object.values(all));
  return (
    <details className="my-4 min-w-0 border-t border-[var(--border-subtle)] py-3 text-sm">
      <summary className="cursor-pointer">
        Linked Mentions ({links.length})
      </summary>
      {links.map((m) => (
        <button
          key={m.id}
          className="block w-full truncate py-2 text-left"
          onClick={() =>
            void navigate({ to: '/library', search: { materialId: m.id } })
          }
        >
          <b className="text-[var(--accent-primary)]">{m.title}</b> ·{' '}
          {m.snippet}
        </button>
      ))}
    </details>
  );
}
