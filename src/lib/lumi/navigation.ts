import { classifyRouteUniverse, UNIVERSE_STORAGE_KEY } from '@/features/universe/universeUtils';
import { useUniverseStore } from '@/stores/useUniverseStore';

export function prepareRoute(href: string) {
  const target = classifyRouteUniverse(href.split(/[?#]/)[0]);
  const store = useUniverseStore.getState();
  if (target === 'shared' || target === 'auth' || target === store.activeUniverse) return;
  if (target === 'batchify') store.recordStudyVibeRoute(location.pathname);
  try {
    localStorage.setItem(UNIVERSE_STORAGE_KEY, target);
  } catch {
    /* storage disabled */
  }
  useUniverseStore.setState({ activeUniverse: target, transitioningTo: null });
}
