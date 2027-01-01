import {
  downloadTinyAsrPack,
  formatWordsToSrt,
  groupWordsIntoSegments,
  isTinyAsrPackCached,
  isTinyAsrSupportedInBrowser,
  mapLangToTinyAsrPack,
  mapLocaleToTinyAsrLang,
  type TinyAsrDownloadProgress,
  type TinyAsrLangCode,
  type TinyAsrPackId,
  type TinyAsrSegment,
  type TinyAsrWord,
} from './tinyAsrPacks';

const TARGET_SAMPLE_RATE = 16_000;

interface WorkerOutboundMessage {
  type:
    | 'loaded'
    | 'session_started'
    | 'session_update'
    | 'session_done'
    | 'file_progress'
    | 'file_done'
    | 'error';
  id?: number;
  text?: string;
  eou?: boolean;
  eouProb?: number;
  percent?: number;
  words?: TinyAsrWord[];
  error?: string;
}

let sharedWorker: Worker | null = null;
let nextRequestId = 1;
const cachedPackMemory = new Set<TinyAsrPackId>();
const activeDownloads = new Map<TinyAsrPackId, Promise<void>>();

type PendingEntry = {
  resolve: (msg: WorkerOutboundMessage) => void;
  reject: (err: Error) => void;
  onProgress?: (percent: number) => void;
};

const pendingRequests = new Map<number, PendingEntry>();
let liveUpdateListener: ((msg: WorkerOutboundMessage) => void) | null = null;

function getTinyAsrWorker(): Worker {
  if (sharedWorker) return sharedWorker;
  const worker = new Worker(new URL('./tinyasr.worker.ts', import.meta.url), {
    type: 'module',
  });
  worker.onmessage = (event: MessageEvent<WorkerOutboundMessage>) => {
    const msg = event.data;
    if (msg.type === 'session_update') {
      liveUpdateListener?.(msg);
      return;
    }
    if (msg.type === 'file_progress' && typeof msg.id === 'number') {
      pendingRequests.get(msg.id)?.onProgress?.(msg.percent ?? 0);
      return;
    }
    if (typeof msg.id === 'number') {
      const pending = pendingRequests.get(msg.id);
      if (pending) {
        pendingRequests.delete(msg.id);
        if (msg.type === 'error') {
          pending.reject(new Error(msg.error || 'TinyASR worker error'));
        } else {
          pending.resolve(msg);
        }
      }
      return;
    }
    if (msg.type === 'error') {
      liveUpdateListener?.(msg);
    }
  };
  worker.onerror = (ev) => {
    const err = new Error(ev.message || 'TinyASR worker crashed');
    for (const [, entry] of pendingRequests) {
      entry.reject(err);
    }
    pendingRequests.clear();
    sharedWorker = null;
  };
  sharedWorker = worker;
  return worker;
}

function sendWorkerRequest(
  payload: Record<string, unknown>,
  transfer: Transferable[] = [],
  onProgress?: (percent: number) => void,
): Promise<WorkerOutboundMessage> {
  const worker = getTinyAsrWorker();
  const id = nextRequestId++;
  return new Promise((resolve, reject) => {
    pendingRequests.set(id, { resolve, reject, onProgress });
    worker.postMessage({ ...payload, id }, transfer);
  });
}

export function isTinyAsrPackWarmSync(langOrLocale: string): boolean {
  if (!isTinyAsrSupportedInBrowser()) return false;
  return cachedPackMemory.has(mapLangToTinyAsrPack(langOrLocale));
}

export async function refreshTinyAsrCacheMemory(): Promise<void> {
  if (!isTinyAsrSupportedInBrowser()) return;
  const packs: TinyAsrPackId[] = [
    'en-ru-uk',
    'hi-mr-ur',
    'ta-te-kn-ml',
    'gu-bn-pa-si-or-as',
  ];
  await Promise.all(
    packs.map(async (packId) => {
      if (await isTinyAsrPackCached(packId)) {
        cachedPackMemory.add(packId);
      } else {
        cachedPackMemory.delete(packId);
      }
    }),
  );
}

