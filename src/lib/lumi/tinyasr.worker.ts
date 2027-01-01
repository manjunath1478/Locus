/// <reference lib="webworker" />

import {
  TINYASR_CACHE_KEYS,
  TINYASR_CACHE_NAME,
  joinTinyAsrWords,
  type TinyAsrLangCode,
  type TinyAsrPackId,
  type TinyAsrWord,
} from './tinyAsrPacks';

interface TinyAsrWasmExports {
  memory: WebAssembly.Memory;
  tinyasr_alloc: (size: number) => number;
  tinyasr_dealloc: (ptr: number, size: number) => void;
  tinyasr_load: (
    asrPtr: number,
    asrLen: number,
    vadPtr: number,
    vadLen: number,
    errPtr: number,
    errLen: number,
  ) => number;
  tinyasr_set_para?: (
    modelsPtr: number,
    paraPtr: number,
    paraLen: number,
    errPtr: number,
    errLen: number,
  ) => number;
  tinyasr_free: (modelsPtr: number) => void;
  tinyasr_session_new: (
    modelsPtr: number,
    langPtr: number,
    clockFn: number,
    beam: number,
    lowCpu: number,
    errPtr: number,
    errLen: number,
  ) => number;
  tinyasr_session_set_context?: (
    sessionPtr: number,
    titlePtr: number,
    descPtr: number,
    captionPtr: number,
    score: number,
  ) => void;
  tinyasr_session_push: (sessionPtr: number, pcmPtr: number, sampleCount: number) => number;
  tinyasr_session_finish: (sessionPtr: number) => number;
  tinyasr_session_free: (sessionPtr: number) => void;
  tinyasr_file_new: (
    modelsPtr: number,
    langPtr: number,
    beam: number,
    errPtr: number,
    errLen: number,
  ) => number;
  tinyasr_file_set_context?: (
    filePtr: number,
    titlePtr: number,
    descPtr: number,
    captionPtr: number,
    score: number,
  ) => void;
  tinyasr_file_push: (filePtr: number, pcmPtr: number, sampleCount: number) => void;
  tinyasr_file_next: (filePtr: number) => number;
  tinyasr_file_finish: (filePtr: number) => void;
  tinyasr_file_progress?: (filePtr: number) => number;
  tinyasr_file_free: (filePtr: number) => void;
}

type WorkerInboundMessage =
  | {
      type: 'load';
      id: number;
      packId: TinyAsrPackId;
    }
  | {
      type: 'session_start';
      id: number;
      packId: TinyAsrPackId;
      lang: TinyAsrLangCode;
      contextTitle?: string;
      contextDesc?: string;
    }
  | {
      type: 'session_push';
      pcm: Float32Array;
    }
  | {
      type: 'session_finish';
      id: number;
    }
  | {
      type: 'session_cancel';
    }
  | {
      type: 'file_transcribe';
      id: number;
      packId: TinyAsrPackId;
      lang: TinyAsrLangCode;
      pcm: Float32Array;
      contextTitle?: string;
      contextDesc?: string;
    };

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8');

let wasmExports: TinyAsrWasmExports | null = null;
let loadedPackId: TinyAsrPackId | null = null;
let modelsPtr = 0;
let activeSessionPtr = 0;
let committedWords: TinyAsrWord[] = [];

const DEFAULT_LOCUS_CONTEXT_DESC =
  'LOCUS StudyVibe Batchify Lumi Dijkstra AVL tree B-tree TypeScript React Supabase Vite Python C++ SQLite Dexie Pomodoro Flashcards';

function readCString(ptr: number): string {
  if (!wasmExports || !ptr) return '';
  const mem = new Uint8Array(wasmExports.memory.buffer);
  let end = ptr;
  while (end < mem.length && mem[end] !== 0) {
    end += 1;
  }
  return textDecoder.decode(mem.subarray(ptr, end));
}

function allocBytes(bytes: Uint8Array): { ptr: number; len: number } {
  if (!wasmExports) throw new Error('TinyASR WASM not initialized');
  const len = Math.max(1, bytes.byteLength);
  const ptr = wasmExports.tinyasr_alloc(len);
  if (!ptr) throw new Error('TinyASR WASM out of memory');
  new Uint8Array(wasmExports.memory.buffer, ptr, bytes.byteLength).set(bytes);
  return { ptr, len };
}

