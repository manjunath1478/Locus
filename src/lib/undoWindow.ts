export function undoWindow(restore: () => void) {
  const until = Date.now() + 5000;
  let used = false;
  return {
    durationMs: 5000,
    actionLabel: 'Undo',
    onAction: () => {
      if (!used && Date.now() <= until) {
        used = true;
        restore();
      }
    },
  };
}
