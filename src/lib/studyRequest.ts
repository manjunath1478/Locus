import { useAuthStore } from '@/stores/useAuthStore';

// Only a click in this tab can authorize one request. Shared URLs never send prompts.
let pending: { token: string; text: string; owner?: string; expires: number } | undefined;
export function queueStudyRequest(text: string) {
  const token = 'study-action-' + crypto.randomUUID();
  pending = { token, text, owner: useAuthStore.getState().user?.id, expires: Date.now() + 60000 };
  return token;
}

export function takeStudyRequest(token: string) {
  const current = pending;
  if (!current || current.token !== token) return;
  pending = undefined;
  if (current.owner === useAuthStore.getState().user?.id && Date.now() < current.expires) {
    return current.text;
  }
}
