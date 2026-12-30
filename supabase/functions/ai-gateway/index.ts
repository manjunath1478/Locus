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

function stripImageParts(messages: Message[]): Message[] {
  return messages.map((m) => {
    if (typeof m.content === 'string') return m;
    const textOnly = m.content
      .filter((part) => part.type === 'text')
      .map((part) => part.text ?? '')
      .join('\n')
      .trim();
    return { role: m.role, content: textOnly || 'Please answer based on the provided text context.' };
  });
}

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

  if (!body || typeof body !== 'object') return json({ error: 'Invalid request.' }, 400);
  if (body.action && body.action !== 'chat') return json({ error: 'Unsupported action.' }, 400);
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return json({ error: 'At least one message is required.' }, 400);
  }

  if (body.messages.some(m => !m || !['user', 'system', 'assistant'].includes(m.role) ||
    (typeof m.content !== 'string' && (!Array.isArray(m.content) || m.content.some(part =>
      !part || (part.type === 'text' ? typeof part.text !== 'string' :
        part.type !== 'image_url' || typeof part.image_url?.url !== 'string')))))) {
    return json({ error: 'Invalid message.' }, 400);
  }
  const nvidiaApiKey = Deno.env.get('NVIDIA_API_KEY')?.trim();
  if (!nvidiaApiKey) {
    return json(
      { error: 'AI gateway is not configured. Set NVIDIA_API_KEY in Supabase secrets.' },
      503,
    );
  }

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

  const route = lane({ ...body, hasVision }, (key) => Deno.env.get(key));
  const payload = {
    messages,
    temperature: body.temperature ?? 0.7,
    max_tokens: route.tokens,
    stream: body.stream === true,
  };

  const endpoint = 'https://integrate.api.nvidia.com/v1/chat/completions';
  const isThinkingModel = (id: string) => /nemotron|deepseek-r1|qwen3|qwq/i.test(id);
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(route.deep ? 110_000 : 65_000)]);
  const makeCall = (msgs: Message[], disableThinking = !route.deep) => (modelId: string) =>
    fetch(endpoint, {
      signal,
      method: 'POST',
      headers: { Authorization: `Bearer ${nvidiaApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        messages: msgs,
        model: modelId,
        ...(disableThinking && isThinkingModel(modelId)
          ? { chat_template_kwargs: { enable_thinking: false } }
          : {}),
      }),
    });

  try {
    let { upstream, usedModel } = await requestLane(route.models, makeCall(messages), signal);

    // If a vision-bearing request fails (including 4xx/5xx NIM content-safety screening outages),
    // seamlessly retry text-only so PDF AI Tutor & Study tools still answer using extracted text context.
    if (!upstream.ok && hasVision) {
      await upstream.body?.cancel().catch(() => {});
      const textRoute = lane({ ...body, hasVision: false }, (key) => Deno.env.get(key));
      const retry = await requestLane(textRoute.models, makeCall(stripImageParts(messages), !textRoute.deep), signal);
      upstream = retry.upstream;
      usedModel = retry.usedModel;
    }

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
    if (payload.stream && !upstream.body) return json({ error: 'Empty AI stream.' }, 502);
    if (payload.stream && upstream.body) {
      // Once bytes have been forwarded never replay the request.
      const reader = upstream.body.getReader();
      const stream = new ReadableStream<Uint8Array>({
        async pull(controller) {
          try {
            const next = await reader.read();
            if (next.done) controller.close();
            else controller.enqueue(next.value);
          } catch {
            const error = signal.aborted ? 'AI request timed out.' : 'AI stream interrupted.';
            controller.enqueue(new TextEncoder().encode('data: ' + JSON.stringify({ error }) + '\n\n'));
            controller.close();
          }
        },
        cancel: reason => reader.cancel(reason),
      });
      return new Response(stream, {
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
    let content = data.choices?.[0]?.message?.content;
    if (route.deep && (typeof content !== 'string' || !content.trim())) {
      const fast = lane({ mode: 'fast' }, key => Deno.env.get(key));
      const recovery = await requestLane(fast.models.slice(0, 1), makeCall([
        { role: 'system', content: 'Answer the original request directly. Preserve the requested format.' },
        ...stripImageParts(messages),
      ], true), signal);
      usedModel = recovery.usedModel;
      if (recovery.upstream.ok) {
        content = (await recovery.upstream.json()).choices?.[0]?.message?.content;
      } else await recovery.upstream.body?.cancel();
    }
    if (typeof content !== 'string' || !content.trim()) return json({ error: 'Empty AI response. Try again.' }, 502);
    return json({
      content,
      modelUsed: usedModel,
      provider: 'nvidia',
      tokensUsed: data.usage?.total_tokens,
    });
  } catch {
    if (signal.aborted) return json({ error: 'AI request cancelled or timed out.' }, 504);
    return json({ error: 'Could not reach AI provider.' }, 502);
  }
});
