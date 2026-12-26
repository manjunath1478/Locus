import { toPhoneticTtsText } from '@/lib/lumi/phoneticTts';
import { speakWithPiperPack, stopPiperAudio } from '@/lib/lumi/piperVoiceEngine';
import { speakWithSarvam, stopSarvamAudio } from '@/lib/lumi/sarvamTts';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  getVoiceLanguageMeta,
  useLumiPreferencesStore,
  type LumiVoiceLanguageId,
} from '@/stores/lumiPreferencesStore';

/**
 * Strips all Markdown syntax, code fences, LaTeX, URLs, and robotic "EXECUTED" labels
 * before calling any TTS synthesizer.
 */
export function sanitize(text: string): string {
  return text
    .replace(/<locus_action>[\s\S]*?(?:<\/locus_action>|$)|<!--SUGGESTIONS:[\s\S]*?(?:-->|$)/gi, '')
    .replace(/(\x60{3})[\s\S]*?(?:\1|$)/g, " I've put that on your screen. ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+|\${1,2}[^$]*\${1,2}|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)/g, ' ')
    .replace(/\bEXECUTED\b[:\-\s]*/gi, '')
    .replace(/[*_#>\x60~|]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/ +([.,?!])/g, '$1')
    .trim();
}

export const sanitizeForSpeech = sanitize;

export function sentences(push: (s: string) => void) {
  let pending = '';
  return (token: string, end = false) => {
    pending += token;
    while (pending) {
      const match = /[.!?।](?=\s|$)/.exec(pending);
      if (
        !end &&
        match &&
        match.index === pending.length - 1 &&
        (/https?:\/\/\S+$/.test(pending) || /\d\.$/.test(pending))
      )
        return;
      let i = match ? match.index + 1 : 0;
      const fence = pending.indexOf('\x60\x60\x60');
      if (fence >= 0 && (!i || fence < i)) {
        const close = pending.indexOf('\x60\x60\x60', fence + 3);
        i = close < 0 ? 0 : close + 3;
      }
      if (!i && !end) return;
      const clean = sanitize(pending.slice(0, i || pending.length));
      pending = i ? pending.slice(i) : '';
      if (clean) push(clean);
    }
  };
}

let audioController = new AbortController();
let kokoroWorker: Worker | null = null;
let kokoroReqId = 0;
let kokoroAudioCtx: AudioContext | null = null;
let kokoroSource: AudioBufferSourceNode | null = null;

function stopKokoroAudio() {
  try {
    kokoroSource?.stop();
  } catch {
    // ignore already stopped
  }
  kokoroSource = null;
}

async function speakWithKokoro(
  text: string,
  rate: number,
  signal: AbortSignal,
  onEngine?: (name: string) => void,
): Promise<boolean> {
  if (typeof Worker === 'undefined' || signal.aborted) return false;
  try {
    if (!kokoroWorker) {
      kokoroWorker = new Worker(
        new URL('../../workers/kokoroTts.worker.ts', import.meta.url),
        { type: 'module' },
      );
    }
    const id = ++kokoroReqId;
    const worker = kokoroWorker;
    const payload = await new Promise<{ audio: Float32Array; sampling_rate: number }>(
      (resolve, reject) => {
        const onMsg = (ev: MessageEvent) => {
          const d = ev.data as {
            type?: string;
            id?: number;
            audio?: Float32Array;
            sampling_rate?: number;
            message?: string;
          };
          if (d.type === 'audio' && d.id === id && d.audio) {
            cleanup();
            resolve({ audio: d.audio, sampling_rate: d.sampling_rate || 24000 });
          } else if (d.type === 'error' && d.id === id) {
            cleanup();
            reject(new Error(d.message || 'Kokoro error'));
          }
        };
        const onAbort = () => {
          cleanup();
          reject(new Error('aborted'));
        };
        const cleanup = () => {
          worker.removeEventListener('message', onMsg);
          signal.removeEventListener('abort', onAbort);
        };
        worker.addEventListener('message', onMsg);
        signal.addEventListener('abort', onAbort, { once: true });
        worker.postMessage({ type: 'speak', id, text, voice: 'af_heart' });
      },
    );
    if (signal.aborted) return false;
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!kokoroAudioCtx) kokoroAudioCtx = new Ctx();
    if (kokoroAudioCtx.state === 'suspended') await kokoroAudioCtx.resume();
    const buffer = kokoroAudioCtx.createBuffer(
      1,
      payload.audio.length,
      payload.sampling_rate,
    );
    buffer.copyToChannel(new Float32Array(payload.audio), 0);
    const src = kokoroAudioCtx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = Math.max(0.9, Math.min(1.5, rate));
    src.connect(kokoroAudioCtx.destination);
    kokoroSource = src;
    onEngine?.('Kokoro AI');
    await new Promise<void>((resolve) => {
      const finish = () => {
        if (kokoroSource === src) kokoroSource = null;
        resolve();
      };
      src.onended = finish;
      signal.addEventListener(
        'abort',
        () => {
          try {
            src.stop();
          } catch {
            // ignore
          }
          finish();
        },
        { once: true },
      );
      src.start();
    });
    return true;
  } catch {
    return false;
  }
}

export function cancelVoice(controller?: AbortController | null) {
  controller?.abort();
  audioController.abort();
  audioController = new AbortController();
  stopSarvamAudio();
  stopPiperAudio();
  stopKokoroAudio();
  if (typeof window !== 'undefined') {
    window.speechSynthesis?.cancel();
  }
}

export interface VoiceAvailabilityInfo {
  hasNativeVoice: boolean;
  notice: string | null;
  voicesForLocale: SpeechSynthesisVoice[];
}

function rankVoiceForLanguage(v: SpeechSynthesisVoice, langKey: LumiVoiceLanguageId): number {
  const langLower = v.lang.toLowerCase();
  const nameLower = v.name.toLowerCase();
  let score = 0;

  if (langKey === 'hi' || langKey === 'hinglish') {
    if (langLower === 'hi-in' || langLower.startsWith('hi')) score += 300;
    else if (langLower === 'en-in') score += 200;
    else if (langLower.startsWith('en-gb')) score += 40;
    else if (langLower.startsWith('en-us')) score += 5;
  } else if (langKey === 'kn' || langKey === 'kanglish') {
    if (langLower === 'kn-in' || langLower.startsWith('kn')) score += 300;
    else if (langLower === 'en-in') score += 200;
    else if (langLower.startsWith('en-gb')) score += 40;
    else if (langLower.startsWith('en-us')) score += 5;
  } else {
    if (langLower === 'en-in') score += 280;
    else if (langLower === 'en-gb') score += 160;
    else if (langLower.startsWith('en')) score += 100;
  }

  // Indian Neural / Natural / Google voices ranked at top
  if (/swara|madhur|neerja|heera|prabhat|sapna|gagan/i.test(nameLower)) score += 60;
  if (/google\s*(हिन्दी|ಕನ್ನಡ|india|english)/i.test(v.name)) score += 55;
  if (/natural|neural/i.test(nameLower)) score += 35;
  if (/google/i.test(nameLower)) score += 25;
  // Penalize US generic desktop voices when Indian locale is requested
  if (/david|zira|mark/i.test(nameLower)) score -= 80;
  if (!v.localService) score += 5;

  return score;
}

export function getRankedVoicesForLanguage(langKey: LumiVoiceLanguageId): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !window.speechSynthesis) return [];
  const all = window.speechSynthesis.getVoices();
  const allowedPrefixes =
    langKey === 'hi' || langKey === 'hinglish'
      ? ['hi', 'en-in', 'en-gb', 'en']
      : langKey === 'kn' || langKey === 'kanglish'
        ? ['kn', 'en-in', 'en-gb', 'en']
        : ['en-in', 'en-gb', 'en'];

  return all
    .filter((v) => allowedPrefixes.some((p) => v.lang.toLowerCase().startsWith(p)))
    .sort((a, b) => rankVoiceForLanguage(b, langKey) - rankVoiceForLanguage(a, langKey));
}

