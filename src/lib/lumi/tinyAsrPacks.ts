export type TinyAsrPackId = 'en-ru-uk' | 'hi-mr-ur' | 'ta-te-kn-ml' | 'gu-bn-pa-si-or-as';

export type TinyAsrLangCode =
  | 'en'
  | 'hi'
  | 'kn'
  | 'ta'
  | 'te'
  | 'ml'
  | 'mr'
  | 'ur'
  | 'bn'
  | 'pa'
  | 'gu'
  | 'or'
  | 'as';

export interface TinyAsrPackMeta {
  id: TinyAsrPackId;
  primaryLang: TinyAsrLangCode;
  languages: readonly TinyAsrLangCode[];
  label: string;
  shortLabel: string;
  languagesLabel: string;
  sizeHint: string;
  sizeBytesApprox: number;
  pinned: boolean;
  modelUrl: string;
}

export interface TinyAsrWord {
  text: string;
  start?: number;
  end?: number;
  join?: boolean;
}

export const TINYASR_CACHE_NAME = 'locus-tinyasr-v1';

const HF_MODELS_BASE =
  'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models';
const TINYASR_WEB_BASE = 'https://dkaraush.github.io/tinyasr/web';

export const TINYASR_RUNTIME_URLS = {
  wasmSimd: [`${TINYASR_WEB_BASE}/tinyasr.wasm`],
  wasmRelaxed: [`${TINYASR_WEB_BASE}/tinyasr-relaxed.wasm`],
  vadGz: `${HF_MODELS_BASE}/silero_vad.onnx.gz`,
  paraGz: `${HF_MODELS_BASE}/tinypar.tpar.gz`,
} as const;

export const TINYASR_CACHE_KEYS = {
  wasmSimd: '/tinyasr-cache/tinyasr.wasm',
  wasmRelaxed: '/tinyasr-cache/tinyasr-relaxed.wasm',
  vad: '/tinyasr-cache/silero_vad.onnx',
  para: '/tinyasr-cache/tinypar.tpar',
  packModel: (id: TinyAsrPackId) => `/tinyasr-cache/models/${id}.tzf`,
  packVerified: (id: TinyAsrPackId) => `/tinyasr-cache/models/${id}.verified`,
} as const;

export const TINYASR_LANGUAGE_PACKS: readonly TinyAsrPackMeta[] = [
  {
    id: 'en-ru-uk',
    primaryLang: 'en',
    languages: ['en'],
    label: 'English (Primary)',
    shortLabel: 'English',
    languagesLabel: 'English · Indian & Global accents',
    sizeHint: '~32 MB',
    sizeBytesApprox: 33_500_000,
    pinned: true,
    modelUrl: `${HF_MODELS_BASE}/en-ru-uk.tzf.gz`,
  },
  {
    id: 'hi-mr-ur',
    primaryLang: 'hi',
    languages: ['hi', 'mr', 'ur'],
    label: 'Hindi · Marathi · Urdu',
    shortLabel: 'Hindi / Marathi',
    languagesLabel: 'हिन्दी, मराठी, اردو',
    sizeHint: '~30 MB',
    sizeBytesApprox: 31_900_000,
    pinned: true,
    modelUrl: `${HF_MODELS_BASE}/hi-mr-ur.tzf.gz`,
  },
  {
    id: 'ta-te-kn-ml',
    primaryLang: 'kn',
    languages: ['kn', 'ta', 'te', 'ml'],
    label: 'Kannada · Tamil · Telugu · Malayalam',
    shortLabel: 'Kannada / South Indian',
    languagesLabel: 'ಕನ್ನಡ, தமிழ், తెలుగు, മലയാളം',
    sizeHint: '~37 MB',
    sizeBytesApprox: 38_800_000,
    pinned: true,
    modelUrl: `${HF_MODELS_BASE}/ta-te-kn-ml.tzf.gz`,
  },
  {
    id: 'gu-bn-pa-si-or-as',
    primaryLang: 'bn',
    languages: ['bn', 'pa', 'gu', 'or', 'as'],
    label: 'Bengali · Punjabi · Gujarati · Odia · Assamese',
    shortLabel: 'More Indian Languages',
    languagesLabel: 'বাংলা, ਪੰਜਾਬੀ, ગુજરાતી, ଓଡ଼ିଆ, অসমীয়া',
    sizeHint: '~37 MB',
    sizeBytesApprox: 38_300_000,
    pinned: false,
    modelUrl: `${HF_MODELS_BASE}/gu-bn-pa-si-or-as.tzf.gz`,
  },
] as const;

