import { liveQuery } from 'dexie';
import { useEffect, useState, type DependencyList } from 'react';
export function useOfflineQuery<T>(query: () => Promise<T>, deps: DependencyList) {
  const [value, set] = useState<T>();
  useEffect(() => {
    set(undefined);
    const sub = liveQuery(query).subscribe({ next: set, error: () => set(undefined) });
    return () => sub.unsubscribe();
  }, deps);
  return value;
}
