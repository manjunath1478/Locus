export type LumiVoiceLangKey = 'en' | 'hinglish' | 'kanglish' | 'hi' | 'kn';

const SAFE_TEXT_FALLBACK = 'meta/llama-3.3-70b-instruct';
const SAFE_VISION_FALLBACKS = [
  'meta/llama-3.2-90b-vision-instruct',
  'nvidia/llama-3.1-nemotron-nano-vl-8b-v1',
];

export function lane(
  body: {
    mode?: string;
    voice?: boolean;
    voiceLang?: LumiVoiceLangKey;
    max_tokens?: number;
    hasVision?: boolean;
  },
  env: (key: string) => string | undefined,
) {
  const fast = Boolean(body.voice || body.mode === 'fast');
  const deep = !fast && body.mode === 'deep';
  const gemmaExplicit = body.mode === 'gemma';
  const nativeVoice = Boolean(body.voice && (body.voiceLang === 'hi' || body.voiceLang === 'kn'));

  const standard = env('NVIDIA_MODEL')?.trim() || 'meta/llama-3.3-70b-instruct';
  const gemma = env('NVIDIA_FALLBACK_MODEL')?.trim() || 'google/gemma-2-27b-it';
  const lightning = env('NVIDIA_FAST_MODEL')?.trim() || 'meta/llama-3.1-8b-instruct';
  const visionPrimary = env('NVIDIA_VISION_MODEL')?.trim() || SAFE_VISION_FALLBACKS[0];

  const primary =
    body.hasVision
      ? visionPrimary
      : nativeVoice || gemmaExplicit
        ? gemma
        : fast
          ? lightning
          : deep
            ? env('NVIDIA_DEEP_MODEL')?.trim() || 'deepseek-ai/deepseek-r1-distill-llama-70b'
            : standard;

  const models = body.hasVision
    ? [...new Set([primary, ...SAFE_VISION_FALLBACKS, standard])]
    : nativeVoice || gemmaExplicit
      ? [...new Set([gemma, standard, SAFE_TEXT_FALLBACK])]
      : [...new Set([primary, standard, gemma, SAFE_TEXT_FALLBACK])];

  return {
    fast,
    deep,
    tokens: body.max_tokens ?? (deep ? 16384 : 8192),
    models,
  };
}

const RETRYABLE_LANE_STATUSES = new Set([400, 404, 410, 422, 429, 500, 502, 503, 504]);

export async function requestLane(models: string[], call: (id: string) => Promise<Response>) {
  let usedModel = models[0];
  let upstream = await call(usedModel);
  for (const next of models.slice(1)) {
    if (!RETRYABLE_LANE_STATUSES.has(upstream.status)) break;
    await upstream.body?.cancel();
    usedModel = next;
    upstream = await call(next);
  }
  return { upstream, usedModel };
}