export const TINYASR_LANG_OPTIONS: readonly {
  code: TinyAsrLangCode;
  label: string;
  packId: TinyAsrPackId;
  pinned: boolean;
}[] = [
  { code: 'en', label: 'English (India / Global)', packId: 'en-ru-uk', pinned: true },
  { code: 'hi', label: 'हिन्दी (Hindi)', packId: 'hi-mr-ur', pinned: true },
  { code: 'kn', label: 'ಕನ್ನಡ (Kannada)', packId: 'ta-te-kn-ml', pinned: true },
  { code: 'ta', label: 'தமிழ் (Tamil)', packId: 'ta-te-kn-ml', pinned: false },
  { code: 'te', label: 'తెలుగు (Telugu)', packId: 'ta-te-kn-ml', pinned: false },
  { code: 'ml', label: 'മലയാളം (Malayalam)', packId: 'ta-te-kn-ml', pinned: false },
  { code: 'mr', label: 'मराठी (Marathi)', packId: 'hi-mr-ur', pinned: false },
  { code: 'ur', label: 'اردو (Urdu)', packId: 'hi-mr-ur', pinned: false },
  { code: 'bn', label: 'বাংলা (Bengali)', packId: 'gu-bn-pa-si-or-as', pinned: false },
  { code: 'pa', label: 'ਪੰਜਾਬੀ (Punjabi)', packId: 'gu-bn-pa-si-or-as', pinned: false },
  { code: 'gu', label: 'ગુજરાતી (Gujarati)', packId: 'gu-bn-pa-si-or-as', pinned: false },
  { code: 'or', label: 'ଓଡ଼ିଆ (Odia)', packId: 'gu-bn-pa-si-or-as', pinned: false },
  { code: 'as', label: 'অসমীয়া (Assamese)', packId: 'gu-bn-pa-si-or-as', pinned: false },
] as const;

export function getTinyAsrPackMeta(packId: TinyAsrPackId): TinyAsrPackMeta {
  return TINYASR_LANGUAGE_PACKS.find((p) => p.id === packId) ?? TINYASR_LANGUAGE_PACKS[0];
}

export function mapLocaleToTinyAsrLang(localeOrLang: string): TinyAsrLangCode {
  const norm = (localeOrLang || 'en').toLowerCase().trim();
  if (norm === 'hi' || norm.startsWith('hi-') || norm === 'hinglish') return 'hi';
  if (norm === 'kn' || norm.startsWith('kn-') || norm === 'kanglish') return 'kn';
  if (norm === 'ta' || norm.startsWith('ta-')) return 'ta';
  if (norm === 'te' || norm.startsWith('te-')) return 'te';
  if (norm === 'ml' || norm.startsWith('ml-')) return 'ml';
  if (norm === 'mr' || norm.startsWith('mr-')) return 'mr';
  if (norm === 'ur' || norm.startsWith('ur-')) return 'ur';
  if (norm === 'bn' || norm.startsWith('bn-')) return 'bn';
  if (norm === 'pa' || norm.startsWith('pa-')) return 'pa';
  if (norm === 'gu' || norm.startsWith('gu-')) return 'gu';
  if (norm === 'or' || norm.startsWith('or-')) return 'or';
  if (norm === 'as' || norm.startsWith('as-')) return 'as';
  return 'en';
}

