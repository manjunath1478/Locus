import { toPhoneticTtsText } from '@/lib/lumi/phoneticTts';
import { speakWithPiperPack, stopPiperAudio } from '@/lib/lumi/piperVoiceEngine';
import { speakWithSarvam, stopSarvamAudio } from '@/lib/lumi/sarvamTts';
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
export function cancelVoice(controller?: AbortController | null) {
  controller?.abort();
  audioController.abort();
  audioController = new AbortController();
  stopSarvamAudio();
  stopPiperAudio();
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
  u.rate = Math.max(0.9, Math.min(1.35, rate));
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
  u.rate = Math.max(0.9, Math.min(1.35, rate));
  await new Promise<void>((resolve) => {
    signal.addEventListener('abort', () => resolve(), { once: true });
    u.onstart = () => options.onEngine?.('Browser');
    u.onend = () => resolve();
    u.onerror = () => {
      if (!signal.aborted) options.onNotice?.('Browser speech failed. Try a different voice.');
      resolve();
    };
    synth.speak(u);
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
  if (!Recognition) {
    fail('Speech recognition unavailable. Try Chrome or Edge.');
    return () => {};
  }
  const rec = new Recognition();
  let stopped = false,
    value = '',
    timer = 0,
    frame = 0,
    stream: MediaStream | undefined,
    ctx: AudioContext | undefined;
  function release() {
    stopped = true;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    stream?.getTracks().forEach((t) => t.stop());
    void ctx?.close();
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
    if (!durationMs) {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (stopped) return;
        release();
        rec.abort();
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
    if (durationMs) timer = window.setTimeout(() => rec.stop(), durationMs);
    if (!/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) navigator.mediaDevices
      ?.getUserMedia({ audio: true })
      .then((s) => {
        if (stopped) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        ctx = new AudioContext();
        const analyser = ctx.createAnalyser();
        ctx.createMediaStreamSource(s).connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        function tick() {
          analyser.getByteFrequencyData(data);
          level(Math.min(1, data.reduce((a, b) => a + b, 0) / data.length / 65));
          frame = requestAnimationFrame(tick);
        }
        tick();
      })
      .catch(() => {});
  } catch {
    release();
    fail('Microphone unavailable');
  }
  return () => {
    if (!stopped) {
      release();
      rec.abort();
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
