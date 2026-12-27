/**
 * LOCUS — Supabase Edge Function: livekit-token
 * Mints a short-lived LiveKit WebRTC room JWT using Web Crypto HMAC-SHA256
 * (zero external deps). Works on LiveKit Cloud Free Build plan (1,000 agent min/mo, ₹0).
 */

import { requireAuthenticatedUser } from '../_shared/auth.ts';
import { buildCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts';
import { checkRateLimit } from '../_shared/rateLimit.ts';

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

function base64UrlEncode(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function signLiveKitJwt(
  apiKey: string,
  apiSecret: string,
  identity: string,
  room: string,
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'HS256', typ: 'JWT' };
  const payload = {
    iss: apiKey,
    sub: identity,
    iat: now,
    nbf: now - 5,
    exp: now + 60 * 30, // 30 minutes
    jti: crypto.randomUUID(),
    video: {
      roomJoin: true,
      room,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    },
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(apiSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign(
    'HMAC',
    cryptoKey,
    new TextEncoder().encode(signingInput),
  );
  return `${signingInput}.${base64UrlEncode(new Uint8Array(sig))}`;
}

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

  const rl = checkRateLimit(`livekit:${auth.userId}`, 20, 60_000);
  if (!rl.allowed) {
    return Response.json(
      { ok: false, error: 'Too many token requests. Please wait.' },
      { status: 429, headers: { ...corsHeaders, 'Retry-After': String(rl.retryAfterSec) } },
    );
  }

  const url = Deno.env.get('LIVEKIT_URL')?.trim();
  const apiKey = Deno.env.get('LIVEKIT_API_KEY')?.trim();
  const apiSecret = Deno.env.get('LIVEKIT_API_SECRET')?.trim();

  if (!url || !apiKey || !apiSecret) {
    return Response.json(
      {
        ok: false,
        configured: false,
        reason: 'LIVEKIT_NOT_CONFIGURED',
      },
      { status: 501, headers: corsHeaders },
    );
  }

  let body: { room?: string } = {};
  try {
    body = (await request.json()) as { room?: string };
  } catch {
    // default room
  }

  const safeRoom =
    String(body.room || `locus-lumi-${auth.userId.slice(0, 8)}`)
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 48) || `locus-lumi-${auth.userId.slice(0, 8)}`;

  const token = await signLiveKitJwt(apiKey, apiSecret, auth.userId, safeRoom);

  return Response.json(
    {
      ok: true,
      configured: true,
      url,
      room: safeRoom,
      token,
    },
    { status: 200, headers: corsHeaders },
  );
});