export function getBestVoicesForLocale(targetLocale: string): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !window.speechSynthesis) return [];
  const base = targetLocale.toLowerCase().split('-')[0];
  const langKey: LumiVoiceLanguageId = base === 'hi' ? 'hi' : base === 'kn' ? 'kn' : 'en';
  return window.speechSynthesis
    .getVoices()
    .filter((v) => v.lang.toLowerCase().startsWith(base))
    .sort((a, b) => rankVoiceForLanguage(b, langKey) - rankVoiceForLanguage(a, langKey));
}

export function checkTtsVoiceAvailability(langKey: LumiVoiceLanguageId): VoiceAvailabilityInfo {
  const ranked = getRankedVoicesForLanguage(langKey);
  if (langKey === 'en') {
    return { hasNativeVoice: true, notice: null, voicesForLocale: ranked };
  }

  const targetPrefix = langKey === 'hi' || langKey === 'hinglish' ? 'hi' : 'kn';
  const hasNative = ranked.some((v) => v.lang.toLowerCase().startsWith(targetPrefix));
  if (hasNative) {
    return { hasNativeVoice: true, notice: null, voicesForLocale: ranked };
  }

  if (langKey === 'kn' || langKey === 'hi') {
    const label = langKey === 'kn' ? 'Kannada' : 'Hindi';
    const roman = langKey === 'kn' ? 'Kanglish' : 'Hinglish';
    return {
      hasNativeVoice: false,
      notice: `No ${label} voice installed on this browser — showing ${label} text & speaking ${roman}. Download an Offline Piper Pack or enable Studio Voice in Customize.`,
      voicesForLocale: ranked,
    };
  }

  return { hasNativeVoice: false, notice: null, voicesForLocale: ranked };
}

