import { cn } from '@/lib/utils';

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('locus-skeleton rounded-locus-sm', className)}
    />
  );
}

export function CardGridSkeleton({
  count = 6,
  aspect = 'aspect-video',
  columns = 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
}: {
  count?: number;
  aspect?: string;
  columns?: string;
}) {
  return (
    <div
      role="status"
      aria-label="Loading content"
      className={cn('grid gap-5', columns)}
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="overflow-hidden rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-glass)]"
        >
          <Skeleton className={cn('w-full rounded-none', aspect)} />
          <div className="space-y-2.5 p-4">
            <Skeleton className="h-4 w-3/4 rounded-locus-xs" />
            <Skeleton className="h-3 w-1/2 rounded-locus-xs" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ListRowsSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div role="status" aria-label="Loading list" className="space-y-2.5">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="flex items-center gap-3 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-glass)] px-3.5 py-3"
        >
          <Skeleton className="h-10 w-10 shrink-0 rounded-locus-sm" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/5 rounded-locus-xs" />
            <Skeleton className="h-2.5 w-1/4 rounded-locus-xs" />
          </div>
          <Skeleton className="h-3 w-10 shrink-0 rounded-locus-xs" />
        </div>
      ))}
    </div>
  );
}
