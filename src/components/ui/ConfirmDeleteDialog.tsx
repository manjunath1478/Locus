import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { AppleButton, AppleSheetModal } from '@/components/ui/apple';

export interface ConfirmDeleteDialogProps {
  open: boolean;
  title?: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
  testId?: string;
}

export function ConfirmDeleteDialog({
  open,
  title = 'Delete item?',
  description = 'This action cannot be undone.',
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  loading = false,
  onConfirm,
  onCancel,
  testId = 'confirm-delete-dialog',
}: ConfirmDeleteDialogProps) {
  return (
    <AppleSheetModal
      open={open}
      onClose={loading ? () => undefined : onCancel}
      size="sm"
      testId={testId}
      title={
        <span className="flex items-center gap-2 text-rose-600 [[data-mode=extra-dark]_&]:text-rose-400">
          <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{title}</span>
        </span>
      }
    >
      <div className="space-y-4">
        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
          {description}
        </p>
        <div className="flex items-center justify-end gap-2">
          <AppleButton
            type="button"
            variant="tonal"
            size="sm"
            disabled={loading}
            data-testid={`${testId}-cancel`}
            onClick={onCancel}
          >
            {cancelLabel}
          </AppleButton>
          <AppleButton
            type="button"
            variant="destructive"
            size="sm"
            loading={loading}
            data-testid={`${testId}-confirm`}
            onClick={() => void onConfirm()}
          >
            {confirmLabel}
          </AppleButton>
        </div>
      </div>
    </AppleSheetModal>
  );
}

export interface PendingDeleteTarget {
  title: string;
  description?: string;
  confirmLabel?: string;
  onConfirm: () => void | Promise<void>;
}

/**
 * Drop-in hook for any page or section so every delete button opens a clean
 * confirmation popup before committing deletion.
 */
export function useDeleteConfirmation() {
  const [pending, setPending] = useState<PendingDeleteTarget | null>(null);
  const [loading, setLoading] = useState(false);

  const requestDelete = (target: PendingDeleteTarget) => {
    setPending(target);
  };

  const cancel = () => {
    if (loading) return;
    setPending(null);
  };

  const confirm = async () => {
    if (!pending || loading) return;
    setLoading(true);
    try {
      await pending.onConfirm();
      setPending(null);
    } finally {
      setLoading(false);
    }
  };

  const dialogProps: ConfirmDeleteDialogProps = {
    open: Boolean(pending),
    title: pending?.title ?? 'Delete item?',
    description: pending?.description ?? 'This action cannot be undone.',
    confirmLabel: pending?.confirmLabel ?? 'Delete',
    loading,
    onCancel: cancel,
    onConfirm: confirm,
  };

  return { requestDelete, cancel, confirm, dialogProps, isOpen: Boolean(pending) };
}
