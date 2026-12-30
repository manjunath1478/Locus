import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  getCachedAiResponse,
  recordAiUsageTelemetry,
  setCachedAiResponse,
} from '@/lib/dexie';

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
export type AiTier = 'fast' | 'balanced' | 'deep';

const AI_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const inflightAiRequests = new Map<string, Promise<string>>();

export interface StreamAiOptions {
  stream?: true;
  mode?: AiLaneMode;
  tier?: AiTier;
  skipCache?: boolean;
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

export function resolveAiTierAndMode(
  tier?: AiTier,
  mode?: AiLaneMode,
): { tier: AiTier; mode: AiLaneMode } {
  if (tier === 'fast') return { tier: 'fast', mode: mode === 'gemma' ? 'gemma' : 'fast' };
  if (tier === 'deep') return { tier: 'deep', mode: 'deep' };
  if (tier === 'balanced') return { tier: 'balanced', mode: 'standard' };
  if (mode === 'fast' || mode === 'gemma') return { tier: 'fast', mode };
  if (mode === 'deep') return { tier: 'deep', mode: 'deep' };
  return { tier: 'balanced', mode: 'standard' };
}

export function estimateAiTokens(messages: AiMessage[], output = ''): number {
  let chars = output.length;
  for (const m of messages) {
    chars += typeof m.content === 'string' ? m.content.length : extractPartText(m.content).length;
  }
  return Math.max(1, Math.ceil(chars / 4));
}

export function applySlidingWindowBudget(
  messages: AiMessage[],
  maxRecentTurns = 6,
): AiMessage[] {
  const systemMsgs = messages.filter((m) => m.role === 'system');
  const turns = messages.filter((m) => m.role !== 'system');
  if (turns.length <= maxRecentTurns) return messages;

  const archived = turns.slice(0, turns.length - maxRecentTurns);
  const recent = turns.slice(-maxRecentTurns);
  const maxSummaryChars = 720; // <= 180 tokens (~4 chars/token)
  const compressed = archived
    .map((m) => {
      const txt =
        typeof m.content === 'string' ? m.content : extractPartText(m.content);
      return `${m.role === 'assistant' ? 'A' : 'U'}: ${txt.replace(/\s+/g, ' ').trim().slice(0, 140)}`;
    })
    .join(' | ');
  const trimmedSummary =
    compressed.length > maxSummaryChars
      ? `${compressed.slice(0, maxSummaryChars - 1).trimEnd()}…`
      : compressed;

  const summaryMsg: AiMessage = {
    role: 'system',
    content: `Rolling context summary (${archived.length} earlier turns): ${trimmedSummary}`,
  };
  return [...systemMsgs, summaryMsg, ...recent];
}

function hashStableString(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

function buildAiCacheKey(
  tier: AiTier,
  mode: AiLaneMode,
  messages: AiMessage[],
  temperature?: number,
): string {
  const serialized = messages
    .map((m) => `${m.role}:${typeof m.content === 'string' ? m.content : JSON.stringify(m.content)}`)
    .join('\n');
  return `ai-v1:${tier}:${mode}:${temperature ?? 0.7}:${hashStableString(serialized)}`;
}

async function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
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
    tier?: AiTier;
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
  const { mode: effectiveMode } = resolveAiTierAndMode(options.tier, options.mode);
  const budgeted = applySlidingWindowBudget(messages);
  const finalMessages =
    options.stream && !options.voice ? withVisualGuidance(budgeted) : budgeted;
  const payloadJson = JSON.stringify({
    action: 'chat',
    ...(options.voice ? { voice: true } : {}),
    ...(options.voiceLang ? { voiceLang: options.voiceLang } : {}),
    messages: finalMessages,
    stream: options.stream,
    temperature: options.temperature ?? 0.7,
    mode: effectiveMode,
    max_tokens: options.maxTokens,
  });

  const retryDelaysMs = [800, 2000];

  const attemptOnce = async (): Promise<Response> => {
    if (isDev) {
      try {
        const devResp = await fetch('/api/dev-ai-proxy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: options.signal,
          body: payloadJson,
        });
        if (devResp.ok || devResp.status === 429) return devResp;
        if (devResp.status !== 503 && devResp.status !== 404) {
          throw new AiGatewayError(await parseErrorMessage(devResp), devResp.status);
        }
        // If local proxy is missing or unconfigured (503/404) and Supabase is unavailable, surface 503 for retry
        if (!isSupabaseConfigured || !supabaseUrl) {
          if (devResp.status === 503) return devResp;
          throw new AiGatewayError(await parseErrorMessage(devResp), devResp.status);
        }
        await devResp.body?.cancel().catch(() => {});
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
    return response;
  };

  for (let attempt = 0; attempt <= retryDelaysMs.length; attempt += 1) {
    const response = await attemptOnce();
    if (response.ok) return response;

    if ((response.status === 429 || response.status === 503) && attempt < retryDelaysMs.length) {
      await response.body?.cancel().catch(() => {});
      const jitter = Math.floor(Math.random() * 240);
      await sleepWithAbort(retryDelaysMs[attempt]! + jitter, options.signal);
      continue;
    }

    throw new AiGatewayError(await parseErrorMessage(response), response.status);
  }

  throw new AiGatewayError('AI gateway temporarily unavailable.', 503);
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
      error?: string | { message?: string };
      model?: string;
      choices?: Array<{
        delta?: {
          content?: string | Array<{ text?: string }>;
          reasoning_content?: string | Array<{ text?: string }>;
          reasoning?: string | Array<{ text?: string }>;
        };
      }>;
    };
    if (parsed.error) throw new AiGatewayError(
      typeof parsed.error === 'string' ? parsed.error : parsed.error.message || 'AI stream interrupted.', 502);
    const delta = parsed.choices?.[0]?.delta;
    // Extract reasoning: prefer reasoning_content, fall back to reasoning only if reasoning_content is empty/whitespace
    const reasoningContent = extractPartText(delta?.reasoning_content);
    const reasoning = reasoningContent.trim().length > 0
      ? reasoningContent
      : extractPartText(delta?.reasoning);
    return {
      content: extractPartText(delta?.content),
      reasoning: reasoning,
      model: typeof parsed.model === 'string' ? parsed.model : undefined,
    };
  } catch (err) {
    if (err instanceof AiGatewayError) throw err;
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

  let finished = false;
  const cancel = () => { void reader.cancel().catch(() => {}); };
  options.signal?.addEventListener('abort', cancel, { once: true });
  const parser = createSseLineParser((delta) => {
    if (finished) return;
    if (delta.done) finished = true;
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
      if (options.signal?.aborted) throw new AiStreamAbortedError(content, thinking);
      if (done || finished) break;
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
  } finally {
    options.signal?.removeEventListener('abort', cancel);
    cancel();
    reader.releaseLock();
  }
}

function requestSignal(parent?: AbortSignal) {
  const deadline = AbortSignal.timeout(120_000);
  return parent ? AbortSignal.any([parent, deadline]) : deadline;
}

export async function completeAi(
  messages: AiMessage[],
  options: {
    mode?: StreamAiOptions['mode'];
    tier?: AiTier;
    skipCache?: boolean;
    voice?: boolean;
    voiceLang?: StreamAiOptions['voiceLang'];
    stream?: false;
    temperature?: number;
    maxTokens?: number;
    signal?: AbortSignal;
  } = {},
) {
  const { tier, mode } = resolveAiTierAndMode(options.tier, options.mode);
  const budgeted = applySlidingWindowBudget(messages);
  const cacheKey = buildAiCacheKey(tier, mode, budgeted, options.temperature) + ':' + (options.maxTokens ?? 'default');

  if (!options.skipCache && !options.voice) {
    const cached = await getCachedAiResponse(cacheKey);
    if (cached?.text) {
      void recordAiUsageTelemetry({
        cacheHit: true,
        tokensEst: cached.tokensEst,
        tier,
        model: cached.model || mode,
      });
      return cached.text;
    }
  }

  if (!options.signal && !options.skipCache) {
    const pending = inflightAiRequests.get(cacheKey);
    if (pending) return pending;
  }

  const run = (async () => {
    const response = await requestEndpoint(budgeted, {
      ...options,
      signal: requestSignal(options.signal),
      tier,
      mode,
      stream: false,
    });
    const modelHeader = response.headers.get('X-NVIDIA-Model') ?? mode;
    const payload = (await response.json()) as {
      content?: string;
      choices?: Array<{ message?: { content?: string } }>;
    };
    payload.content ??= payload.choices?.[0]?.message?.content;
    if (typeof payload.content !== 'string' || !payload.content.trim()) {
      throw new AiGatewayError('The AI gateway returned an empty response.', 502);
    }
    const text = payload.content;
    const tokensEst = estimateAiTokens(budgeted, text);
    void recordAiUsageTelemetry({
      cacheHit: false,
      tokensEst,
      tier,
      model: modelHeader,
    });
    if (!options.skipCache && !options.voice) {
      void setCachedAiResponse({
        cacheKey,
        model: modelHeader,
        tier,
        text,
        tokensEst,
        createdAt: Date.now(),
        expiresAt: Date.now() + AI_CACHE_TTL_MS,
      });
    }
    return text;
  })();

  if (!options.signal && !options.skipCache) {
    inflightAiRequests.set(cacheKey, run);
    return run.finally(() => inflightAiRequests.delete(cacheKey));
  }
  return run;
}

export async function streamAiDetailed(messages: AiMessage[], options: StreamAiOptions = {}): Promise<StreamAiResult> {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('lumi-stream', { detail: 1 }));
  const { tier, mode } = resolveAiTierAndMode(options.tier, options.mode);
  const budgeted = applySlidingWindowBudget(messages);
  const cacheKey = buildAiCacheKey(tier, mode, budgeted, options.temperature) + ':' + (options.maxTokens ?? 'default');
  const signal = requestSignal(options.signal);
  try {
    const response = await requestEndpoint(budgeted, {
      ...options, signal,
      tier,
      mode,
      stream: true,
    });
    const res = await readSseStream(response, { ...options, signal });
    const modelUsed = res.modelUsed ?? mode;
    const tokensEst = estimateAiTokens(budgeted, res.content);
    void recordAiUsageTelemetry({
      cacheHit: false,
      tokensEst,
      tier,
      model: modelUsed,
    });
    if (!options.skipCache && !options.voice && res.content.trim()) {
      void setCachedAiResponse({
        cacheKey,
        model: modelUsed,
        tier,
        text: res.content,
        tokensEst,
        createdAt: Date.now(),
        expiresAt: Date.now() + AI_CACHE_TTL_MS,
      });
    }
    return res;
  } catch (error) {
    if (signal.aborted && !options.signal?.aborted) throw new AiGatewayError('AI request timed out. Try again.', 504);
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
