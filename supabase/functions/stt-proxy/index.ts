import { requireAuthenticatedUser } from '../_shared/auth.ts';
import { buildCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts';
import { getFreeLlmConfig } from '../_shared/freellmapi.ts';
import { checkRateLimit } from '../_shared/rateLimit.ts';

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Response | Promise<Response>): void;
};

const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB

const LANG_MAP: Record<string, string> = {
  en: 'en-IN',
  'en-in': 'en-IN',
  hinglish: 'hi-IN',
  hi: 'hi-IN',
  'hi-in': 'hi-IN',
  kanglish: 'kn-IN',
  kn: 'kn-IN',
  'kn-in': 'kn-IN',
};

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') {
    return handleCorsPreflight(request);
  }

  const corsHeaders = buildCorsHeaders(request);

  if (request.method !== 'POST') {
    return Response.json(
      { ok: false, error: 'Method not allowed.' },
      { status: 405, headers: corsHeaders },
    );
  }

  const auth = await requireAuthenticatedUser(request, corsHeaders);
  if (auth.response) {
    return auth.response;
  }

  const rl = checkRateLimit(`stt:${auth.userId}`, 30, 60_000);
  if (!rl.allowed) {
    return Response.json(
      { ok: false, error: 'Too many requests. Please wait a moment.' },
      {
        status: 429,
        headers: {
          ...corsHeaders,
          'Retry-After': String(rl.retryAfterSec),
        },
      },
    );
  }

  let incoming: FormData;
  try {
    incoming = await request.formData();
  } catch {
    return Response.json(
      { ok: false, error: 'Expected multipart/form-data.' },
      { status: 400, headers: corsHeaders },
    );
  }

  const file = incoming.get('file');
  if (!(file instanceof Blob) || file.size === 0) {
    return Response.json(
      { ok: false, error: 'Audio file is required.' },
      { status: 400, headers: corsHeaders },
    );
  }

  if (file.size > MAX_AUDIO_BYTES) {
    return Response.json(
      { ok: false, error: 'Audio clip exceeds 10 MB limit.' },
      { status: 413, headers: corsHeaders },
    );
  }

  const rawLang = String(incoming.get('language_code') ?? '').trim().toLowerCase();
  const mappedLang = LANG_MAP[rawLang] ?? (/^[a-z]{2}-in$/i.test(rawLang) ? rawLang : 'unknown');
  const filename =
    file instanceof File && file.name
      ? file.name
      : file.type.includes('mp4')
        ? 'speech.mp4'
        : 'speech.webm';

  // Priority 1: FreeLLMAPI `/v1/audio/transcriptions` (Groq Whisper / Cloudflare Whisper failover)
  const freeLlm = getFreeLlmConfig();
  if (freeLlm) {
    try {
      const freeForm = new FormData();
      freeForm.append('file', file, filename);
      freeForm.append('model', Deno.env.get('FREELLMAPI_STT_MODEL')?.trim() || 'whisper-large-v3');
      if (mappedLang !== 'unknown') {
        freeForm.append('language', mappedLang.split('-')[0]);
      }
      const upstream = await fetch(`${freeLlm.baseUrl}/audio/transcriptions`, {
        method: 'POST',
        signal: AbortSignal.timeout(15_000),
        headers: {
          Authorization: `Bearer ${freeLlm.apiKey}`,
        },
        body: freeForm,
      });
      if (upstream.ok) {
        const data = (await upstream.json().catch(() => ({}))) as { text?: string };
        const transcript = (data.text ?? '').trim();
        if (transcript) {
          return Response.json(
            {
              ok: true,
              transcript,
              language_code: mappedLang === 'unknown' ? 'en-IN' : mappedLang,
              provider: 'freellmapi',
            },
            { status: 200, headers: corsHeaders },
          );
        }
      }
    } catch {
      // Fall through cleanly to Sarvam fallback
    }
  }

  // Priority 2: Sarvam Saaras fallback
  const sarvamKey = Deno.env.get('SARVAM_API_KEY')?.trim();
  if (!sarvamKey) {
    return Response.json(
      { ok: false, reason: 'STT_PROVIDER_UNAVAILABLE' },
      { status: 501, headers: corsHeaders },
    );
  }

  const upstreamForm = new FormData();
  upstreamForm.append('file', file, filename);
  upstreamForm.append('model', 'saaras:v4');
  upstreamForm.append('mode', 'codemix');
  if (mappedLang !== 'unknown') {
    upstreamForm.append('language_code', mappedLang);
  }

  try {
    const upstream = await fetch('https://api.sarvam.ai/speech-to-text', {
      method: 'POST',
      headers: {
        'api-subscription-key': sarvamKey,
      },
      body: upstreamForm,
    });

    if (!upstream.ok) {
      return Response.json(
        { ok: false, reason: `SARVAM_HTTP_${upstream.status}` },
        { status: upstream.status, headers: corsHeaders },
      );
    }

    const data = (await upstream.json()) as {
      transcript?: string;
      language_code?: string;
    };

    return Response.json(
      {
        ok: true,
        transcript: (data.transcript ?? '').trim(),
        language_code: data.language_code ?? (mappedLang === 'unknown' ? 'en-IN' : mappedLang),
        provider: 'sarvam',
      },
      { status: 200, headers: corsHeaders },
    );
  } catch {
    return Response.json(
      { ok: false, reason: 'SARVAM_UNREACHABLE' },
      { status: 502, headers: corsHeaders },
    );
  }
});