export function speak(text: string, rate = 1.05, nameOrUri = '', targetLocale = 'en-IN') {
  if (typeof window === 'undefined') return;
  const synth = window.speechSynthesis;
  const clean = sanitize(text);
  if (!synth || !clean) return;
  const base = targetLocale.toLowerCase().split('-')[0];
  const langKey: LumiVoiceLanguageId = base === 'hi' ? 'hi' : base === 'kn' ? 'kn' : 'en';
  const u = new SpeechSynthesisUtterance(clean);
  const allVoices = synth.getVoices();
  const ranked = getRankedVoicesForLanguage(langKey);
  u.voice =
    allVoices.find((v) => v.voiceURI === nameOrUri || v.name === nameOrUri) ?? ranked[0] ?? null;
  u.lang = u.voice?.lang || targetLocale;
  u.rate = Math.max(0.9, Math.min(1.5, rate));
  synth.speak(u);
}

export interface SpeakCascadeOptions {
  displayText: string;
  ttsText?: string;
  spokenFallbackText?: string;
  langKey: LumiVoiceLanguageId;
  rate?: number;
  preferredVoiceUri?: string;
  cancelExisting?: boolean;
  onEngine?: (name: string) => void;
  onNotice?: (message: string) => void;
  onEnd?: () => void;
}

/**
 * 3-Tier True Indian Accent Voice Cascade:
 *  1. Sarvam Bulbul Studio TTS (`tts-proxy` Edge Function) when enabled & available
 *  2. On-demand cached Piper WASM/ONNX offline pack when downloaded
 *  3. Strict Indian-locale browser native Web Speech API (never falling back to US David/Zira if Indian voice exists)
 */
