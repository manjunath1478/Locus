import { KokoroTTS } from 'kokoro-js';

let ttsPromise: Promise<KokoroTTS> | null = null;

async function hasWebGpu(): Promise<boolean> {
  try {
    const nav = navigator as Navigator & { gpu?: { requestAdapter?: () => Promise<unknown> } };
    if (!nav.gpu?.requestAdapter) return false;
    return Boolean(await nav.gpu.requestAdapter());
  } catch {
    return false;
  }
}

async function ensureKokoro(): Promise<KokoroTTS> {
  if (!ttsPromise) {
    ttsPromise = (async () => {
      const webgpu = await hasWebGpu();
      const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
        dtype: webgpu ? 'fp32' : 'q8',
        device: webgpu ? 'webgpu' : 'wasm',
        progress_callback: (info) => {
          const rec = info as { progress?: number; file?: string };
          if (typeof rec.progress === 'number') {
            self.postMessage({
              type: 'progress',
              progress: Math.min(100, Math.max(0, Math.round(rec.progress))),
              file: rec.file ?? '',
            });
          }
        },
      });
      self.postMessage({ type: 'ready', device: webgpu ? 'webgpu' : 'wasm' });
      return tts;
    })().catch((err) => {
      ttsPromise = null;
      throw err;
    });
  }
  return ttsPromise;
}

self.onmessage = async (event: MessageEvent) => {
  const msg = event.data as
    | { type: 'init' }
    | { type: 'speak'; id: number; text: string; voice?: string };

  if (msg.type === 'init') {
    try {
      await ensureKokoro();
    } catch (err) {
      self.postMessage({
        type: 'error',
        id: 0,
        message: err instanceof Error ? err.message : 'Failed to load Kokoro TTS model',
      });
    }
    return;
  }

  if (msg.type === 'speak') {
    try {
      const tts = await ensureKokoro();
      const result = await tts.generate(msg.text, {
        voice: (msg.voice ?? 'af_heart') as never,
      });
      const audio = result.audio instanceof Float32Array ? result.audio : new Float32Array(result.audio);
      self.postMessage(
        {
          type: 'audio',
          id: msg.id,
          audio,
          sampling_rate: result.sampling_rate || 24000,
        },
        [audio.buffer] as unknown as StructuredSerializeOptions,
      );
    } catch (err) {
      self.postMessage({
        type: 'error',
        id: msg.id,
        message: err instanceof Error ? err.message : 'Kokoro TTS synthesis failed',
      });
    }
  }
};
