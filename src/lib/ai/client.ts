import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export type AiTextPart = { type: 'text'; text: string };
export type AiImagePart = { type: 'image_url'; image_url: { url: string } };
export type AiContent = string | Array<AiTextPart | AiImagePart>;
export type AiRole = 'system' | 'user' | 'assistant';
export interface AiMessage {
  role: AiRole;
  content: AiContent;
}

export class AiGatewayError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'AiGatewayError';
  }
}

export class AiStreamAbortedError extends Error {
  constructor(
    readonly partialContent: string,
    readonly partialThinking: string,
  ) {
    super('Stream stopped by user.');
    this.name = 'AiStreamAbortedError';
  }
}

export interface SseDelta {
  content: string;
  reasoning: string;
  model?: string;
  done?: boolean;
}

export interface StreamAiResult {
  content: string;
  thinking: string;
  modelUsed?: string;
  latencyMs: number;
}

export type AiLaneMode = 'fast' | 'standard' | 'deep' | 'gemma';

export interface StreamAiOptions {
  stream?: true;
  mode?: AiLaneMode;
  voice?: boolean;
  voiceLang?: 'en' | 'hinglish' | 'kanglish' | 'hi' | 'kn';
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  onToken?: (token: string) => void;
  onThinkingToken?: (token: string) => void;
  onModelUsed?: (model: string) => void;
  onDelta?: (delta: SseDelta) => void;
}

const visualGuidance =
  'Follow specific plugin output formats first. Otherwise when the user asks to draw, diagram, chart, make a flowchart, or visualize a concept, answer with a valid Mermaid fenced block. Use a self-contained SVG fenced as html only when Mermaid cannot express the visual. Keep explanations readable and render math with KaTeX-compatible LaTeX.';

function withVisualGuidance(messages: AiMessage[]): AiMessage[] {
  const firstSystem = messages.findIndex((message) => message.role === 'system');
  if (firstSystem < 0) return [{ role: 'system', content: visualGuidance }, ...messages];
  return messages.map((message, index) =>
    index === firstSystem && typeof message.content === 'string'
      ? { ...message, content: `${message.content}\n\n${visualGuidance}` }
      : message,
  );
}

