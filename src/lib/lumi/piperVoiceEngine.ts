export type PiperPackId = 'hi' | 'kn' | 'en';

export interface PiperVoicePackMeta {
  id: PiperPackId;
  label: string;
  voiceId: string;
  sizeHint: string;
  onnxUrl: string;
  configUrl: string;
}

export const PIPER_CACHE_NAME = 'locus-piper-voices-v1';

export const PIPER_VOICE_PACKS: readonly PiperVoicePackMeta[] = [
  {
    id: 'hi',
    label: 'Hindi (Pratham)',
    voiceId: 'hi_IN-pratham-medium',
    sizeHint: '~63 MB',
    onnxUrl:
      'https://huggingface.co/rhasspy/piper-voices/resolve/main/hi/hi_IN/pratham/medium/hi_IN-pratham-medium.onnx',
    configUrl:
      'https://huggingface.co/rhasspy/piper-voices/resolve/main/hi/hi_IN/pratham/medium/hi_IN-pratham-medium.onnx.json',
  },
  {
    id: 'kn',
    label: 'Kannada (Syspin)',
    voiceId: 'kn_IN-syspin_male-medium',
    sizeHint: '~61 MB',
    onnxUrl: 'https://huggingface.co/micahchoo/piper-kn/resolve/main/kn_IN-syspin_male-medium.onnx',
    configUrl:
      'https://huggingface.co/micahchoo/piper-kn/resolve/main/kn_IN-syspin_male-medium.onnx.json',
  },
  {
    id: 'en',
    label: 'English (Lessac)',
    voiceId: 'en_US-lessac-medium',
    sizeHint: '~63 MB',
    onnxUrl:
      'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/lessac/medium/en_US-lessac-medium.onnx',
    configUrl:
      'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/lessac/medium/en_US-lessac-medium.onnx.json',
  },
] as const;

export function getPiperPackMeta(id: PiperPackId): PiperVoicePackMeta {
  return PIPER_VOICE_PACKS.find((p) => p.id === id) ?? PIPER_VOICE_PACKS[2];
}

export function mapLanguageToPiperPack(lang: string): PiperPackId {
  if (lang === 'hi' || lang === 'hinglish') return 'hi';
  if (lang === 'kn' || lang === 'kanglish') return 'kn';
  return 'en';
}

export async function isPiperPackCached(id: PiperPackId): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  const pack = getPiperPackMeta(id);
  try {
    const cache = await caches.open(PIPER_CACHE_NAME);
    const [onnxMatch, cfgMatch, verified] = await Promise.all([
      cache.match(pack.onnxUrl),
      cache.match(pack.configUrl),
      cache.match(pack.configUrl + '?verified=1'),
    ]);
    return Boolean(onnxMatch && cfgMatch && verified);
  } catch {
    return false;
  }
}

export async function getAllCachedPiperPacks(): Promise<Record<PiperPackId, boolean>> {
  const [hi, kn, en] = await Promise.all([
    isPiperPackCached('hi'),
    isPiperPackCached('kn'),
    isPiperPackCached('en'),
  ]);
  return { hi, kn, en };
}

const chunkSize = 4 * 1024 * 1024;

async function clearParts(cache: Cache, url: string) {
  const requests = await cache.keys();
  await Promise.all(requests.filter(r => r.url.startsWith(url + '?part=')).map(r => cache.delete(r)));
}

// Keep completed ranges across reloads. Only a successful synthesis marks the pack ready.
async function fetchWithProgress(
  url: string,
  onChunk: (loadedBytes: number, totalBytes: number) => void,
  signal?: AbortSignal,
): Promise<Response> {
  const cache = await caches.open(PIPER_CACHE_NAME);
  const first = await fetch(url, { headers: { Range: 'bytes=0-1048575' }, signal });
  if (!first.ok) throw Error('Voice download failed (HTTP ' + first.status + ')');
  if (first.status === 200) return new Response(await first.blob());
  const range = first.headers.get('content-range');
  const total = Number(range?.split('/')[1]);
  if (!total || !range?.startsWith('bytes 0-')) {
    await first.body?.cancel();
    const full = await fetch(url, { signal });
    if (full.status !== 200) throw Error('Voice host did not provide a complete file.');
    return new Response(await full.blob());
  }
  const initial = await first.blob();
  const parts: Blob[] = [initial];
  let loaded = initial.size, next = 0;
  onChunk(loaded, total);
  const count = Math.ceil((total - initial.size) / chunkSize);
  const version = encodeURIComponent(first.headers.get('etag') || String(total));
  async function download() {
    while (next < count) {
      signal?.throwIfAborted();
      const index = next++;
      const start = initial.size + index * chunkSize;
      const end = Math.min(start + chunkSize, total) - 1;
      const key = url + '?part=' + start + '&version=' + version;
      let data = await (await cache.match(key))?.blob();
      for (let attempt = 0; !data || data.size !== end - start + 1; attempt++) {
        try {
          const response = await fetch(url, {
            headers: { Range: 'bytes=' + start + '-' + end },
            signal: AbortSignal.any([AbortSignal.timeout(90000), ...(signal ? [signal] : [])]),
          });
          if (response.headers.get('content-range') !== 'bytes ' + start + '-' + end + '/' + total) {
            await response.body?.cancel();
            throw Error('Voice host returned an unexpected byte range');
          }
          data = await response.blob();
          if (data.size !== end - start + 1) throw Error('Incomplete voice download');
          await cache.put(key, new Response(data));
        } catch (error) {
          signal?.throwIfAborted();
          if (attempt >= 2) throw Error('Download paused. Retry to resume. ' + error);
          data = undefined;
        }
      }
      parts[index + 1] = data;
      loaded += data.size;
      onChunk(loaded, total);
    }
  }
  const results = await Promise.allSettled([download(), download(), download()]);
  for (const result of results) if (result.status === 'rejected') throw result.reason;
  return new Response(new Blob(parts, { type: 'application/octet-stream' }));
}

