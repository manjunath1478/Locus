import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from '@tanstack/react-router';
import { Trash2 } from 'lucide-react';
import type { Batch } from '@/types/database';
import { useBatchStore } from '@/stores/useBatchStore';
import { usePlayerStore } from '@/stores/usePlayerStore';
import { pushSmartToast } from '@/components/ui/SmartToast';

export function DeleteCourseButton({
  batch,
  leaveCourse = false,
}: {
  batch: Batch;
  leaveCourse?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, show] = useState(false),
    [busy, setBusy] = useState(false),
    [error, fail] = useState('');
  const guest = useBatchStore((s) => s.isDemoMode);
  const navigate = useNavigate();
  async function remove() {
    if (busy) return;
    setBusy(true);
    fail('');
    try {
      const player = usePlayerStore.getState();
      const warning = await useBatchStore.getState().deleteBatch(batch.id);
      if (
        player.activeTrack?.batchId === batch.id &&
        usePlayerStore.getState().activeTrack?.batchId === batch.id
      )
        usePlayerStore.getState().clearTrack();
      dialog.current?.close();
      pushSmartToast(
        warning ||
          (guest
            ? 'Course deleted from this device'
            : 'Course deleted from Supabase and this device'),
        'info',
      );
      if (leaveCourse) await navigate({ to: '/batches', replace: true });
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Could not delete the course. Try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        data-testid={'delete-course-' + batch.id}
        title={'Delete ' + batch.title}
        className="delete-course"
        onClick={() => {
          fail('');
          show(true);
        }}
      >
        <Trash2 size={14} />
        Delete course
      </button>
      {open &&
        createPortal(
          <dialog
            ref={(el) => {
              dialog.current = el;
              if (el && !el.open) el.showModal();
            }}
            aria-label="Delete course"
            onCancel={(e) => {
              if (busy) e.preventDefault();
            }}
            onPointerDown={(e) => e.stopPropagation()}
            onClose={() => show(false)}
            className="study-panel course-delete-dialog"
          >
            <div className="study-stack">
              <h2>Delete “{batch.title}”?</h2>
              <p>
                This permanently removes the course from all its workspaces{' '}
                {guest ? 'on this device' : 'on this device and in Supabase'}. Its lessons,
                course notes, study kits and progress will be removed. This cannot be undone.
              </p>
              {error && (
                <p
                  role="alert"
                  className="text-rose-600 [[data-mode=extra-dark]_&]:text-rose-300"
                >
                  {error}
                </p>
              )}
              <div className="study-row justify-end">
                <button
                  type="button"
                  autoFocus
                  disabled={busy}
                  onClick={() => dialog.current?.close()}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="delete-course"
                  disabled={busy}
                  onClick={() => void remove()}
                >
                  {busy ? 'Deleting…' : 'Delete permanently'}
                </button>
              </div>
            </div>
          </dialog>,
          document.body,
        )}
    </>
  );
}
