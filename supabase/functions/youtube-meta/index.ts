import { youtubeMeta } from '../_shared/youtubeMeta.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return Response.json(
      { ok: false, reason: 'METHOD_NOT_ALLOWED' },
      { status: 405, headers: corsHeaders },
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
