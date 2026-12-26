import { videoFeatures } from '@videojs/core/dom';
import { createPlayer } from '@videojs/react';

/**
 * Shared Video.js 10 player store & provider configured with standard video
 * features. Fullscreen and mobile landscape orientation locking are managed
 * exclusively by `src/lib/playerViewport.ts` to avoid competing event listeners.
 */
export const {
  Player: LocusVideoPlayer,
  usePlayer: useLocusVideoPlayer,
  useMedia: useLocusVideoMedia,
} = createPlayer({
  features: [...videoFeatures],
  displayName: 'LocusVideoPlayer',
});
