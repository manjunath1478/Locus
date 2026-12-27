import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { LumiVoiceLanguageId } from '@/stores/lumiPreferencesStore';

let sessionStudioUnavailable = false;
let activeAudioEl: HTMLAudioElement | null = null;

export function stopSarvamAudio(): void {
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudioEl = null;
  }
}

export function isSarvamSessionAvailable(): boolean {
  return isSupabaseConfigured && !sessionStudioUnavailable;
}

export function resetSarvamSessionAvailability(): void {
  sessionStudioUnavailable = false;
}

/**
 * Priority 1 TTS: Calls deployed `tts-proxy` Edge Function (Sarvam Bulbul).
 * Silently returns `false` and caches session fallback if `SARVAM_API_KEY` is unset,
 * quota-exhausted, or unreachable so the cascade moves immediately to Priority 2.
 */
export async function speakWithSarvam(
  text: string,
  lang: LumiVoiceLanguageId,
  pace = 1.05,
  signal?: AbortSignal,
  start?: () => void,
): Promise<boolean> {
  if (typeof window === 'undefined' || !isSupabaseConfigured || sessionStudioUnavailable) {
    return false;
  }
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env;
  const url = env?.VITE_SUPABASE_URL?.trim().replace(/\/$/, '') ?? '';
  const anonKey = env?.VITE_SUPABASE_ANON_KEY?.trim() ?? '';
  if (!url || !anonKey) return false;

  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token || anonKey;
    const resp = await fetch(`${url}/functions/v1/tts-proxy`, {
      method: 'POST',
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(8000)])
        : AbortSignal.timeout(8000),
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        apikey: anonKey,
      },
      body: JSON.stringify({ text: text.slice(0, 500), lang, pace }),
    });

    if ([401, 402, 404, 429, 501, 503].includes(resp.status)) {
      sessionStudioUnavailable = true;
      return false;
    }
    if (!resp.ok) return false;

    const json = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      audioBase64?: string;
      mimeType?: string;
    } | null;
    if (!json?.ok || !json.audioBase64) return false;

    if (signal?.aborted) return false;
    stopSarvamAudio();
    const audio = new Audio(`data:${json.mimeType || 'audio/wav'};base64,${json.audioBase64}`);
    audio.playbackRate = Math.max(0.85, Math.min(1.4, pace));
    activeAudioEl = audio;
    return await new Promise<boolean>((resolve) => {
      signal?.addEventListener(
        'abort',
        () => {
          stopSarvamAudio();
          resolve(false);
        },
        { once: true },
      );
      audio.onended = () => resolve(true);
      audio.onerror = () => resolve(false);
      void audio
        .play()
        .then(() => {
          if (!signal?.aborted) start?.();
        })
        .catch(() => resolve(false));
    });
  } catch {
    if (signal?.aborted) return false;
    sessionStudioUnavailable = true;
    return false;
  }
}
