export {
  timestamps,
  parseChapters,
  parseResources,
  durationSeconds,
} from '../../../supabase/functions/_shared/metaParser';

export function playlistAdditions<T extends { youtubeId: string }>(
  existing: readonly { youtube_id: string | null }[],
  incoming: readonly T[],
) {
  const seen = new Set(existing.map((v) => v.youtube_id));
  return incoming.filter((v) => {
    if (!v.youtubeId || seen.has(v.youtubeId)) return false;
    seen.add(v.youtubeId);
    return true;
  });
}
