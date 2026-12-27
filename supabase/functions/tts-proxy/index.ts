import { requireAuthenticatedUser } from '../_shared/auth.ts';
import { buildCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts';
import { bytesToBase64, getFreeLlmConfig } from '../_shared/freellmapi.ts';
import { checkRateLimit } from '../_shared/rateLimit.ts';

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Response | Promise<Response>): void;
};

const LANG_MAP: Record<string, string> = {
  en: 'en-IN',
  hinglish: 'hi-IN',
  hi: 'hi-IN',
  kanglish: 'kn-IN',
  kn: 'kn-IN',
};

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') {
    return handleCorsPreflight(request);
  }

  const corsHeaders = buildCorsHeaders(request);

  if (request.method !== 'POST') {
    return Response.json(
      { ok: false, error: 'Method not allowed' },
      { status: 405, headers: corsHeaders },
    );
  }

  const auth = await requireAuthenticatedUser(request, corsHeaders);
  if (auth.response) {
    return auth.response;
  }

  const rl = checkRateLimit(`tts:${auth.userId}`, 30, 60_000);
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

  let body: { text?: string; lang?: string; pace?: number; speaker?: string; voice?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: 'Invalid JSON' }, { status: 400, headers: corsHeaders });
  }

  const text = String(body.text || '').trim().slice(0, 500);
  if (!text) {
    return Response.json({ ok: false, error: 'Empty text' }, { status: 400, headers: corsHeaders });
  }

  const targetLanguageCode = LANG_MAP[String(body.lang || 'en').toLowerCase()] ?? 'en-IN';
  const pace = Math.max(0.75, Math.min(1.5, Number(body.pace) || 1.05));

  // Priority 1: FreeLLMAPI `/v1/audio/speech` (OpenAI-compatible TTS across free audio providers)
  const freeLlm = getFreeLlmConfig();
  if (freeLlm) {
    try {
      const upstream = await fetch(`${freeLlm.baseUrl}/audio/speech`, {
        method: 'POST',
        signal: AbortSignal.timeout(12_000),
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${freeLlm.apiKey}`,
        },
        body: JSON.stringify({
          model: Deno.env.get('FREELLMAPI_TTS_MODEL')?.trim() || 'auto',
          input: text,
          voice: body.voice || Deno.env.get('FREELLMAPI_TTS_VOICE')?.trim() || 'alloy',
          speed: pace,
          response_format: 'mp3',
        }),
      });
      if (upstream.ok) {
        const mimeType = upstream.headers.get('content-type')?.split(';')[0] || 'audio/mpeg';
        const buf = new Uint8Array(await upstream.arrayBuffer());
        if (buf.byteLength > 0) {
          return Response.json(
            {
              ok: true,
              audioBase64: bytesToBase64(buf),
              mimeType,
              provider: 'freellmapi',
              targetLanguageCode,
            },
            { status: 200, headers: corsHeaders },
          );
        }
      }
    } catch {
      // Fall through cleanly to Sarvam fallback if configured
    }
  }

  // Priority 2: Sarvam Bulbul fallback
  const sarvamKey = Deno.env.get('SARVAM_API_KEY')?.trim();
  if (!sarvamKey) {
    return Response.json(
      { ok: false, reason: 'TTS_PROVIDER_UNAVAILABLE' },
      { status: 501, headers: corsHeaders },
    );
  }

  const speaker = body.speaker || 'anushka';

  try {
    const upstream = await fetch('https://api.sarvam.ai/text-to-speech', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': sarvamKey,
      },
      body: JSON.stringify({
        inputs: [text],
        target_language_code: targetLanguageCode,
        speaker,
        model: 'bulbul:v2',
        pace,
        enable_preprocessing: true,
      }),
    });

    if (!upstream.ok) {
      return Response.json(
        { ok: false, reason: `SARVAM_HTTP_${upstream.status}` },
        { status: upstream.status, headers: corsHeaders },
      );
    }

    const data = (await upstream.json()) as { audios?: string[] };
    const audioBase64 = data.audios?.[0];
    if (!audioBase64) {
      return Response.json({ ok: false, reason: 'EMPTY_AUDIO' }, { status: 502, headers: corsHeaders });
    }

    return Response.json(
      { ok: true, audioBase64, mimeType: 'audio/wav', provider: 'sarvam', targetLanguageCode },
      { status: 200, headers: corsHeaders },
    );
  } catch {
    return Response.json(
      { ok: false, reason: 'SARVAM_UNREACHABLE' },
      { status: 502, headers: corsHeaders },
    );
  }
});
