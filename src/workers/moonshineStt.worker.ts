import { env, pipeline } from '@huggingface/transformers';

env.allowLocalModels = false;

type SttPipeline = (
  audio: Float32Array,
  options?: Record<string, unknown>,
) => Promise<{ text?: string } | Array<{ text?: string }>>;

let recognizerPromise: Promise<SttPipeline> | null = null;
let activeDevice: 'webgpu' | 'wasm' = 'wasm';

async function detectDevice(): Promise<'webgpu' | 'wasm'> {
  try {
    const nav = navigator as Navigator & { gpu?: { requestAdapter?: () => Promise<unknown> } };
    if (nav.gpu?.requestAdapter) {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) return 'webgpu';
    }
  } catch {
    // WebGPU unavailable; fall back to WASM
  }
  return 'wasm';
}

async function ensureRecognizer(): Promise<SttPipeline> {
  if (!recognizerPromise) {
    recognizerPromise = (async () => {
      activeDevice = await detectDevice();
      const loaded = await pipeline(
        'automatic-speech-recognition',
        'onnx-community/moonshine-tiny-ONNX',
        {
          dtype: 'q8',
          device: activeDevice,
          progress_callback: (info: { status?: string; progress?: number; file?: string }) => {
            if (typeof info.progress === 'number') {
              self.postMessage({
                type: 'progress',
                progress: Math.min(100, Math.max(0, Math.round(info.progress))),
                file: info.file ?? '',
              });
            }
          },
        },
      );
      self.postMessage({ type: 'ready', device: activeDevice });
      return loaded as unknown as SttPipeline;
    })().catch((err) => {
      recognizerPromise = null;
      throw err;
    });
  }
  return recognizerPromise;
}

self.onmessage = async (event: MessageEvent) => {
  const msg = event.data as
    | { type: 'init' }
    | { type: 'transcribe'; id: number; audio: Float32Array };

  if (msg.type === 'init') {
    try {
      await ensureRecognizer();
    } catch (err) {
      self.postMessage({
        type: 'error',
        id: 0,
        message: err instanceof Error ? err.message : 'Failed to load Moonshine STT model',
      });
    }
    return;
  }

  if (msg.type === 'transcribe') {
    try {
      const stt = await ensureRecognizer();
      const output = await stt(msg.audio);
      const text = Array.isArray(output)
        ? (output[0]?.text ?? '')
        : (output?.text ?? '');
      self.postMessage({
        type: 'result',
        id: msg.id,
        text: text.trim(),
        device: activeDevice,
      });
    } catch (err) {
      self.postMessage({
        type: 'error',
        id: msg.id,
        message: err instanceof Error ? err.message : 'Moonshine transcription failed',
      });
    }
  }
};