export async function ensureTinyAsrPackReady(
  packOrLocale: TinyAsrPackId | string,
  onProgress?: (progress: TinyAsrDownloadProgress) => void,
  signal?: AbortSignal,
): Promise<TinyAsrPackId> {
  const packId: TinyAsrPackId =
    packOrLocale === 'en-ru-uk' ||
    packOrLocale === 'hi-mr-ur' ||
    packOrLocale === 'ta-te-kn-ml' ||
    packOrLocale === 'gu-bn-pa-si-or-as'
      ? packOrLocale
      : mapLangToTinyAsrPack(packOrLocale);

  if (await isTinyAsrPackCached(packId)) {
    cachedPackMemory.add(packId);
    onProgress?.({ percent: 100, stage: 'ready', label: 'Offline voice pack ready' });
    return packId;
  }

  let inflight = activeDownloads.get(packId);
  if (!inflight) {
    inflight = downloadTinyAsrPack(packId, onProgress, signal)
      .then(() => {
        cachedPackMemory.add(packId);
      })
      .finally(() => {
        activeDownloads.delete(packId);
      });
    activeDownloads.set(packId, inflight);
  }
  await inflight;
  return packId;
}

export function markTinyAsrPackEvicted(packId: TinyAsrPackId): void {
  cachedPackMemory.delete(packId);
}

function downsampleTo16k(input: Float32Array, inputSampleRate: number): Float32Array {
  if (inputSampleRate === TARGET_SAMPLE_RATE) return input.slice();
  const ratio = inputSampleRate / TARGET_SAMPLE_RATE;
  const newLength = Math.max(1, Math.floor(input.length / ratio));
  const result = new Float32Array(newLength);
  for (let i = 0; i < newLength; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j += 1) {
      sum += input[j];
      count += 1;
    }
    result[i] = count > 0 ? sum / count : input[start] ?? 0;
  }
  return result;
}

export interface TinyAsrLiveOptions {
  locale: string;
  onPartial: (text: string) => void;
  onDone: (finalText: string) => void;
  onFail: (error: string) => void;
  onLevel: (level: number) => void;
  durationMs?: number;
  endpointSilenceMs?: number;
  contextTitle?: string;
}

export function startTinyAsrLiveSession(opts: TinyAsrLiveOptions): () => void {
  const {
    locale,
    onPartial,
    onDone,
    onFail,
    onLevel,
    durationMs,
    endpointSilenceMs = 900,
    contextTitle,
  } = opts;

  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices?.getUserMedia ||
    !isTinyAsrSupportedInBrowser()
  ) {
    onFail('TinyASR offline voice is unavailable in this browser.');
    return () => {};
  }

  const lang: TinyAsrLangCode = mapLocaleToTinyAsrLang(locale);
  const packId = mapLangToTinyAsrPack(lang);

  let stopped = false;
  let finishing = false;
  let stream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let processor: ScriptProcessorNode | null = null;
  let sourceNode: MediaStreamAudioSourceNode | null = null;
  let silenceTimer: number | null = null;
  let maxTimer: number | null = null;
  let latestText = '';
  let heardSpeech = false;

  const teardownAudio = () => {
    if (silenceTimer !== null) {
      window.clearTimeout(silenceTimer);
      silenceTimer = null;
    }
    if (maxTimer !== null) {
      window.clearTimeout(maxTimer);
      maxTimer = null;
    }
    onLevel(0);
    try {
      processor?.disconnect();
    } catch {
      // ignore
    }
    try {
      sourceNode?.disconnect();
    } catch {
      // ignore
    }
    processor = null;
    sourceNode = null;
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    void audioCtx?.close().catch(() => {});
    audioCtx = null;
  };

  const finishAndEmit = () => {
    if (finishing || stopped) return;
    finishing = true;
    stopped = true;
    teardownAudio();
    liveUpdateListener = null;

    void sendWorkerRequest({ type: 'session_finish' })
      .then((res) => {
        const finalText = (res.text ?? latestText).trim();
        onDone(finalText);
      })
      .catch(() => {
        onDone(latestText.trim());
      });
  };

  const cancel = () => {
    if (stopped) return;
    stopped = true;
    teardownAudio();
    liveUpdateListener = null;
    try {
      sharedWorker?.postMessage({ type: 'session_cancel' });
    } catch {
      // ignore
    }
  };

  liveUpdateListener = (msg) => {
    if (stopped) return;
    if (msg.type === 'error') {
      cancel();
      onFail(msg.error || 'TinyASR recognition failed.');
      return;
    }
    if (msg.type === 'session_update') {
      if (msg.text) {
        latestText = msg.text;
        heardSpeech = true;
        onPartial(msg.text);
      }
      if (!durationMs && msg.eou && heardSpeech) {
        if (silenceTimer !== null) window.clearTimeout(silenceTimer);
        silenceTimer = window.setTimeout(finishAndEmit, Math.min(endpointSilenceMs, 550));
      }
    }
  };

  onPartial('Listening (TinyASR offline)…');

  void (async () => {
    try {
      await ensureTinyAsrPackReady(packId);
      if (stopped) return;

      await sendWorkerRequest({
        type: 'session_start',
        packId,
        lang,
        contextTitle,
      });
      if (stopped) return;

      const media = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (stopped) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }

      stream = media;
      audioCtx = new AudioContext();
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume().catch(() => {});
      }

      sourceNode = audioCtx.createMediaStreamSource(media);
      processor = audioCtx.createScriptProcessor(4096, 1, 1);

      const worker = getTinyAsrWorker();
      let lastSpeechAt = performance.now();

      processor.onaudioprocess = (ev) => {
        if (stopped || !audioCtx) return;
        const input = ev.inputBuffer.getChannelData(0);
        let sumSq = 0;
        for (let i = 0; i < input.length; i += 1) {
          sumSq += input[i] * input[i];
        }
        const rms = Math.sqrt(sumSq / input.length);
        onLevel(Math.min(1, rms * 7));

        const now = performance.now();
        if (rms > 0.015) {
          lastSpeechAt = now;
          if (silenceTimer !== null) {
            window.clearTimeout(silenceTimer);
            silenceTimer = null;
          }
        } else if (!durationMs && heardSpeech && now - lastSpeechAt >= endpointSilenceMs) {
          finishAndEmit();
          return;
        }

        const pcm16k = downsampleTo16k(input, audioCtx.sampleRate);
        worker.postMessage({ type: 'session_push', pcm: pcm16k }, [pcm16k.buffer]);
      };

      sourceNode.connect(processor);
      processor.connect(audioCtx.destination);

      maxTimer = window.setTimeout(
        finishAndEmit,
        Math.min(durationMs || 20_000, 60_000),
      );
    } catch (err) {
      if (!stopped) {
        cancel();
        onFail(err instanceof Error ? err.message : 'Unable to start TinyASR microphone.');
      }
    }
  })();

  return cancel;
}

