export type LumiBridgeEventMap = {
  'player:play': Record<string, never>;
  'player:pause': Record<string, never>;
  'player:seek': { seconds?: number; deltaSec?: number };
  'player:setSpeed': { rate: number };
  'player:bookmark': { note: string; timestampSec?: number };
  'player:toggleCodeAlong': { open?: boolean };
  'player:nextLesson': Record<string, never>;
  'code:loadLanguage': { language: string };
  'code:switchMode': { mode: 'compiler' | 'livecodes' | 'monaco' | 'codemirror' };
  'code:loadStarter': { language?: string };
  'code:run': Record<string, never>;
  'mindmap:addNode': { label: string; parentQuery?: string; parentId?: string };
  'mindmap:focusNode': { query: string };
  'mindmap:fitView': Record<string, never>;
  'focus:toggleZen': { zen?: boolean };
  'sticky:refresh': Record<string, never>;
  'ui:openCmdK': Record<string, never>;
  'ai:setLane': { lane: 'fast' | 'deep' | 'standard' };
  'ai:selectProject': { projectId: string };
};

export type LumiBridgeEventName = keyof LumiBridgeEventMap;

type Handler<K extends LumiBridgeEventName> = (
  payload: LumiBridgeEventMap[K],
) => boolean | void | Promise<boolean | void>;

const listeners = new Map<LumiBridgeEventName, Set<Handler<LumiBridgeEventName>>>();

export function subscribeLumiBridge<K extends LumiBridgeEventName>(
  event: K,
  handler: Handler<K>,
): () => void {
  let set = listeners.get(event);
  if (!set) {
    set = new Set();
    listeners.set(event, set);
  }
  const wrapped = handler as Handler<LumiBridgeEventName>;
  set.add(wrapped);
  return () => {
    set?.delete(wrapped);
    if (set && set.size === 0) {
      listeners.delete(event);
    }
  };
}

export async function emitLumiBridge<K extends LumiBridgeEventName>(
  event: K,
  payload: LumiBridgeEventMap[K],
): Promise<{ delivered: number; acknowledged: boolean }> {
  const set = listeners.get(event);
  if (!set || set.size === 0) {
    return { delivered: 0, acknowledged: false };
  }
  let delivered = 0;
  let acknowledged = false;
  for (const fn of Array.from(set)) {
    delivered += 1;
    try {
      const result = await fn(payload);
      if (result !== false) {
        acknowledged = true;
      }
    } catch {
      // keep dispatching to remaining listeners
    }
  }
  return { delivered, acknowledged };
}

export function hasLumiBridgeListeners(event: LumiBridgeEventName): boolean {
  const set = listeners.get(event);
  return Boolean(set && set.size > 0);
}

const activeHighlights = new WeakMap<HTMLElement, number>();

function applyAuraClass(el: HTMLElement): void {
  const prevTimer = activeHighlights.get(el);
  if (prevTimer) {
    window.clearTimeout(prevTimer);
  }
  el.classList.remove('lumi-aura-highlight');
  // Force reflow so repeating highlights replay cleanly
  void el.offsetWidth;
  el.classList.add('lumi-aura-highlight');
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const timer = window.setTimeout(() => {
    el.classList.remove('lumi-aura-highlight');
    activeHighlights.delete(el);
  }, 1800);
  activeHighlights.set(el, timer);
}

/**
 * Waits one animation frame (plus brief retries across lazy route transitions),
 * scrolls the `[data-lumi-id="<targetId>"]` element into center, and pulses
 * `.lumi-aura-highlight` for 1.8s.
 */
export function highlightLumiTarget(targetId: string, maxAttempts = 12): void {
  if (typeof document === 'undefined' || !targetId) return;
  const escaped =
    typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
      ? CSS.escape(targetId)
      : targetId.replace(/"/g, '\\"');
  const selector = `[data-lumi-id="${escaped}"]`;

  let attempts = 0;
  const tryFind = () => {
    attempts += 1;
    const el = document.querySelector<HTMLElement>(selector);
    if (el) {
      applyAuraClass(el);
      return;
    }
    if (attempts < maxAttempts) {
      window.setTimeout(() => {
        window.requestAnimationFrame(tryFind);
      }, 60);
    }
  };

  window.requestAnimationFrame(tryFind);
}