export async function speakCascade(
  options: SpeakCascadeOptions,
): Promise<'sarvam' | 'piper' | 'native' | 'none'> {
  if (typeof window === 'undefined') return 'none';
  const {
    displayText,
    ttsText,
    spokenFallbackText,
    langKey,
    rate = 1.05,
    preferredVoiceUri = '',
    cancelExisting = true,
    onEnd,
  } = options;

  if (cancelExisting) {
    cancelVoice(null);
  }

  const prefs = useLumiPreferencesStore.getState();
  const pinnedUri =
    prefs.preferredVoicesByLang[langKey] || preferredVoiceUri || prefs.preferredVoiceUri || '';
  const cleanDisplay = sanitize(displayText);
  const cleanPhonetic = sanitize(ttsText || toPhoneticTtsText(cleanDisplay, langKey));
  const cleanFallback = sanitize(spokenFallbackText || cleanDisplay);

  if (!cleanDisplay && !cleanPhonetic) {
    onEnd?.();
    return 'none';
  }

  const { signal } = audioController;
  const { engine } = prefs;
  const fail = (message: string) => {
    options.onNotice?.(message);
    onEnd?.();
    return 'none' as const;
  };
  if (prefs.kokoroEnabled && langKey === 'en') {
    const ok = await speakWithKokoro(cleanDisplay, rate, signal, options.onEngine);
    if (signal.aborted) return 'none';
    if (ok) {
      onEnd?.();
      return 'piper';
    }
  }
  if (engine === 'Auto' || engine === 'Sarvam') {
    const ok = await speakWithSarvam(cleanPhonetic || cleanDisplay, langKey, rate, signal, () =>
      options.onEngine?.('Sarvam'),
    );
    if (signal.aborted) return 'none';
    if (ok) {
      onEnd?.();
      return 'sarvam';
    }
    if (engine === 'Sarvam')
      return fail('Sarvam unavailable. Check the connection or choose Auto.');
  }
  if (engine === 'Auto' || engine === 'Offline') {
    try {
      await speakWithPiperPack(cleanPhonetic || cleanDisplay, langKey, rate, signal, () =>
        options.onEngine?.('Offline'),
      );
      if (!signal.aborted) onEnd?.();
      return 'piper';
    } catch (error) {
      if (signal.aborted) return 'none';
      if (engine === 'Offline') return fail('Offline speech failed. ' + error);
      if (!String(error).includes('Download the')) options.onNotice?.('Piper failed. ' + error);
    }
  }
  // Priority 3: Strict Indian-Locale Native Web Speech
  const synth = window.speechSynthesis;
  if (!synth) return fail('Browser speech failed. Speech synthesis unavailable.');

  const availability = checkTtsVoiceAvailability(langKey);
  const ranked = availability.voicesForLocale;
  const targetPrefix =
    langKey === 'hi' || langKey === 'hinglish'
      ? 'hi'
      : langKey === 'kn' || langKey === 'kanglish'
        ? 'kn'
        : 'en';
  const chosenVoice =
    ranked.find((v) => v.voiceURI === pinnedUri || v.name === pinnedUri) ?? ranked[0] ?? null;
  const chosenIsTargetIndic = Boolean(chosenVoice?.lang.toLowerCase().startsWith(targetPrefix));

  // Use phonetic Devanagari / Kannada script ONLY when an actual hi-IN / kn-IN voice is speaking;
  // otherwise use Romanized text with en-IN so desktop English voices don't skip native script.
  const textToSpeak =
    langKey === 'en'
      ? cleanDisplay
      : chosenIsTargetIndic
        ? cleanPhonetic || cleanDisplay
        : cleanFallback || cleanDisplay;

  const meta = getVoiceLanguageMeta(langKey);
  const u = new SpeechSynthesisUtterance(textToSpeak);
  u.voice = chosenVoice;
  u.lang = chosenVoice?.lang || (chosenIsTargetIndic ? meta.ttsLocale : meta.fallbackLocale);
  u.rate = Math.max(0.9, Math.min(1.5, rate));
  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(safetyTimer);
      resolve();
    };
    const maxWaitMs = Math.max(8000, Math.min(45000, textToSpeak.length * 140));
    const safetyTimer = setTimeout(finish, maxWaitMs);
    signal.addEventListener('abort', finish, { once: true });
    u.onstart = () => options.onEngine?.('Browser');
    u.onend = finish;
    u.onerror = () => {
      if (!signal.aborted) options.onNotice?.('Browser speech failed. Try a different voice.');
      finish();
    };
    try {
      if (synth.paused) synth.resume?.();
      synth.speak(u);
    } catch {
      finish();
    }
  });
  if (!signal.aborted) onEnd?.();
  return 'native';
}

/**
 * Synchronous convenience wrapper preserving compatibility with older call sites.
 */
