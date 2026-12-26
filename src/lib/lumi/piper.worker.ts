// Vite must emit the binary as a same-origin asset for offline playback.
import ortLoader from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url';
import ortBinary from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url';
import * as ort from 'onnxruntime-web/wasm';
import { initialize, setVoice, getPhonemes } from 'espeak-phonemizer';
import wasm from 'espeak-phonemizer/dist/wasm/espeak-ng.wasm?url';
import data from 'espeak-phonemizer/dist/data/data.data?url';
import manifest from 'espeak-phonemizer/dist/data/manifest.json?url';

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = {
  wasm: new URL(ortBinary, self.location.href).href,
  mjs: new URL(ortLoader, self.location.href).href,
};
let session: ort.InferenceSession;
let cfg: {
  espeak: { voice: string };
  audio: { sample_rate: number };
  phoneme_id_map: Record<string, number[]>;
  inference: { noise_scale: number; length_scale: number; noise_w: number };
};
self.onmessage = async ({ data: request }) => {
  try {
    if (request.model) {
      cfg = request.config;
      await initialize({
        wasm: new URL(wasm, self.location.href).href,
        manifest: new URL(manifest, self.location.href).href,
        data: new URL(data, self.location.href).href,
      });
      await setVoice(cfg.espeak.voice);
      session = await ort.InferenceSession.create(request.model, { executionProviders: ['wasm'] });
    }
    const map = cfg.phoneme_id_map;
    const ids = [...map['^']];
    for (const phrase of getPhonemes(request.text)) {
      for (const ch of (phrase.phonemes + (phrase.terminator || '')).normalize('NFD')) {
        if (map[ch]) ids.push(...map[ch], ...map['_']);
      }
    }
    if (ids.length < 2) throw Error('No supported phonemes');
    ids.push(...map['$']);
    const int = (a: number[], shape: number[]) =>
      new ort.Tensor('int64', BigInt64Array.from(a.map(BigInt)), shape);
    const inf = cfg.inference;
    const feeds: Record<string, ort.Tensor> = {
      input: int(ids, [1, ids.length]),
      input_lengths: int([ids.length], [1]),
      scales: new ort.Tensor(
        'float32',
        Float32Array.of(inf.noise_scale, inf.length_scale, inf.noise_w),
        [3],
      ),
    };
    if (session.inputNames.includes('sid')) feeds.sid = int([0], [1]);
    const out = await session.run(feeds);
    const samples = out[session.outputNames[0]].data as Float32Array;
    if (
      !samples.length ||
      !samples.some((sample) => Number.isFinite(sample) && Math.abs(sample) > 0.0001)
    )
      throw Error('Empty voice output');
    self.postMessage({ samples, rate: cfg.audio.sample_rate });
  } catch (e) {
    self.postMessage({ error: String(e) });
  }
};
