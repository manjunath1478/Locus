import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AiRunMeta, Dna } from '@/lib/local-ai/types';

interface AiState {
  learningStyleDna: Dna;
  running: number;
  lastRunMeta?: AiRunMeta;
  setLearningStyle: (learningStyleDna: Dna) => void;
}

export const useAiStore = create<AiState>()(
  persist(
    (set) => ({
      learningStyleDna: 'exam',
      running: 0,
      setLearningStyle: (learningStyleDna) => set({ learningStyleDna }),
    }),
    { name: 'locus-ai-preferences', partialize: (state) => ({ learningStyleDna: state.learningStyleDna }) },
  ),
);

export function recordAiRun(meta: AiRunMeta) {
  useAiStore.setState({ lastRunMeta: meta });
}

export function startAiRun() {
  useAiStore.setState((state) => ({ running: state.running + 1 }));
  return () => useAiStore.setState((state) => ({ running: Math.max(0, state.running - 1) }));
}
