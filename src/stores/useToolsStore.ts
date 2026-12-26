import { isUuidString } from '@/lib/qaRules';
import { create } from 'zustand';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/useAuthStore';
import { safeJsonParse } from '@/lib/utils';
import type { Json, ToolType } from '@/types/database';

const TOOLS_STORAGE_KEY = 'locus_tools_data_v1';

function makeToolKey(workspaceId: string, toolType: ToolType): string {
  return `${workspaceId}::${toolType}`;
}

function loadCachedTools(): Record<string, Json> {
  if (typeof window === 'undefined') return {};
  try {
    return safeJsonParse<Record<string, Json>>(
      window.localStorage.getItem(TOOLS_STORAGE_KEY),
      {},
    );
  } catch {
    return {};
  }
}

function saveCachedTools(map: Record<string, Json>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TOOLS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota restrictions
  }
}

interface ToolsState {
  payloadsByKey: Record<string, Json>;
  ownerUserId: string | null;
  isDemoMode: boolean;
  isLoaded: boolean;
  loadToolsData: (userId: string, isDemoMode: boolean) => Promise<void>;
  getToolPayload: <T>(workspaceId: string, toolType: ToolType, fallback: T) => T;
  saveToolPayload: (workspaceId: string, toolType: ToolType, payload: Json) => Promise<void>;
}

export const useToolsStore = create<ToolsState>((set, get) => ({
  payloadsByKey: loadCachedTools(),
  ownerUserId: null,
  isDemoMode: false,
  isLoaded: false,

  loadToolsData: async (userId, isDemoMode) => {
    const cached = loadCachedTools();
    if (!isSupabaseConfigured || isDemoMode || !isUuidString(userId)) {
      set({
        payloadsByKey: cached,
        ownerUserId: userId,
        isDemoMode: true,
        isLoaded: true,
      });
      return;
    }

    const { data, error } = await supabase.from('tools_data').select('*').eq('user_id', userId);

    if (error || !data) {
      set({
        payloadsByKey: cached,
        ownerUserId: userId,
        isDemoMode: Boolean(error),
        isLoaded: true,
      });
      return;
    }

    const merged: Record<string, Json> = { ...cached };
    for (const row of data) {
      merged[makeToolKey(row.workspace_id, row.tool_type)] = row.payload_json;
    }
    saveCachedTools(merged);

    set({
      payloadsByKey: merged,
      ownerUserId: userId,
      isDemoMode: false,
      isLoaded: true,
    });
  },

  getToolPayload: <T>(workspaceId: string, toolType: ToolType, fallback: T): T => {
    const resolvedWs = workspaceId === 'all' ? 'ws-exam' : workspaceId;
    const raw = get().payloadsByKey[makeToolKey(resolvedWs, toolType)];
    if (raw === undefined || raw === null) {
      return fallback;
    }
    return raw as unknown as T;
  },

  saveToolPayload: async (workspaceId, toolType, payload) => {
    const resolvedWs = workspaceId === 'all' ? 'ws-exam' : workspaceId;
    const key = makeToolKey(resolvedWs, toolType);
    const nextMap = {
      ...get().payloadsByKey,
      [key]: payload,
    };

    set({ payloadsByKey: nextMap });
    saveCachedTools(nextMap);

    const state = get();
    if (
      isSupabaseConfigured &&
      !state.isDemoMode &&
      !useAuthStore.getState().isDemoMode &&
      state.ownerUserId &&
      isUuidString(state.ownerUserId) &&
      toolType !== 'habits' &&
      isUuidString(resolvedWs)
    ) {
      try {
        await supabase.from('tools_data').upsert(
          {
            user_id: state.ownerUserId,
            workspace_id: resolvedWs,
            tool_type: toolType,
            payload_json: payload,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,workspace_id,tool_type' },
        );
      } catch {
        // Non-blocking sync fallback
      }
    }
  },
}));
