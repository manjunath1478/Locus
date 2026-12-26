import { useEffect, useState } from 'react';
export function EditorProgress({
  stage,
  switchEditor,
}: {
  stage: string;
  switchEditor: () => void;
}) {
  const [seconds, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div role="status" className="p-3 text-xs">
      {stage} · {seconds}s{' '}
      {seconds >= 4 && (
        <button className="rounded-locus-sm p-2 locus-accent-btn" onClick={switchEditor}>
          Switch to Lightweight Editor
        </button>
      )}
    </div>
  );
}