export function mapLangToTinyAsrPack(langOrLocale: string): TinyAsrPackId {
  const code = mapLocaleToTinyAsrLang(langOrLocale);
  const option = TINYASR_LANG_OPTIONS.find((item) => item.code === code);
  return option?.packId ?? 'en-ru-uk';
}

/**
 * Checks whether the current browser supports WebAssembly SIMD128 (and optionally Relaxed SIMD).
 */
export function detectWasmSimdSupport(): { simd: boolean; relaxed: boolean } {
  if (typeof WebAssembly === 'undefined' || typeof WebAssembly.validate !== 'function') {
    return { simd: false, relaxed: false };
  }
  const simdBytes = new Uint8Array([
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x05, 0x01, 0x60, 0x00, 0x01, 0x7b,
    0x03, 0x02, 0x01, 0x00, 0x0a, 0x0a, 0x01, 0x08, 0x00, 0x41, 0x00, 0xfd, 0x0f, 0x26, 0x0b,
  ]);
  const relaxedBytes = new Uint8Array([
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x05, 0x01, 0x60, 0x00, 0x01, 0x7b,
    0x03, 0x02, 0x01, 0x00, 0x0a, 0x10, 0x01, 0x0e, 0x00, 0x41, 0x00, 0xfd, 0x0f, 0x41, 0x00,
    0xfd, 0x0f, 0xfd, 0x80, 0x02, 0x0b,
  ]);
  let simd = false;
  let relaxed = false;
  try {
    simd = WebAssembly.validate(simdBytes);
  } catch {
    simd = false;
  }
  if (simd) {
    try {
      relaxed = WebAssembly.validate(relaxedBytes);
    } catch {
      relaxed = false;
    }
  }
  return { simd, relaxed };
}

export function isTinyAsrSupportedInBrowser(): boolean {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') return false;
  if (typeof caches === 'undefined') return false;
  if (typeof DecompressionStream === 'undefined') return false;
  return detectWasmSimdSupport().simd;
}

export async function isTinyAsrPackCached(packId: TinyAsrPackId): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(TINYASR_CACHE_NAME);
    const [modelMatch, vadMatch, verifiedMatch, wasmSimdMatch, wasmRelaxedMatch] =
      await Promise.all([
        cache.match(TINYASR_CACHE_KEYS.packModel(packId)),
        cache.match(TINYASR_CACHE_KEYS.vad),
        cache.match(TINYASR_CACHE_KEYS.packVerified(packId)),
        cache.match(TINYASR_CACHE_KEYS.wasmSimd),
        cache.match(TINYASR_CACHE_KEYS.wasmRelaxed),
      ]);
    return Boolean(
      modelMatch && vadMatch && verifiedMatch && (wasmSimdMatch || wasmRelaxedMatch),
    );
  } catch {
    return false;
  }
}

export async function getAllCachedTinyAsrPacks(): Promise<Record<TinyAsrPackId, boolean>> {
  const entries = await Promise.all(
    TINYASR_LANGUAGE_PACKS.map(
      async (pack) => [pack.id, await isTinyAsrPackCached(pack.id)] as const,
    ),
  );
  return Object.fromEntries(entries) as Record<TinyAsrPackId, boolean>;
}

export async function deleteTinyAsrPack(packId: TinyAsrPackId): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(TINYASR_CACHE_NAME);
    await Promise.all([
      cache.delete(TINYASR_CACHE_KEYS.packModel(packId)),
      cache.delete(TINYASR_CACHE_KEYS.packVerified(packId)),
    ]);
  } catch {
    // ignore storage cleanup errors
  }
}

async function fetchStreamWithProgress(
  url: string,
  onProgress?: (loaded: number, total: number) => void,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  const response = await fetch(url, { signal, mode: 'cors' });
  if (!response.ok) {
    throw new Error(`TinyASR download failed (HTTP ${response.status}) for ${url}`);
  }
  const contentLength = Number(response.headers.get('content-length') || 0);
  if (!response.body) {
    const buf = new Uint8Array(await response.arrayBuffer());
    onProgress?.(buf.byteLength, contentLength || buf.byteLength);
    return buf;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value && value.byteLength > 0) {
      chunks.push(value);
      loaded += value.byteLength;
      onProgress?.(loaded, contentLength);
    }
  }

  const merged = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

