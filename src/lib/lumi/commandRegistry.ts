import { useBatchStore } from '@/stores/useBatchStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { usePlayerStore } from '@/stores/usePlayerStore';
import { getCanonicalOrderedVideos } from '@/lib/batchifyEngine';
import { detectsSevereDistress } from '@/lib/ai/prompts';

// Keep dictated requests in memory only until the drawer receives them.
let pendingRequest = '';
export function queueRequest(input: string) {
  pendingRequest = input;
  window.dispatchEvent(new Event('lumi-request'));
}
export function takeRequest() {
  const input = pendingRequest;
  pendingRequest = '';
  return input;
}

const routes: Record<string, string> = {
  dashboard: '/dashboard',
  batchify: '/batches',
  'ai studio': '/ai-studio',
  'code studio': '/code-studio',
  notes: '/library',
  flashcards: '/tools?tool=flashcards',
  calendar: '/planner',
  tasks: '/tasks',
  settings: '/settings',
};
export function runCommand(input: string, go: (path: string) => void) {
  if (detectsSevereDistress(input)) return;
  const q = input
    .toLowerCase()
    .trim()
    .replace(/[.?!]+$/, '')
    .replace(/^(?:jarvis|lumi),? /, '').replace(/batch (?:ify|if i|fly)|batchfy/, 'batchify');
  const timer = usePomodoroStore.getState(),
    player = usePlayerStore.getState(),
    store = useBatchStore.getState();
  const track = player.activeTrack;
  const open = q.match(/^(?:open|go to) (.+)$/)?.[1];
  if (open && Object.hasOwn(routes, open)) {
    go(routes[open]);
    return 'Opening ' + open;
  }
  if (open === 'code studio in c++' || open === 'code studio in c plus plus') {
    sessionStorage.setItem('lumi-cpp', '1');
    go('/code-studio');
    return 'Opening C++';
  }
  if (q === 'run my code' || q === 'run code')
    return window.dispatchEvent(new Event('lumi-run', { cancelable: true }))
      ? 'Open Code Studio first'
      : 'Run requested';
  const mode = q.match(/^(?:switch to |use )?(dark|light) mode$/);
  if (mode) {
    useThemeStore.getState().setColorMode(mode[1] as 'light' | 'dark');
    return mode[1] + ' mode';
  }
  const time = q.match(/^start (?:a )?(\d+)[ -]?(?:min(?:ute)?s?)? (?:focus )?timer$/);
  if (time) {
    timer.setCustomTimer(+time[1]);
    timer.start();
    return 'Timer started';
  }
  if (q === 'pause timer') {
    timer.pause();
    return 'Timer paused';
  }
  const lesson = open?.match(/^(.+?) lesson (\d+)$/);
  if (open && open !== 'mind map') {
    const terms = (lesson?.[1] ?? open).split(/\s+/);
    const batch = Object.values(store.batches).find((b) =>
      terms.every((t) => b.title.toLowerCase().includes(t)),
    );
    if (!batch) return;
    const video = getCanonicalOrderedVideos(batch.modules, store.videosByBatch[batch.id] ?? [])[
      Number(lesson?.[2] ?? 1) - 1
    ];
    if (lesson && !video) return 'Lesson not found';
    go('/batches/' + batch.id + (lesson ? '?v=' + video.id : '/overview'));
    return batch.title;
  }
  const skip = q.match(/^(rewind|forward) (\d+)\s*(?:s|seconds?)?$/);
  const rate = q.match(/^(?:set )?speed (\d+(?:\.\d+)?)\s*x?$/);
  const jump = q.match(/^jump to (\d+):([0-5]\d)$/);
  if (
    !skip &&
    !rate &&
    !jump &&
    !/^(play|pause|next lesson|previous lesson|mark lesson complete|open mind map)$/.test(q)
  )
    return;
  if (!track) return 'Open a lesson first';
  const { batchId, videoId } = track;
  if (skip) player.seekRelative(+skip[2] * (skip[1] === 'rewind' ? -1 : 1));
  else if (rate) player.setPlaybackRate(+rate[1]);
  else if (jump) player.seekTo(+jump[1] * 60 + +jump[2]);
  else if (q === 'play') {
    player.play();
    return 'Play requested · tap Play if blocked';
  } else if (q === 'pause') player.pause();
  else if (open === 'mind map') go('/batches/' + batchId + '/roadmap#mind');
  else {
    const videos = getCanonicalOrderedVideos(
      store.batches[batchId]?.modules,
      store.videosByBatch[batchId] ?? [],
    );
    const i = videos.findIndex((v) => v.id === videoId);
    if (i < 0) return 'Lesson not found';
    if (q === 'mark lesson complete') {
      if (!videos[i].is_completed) void store.toggleVideoComplete(batchId, videoId);
    } else {
      const v = videos[i + (q.startsWith('next') ? 1 : -1)];
      if (!v) return 'No more lessons in that direction';
      go('/batches/' + batchId + '?v=' + v.id);
    }
  }
  return q;
}
