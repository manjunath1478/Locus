declare const Deno: {
  env: { get(name: string): string | undefined };
};

export interface FreeLlmConfig {
  baseUrl: string;
  apiKey: string;
}

/**
 * Reads FreeLLMAPI gateway settings from Supabase Edge Function secrets.
 * Accepts either `https://host` or `https://host/v1` and normalizes to `.../v1`.
 */
export function getFreeLlmConfig(): FreeLlmConfig | null {
  const rawUrl = Deno.env.get('FREELLMAPI_BASE_URL')?.trim();
  const apiKey = Deno.env.get('FREELLMAPI_API_KEY')?.trim();
  if (!rawUrl || !apiKey) return null;
  const trimmed = rawUrl.replace(/\/+$/, '');
  const baseUrl = /\/v1$/i.test(trimmed) ? trimmed : `${trimmed}/v1`;
  return { baseUrl, apiKey };
}

export function resolveFreeLlmModel(opts: {
  mode?: string;
  voice?: boolean;
  hasVision?: boolean;
}): string {
  if (opts.hasVision) {
    return Deno.env.get('FREELLMAPI_VISION_MODEL')?.trim() || 'auto:vision';
  }
  if (opts.mode === 'coding') {
    return Deno.env.get('FREELLMAPI_CODING_MODEL')?.trim() || 'auto:coding';
  }
  if (opts.voice || opts.mode === 'fast') {
    return Deno.env.get('FREELLMAPI_VOICE_MODEL')?.trim() || 'auto';
  }
  if (opts.mode === 'deep') {
    return Deno.env.get('FREELLMAPI_DEEP_MODEL')?.trim() || 'auto';
  }
  return Deno.env.get('FREELLMAPI_DEFAULT_MODEL')?.trim() || 'auto';
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}
