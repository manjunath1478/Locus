/**
 * LOCUS — Supabase Edge Function: gemini-chat
 * Study Tutor proxy:
 *   1) Priority 1: FreeLLMAPI (multi-provider free failover)
 *   2) Priority 2: NVIDIA NIM (NVIDIA_API_KEY fallback via shared lane router)
 *   3) Priority 3: Google Gemini 2.5 Flash (GEMINI_API_KEY last-resort fallback)
 */

import { requireAuthenticatedUser } from '../_shared/auth.ts';
import { buildCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts';
import { getFreeLlmConfig, resolveFreeLlmModel } from '../_shared/freellmapi.ts';
import { lane, requestLane } from '../_shared/lanes.ts';
import { checkRateLimit } from '../_shared/rateLimit.ts';

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

interface ChatMessageInput {
  role: 'user' | 'model' | 'assistant';
  content: string;
}

interface GeminiChatRequestBody {
  messages?: ChatMessageInput[];
  workspaceContext?: string;
  workspaceName?: string;
  mode?: string;
}

const GEMINI_MODEL = 'gemini-2.5-flash';
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
const NVIDIA_ENDPOINT = 'https://integrate.api.nvidia.com/v1/chat/completions';

function buildSystemInstruction(
  workspaceName?: string,
  workspaceContext?: string,
): string {
  const space = workspaceName?.trim() || 'Active Study Workspace';
  const base = [
    `You are the LOCUS Study Tutor assisting a focused learner inside the "${space}" workspace.`,
    'Be concise, mathematically and technically accurate, and structure answers with clear headings, bullet points, and active-recall checkpoints when helpful.',
    'Ground your explanations in the attached workspace lecture notes, PDF highlights, and Exam Revision Queue whenever provided.',
  ];

  const trimmedContext = workspaceContext?.trim();
  if (trimmedContext) {
    base.push(
      `\nAttached Workspace Study Context:\n${trimmedContext.slice(0, 12000)}`,
    );
  }

  return base.join('\n');
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return handleCorsPreflight(req);
  }

  const corsHeaders = buildCorsHeaders(req, {
    'Content-Type': 'application/json; charset=utf-8',
  });

  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({ error: 'Method not allowed. Use POST.' }),
      { status: 405, headers: corsHeaders },
    );
  }

  const auth = await requireAuthenticatedUser(req, corsHeaders);
  if (auth.response) {
    return auth.response;
  }

  const rl = checkRateLimit(`gemini:${auth.userId}`, 30, 60_000);
  if (!rl.allowed) {
    return new Response(
      JSON.stringify({ error: 'Too many requests. Please wait a moment.' }),
      {
        status: 429,
        headers: {
          ...corsHeaders,
          'Retry-After': String(rl.retryAfterSec),
        },
      },
    );
  }

  let body: GeminiChatRequestBody;
  try {
    body = (await req.json()) as GeminiChatRequestBody;
  } catch {
    return new Response(
      JSON.stringify({ error: 'Invalid JSON request body.' }),
      { status: 400, headers: corsHeaders },
    );
  }

  const rawMessages = Array.isArray(body.messages) ? body.messages : [];
  const validMessages = rawMessages
    .filter(
      (m): m is ChatMessageInput =>
        Boolean(m) &&
        (m.role === 'user' || m.role === 'model' || m.role === 'assistant') &&
        typeof m.content === 'string' &&
        m.content.trim().length > 0,
    )
    .slice(-16);

  if (validMessages.length === 0) {
    return new Response(
      JSON.stringify({ error: 'Provide at least one non-empty message.' }),
      { status: 400, headers: corsHeaders },
    );
  }

  const systemInstruction = buildSystemInstruction(
    body.workspaceName,
    body.workspaceContext,
  );
  const openAiMessages = [
    { role: 'system' as const, content: systemInstruction },
    ...validMessages.map((m) => ({
      role: (m.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
      content: m.content.trim().slice(0, 6000),
    })),
  ];

  // Priority 1: FreeLLMAPI (strict 5s fail-fast timeout so sleeping Render never stalls chat)
  const freeLlm = getFreeLlmConfig();
  if (freeLlm) {
    const model = resolveFreeLlmModel({ mode: body.mode });
    try {
      const upstream = await fetch(`${freeLlm.baseUrl}/chat/completions`, {
        method: 'POST',
        signal: AbortSignal.timeout(5_000),
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${freeLlm.apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: openAiMessages,
          temperature: 0.7,
        }),
      });
      if (upstream.ok) {
        const data = (await upstream.json().catch(() => ({}))) as {
          model?: string;
          choices?: Array<{ message?: { content?: string } }>;
        };
        const reply = data.choices?.[0]?.message?.content?.trim();
        if (reply) {
          return new Response(
            JSON.stringify({
              reply,
              model: data.model || model,
              provider: 'freellmapi',
            }),
            { status: 200, headers: corsHeaders },
          );
        }
      } else {
        await upstream.body?.cancel();
      }
    } catch {
      // Fall through cleanly to NVIDIA fallback
    }
  }

  // Priority 2: NVIDIA NIM fallback (uses existing NVIDIA_API_KEY)
  const nvidiaKey = Deno.env.get('NVIDIA_API_KEY')?.trim();
  if (nvidiaKey) {
    const route = lane({ mode: body.mode }, (key) => Deno.env.get(key));
    const callNvidia = (modelId: string) =>
      fetch(NVIDIA_ENDPOINT, {
        method: 'POST',
        signal: AbortSignal.timeout(45_000),
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${nvidiaKey}`,
        },
        body: JSON.stringify({
          model: modelId,
          messages: openAiMessages,
          temperature: 0.7,
          max_tokens: route.tokens,
          ...(modelId.includes('nemotron')
            ? { chat_template_kwargs: { enable_thinking: false } }
            : {}),
        }),
      });
    try {
      const { upstream, usedModel } = await requestLane(route.models, callNvidia);
      if (upstream.ok) {
        const data = (await upstream.json().catch(() => ({}))) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const reply = data.choices?.[0]?.message?.content?.trim();
        if (reply) {
          return new Response(
            JSON.stringify({
              reply,
              model: usedModel,
              provider: 'nvidia',
            }),
            { status: 200, headers: corsHeaders },
          );
        }
      } else {
        await upstream.body?.cancel();
      }
    } catch {
      // Fall through cleanly to Gemini last-resort fallback
    }
  }

  // Priority 3: Gemini 2.5 Flash last-resort fallback
  const apiKey = Deno.env.get('GEMINI_API_KEY')?.trim();
  if (!apiKey) {
    return new Response(
      JSON.stringify({
        error:
          'Configure FREELLMAPI_BASE_URL + FREELLMAPI_API_KEY, NVIDIA_API_KEY, or GEMINI_API_KEY in Supabase Edge Function secrets.',
        code: 'MISSING_AI_KEY',
      }),
      { status: 503, headers: corsHeaders },
    );
  }

  const normalizedContents = validMessages.map((m) => ({
    role: m.role === 'user' ? 'user' : 'model',
    parts: [{ text: m.content.trim().slice(0, 6000) }],
  }));

  try {
    const upstream = await fetch(GEMINI_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: systemInstruction }],
        },
        contents: normalizedContents,
      }),
    });

    const data = (await upstream.json().catch(() => ({}))) as {
      error?: { message?: string; status?: string };
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    if (!upstream.ok) {
      return new Response(
        JSON.stringify({
          error: data.error?.message || `Gemini returned HTTP ${upstream.status}.`,
        }),
        { status: upstream.status, headers: corsHeaders },
      );
    }

    const reply =
      data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .join('')
        .trim() ?? '';

    return new Response(
      JSON.stringify({ reply, model: GEMINI_MODEL, provider: 'gemini' }),
      { status: 200, headers: corsHeaders },
    );
  } catch {
    return new Response(
      JSON.stringify({ error: 'Could not reach Study Tutor AI provider.' }),
      { status: 502, headers: corsHeaders },
    );
  }
});
