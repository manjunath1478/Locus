export type LumiVoiceLangKey = 'en' | 'hinglish' | 'kanglish' | 'hi' | 'kn';

export function lane(
  body: { mode?: string; voice?: boolean; voiceLang?: LumiVoiceLangKey; max_tokens?: number },
  env: (key: string) => string | undefined,
) {
  const fast = Boolean(body.voice || body.mode === 'fast');
  const deep = !fast && body.mode === 'deep';
  const gemmaExplicit = body.mode === 'gemma';
  const nativeVoice = Boolean(body.voice && (body.voiceLang === 'hi' || body.voiceLang === 'kn'));

  const standard = env('NVIDIA_MODEL')?.trim() || 'nvidia/nemotron-3.5-super-vl-120b-a12b';
  const gemma = env('NVIDIA_FALLBACK_MODEL')?.trim() || 'google/gemma-4-31b-it';
  const lightning = env('NVIDIA_FAST_MODEL')?.trim() || 'nvidia/nemotron-3.5-lightning-30b-a3b';

  const primary =
    nativeVoice || gemmaExplicit
      ? gemma
      : fast
        ? lightning
        : deep
          ? env('NVIDIA_DEEP_MODEL')?.trim() || 'nvidia/nemotron-3-ultra-550b-a55b'
          : standard;

  return {
    fast,
    tokens: body.max_tokens ?? (deep ? 16384 : 8192),
    models:
      nativeVoice || gemmaExplicit
        ? [...new Set([gemma, standard])]
        : [...new Set([primary, standard, gemma])],
  };
}

export async function requestLane(models: string[], call: (id: string) => Promise<Response>) {
  let usedModel = models[0],
    upstream = await call(usedModel);
  for (const next of models.slice(1)) {
    if (![404, 410, 503].includes(upstream.status)) break;
    await upstream.body?.cancel();
    usedModel = next;
    upstream = await call(next);
  }
  return { upstream, usedModel };
}