function allocCString(text: string): { ptr: number; len: number } {
  const encoded = textEncoder.encode(text);
  const withNull = new Uint8Array(encoded.byteLength + 1);
  withNull.set(encoded, 0);
  withNull[encoded.byteLength] = 0;
  return allocBytes(withNull);
}

function freeAlloc(buf: { ptr: number; len: number } | null): void {
  if (!wasmExports || !buf || !buf.ptr) return;
  wasmExports.tinyasr_dealloc(buf.ptr, buf.len);
}

async function ensureWasmLoaded(): Promise<TinyAsrWasmExports> {
  if (wasmExports) return wasmExports;
  const cache = await caches.open(TINYASR_CACHE_NAME);
  const wasmRes =
    (await cache.match(TINYASR_CACHE_KEYS.wasmRelaxed)) ??
    (await cache.match(TINYASR_CACHE_KEYS.wasmSimd));
  if (!wasmRes) {
    throw new Error('TinyASR runtime not cached. Download a voice pack first.');
  }
  const wasmBytes = await wasmRes.arrayBuffer();
  const imports: WebAssembly.Imports = {
    env: {
      now: () => performance.now() / 1000,
    },
  };
  const instantiated = await WebAssembly.instantiate(wasmBytes, imports);
  wasmExports = instantiated.instance.exports as unknown as TinyAsrWasmExports;
  return wasmExports;
}

async function ensurePackLoaded(packId: TinyAsrPackId): Promise<void> {
  const api = await ensureWasmLoaded();
  if (loadedPackId === packId && modelsPtr) return;

  if (activeSessionPtr) {
    api.tinyasr_session_free(activeSessionPtr);
    activeSessionPtr = 0;
  }
  if (modelsPtr) {
    api.tinyasr_free(modelsPtr);
    modelsPtr = 0;
    loadedPackId = null;
  }

  const cache = await caches.open(TINYASR_CACHE_NAME);
  const [asrRes, vadRes, paraRes] = await Promise.all([
    cache.match(TINYASR_CACHE_KEYS.packModel(packId)),
    cache.match(TINYASR_CACHE_KEYS.vad),
    cache.match(TINYASR_CACHE_KEYS.para),
  ]);
  if (!asrRes || !vadRes) {
    throw new Error(`TinyASR pack "${packId}" is not downloaded yet.`);
  }

  const [asrBytes, vadBytes] = await Promise.all([
    asrRes.arrayBuffer().then((b) => new Uint8Array(b)),
    vadRes.arrayBuffer().then((b) => new Uint8Array(b)),
  ]);

  const asrBuf = allocBytes(asrBytes);
  const vadBuf = allocBytes(vadBytes);
  const errLen = 512;
  const errPtr = api.tinyasr_alloc(errLen);

  try {
    modelsPtr = api.tinyasr_load(asrBuf.ptr, asrBytes.byteLength, vadBuf.ptr, vadBytes.byteLength, errPtr, errLen);
    if (!modelsPtr) {
      const reason = readCString(errPtr) || 'Failed to load TinyASR model.';
      throw new Error(reason);
    }
    loadedPackId = packId;

    if (paraRes && typeof api.tinyasr_set_para === 'function') {
      const paraBytes = new Uint8Array(await paraRes.arrayBuffer());
      const paraBuf = allocBytes(paraBytes);
      try {
        api.tinyasr_set_para(modelsPtr, paraBuf.ptr, paraBytes.byteLength, errPtr, errLen);
      } finally {
        freeAlloc(paraBuf);
      }
    }
  } finally {
    freeAlloc(asrBuf);
    freeAlloc(vadBuf);
    if (errPtr) api.tinyasr_dealloc(errPtr, errLen);
  }
}

interface RawSessionEvent {
  type?: string;
  words?: TinyAsrWord[];
  open?: TinyAsrWord[];
  tail?: TinyAsrWord[];
  p?: number;
  at?: number;
}

