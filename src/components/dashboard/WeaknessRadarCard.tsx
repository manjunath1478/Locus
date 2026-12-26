import { useNavigate } from '@tanstack/react-router';
import { useOfflineQuery } from '@/hooks/useOfflineQuery';
import { offlineDb } from '@/lib/dexie';
import { useBatchStore } from '@/stores/useBatchStore';
import { computeWeaknessRadar } from '@/lib/masteryEngine';
export function WeaknessRadarCard() {
  const nav = useNavigate();
  const batches = useBatchStore((s) => s.batches);
  const records = useOfflineQuery(
    () => offlineDb.topicMastery.where('batchId').anyOf(Object.keys(batches)).toArray(),
    [batches],
  );
  const weak = computeWeaknessRadar(records ?? [], batches);
  if (!weak.length) return null;
  return (
    <section className="study-panel study-stack">
      <h2>15-Min Weak-Spot Fix</h2>
      {weak.map((r) => (
        <div className="study-row justify-between" key={r.id}>
          <div>
            {r.title}
            <p className="study-caption">{batches[r.batchId].title}</p>
          </div>
          <button
            type="button"
            onClick={() =>
              void nav({
                to: '/batches/$batchId',
                params: { batchId: r.batchId },
                search: { v: r.videoId, kit: 'dpp' },
              })
            }
            className="inline-flex h-9 shrink-0 items-center rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 text-xs font-semibold text-[var(--accent-primary)] transition hover:brightness-105"
          >
            5-Min Refresh
          </button>
        </div>
      ))}
    </section>
  );
}
