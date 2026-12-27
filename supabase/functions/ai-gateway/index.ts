import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { buildCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts';
import { getFreeLlmConfig, resolveFreeLlmModel } from '../_shared/freellmapi.ts';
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
    prompt?: string;
    size?: string;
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

  const freeLlm = getFreeLlmConfig();

  // Optional FreeLLMAPI Image Generation route (`action: 'image'`)
  if (body.action === 'image') {
    if (!freeLlm) {
      return json({ error: 'Image generation requires FREELLMAPI_BASE_URL and FREELLMAPI_API_KEY.' }, 503);
    }
    const prompt = String(body.prompt || '').trim();
    if (!prompt) return json({ error: 'Prompt is required.' }, 400);
    try {
      const imgResp = await fetch(`${freeLlm.baseUrl}/images/generations`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${freeLlm.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: Deno.env.get('FREELLMAPI_IMAGE_MODEL')?.trim() || 'auto',
          prompt,
          size: body.size || '1024x1024',
          n: 1,
        }),
      });
      const imgData = await imgResp.json().catch(() => ({}));
      return json(imgData, imgResp.status, { 'X-AI-Provider': 'freellmapi' });
    } catch {
      return json({ error: 'Could not reach FreeLLMAPI image endpoint.' }, 502);
    }
  }

  if (body.action && body.action !== 'chat') return json({ error: 'Unsupported action.' }, 400);
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return json({ error: 'At least one message is required.' }, 400);
  }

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
  const hasVision = messages.some(
    (m) => Array.isArray(m.content) && m.content.some((part) => part.type === 'image_url'),
  );
  const payload = {
    messages,
    temperature: body.temperature ?? 0.7,
    max_tokens: route.tokens,
    stream: body.stream === true,
  };

  // Route Lumi Voice & Co-Pilot fast lane to NVIDIA NIM first for low-latency streaming
  // and reliable structured automation actions; keep FreeLLMAPI as Priority 1 for general chat/vision/deep.
  const nvidiaApiKey = Deno.env.get('NVIDIA_API_KEY')?.trim();
  const preferFreeLlmFirst = Boolean(freeLlm && !body.voice);

  const tryFreeLlm = async (): Promise<Response | null> => {
    if (!freeLlm) return null;
    const freeModel = resolveFreeLlmModel({
      mode: body.mode,
      voice: body.voice,
      hasVision,
    });
    try {
      const upstream = await fetch(`${freeLlm.baseUrl}/chat/completions`, {
        method: 'POST',
        signal: AbortSignal.timeout(body.voice ? 3_000 : 4_500),
        headers: {
          Authorization: `Bearer ${freeLlm.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...payload,
          model: freeModel,
        }),
      });
      if (upstream.ok) {
        const usedModel = upstream.headers.get('x-freellmapi-model') || freeModel;
        if (payload.stream && upstream.body) {
          return new Response(upstream.body, {
            status: upstream.status,
            headers: {
              ...cors,
              'Content-Type': 'text/event-stream; charset=utf-8',
              'Cache-Control': 'no-cache, no-transform',
              Connection: 'keep-alive',
              'X-Accel-Buffering': 'no',
              'X-AI-Provider': 'freellmapi',
              'X-AI-Model': usedModel,
            },
          });
        }
        const data = (await upstream.json()) as {
          model?: string;
          choices?: Array<{ message?: { content?: string } }>;
          usage?: { total_tokens?: number };
        };
        return json(
          {
            content: data.choices?.[0]?.message?.content ?? '',
            modelUsed: data.model || usedModel,
            provider: 'freellmapi',
            tokensUsed: data.usage?.total_tokens,
          },
          200,
          { 'X-AI-Provider': 'freellmapi' },
        );
      }
      await upstream.body?.cancel();
    } catch {
      // Fall through cleanly to fallback provider
    }
    return null;
  };

  if (preferFreeLlmFirst) {
    const freeResp = await tryFreeLlm();
    if (freeResp) return freeResp;
  }

  // NVIDIA NIM Lane (Priority 1 for voice/fast, Priority 2 fallback for chat/deep/vision)
  if (!nvidiaApiKey) {
    if (!preferFreeLlmFirst) {
      const freeResp = await tryFreeLlm();
      if (freeResp) return freeResp;
    }
    return json(
      {
        error: freeLlm
          ? 'FreeLLMAPI did not respond in time and no NVIDIA_API_KEY fallback is configured.'
          : 'AI gateway is not configured. Set NVIDIA_API_KEY or FREELLMAPI_BASE_URL + FREELLMAPI_API_KEY in Supabase secrets.',
      },
      503,
    );
  }
  const apiKey = nvidiaApiKey;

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
            `AI provider returned HTTP ${upstream.status}.`,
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
          'X-AI-Provider': 'nvidia',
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
      provider: 'nvidia',
      tokensUsed: data.usage?.total_tokens,
    });
  } catch {
    return json({ error: 'Could not reach AI provider.' }, 502);
  }
});