function handleSessionJson(jsonText: string): {
  text: string;
  eou: boolean;
  eouProb: number;
} {
  let eou = false;
  let eouProb = 0;
  let partialWords: TinyAsrWord[] = [];

  if (jsonText) {
    try {
      const events = JSON.parse(jsonText) as RawSessionEvent[];
      if (Array.isArray(events)) {
        for (const ev of events) {
          if (ev.type === 'commit' && Array.isArray(ev.words)) {
            committedWords.push(...ev.words);
          } else if (ev.type === 'replace' && Array.isArray(ev.words)) {
            committedWords = [...ev.words];
          } else if (ev.type === 'partial') {
            const open = Array.isArray(ev.open) ? ev.open : [];
            const tail = Array.isArray(ev.tail) ? ev.tail : [];
            partialWords = [...open, ...tail];
          } else if (ev.type === 'eou') {
            eouProb = typeof ev.p === 'number' ? ev.p : 0;
            if (eouProb > 0.5) eou = true;
          }
        }
      }
    } catch {
      // ignore malformed event chunk
    }
  }

  const combined = [...committedWords, ...partialWords];
  return {
    text: joinTinyAsrWords(combined),
    eou,
    eouProb,
  };
}

function applySessionContext(
  api: TinyAsrWasmExports,
  sessionPtr: number,
  contextTitle?: string,
  contextDesc?: string,
): void {
  if (typeof api.tinyasr_session_set_context !== 'function') return;
  const titleBuf = contextTitle ? allocCString(contextTitle) : null;
  const descBuf = allocCString(contextDesc || DEFAULT_LOCUS_CONTEXT_DESC);
  try {
    api.tinyasr_session_set_context(
      sessionPtr,
      titleBuf ? titleBuf.ptr : 0,
      descBuf.ptr,
      0,
      0,
    );
  } finally {
    freeAlloc(titleBuf);
    freeAlloc(descBuf);
  }
}

function applyFileContext(
  api: TinyAsrWasmExports,
  filePtr: number,
  contextTitle?: string,
  contextDesc?: string,
): void {
  if (typeof api.tinyasr_file_set_context !== 'function') return;
  const titleBuf = contextTitle ? allocCString(contextTitle) : null;
  const descBuf = allocCString(contextDesc || DEFAULT_LOCUS_CONTEXT_DESC);
  try {
    api.tinyasr_file_set_context(
      filePtr,
      titleBuf ? titleBuf.ptr : 0,
      descBuf.ptr,
      0,
      0,
    );
  } finally {
    freeAlloc(titleBuf);
    freeAlloc(descBuf);
  }
}