async function gunzipBytes(gzipped: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser does not support gzip decompression for TinyASR models.');
  }
  const stream = new Blob([gzipped as unknown as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream('gzip'));
  const decompressed = await new Response(stream).arrayBuffer();
  return new Uint8Array(decompressed);
}

async function fetchFirstAvailable(
  urls: readonly string[],
  signal?: AbortSignal,
): Promise<Uint8Array> {
  let lastError: unknown = null;
  for (const url of urls) {
    try {
      return await fetchStreamWithProgress(url, undefined, signal);
    } catch (err) {
      lastError = err;
      if (signal?.aborted) throw err;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error('Unable to download TinyASR WebAssembly runtime.');
}

export interface TinyAsrDownloadProgress {
  percent: number;
  stage: 'runtime' | 'vad' | 'model' | 'decompressing' | 'ready';
  label: string;
}

export async function downloadTinyAsrPack(
  packId: TinyAsrPackId,
  onProgress?: (progress: TinyAsrDownloadProgress) => void,
  signal?: AbortSignal,
): Promise<void> {
  if (typeof caches === 'undefined') {
    throw new Error('Browser Cache Storage is unavailable.');
  }
  const pack = getTinyAsrPackMeta(packId);
  const cache = await caches.open(TINYASR_CACHE_NAME);
  const { simd, relaxed } = detectWasmSimdSupport();
  if (!simd) {
    throw new Error('WebAssembly SIMD is required for TinyASR offline voice.');
  }

  // 1. Runtime WASM (~885 KB, cached once)
  const wasmCacheKey = relaxed ? TINYASR_CACHE_KEYS.wasmRelaxed : TINYASR_CACHE_KEYS.wasmSimd;
  if (!(await cache.match(wasmCacheKey))) {
    onProgress?.({ percent: 3, stage: 'runtime', label: 'Fetching TinyASR engine…' });
    const wasmBytes = await fetchFirstAvailable(
      relaxed ? TINYASR_RUNTIME_URLS.wasmRelaxed : TINYASR_RUNTIME_URLS.wasmSimd,
      signal,
    );
    await cache.put(
      wasmCacheKey,
      new Response(wasmBytes as unknown as BodyInit, {
        headers: { 'Content-Type': 'application/wasm' },
      }),
    );
  }

  // 2. Silero VAD (~1.9 MB gz, cached once) + optional tinypar (~715 KB gz)
  if (!(await cache.match(TINYASR_CACHE_KEYS.vad))) {
    onProgress?.({ percent: 8, stage: 'vad', label: 'Fetching voice activity detector…' });
    const vadGz = await fetchStreamWithProgress(TINYASR_RUNTIME_URLS.vadGz, undefined, signal);
    const vadRaw = await gunzipBytes(vadGz);
    await cache.put(
      TINYASR_CACHE_KEYS.vad,
      new Response(vadRaw as unknown as BodyInit, {
        headers: { 'Content-Type': 'application/octet-stream' },
      }),
    );
  }

  if (!(await cache.match(TINYASR_CACHE_KEYS.para))) {
    try {
      const paraGz = await fetchStreamWithProgress(TINYASR_RUNTIME_URLS.paraGz, undefined, signal);
      const paraRaw = await gunzipBytes(paraGz);
      await cache.put(
        TINYASR_CACHE_KEYS.para,
        new Response(paraRaw as unknown as BodyInit, {
          headers: { 'Content-Type': 'application/octet-stream' },
        }),
      );
    } catch {
      // Optional paragraph model — never block installation if unavailable
    }
  }

  // 3. Language Pack (~30–37 MB gz -> decompressed .tzf in cache)
  if (!(await cache.match(TINYASR_CACHE_KEYS.packModel(packId)))) {
    onProgress?.({
      percent: 12,
      stage: 'model',
      label: `Downloading ${pack.shortLabel} (${pack.sizeHint})…`,
    });
    const modelGz = await fetchStreamWithProgress(
      pack.modelUrl,
      (loaded, total) => {
        const denom = total > 0 ? total : pack.sizeBytesApprox;
        const pct = Math.min(92, 12 + Math.round((loaded / denom) * 80));
        onProgress?.({
          percent: pct,
          stage: 'model',
          label: `Downloading ${pack.shortLabel} (${pct}%)…`,
        });
      },
      signal,
    );
    onProgress?.({
      percent: 95,
      stage: 'decompressing',
      label: 'Preparing offline voice pack…',
    });
    const modelRaw = await gunzipBytes(modelGz);
    await cache.put(
      TINYASR_CACHE_KEYS.packModel(packId),
      new Response(modelRaw as unknown as BodyInit, {
        headers: { 'Content-Type': 'application/octet-stream' },
      }),
    );
  }

  await cache.put(
    TINYASR_CACHE_KEYS.packVerified(packId),
    new Response(JSON.stringify({ packId, verifiedAt: Date.now() }), {
      headers: { 'Content-Type': 'application/json' },
    }),
  );

  onProgress?.({ percent: 100, stage: 'ready', label: `${pack.shortLabel} ready offline` });
}

export function joinTinyAsrWords(words: readonly TinyAsrWord[]): string {
  let out = '';
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    if (!w?.text) continue;
    if (out.length > 0 && !w.join && !/^[,.;:!?)\]]/.test(w.text)) {
      out += ' ';
    }
    out += w.text;
  }
  return out.trim();
}