async function getSupabaseGatewayHeaders(): Promise<HeadersInit> {
  const env = (import.meta as ImportMeta & { env?: Record<string, unknown> }).env;
  const anonKey = (env?.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';
  if (!isSupabaseConfigured || !anonKey) {
    throw new AiGatewayError('AI gateway is not configured.', 503);
  }
  const { data } = await supabase.auth.getSession();
  let token = data.session?.access_token;
  if (!token) {
    // Attempt anonymous session so Supabase Edge verify_jwt passes cleanly
    const anonRes = await supabase.auth.signInAnonymously().catch(() => null);
    token = anonRes?.data.session?.access_token;
  }
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token || anonKey}`,
    apikey: anonKey,
  };
}

async function parseErrorMessage(response: Response): Promise<string> {
  const payload = (await response.json().catch(() => ({}))) as {
    error?: string | { message?: string };
    message?: string;
  };
  return (
    (typeof payload.error === 'string' ? payload.error : payload.error?.message) ||
    payload.message ||
    (response.status === 429
      ? 'The AI gateway is busy. Try again shortly.'
      : response.status === 503
        ? 'The AI gateway is temporarily unavailable. Try again shortly.'
        : `AI request failed (HTTP ${response.status}).`)
  );
}

async function requestEndpoint(
  messages: AiMessage[],
  options: {
    mode?: AiLaneMode;
    voice?: boolean;
    voiceLang?: 'en' | 'hinglish' | 'kanglish' | 'hi' | 'kn';
    stream: boolean;
    temperature?: number;
    maxTokens?: number;
    signal?: AbortSignal;
  },
) {
  const env = (import.meta as ImportMeta & { env?: Record<string, unknown> }).env;
  const isDev = env?.DEV === true;
  const supabaseUrl = String(env?.VITE_SUPABASE_URL ?? '').replace(/\/$/, '');
  const payloadJson = JSON.stringify({
    action: 'chat',
    ...(options.voice ? { voice: true } : {}),
    ...(options.voiceLang ? { voiceLang: options.voiceLang } : {}),
    messages: options.stream && !options.voice ? withVisualGuidance(messages) : messages,
    stream: options.stream,
    temperature: options.temperature ?? 0.7,
    mode: options.mode,
    max_tokens: options.maxTokens,
  });

  if (isDev) {
    try {
      const devResp = await fetch('/api/dev-ai-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: options.signal,
        body: payloadJson,
      });
      if (devResp.ok) return devResp;
      if (devResp.status !== 503 && devResp.status !== 404) {
        throw new AiGatewayError(await parseErrorMessage(devResp), devResp.status);
      }
      // Fall through to deployed Supabase Edge Function if local proxy lacks key
    } catch (err) {
      if (err instanceof AiGatewayError || options.signal?.aborted) throw err;
      const isVitest = Boolean(env?.VITEST) || env?.MODE === 'test';
      if (!isSupabaseConfigured || isVitest) {
        throw new AiGatewayError('Offline — local commands still work', 0);
      }
    }
  }

  if (!isSupabaseConfigured || !supabaseUrl) {
    throw new AiGatewayError('AI gateway is not configured.', 503);
  }

  let response: Response;
  try {
    response = await fetch(`${supabaseUrl}/functions/v1/ai-gateway`, {
      method: 'POST',
      headers: await getSupabaseGatewayHeaders(),
      signal: options.signal,
      body: payloadJson,
    });
  } catch (err) {
    if (options.signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      throw err;
    }
    throw new AiGatewayError('Offline — local commands still work', 0);
  }

  if (!response.ok) {
    throw new AiGatewayError(await parseErrorMessage(response), response.status);
  }
  return response;
}

function extractPartText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    return value
      .map((part) => (part && typeof part === 'object' && 'text' in part && typeof part.text === 'string' ? part.text : ''))
      .join('');
  }
  return '';
}

export function parseSseDelta(data: string): SseDelta {
  if (data === '[DONE]') return { content: '', reasoning: '', done: true };
  try {
    const parsed = JSON.parse(data) as {
      model?: string;
      choices?: Array<{
        delta?: {
          content?: string | Array<{ text?: string }>;
          reasoning_content?: string | Array<{ text?: string }>;
          reasoning?: string | Array<{ text?: string }>;
        };
      }>;
    };
    const delta = parsed.choices?.[0]?.delta;
    return {
      content: extractPartText(delta?.content),
      reasoning: extractPartText(delta?.reasoning_content ?? delta?.reasoning),
      model: typeof parsed.model === 'string' ? parsed.model : undefined,
    };
  } catch {
    return { content: '', reasoning: '' };
  }
}

export function createSseLineParser(onDelta: (delta: SseDelta) => void) {
  let buffer = '';
  const processLines = (lines: string[]) => {
    for (const rawLine of lines) {
      const line = rawLine.trimEnd();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload) continue;
      const delta = parseSseDelta(payload);
      if (delta.content || delta.reasoning || delta.model || delta.done) {
        onDelta(delta);
      }
    }
  };
  return {
    push(chunk: string) {
      buffer += chunk;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      processLines(lines);
    },
    flush() {
      if (buffer.trim()) {
        processLines([buffer]);
      }
      buffer = '';
    },
  };
}

export async function readSseStream(
  response: Response,
  options: Pick<StreamAiOptions, 'signal' | 'onToken' | 'onThinkingToken' | 'onModelUsed' | 'onDelta'> = {},
): Promise<StreamAiResult> {
  if (!response.body) throw new AiGatewayError('The AI gateway returned an empty stream.', 502);
  const started = performance.now();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let content = '';
  let thinking = '';
  let modelUsed = response.headers.get('X-NVIDIA-Model') ?? undefined;
  if (modelUsed) options.onModelUsed?.(modelUsed);

  const parser = createSseLineParser((delta) => {
    if (delta.model && !modelUsed) {
      modelUsed = delta.model;
      options.onModelUsed?.(delta.model);
    }
    if (delta.reasoning) {
      thinking += delta.reasoning;
      options.onThinkingToken?.(delta.reasoning);
    }
    if (delta.content) {
      content += delta.content;
      options.onToken?.(delta.content);
    }
    options.onDelta?.(delta);
  });

  try {
    while (true) {
      if (options.signal?.aborted) {
        await reader.cancel().catch(() => {});
        throw new AiStreamAbortedError(content, thinking);
      }
      const { done, value } = await reader.read();
      if (value) {
        parser.push(decoder.decode(value, { stream: !done }));
      } else if (done) {
        parser.push(decoder.decode(undefined, { stream: false }));
      }
      if (done) break;
    }
    parser.flush();
    return {
      content,
      thinking,
      modelUsed,
      latencyMs: Math.round(performance.now() - started),
    };
  } catch (error) {
    if (error instanceof AiStreamAbortedError) throw error;
    if (options.signal?.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
      await reader.cancel().catch(() => {});
      throw new AiStreamAbortedError(content, thinking);
    }
    throw error;
  }
}

export async function completeAi(
  messages: AiMessage[],
  options: {
    mode?: StreamAiOptions['mode'];
    voice?: boolean;
    voiceLang?: StreamAiOptions['voiceLang'];
    stream?: false;
    temperature?: number;
    maxTokens?: number;
    signal?: AbortSignal;
  } = {},
) {
  const response = await requestEndpoint(messages, { ...options, stream: false });
  const payload = (await response.json()) as {
    content?: string;
    choices?: Array<{ message?: { content?: string } }>;
  };
  payload.content ??= payload.choices?.[0]?.message?.content;
  if (typeof payload.content !== 'string' || !payload.content.trim()) {
    throw new AiGatewayError('The AI gateway returned an empty response.', 502);
  }
  return payload.content;
}

export async function streamAiDetailed(messages: AiMessage[], options: StreamAiOptions = {}): Promise<StreamAiResult> {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('lumi-stream', { detail: 1 }));
  try {
    const response = await requestEndpoint(messages, { ...options, stream: true });
    return await readSseStream(response, options);
  } catch (error) {
    if (error instanceof AiStreamAbortedError) throw error;
    if (options.signal?.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
      throw new AiStreamAbortedError('', '');
    }
    throw error;
  } finally {
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('lumi-stream', { detail: -1 }));
  }
}

export async function streamAi(messages: AiMessage[], options: StreamAiOptions = {}): Promise<string> {
  const result = await streamAiDetailed(messages, options);
  return result.content;
}
