declare const Deno: {
  env: { get(name: string): string | undefined };
};

const ALLOWED_EXACT_ORIGINS = new Set([
  'https://locus-1mtz.vercel.app',
  'http://localhost:5173',
  'http://localhost:3106',
  'http://127.0.0.1:5173',
]);

const PREVIEW_ORIGIN_RE = /^https:\/\/locus-[a-z0-9-]+\.vercel\.app$/i;

const ALLOWED_LOCAL_PORTS = new Set(['3000', '3106', '5173']);

export function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return false;
  if (ALLOWED_EXACT_ORIGINS.has(origin)) return true;
  try {
    const parsed = new URL(origin);
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') &&
      ALLOWED_LOCAL_PORTS.has(parsed.port)
    ) {
      return true;
    }
  } catch {
    // Ignore malformed origin
  }
  const configured = Deno.env.get('ALLOWED_ORIGIN')?.trim();
  if (configured && origin === configured) return true;
  return PREVIEW_ORIGIN_RE.test(origin);
}

export function buildCorsHeaders(
  req: Request,
  extra: Record<string, string> = {},
): Record<string, string> {
  const origin = req.headers.get('origin');
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
    ...extra,
  };

  if (origin && isAllowedOrigin(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  } else if (!origin) {
    headers['Access-Control-Allow-Origin'] = 'https://locus-1mtz.vercel.app';
  }

  return headers;
}

export function handleCorsPreflight(req: Request): Response {
  const origin = req.headers.get('origin');
  const headers = buildCorsHeaders(req);
  if (origin && !isAllowedOrigin(origin)) {
    return new Response(JSON.stringify({ error: 'Origin not allowed.' }), {
      status: 403,
      headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' },
    });
  }
  return new Response(null, { status: 204, headers });
}
