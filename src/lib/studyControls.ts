export function lessonNumbers(items: { id: string }[]) {
  return new Map(items.map((item, index) => [item.id, index + 1]));
}
export function playbackSnapshot(
  state: { currentTime: number; isPlaying: boolean },
  live?: number,
) {
  const currentTime =
    live !== undefined && Number.isFinite(live) && live > 0 ? live : state.currentTime;
  return { currentTime, isPlaying: state.isPlaying, pendingSeekSec: currentTime };
}
export function stoppedReply(partial: string) {
  return { content: partial, stopped: true };
}

export async function connectionTest<T>(run: (signal: AbortSignal) => Promise<T>, ms = 10000) {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error('Gateway timed out after ' + ms / 1000 + ' seconds'));
      controller.abort();
    }, ms);
  });
  try {
    return await Promise.race([run(controller.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

// A queued worker may take a while to acknowledge cancellation. Release the UI immediately.
export function untilCancelled<T>(job: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const stop = () => reject(signal.reason ?? new DOMException('Stopped', 'AbortError'));
    if (signal.aborted) stop();
    else signal.addEventListener('abort', stop, { once: true });
    job.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
  });
}