/**
 * Downloads Piper `.onnx` + `.onnx.json` on-demand into CacheStorage (`locus-piper-voices-v1`).
 * Zero binary assets are committed to Git.
 */
export async function downloadPiperPack(
  id: PiperPackId,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  if (typeof caches === 'undefined') {
    throw new Error('CacheStorage is unavailable in this browser.');
  }
  const pack = getPiperPackMeta(id);
  const cache = await caches.open(PIPER_CACHE_NAME);

  const hasModel = await cache.match(pack.onnxUrl);
  const hasConfig = await cache.match(pack.configUrl);
  if (!hasModel || !hasConfig) {
    const cfgResp = await fetch(pack.configUrl, { signal });
    if (!cfgResp.ok) throw new Error(`Voice config unavailable (HTTP ${cfgResp.status})`);
    await cache.put(pack.configUrl, cfgResp.clone());
    onProgress?.(4);
  
    const onnxResp = await fetchWithProgress(
      pack.onnxUrl,
      (loaded, total) => {
        const pct = Math.min(99, Math.max(5, Math.round((loaded / Math.max(total, 1)) * 95) + 4));
        onProgress?.(pct);
      },
      signal,
    );
    await cache.put(pack.onnxUrl, onnxResp);
  }
  onProgress?.(99);
  await clearParts(cache, pack.onnxUrl);
  if (current === id) release();
  try {
    await synthesize(id, { hi: 'नमस्ते', kn: 'ನಮಸ್ಕಾರ', en: 'Hello' }[id]);
  } catch (error) {
    await cache.delete(pack.configUrl + '?verified=1');
    throw Error('Piper initialization failed. ' + error);
  }
  await cache.put(pack.configUrl + '?verified=1', new Response('ready'));
  onProgress?.(100);
}

export async function deletePiperPackCache(id: PiperPackId): Promise<void> {
  if (typeof caches === 'undefined') return;
  const pack = getPiperPackMeta(id);
  const cache = await caches.open(PIPER_CACHE_NAME);
  if (current === id) release();
  await clearParts(cache, pack.onnxUrl);
  await Promise.all([
    cache.delete(pack.onnxUrl),
    cache.delete(pack.configUrl),
    cache.delete(pack.configUrl + '?verified=1'),
  ]);
}

let worker: Worker | undefined, current: PiperPackId | undefined;
let playback: AudioContext | undefined;
let pending: ((error: Error) => void) | undefined;
function release() {
  worker?.terminate();
  worker = undefined;
  current = undefined;
  pending?.(Error('Interrupted'));
  pending = undefined;
}
export function stopPiperAudio() {
  if (pending) release();
  void playback?.close();
  playback = undefined;
}
async function synthesize(id: PiperPackId, text: string, signal?: AbortSignal) {
  const pack = getPiperPackMeta(id);
  let model: ArrayBuffer | undefined, config: unknown;
  if (current !== id) {
    release();
    const cache = await caches.open(PIPER_CACHE_NAME);
    model = await (await cache.match(pack.onnxUrl))?.arrayBuffer();
    config = await (await cache.match(pack.configUrl))?.json();
    signal?.throwIfAborted();
    if (!model || !config) throw Error('Download the ' + pack.label + ' voice first.');
    worker = new Worker(new URL('./piper.worker.ts', import.meta.url), { type: 'module' });
    current = id;
  }
  if (pending) throw Error('Voice engine busy');
  let timeout = 0;
  return new Promise<{ samples: Float32Array; rate: number }>((resolve, reject) => {
    pending = reject;
    timeout = window.setTimeout(() => reject(Error('Piper worker timed out')), 60000);
    worker!.onerror = (e) => reject(Error(e.message || 'WASM worker unavailable'));
    worker!.onmessage = ({ data }) => (data.error ? reject(Error(data.error)) : resolve(data));
    worker!.postMessage({ text, model, config }, model ? [model] : []);
  })
    .catch((e) => {
      release();
      throw e;
    })
    .finally(() => {
      clearTimeout(timeout);
      pending = undefined;
    });
}
export async function speakWithPiperPack(
  text: string,
  lang: string,
  rate: number,
  signal: AbortSignal,
  start: () => void,
) {
  const result = await synthesize(mapLanguageToPiperPack(lang), text, signal);
  signal.throwIfAborted();
  const ctx = (playback = new AudioContext());
  try {
    const buffer = ctx.createBuffer(1, result.samples.length, result.rate);
    buffer.getChannelData(0).set(result.samples);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    source.connect(ctx.destination);
    await ctx.resume();
    signal.throwIfAborted();
    await new Promise<void>((resolve) => {
      source.onended = () => resolve();
      signal.addEventListener('abort', () => resolve(), { once: true });
      source.start();
      start();
    });
  } finally {
    if (playback === ctx) stopPiperAudio();
  }
}
