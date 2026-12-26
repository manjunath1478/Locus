import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { buildCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts';
import { lane, requestLane } from '../_shared/lanes.ts';
import { checkRateLimit } from '../_shared/rateLimit.ts';

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Response | Promise<Response>): void;
};

type Message = {
  role: 'system' | 'user' | 'assistant';
  content: string | Array<{ type: 'text' | 'image_url'; text?: string; image_url?: { url: string } }>;
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return handleCorsPreflight(request);

  const cors = buildCorsHeaders(request);
  const json = (body: unknown, status = 200, extraHeaders: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders },
    });

  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  const authorization = request.headers.get('Authorization');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!authorization || !supabaseUrl || !anonKey) return json({ error: 'Unauthorized.' }, 401);
  const authClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error: authError } = await authClient.auth.getUser();
  if (authError || !user) return json({ error: 'Unauthorized.' }, 401);

  const rl = checkRateLimit(`ai:${user.id}`, 30, 60_000);
  if (!rl.allowed) {
    return json(
      { error: 'Too many requests. Please slow down.' },
      429,
      { 'Retry-After': String(rl.retryAfterSec) },
    );
  }

  let body: {
    mode?: string;
    voice?: boolean;
    voiceLang?: 'en' | 'hinglish' | 'kanglish' | 'hi' | 'kn';
    action?: string;
    messages?: Message[];
    stream?: boolean;
    temperature?: number;
    max_tokens?: number;
  };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON request body.' }, 400);
  }
  if (body.action && body.action !== 'chat') return json({ error: 'Unsupported action.' }, 400);
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return json({ error: 'At least one message is required.' }, 400);
  }

  const apiKey = Deno.env.get('NVIDIA_API_KEY')?.trim();
  if (!apiKey) return json({ error: 'NVIDIA AI is not configured.' }, 503);

  const route = lane(body, (key) => Deno.env.get(key));
  const system = body.messages
    .filter((message) => message.role === 'system')
    .map((message) =>
      typeof message.content === 'string'
        ? message.content
        : message.content
            .filter((part) => part.type === 'text')
            .map((part) => part.text ?? '')
            .join('\n'),
    )
    .filter(Boolean)
    .join('\n\n');
  const messages: Message[] = [
    ...(system ? [{ role: 'system' as const, content: system }] : []),
    ...body.messages.filter((message) => message.role !== 'system'),
  ];
  const payload = {
    messages,
    temperature: body.temperature ?? 0.7,
    max_tokens: route.tokens,
    stream: body.stream === true,
  };
  const endpoint = 'https://integrate.api.nvidia.com/v1/chat/completions';
  const call = (modelId: string) =>
    fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        model: modelId,
        ...((!payload.stream || route.fast) && modelId.includes('nemotron')
          ? { chat_template_kwargs: { enable_thinking: false } }
          : {}),
      }),
    });

  try {
    const { upstream, usedModel } = await requestLane(route.models, call);
    if (!upstream.ok) {
      const upstreamBody = (await upstream.json().catch(() => ({}))) as {
        error?: { message?: string };
        message?: string;
      };
      return json(
        {
          error:
            upstreamBody.error?.message ||
            upstreamBody.message ||
            `NVIDIA AI returned HTTP ${upstream.status}.`,
        },
        upstream.status,
      );
    }
    if (payload.stream && upstream.body) {
      return new Response(upstream.body, {
        status: upstream.status,
        headers: {
          ...cors,
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
          'X-NVIDIA-Model': usedModel,
        },
      });
    }
    const data = (await upstream.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { total_tokens?: number };
    };
    return json({
      content: data.choices?.[0]?.message?.content ?? '',
      modelUsed: usedModel,
      tokensUsed: data.usage?.total_tokens,
    });
  } catch {
    return json({ error: 'Could not reach NVIDIA AI.' }, 502);
  }
});