export interface TinyAsrFileResult {
  text: string;
  words: TinyAsrWord[];
  segments: TinyAsrSegment[];
  srt: string;
  durationSec: number;
  lang: TinyAsrLangCode;
}

async function decodeFileTo16kMonoPcm(file: File | Blob): Promise<{
  pcm: Float32Array;
  durationSec: number;
}> {
  const arrayBuf = await file.arrayBuffer();
  const decodeCtx = new AudioContext();
  try {
    const decoded = await decodeCtx.decodeAudioData(arrayBuf.slice(0));
    const durationSec = decoded.duration;
    const frameCount = Math.max(1, Math.ceil(decoded.duration * TARGET_SAMPLE_RATE));
    const offline = new OfflineAudioContext(1, frameCount, TARGET_SAMPLE_RATE);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();
    return {
      pcm: rendered.getChannelData(0).slice(),
      durationSec,
    };
  } finally {
    void decodeCtx.close().catch(() => {});
  }
}

export async function transcribeAudioFileWithTinyAsr(
  file: File | Blob,
  options: {
    lang: TinyAsrLangCode;
    contextTitle?: string;
    onDownloadProgress?: (progress: TinyAsrDownloadProgress) => void;
    onTranscribeProgress?: (percent: number) => void;
    signal?: AbortSignal;
  },
): Promise<TinyAsrFileResult> {
  if (!isTinyAsrSupportedInBrowser()) {
    throw new Error('TinyASR offline transcription requires a modern browser with WebAssembly SIMD.');
  }

  const packId = await ensureTinyAsrPackReady(
    options.lang,
    options.onDownloadProgress,
    options.signal,
  );
  options.signal?.throwIfAborted();

  options.onTranscribeProgress?.(2);
  const { pcm, durationSec } = await decodeFileTo16kMonoPcm(file);
  options.signal?.throwIfAborted();

  const res = await sendWorkerRequest(
    {
      type: 'file_transcribe',
      packId,
      lang: options.lang,
      pcm,
      contextTitle: options.contextTitle,
    },
    [pcm.buffer],
    options.onTranscribeProgress,
  );

  const words = res.words ?? [];
  const text = (res.text ?? '').trim();
  const segments = groupWordsIntoSegments(words);
  const srt = formatWordsToSrt(words);
  options.onTranscribeProgress?.(100);

  return {
    text,
    words,
    segments,
    srt,
    durationSec,
    lang: options.lang,
  };
}