export function speakLocalized(
  displayText: string,
  spokenFallbackText: string | undefined,
  langKey: LumiVoiceLanguageId,
  rate = 1.05,
  preferredVoiceUri = '',
  options: { cancelExisting?: boolean; ttsText?: string } = {},
) {
  void speakCascade({
    displayText,
    ttsText: options.ttsText,
    spokenFallbackText,
    langKey,
    rate,
    preferredVoiceUri,
    cancelExisting: options.cancelExisting,
  });
}

export function pickSupportedRecorderMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4;codecs=mp4a.40.2',
    'audio/mp4',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

export async function transcribeWithSarvam(
  audioBlob: Blob,
  langKey: LumiVoiceLanguageId,
  signal?: AbortSignal,
): Promise<{ ok: boolean; transcript: string; languageCode?: string; error?: string }> {
  if (typeof window === 'undefined' || !isSupabaseConfigured) {
    return { ok: false, transcript: '', error: 'Cloud STT is not configured.' };
  }
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env;
  const url = env?.VITE_SUPABASE_URL?.trim().replace(/\/$/, '') ?? '';
  const anonKey = env?.VITE_SUPABASE_ANON_KEY?.trim() ?? '';
  if (!url || !anonKey) {
    return { ok: false, transcript: '', error: 'Supabase configuration missing.' };
  }

  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) {
      return { ok: false, transcript: '', error: 'Sign in required for Sarvam STT.' };
    }

    const meta = getVoiceLanguageMeta(langKey);
    const form = new FormData();
    const ext = audioBlob.type.includes('mp4') ? 'mp4' : 'webm';
    form.append('file', audioBlob, `voice.${ext}`);
    form.append('language_code', meta.ttsLocale);

    const resp = await fetch(`${url}/functions/v1/stt-proxy`, {
      method: 'POST',
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(15000)])
        : AbortSignal.timeout(15000),
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: anonKey,
      },
      body: form,
    });

    const json = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      transcript?: string;
      language_code?: string;
      error?: string;
      reason?: string;
    } | null;

    if (!resp.ok || !json?.ok) {
      return {
        ok: false,
        transcript: '',
        error: json?.error || json?.reason || `STT failed (${resp.status})`,
      };
    }

    return {
      ok: true,
      transcript: (json.transcript ?? '').trim(),
      languageCode: json.language_code,
    };
  } catch (err) {
    if (signal?.aborted) {
      return { ok: false, transcript: '' };
    }
    return {
      ok: false,
      transcript: '',
      error: err instanceof Error ? err.message : 'STT request failed.',
    };
  }
}

export function isBrowserSpeechRecognitionAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  const api = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  return Boolean(api.SpeechRecognition || api.webkitSpeechRecognition);
}

export async function hasSarvamCloudSttAccess(): Promise<boolean> {
  if (typeof window === 'undefined' || !isSupabaseConfigured) return false;
  try {
    const { data } = await supabase.auth.getSession();
    return Boolean(data.session?.access_token);
  } catch {
    return false;
  }
}

