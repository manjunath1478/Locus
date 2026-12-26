import { useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { coursePace, finishDate } from '@/lib/batchStudy';
import type { Batch, BatchVideo } from '@/types/database';
import { useBatchStore } from '@/stores/useBatchStore';
import { pushSmartToast } from '@/components/ui/SmartToast';

function snapshot(title: string, done: number, total: number, streak: number) {
  const dark = document.documentElement.dataset.mode !== 'light';
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  const ink = dark ? '#FFFFFF' : '#0F172A',
    accent = dark ? '#5EEAD4' : '#047857';
  const pct = Math.round((done * 100) / (total || 1));
  ctx.fillStyle = dark ? '#000000' : '#F5F5F7';
  ctx.fillRect(0, 0, 1200, 630);
  ctx.fillStyle = dark ? '#111316' : '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(38, 38, 1124, 554, 38);
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.font = 'bold 26px monospace';
  ctx.fillText('LOCUS   /   BATCHIFY', 94, 122);
  ctx.fillStyle = ink;
  ctx.font = '600 48px sans-serif';
  if (ctx.measureText(title).width <= 1012) ctx.fillText(title, 94, 227);
  else {
    ctx.font = '600 36px sans-serif';
    let split = title.length;
    while (split > 1 && ctx.measureText(title.slice(0, split)).width > 1012) split--;
    const space = title.lastIndexOf(' ', split);
    if (space > split / 2) split = space;
    ctx.fillText(title.slice(0, split), 94, 195);
    let tail = title.slice(split).trim();
    if (ctx.measureText(tail).width > 1012) {
      while (tail && ctx.measureText(tail + '…').width > 1012) tail = tail.slice(0, -1);
      tail += '…';
    }
    ctx.fillText(tail, 94, 239);
  }
  ctx.font = 'bold 124px sans-serif';
  ctx.fillText(pct + '%', 86, 390);
  ctx.font = '32px sans-serif';
  ctx.fillText(done + ' / ' + total + ' lessons complete', 560, 328, 540);
  ctx.fillText(streak + ' day streak', 560, 382);
  ctx.fillStyle = dark ? '#303336' : '#E2E8F0';
  ctx.fillRect(94, 457, 1012, 14);
  ctx.fillStyle = accent;
  ctx.fillRect(94, 457, (1012 * pct) / 100, 14);
  ctx.font = '24px monospace';
  ctx.fillText(new Date().toLocaleDateString(undefined, { dateStyle: 'long' }), 94, 539);
  const link = document.createElement('a');
  link.download = 'LOCUS-progress.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export function CoursePace({
  batch,
  videos,
  expanded = false,
}: {
  batch: Batch;
  videos: BatchVideo[];
  expanded?: boolean;
}) {
  const { remaining, perDay, streak } = coursePace(videos);
  const [pace, setPace] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const whatIf = pace ?? Math.min(10, Math.max(1, Math.round(perDay)));
  const finish = (rate: number) =>
    finishDate(remaining, rate)?.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const cool = Date.now() - Date.parse(batch.last_accessed_at || batch.updated_at) >= 5 * 86400000;
  const total = videos.filter((v) => !v.skipped).length;
  async function sync() {
    setBusy(true);
    try {
      const n = await useBatchStore.getState().syncPlaylist(batch.id);
      setStatus(n ? '+' + n + ' new video' + (n === 1 ? '' : 's') : 'Playlist up to date');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Sync unavailable');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div
      className={
        expanded
          ? 'apple-grouped-surface rounded-locus-md border border-[var(--border-subtle)] p-4 flex flex-wrap items-center justify-between gap-4 text-xs'
          : 'mt-2 text-[11px]'
      }
    >
      <div className="flex flex-wrap items-center gap-2 text-[var(--text-secondary)]">
        {remaining > 0 && perDay > 0 && (
          <span title="Average over the past 7 days">
            At {Number(perDay.toFixed(2))} lessons/day → Finish {finish(perDay)}
          </span>
        )}
        {expanded && remaining > 0 && !perDay && <span>No completions in the last 7 days</span>}
        {remaining > 0 && cool && (
          <span className="rounded-full bg-amber-500/10 px-2 py-1 text-amber-700 [[data-mode=extra-dark]_&]:text-amber-300">
            Pick up where you left off
          </span>
        )}
      </div>
      {expanded && (
        <>
          {remaining > 0 && (
            <label className="grid gap-1.5 font-medium">
              What-if Pace · {whatIf}/day → Finish {finish(whatIf)}
              <input
                className="w-full accent-[var(--accent-primary)]"
                type="range"
                min="1"
                max="10"
                value={whatIf}
                onChange={(e) => setPace(+e.target.value)}
              />
            </label>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {batch.playlist_id && (
              <button disabled={busy} onClick={sync} className="study-chip flex items-center gap-2">
                <RefreshCw size={14} className={busy ? 'animate-spin' : ''} />
                {busy ? 'Checking…' : 'Sync Playlist'}
              </button>
            )}
            <button
              className="study-chip flex items-center gap-2"
              onClick={() => {
                try {
                  snapshot(batch.title, total - remaining, total, streak);
                } catch {
                  pushSmartToast('Could not export snapshot', 'info');
                }
              }}
            >
              <Download size={14} />
              Snapshot PNG
            </button>
            <span role="status">{status}</span>
          </div>
        </>
      )}
    </div>
  );
}
