import { usePlayerStore } from '@/stores/usePlayerStore';
import { useBatchStore } from '@/stores/useBatchStore';
import { clock, sendSnippetToNote } from '@/lib/stageContextBridge';
import { useNavigate } from '@tanstack/react-router';
export default function Video() {
  const {
    activeTrack: t,
    currentTime,
    duration,
    isPlaying,
    togglePlay,
    seekTo,
  } = usePlayerStore();
  const videos = useBatchStore((s) => s.videosByBatch[t?.batchId ?? '']);
  const navigate = useNavigate();
  if (!t)
    return (
      <p className="p-4">Play a lecture in Batchify to sync your queue.</p>
    );
  return (
    <div className="stage-column">
      <b>{t.title}</b>
      <input
        aria-label="Seek lecture"
        type="range"
        value={currentTime}
        max={duration || t.durationSec}
        onChange={(e) => seekTo(+e.target.value)}
      />
      <div className="stage-row">
        <button onClick={togglePlay}>{isPlaying ? 'Pause' : 'Play'}</button>
        <button
          onClick={() =>
            void sendSnippetToNote({ text: t.title, timestampSec: currentTime })
          }
        >
          Bookmark {clock(currentTime)}
        </button>
      </div>
      <div className="overflow-auto">
        {videos?.map((v) => (
          <button
            className="block w-full text-left"
            key={v.id}
            aria-pressed={v.id === t.videoId}
            onClick={() =>
              void navigate({
                to: '/batches/$batchId',
                params: { batchId: t.batchId },
                search: { v: v.id },
              })
            }
          >
            {v.title}
          </button>
        ))}
      </div>
    </div>
  );
}