export function listen(
  locale: string,
  partial: (v: string) => void,
  done: (v: string) => void,
  fail: (v: string) => void,
  level: (n: number) => void,
  durationMs?: number,
  endpointSilenceMs = 700,
) {
  const api = window as unknown as {
    SpeechRecognition?: new () => any;
    webkitSpeechRecognition?: new () => any;
  };
  const Recognition = api.SpeechRecognition || api.webkitSpeechRecognition;

  // Universal fallback: single-stream MediaRecorder -> Sarvam stt-proxy
  if (!Recognition) {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      fail('Microphone recording unavailable in this browser.');
      return () => {};
    }
    let stopped = false;
    let stream: MediaStream | undefined;
    let ctx: AudioContext | undefined;
    let recorder: MediaRecorder | undefined;
    let frame = 0;
    let maxTimer = 0;
    const abortCtrl = new AbortController();
    const chunks: BlobPart[] = [];

    const cleanup = () => {
      stopped = true;
      clearTimeout(maxTimer);
      cancelAnimationFrame(frame);
      abortCtrl.abort();
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // ignore
        }
      }
      stream?.getTracks().forEach((t) => t.stop());
      void ctx?.close();
    };

    const langKey: LumiVoiceLanguageId = locale.toLowerCase().startsWith('hi')
      ? 'hi'
      : locale.toLowerCase().startsWith('kn')
        ? 'kn'
        : 'en';

    void navigator.mediaDevices
      .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      .then((s) => {
        if (stopped) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        ctx = new AudioContext();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        ctx.createMediaStreamSource(s).connect(analyser);
        const samples = new Float32Array(analyser.fftSize);

        const mimeType = pickSupportedRecorderMimeType();
        recorder = new MediaRecorder(s, mimeType ? { mimeType } : undefined);
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: mimeType || recorder?.mimeType || 'audio/webm' });
          stream?.getTracks().forEach((t) => t.stop());
          void ctx?.close();
          if (stopped && blob.size === 0) return;
          partial('Transcribing…');
          void transcribeWithSarvam(blob, langKey, abortCtrl.signal).then((res) => {
            if (res.ok && res.transcript) done(res.transcript);
            else if (res.error) fail(res.error);
            else done('');
          });
        };
        recorder.start(250);
        partial('Listening…');

        let heardSpeech = false;
        let lastSpeechAt = performance.now();
        let floor = 0.008;

        const tick = (now: number) => {
          if (stopped) return;
          analyser.getFloatTimeDomainData(samples);
          const rms = Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length);
          level(Math.min(1, rms * 7));
          if (rms < 0.025) floor = 0.96 * floor + 0.04 * rms;
          if (rms > Math.max(0.024, floor * 3.2)) {
            heardSpeech = true;
            lastSpeechAt = now;
          } else if (!durationMs && heardSpeech && now - lastSpeechAt >= endpointSilenceMs) {
            stopped = true;
            cancelAnimationFrame(frame);
            if (recorder && recorder.state !== 'inactive') recorder.stop();
            return;
          }
          frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);

        if (durationMs) {
          maxTimer = window.setTimeout(() => {
            if (!stopped && recorder && recorder.state !== 'inactive') {
              stopped = true;
              cancelAnimationFrame(frame);
              recorder.stop();
            }
          }, durationMs);
        }
      })
      .catch((e) => {
        if (!stopped) fail('Microphone unavailable · ' + (e instanceof Error ? e.message : String(e)));
      });

    return cleanup;
  }

  const rec = new Recognition();
  let stopped = false,
    value = '',
    timer: ReturnType<typeof setTimeout> | undefined;
  function release() {
    stopped = true;
    clearTimeout(timer);
    level(0);
  }
  rec.lang = locale;
  rec.interimResults = true;
  rec.continuous = true;
  rec.onresult = (e: { results: ArrayLike<{ 0: { transcript: string } }> }) => {
    if (stopped) return;
    value = Array.from(e.results, (r) => r[0].transcript)
      .join(' ')
      .trim();
    partial(value);
    level(0.45 + Math.random() * 0.35);
    if (!durationMs) {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (stopped) return;
        release();
        try {
          rec.abort();
        } catch {
          // ignore
        }
        done(value);
      }, endpointSilenceMs);
    }
  };
  rec.onerror = (e: { error: string }) => {
    if (!stopped) {
      release();
      fail('Microphone · ' + e.error);
    }
  };
  rec.onend = () => {
    if (!stopped) {
      release();
      done(value);
    }
  };
  try {
    rec.start();
    partial('Listening…');
    if (durationMs) {
      timer = setTimeout(() => {
        try {
          rec.stop();
        } catch {
          // ignore
        }
      }, durationMs);
    }
  } catch {
    release();
    fail('Microphone unavailable');
  }
  return () => {
    if (!stopped) {
      release();
      try {
        rec.abort();
      } catch {
        // ignore
      }
    }
  };
}

export async function cleanFlow(raw: string, clean: (s: string) => Promise<string>) {
  try {
    return (await clean(raw)).trim() || raw;
  } catch {
    return raw;
  }
}
