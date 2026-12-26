/**
 * LOCUS — Supabase Edge Function: gemini-chat
 * Server-side Google Gemini 2.5 Flash free-tier study tutor proxy.
 * Reads GEMINI_API_KEY exclusively from Deno.env (zero client-side key exposure).
 *
 * POST {
 *   messages: Array<{ role: 'user' | 'model'; content: string }>,
 *   workspaceContext?: string,
 *   workspaceName?: string
 * }
 * Returns { reply: string, model: string }
 */

import { requireAuthenticatedUser } from '../_shared/auth.ts';
import { buildCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts';
import { checkRateLimit } from '../_shared/rateLimit.ts';

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

interface ChatMessageInput {
  role: 'user' | 'model';
  content: string;
}

interface GeminiChatRequestBody {
  messages?: ChatMessageInput[];
  workspaceContext?: string;
  workspaceName?: string;
}

const GEMINI_MODEL = 'gemini-2.5-flash';
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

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

  const apiKey = Deno.env.get('GEMINI_API_KEY')?.trim();
  if (!apiKey) {
    return new Response(
      JSON.stringify({
        error:
          'GEMINI_API_KEY is not configured in Supabase Edge Function secrets. Set it via `supabase secrets set GEMINI_API_KEY=...` or use the one-click ChatGPT / Claude / NotebookLM launchers.',
        code: 'MISSING_GEMINI_KEY',
      }),
      { status: 503, headers: corsHeaders },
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
  const normalizedContents = rawMessages
    .filter(
      (m): m is ChatMessageInput =>
        Boolean(m) &&
        (m.role === 'user' || m.role === 'model') &&
        typeof m.content === 'string' &&
        m.content.trim().length > 0,
    )
    .slice(-16)
    .map((m) => ({
      role: m.role,
      parts: [{ text: m.content.trim().slice(0, 6000) }],
    }));

  if (normalizedContents.length === 0) {
    return new Response(
      JSON.stringify({ error: 'Provide at least one non-empty message.' }),
      { status: 400, headers: corsHeaders },
    );
  }

  const systemInstruction = buildSystemInstruction(
    body.workspaceName,
    body.workspaceContext,
  );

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
      const upstreamMessage =
        data.error?.message || `Gemini API returned HTTP ${upstream.status}.`;
      return new Response(
        JSON.stringify({
          error: upstreamMessage,
          code: data.error?.status || `HTTP_${upstream.status}`,
        }),
        { status: upstream.status >= 400 ? upstream.status : 502, headers: corsHeaders },
      );
    }

    const reply =
      data.candidates?.[0]?.content?.parts
        ?.map((part) => part.text ?? '')
        .join('')
        .trim() || '';

    if (!reply) {
      return new Response(
        JSON.stringify({
          error: 'Gemini returned an empty response. Please rephrase and try again.',
        }),
        { status: 502, headers: corsHeaders },
      );
    }

    return new Response(
      JSON.stringify({
        reply,
        model: GEMINI_MODEL,
      }),
      { status: 200, headers: corsHeaders },
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unexpected upstream Gemini error.';
    return new Response(JSON.stringify({ error: message }), {
      status: 502,
      headers: corsHeaders,
    });
  }
});
