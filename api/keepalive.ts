export interface KeepAliveRequestConfig {
  url: string;
  anonKey: string;
}

export interface KeepAliveResult {
  ok: boolean;
  status: number;
  timestamp: string;
  latencyMs: number;
  error?: string;
}

export function resolveKeepAliveConfig(
  env: Record<string, string | undefined> = process.env,
): KeepAliveRequestConfig | null {
  const rawUrl = (env.SUPABASE_URL ?? env.VITE_SUPABASE_URL ?? '').trim();
  const anonKey = (
    env.SUPABASE_ANON_KEY ??
    env.VITE_SUPABASE_ANON_KEY ??
    ''
  ).trim();

  if (!rawUrl || !anonKey) {
    return null;
  }

  const normalizedUrl = rawUrl.replace(/\/+$/, '');
  return {
    url: `${normalizedUrl}/rest/v1/workspaces?select=id&limit=1`,
    anonKey,
  };
}

export async function runKeepAlivePing(
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<KeepAliveResult> {
  const startedAt = Date.now();
  const timestamp = new Date().toISOString();
  const config = resolveKeepAliveConfig(env);

  if (!config) {
    return {
      ok: false,
      status: 500,
      timestamp,
      latencyMs: Date.now() - startedAt,
      error:
        'Missing SUPABASE_URL (or VITE_SUPABASE_URL) and SUPABASE_ANON_KEY (or VITE_SUPABASE_ANON_KEY).',
    };
  }

  const headers = {
    apikey: config.anonKey,
    Authorization: `Bearer ${config.anonKey}`,
  };

  try {
    let response = await fetchImpl(config.url, {
      method: 'HEAD',
      headers,
    });

    // Some PostgREST proxies disallow HEAD on empty views; fall back to lightweight GET
    if (response.status === 405) {
      response = await fetchImpl(config.url, {
        method: 'GET',
        headers,
      });
    }

    // Any reachable PostgREST response (< 500, including 200 or RLS 401/403) proves the DB is awake
    const reachable = response.status >= 200 && response.status < 500;

    // Optionally trigger scheduled Web Push reminders when CRON_SECRET is configured
    const cronSecret = (env.CRON_SECRET ?? '').trim();
    if (reachable && cronSecret) {
      const baseOrigin = config.url.split('/rest/v1/')[0];
      try {
        await fetchImpl(`${baseOrigin}/functions/v1/send-push-reminders`, {
          method: 'POST',
          headers: {
            ...headers,
            'Content-Type': 'application/json',
            'x-cron-secret': cronSecret,
          },
          body: JSON.stringify({ testOnly: false }),
        });
      } catch {
        // Non-fatal: keepalive still succeeds if push dispatch is unavailable
      }
    }

    return {
      ok: reachable,
      status: response.status,
      timestamp,
      latencyMs: Date.now() - startedAt,
      ...(reachable
        ? {}
        : { error: `Supabase responded with HTTP ${response.status}` }),
    };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      timestamp,
      latencyMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : 'Network error pinging Supabase',
    };
  }
}

interface VercelRequest {
  method?: string;
}

interface VercelResponse {
  status: (code: number) => VercelResponse;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    res.status(405).json({ ok: false, error: 'Method Not Allowed' });
    return;
  }

  const result = await runKeepAlivePing();
  res.setHeader('Cache-Control', 'no-store');
  res.status(result.ok ? 200 : 500).json(result);
}