self.onmessage = async (event: MessageEvent<WorkerInboundMessage>) => {
  const msg = event.data;

  try {
    if (msg.type === 'load') {
      await ensurePackLoaded(msg.packId);
      self.postMessage({ type: 'loaded', id: msg.id, packId: msg.packId });
      return;
    }

    if (msg.type === 'session_start') {
      await ensurePackLoaded(msg.packId);
      const api = wasmExports!;
      if (activeSessionPtr) {
        api.tinyasr_session_free(activeSessionPtr);
        activeSessionPtr = 0;
      }
      committedWords = [];

      const langBuf = allocCString(msg.lang);
      const errLen = 512;
      const errPtr = api.tinyasr_alloc(errLen);
      try {
        // beam=1 in browser live sessions for snappy 60x+ real-time responsiveness
        activeSessionPtr = api.tinyasr_session_new(
          modelsPtr,
          langBuf.ptr,
          0,
          1,
          0,
          errPtr,
          errLen,
        );
        if (!activeSessionPtr) {
          const reason = readCString(errPtr) || 'Could not start TinyASR session.';
          throw new Error(reason);
        }
        applySessionContext(api, activeSessionPtr, msg.contextTitle, msg.contextDesc);
      } finally {
        freeAlloc(langBuf);
        if (errPtr) api.tinyasr_dealloc(errPtr, errLen);
      }

      self.postMessage({ type: 'session_started', id: msg.id });
      return;
    }

    if (msg.type === 'session_push') {
      if (!wasmExports || !activeSessionPtr || !msg.pcm.length) return;
      const api = wasmExports;
      const byteLen = msg.pcm.byteLength;
      const pcmPtr = api.tinyasr_alloc(byteLen);
      if (!pcmPtr) return;
      try {
        new Float32Array(api.memory.buffer, pcmPtr, msg.pcm.length).set(msg.pcm);
        const jsonPtr = api.tinyasr_session_push(activeSessionPtr, pcmPtr, msg.pcm.length);
        const jsonText = readCString(jsonPtr);
        if (jsonText) {
          const update = handleSessionJson(jsonText);
          self.postMessage({
            type: 'session_update',
            text: update.text,
            eou: update.eou,
            eouProb: update.eouProb,
          });
        }
      } finally {
        api.tinyasr_dealloc(pcmPtr, byteLen);
      }
      return;
    }

    if (msg.type === 'session_finish') {
      if (!wasmExports || !activeSessionPtr) {
        self.postMessage({ type: 'session_done', id: msg.id, text: joinTinyAsrWords(committedWords) });
        return;
      }
      const api = wasmExports;
      try {
        const jsonPtr = api.tinyasr_session_finish(activeSessionPtr);
        const jsonText = readCString(jsonPtr);
        if (jsonText) {
          handleSessionJson(jsonText);
        }
        const finalText = joinTinyAsrWords(committedWords);
        self.postMessage({ type: 'session_done', id: msg.id, text: finalText });
      } finally {
        api.tinyasr_session_free(activeSessionPtr);
        activeSessionPtr = 0;
        committedWords = [];
      }
      return;
    }

    if (msg.type === 'session_cancel') {
      if (wasmExports && activeSessionPtr) {
        wasmExports.tinyasr_session_free(activeSessionPtr);
        activeSessionPtr = 0;
      }
      committedWords = [];
      return;
    }

    if (msg.type === 'file_transcribe') {
      await ensurePackLoaded(msg.packId);
      const api = wasmExports!;
      const langBuf = allocCString(msg.lang);
      const errLen = 512;
      const errPtr = api.tinyasr_alloc(errLen);
      let filePtr = 0;

      try {
        // beam=2 balances quality & speed nicely in single-threaded WASM
        filePtr = api.tinyasr_file_new(modelsPtr, langBuf.ptr, 2, errPtr, errLen);
        if (!filePtr) {
          const reason = readCString(errPtr) || 'Failed to start TinyASR file transcription.';
          throw new Error(reason);
        }
        applyFileContext(api, filePtr, msg.contextTitle, msg.contextDesc);

        const allWords: TinyAsrWord[] = [];
        const chunkSamples = 16000 * 8; // 8 seconds per push
        const totalSamples = msg.pcm.length;
        const pcmBufBytes = Math.min(chunkSamples, Math.max(1, totalSamples)) * 4;
        const pcmPtr = api.tinyasr_alloc(pcmBufBytes);

        const drain = () => {
          while (true) {
            const jsonPtr = api.tinyasr_file_next(filePtr);
            if (!jsonPtr) break;
            const raw = readCString(jsonPtr);
            if (!raw) continue;
            try {
              const parsed = JSON.parse(raw) as TinyAsrWord[];
              if (Array.isArray(parsed)) {
                allWords.push(...parsed);
              }
            } catch {
              // ignore chunk parse errors
            }
          }
        };

        try {
          for (let offset = 0; offset < totalSamples; offset += chunkSamples) {
            const slice = msg.pcm.subarray(offset, Math.min(totalSamples, offset + chunkSamples));
            new Float32Array(api.memory.buffer, pcmPtr, slice.length).set(slice);
            api.tinyasr_file_push(filePtr, pcmPtr, slice.length);
            drain();

            const rawProg =
              typeof api.tinyasr_file_progress === 'function'
                ? api.tinyasr_file_progress(filePtr)
                : offset / Math.max(1, totalSamples);
            const pct = Math.max(1, Math.min(96, Math.round((rawProg >= 0 ? rawProg : offset / totalSamples) * 95)));
            self.postMessage({ type: 'file_progress', id: msg.id, percent: pct });
          }

          api.tinyasr_file_finish(filePtr);
          drain();
        } finally {
          if (pcmPtr) api.tinyasr_dealloc(pcmPtr, pcmBufBytes);
        }

        const text = joinTinyAsrWords(allWords);
        self.postMessage({
          type: 'file_done',
          id: msg.id,
          text,
          words: allWords,
        });
      } finally {
        if (filePtr) api.tinyasr_file_free(filePtr);
        freeAlloc(langBuf);
        if (errPtr) api.tinyasr_dealloc(errPtr, errLen);
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    self.postMessage({
      type: 'error',
      id: 'id' in msg ? msg.id : undefined,
      error: message,
    });
  }
};
