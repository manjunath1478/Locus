import { useEffect } from 'react';
import { usePlayerStore } from '@/stores/usePlayerStore';

/**
 * Legacy corner floating PiP MiniPlayer intentionally disabled.
 * Batchify now uses the 3-Region Locked Split Player where the top video stage
 * stays permanently pinned in place without floating corner overlays.
 */
export function MiniPlayer() {
  const isMiniPlayer = usePlayerStore((s) => s.isMiniPlayer);
  const setMiniPlayer = usePlayerStore((s) => s.setMiniPlayer);

  useEffect(() => {
    if (isMiniPlayer) {
      setMiniPlayer(false);
    }
  }, [isMiniPlayer, setMiniPlayer]);

  return null;
}
