declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Response | Promise<Response>): void;
};

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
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
    return new Response('ok', { status: 200, headers: corsHeaders });
  }
  if (request.method !== 'POST') {
    return Response.json({ ok: false, error: 'Method not allowed' }, { status: 405, headers: corsHeaders });
  }

  const sarvamKey = Deno.env.get('SARVAM_API_KEY')?.trim();
  if (!sarvamKey) {
    return Response.json(
      { ok: false, reason: 'SARVAM_KEY_MISSING' },
      { status: 501, headers: corsHeaders },
    );
  }

  let body: { text?: string; lang?: string; pace?: number; speaker?: string };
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
      { ok: true, audioBase64, mimeType: 'audio/wav', targetLanguageCode },
      { status: 200, headers: corsHeaders },
    );
  } catch {
    return Response.json(
      { ok: false, reason: 'SARVAM_UNREACHABLE' },
      { status: 502, headers: corsHeaders },
    );
  }
});
