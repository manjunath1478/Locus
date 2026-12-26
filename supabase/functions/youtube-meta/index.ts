import { requireAuthenticatedUser } from '../_shared/auth.ts';
import { buildCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts';
import { checkRateLimit } from '../_shared/rateLimit.ts';
import { youtubeMeta } from '../_shared/youtubeMeta.ts';

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Response | Promise<Response>): void;
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return handleCorsPreflight(req);
  }

  const corsHeaders = buildCorsHeaders(req, { 'Cache-Control': 'no-store' });

  if (req.method !== 'POST') {
    return Response.json(
      { ok: false, reason: 'METHOD_NOT_ALLOWED' },
      { status: 405, headers: corsHeaders },
    );
  }

  const auth = await requireAuthenticatedUser(req, corsHeaders);
  if (auth.response) {
    return auth.response;
  }

  const rl = checkRateLimit(`ytmeta:${auth.userId}`, 60, 60_000);
  if (!rl.allowed) {
    return Response.json(
      { ok: false, reason: 'RATE_LIMITED', error: 'Too many requests.' },
      {
        status: 429,
        headers: {
          ...corsHeaders,
          'Retry-After': String(rl.retryAfterSec),
        },
      },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json(
      { ok: false, reason: 'INVALID_REQUEST' },
      { status: 400, headers: corsHeaders },
    );
  }

  const result = await youtubeMeta(body, Deno.env.get('YOUTUBE_API_KEY'));
  return Response.json(result, { headers: corsHeaders });
});