function formatSrtTime(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function formatTimestampMmSs(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface TinyAsrSegment {
  start: number;
  end: number;
  text: string;
}

export function groupWordsIntoSegments(
  words: readonly TinyAsrWord[],
  maxWordsPerCue = 14,
  maxSecondsPerCue = 7,
): TinyAsrSegment[] {
  const segments: TinyAsrSegment[] = [];
  let bucket: TinyAsrWord[] = [];

  const flush = () => {
    if (!bucket.length) return;
    const text = joinTinyAsrWords(bucket);
    if (!text) {
      bucket = [];
      return;
    }
    const start = bucket[0]?.start ?? 0;
    const end = bucket[bucket.length - 1]?.end ?? start + 1.5;
    segments.push({ start, end: Math.max(end, start + 0.4), text });
    bucket = [];
  };

  for (const w of words) {
    if (!w?.text) continue;
    if (w.text.includes('\n')) {
      const cleaned = w.text.replace(/\n+/g, ' ').trim();
      if (cleaned) bucket.push({ ...w, text: cleaned });
      flush();
      continue;
    }
    bucket.push(w);
    const firstStart = bucket[0]?.start ?? 0;
    const currEnd = w.end ?? firstStart;
    const endsSentence = /[.!?।]$/.test(w.text);
    if (
      bucket.length >= maxWordsPerCue ||
      (endsSentence && bucket.length >= 5) ||
      currEnd - firstStart >= maxSecondsPerCue
    ) {
      flush();
    }
  }
  flush();
  return segments;
}

export function formatWordsToSrt(words: readonly TinyAsrWord[]): string {
  const segments = groupWordsIntoSegments(words, 12, 6);
  return segments
    .map(
      (seg, idx) =>
        `${idx + 1}\n${formatSrtTime(seg.start)} --> ${formatSrtTime(seg.end)}\n${seg.text}\n`,
    )
    .join('\n');
}

export function formatTranscriptToMarkdown(
  title: string,
  segments: readonly TinyAsrSegment[],
  fallbackText: string,
): string {
  const heading = `# ${title.trim() || 'Lecture Transcript'}\n\n`;
  if (!segments.length) {
    return `${heading}${fallbackText.trim()}\n`;
  }
  const body = segments
    .map((seg) => `- **[${formatTimestampMmSs(seg.start)}]** ${seg.text}`)
    .join('\n');
  return `${heading}${body}\n`;
}
