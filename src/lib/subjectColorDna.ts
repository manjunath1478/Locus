import { create } from 'zustand';
import { cacheBlob } from '@/lib/dexie';

const LS_KEY = 'locus:subject_dna_v1';
const BLOB_PATH = 'locus:subject_dna_v1';

export type SubjectColorTokenId =
  | 'cobalt'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'violet'
  | 'teal'
  | 'coral'
  | 'slate';

export interface SubjectColorPalette {
  id: SubjectColorTokenId;
  label: string;
  dotHex: string;
  lightBg: string;
  lightInk: string;
  lightBorder: string;
  darkBg: string;
  darkInk: string;
  darkBorder: string;
}

export const SUBJECT_COLOR_PALETTES: Record<SubjectColorTokenId, SubjectColorPalette> = {
  cobalt: {
    id: 'cobalt',
    label: 'Cobalt',
    dotHex: '#2563EB',
    lightBg: 'rgba(37, 99, 235, 0.10)',
    lightInk: '#1D4ED8',
    lightBorder: 'rgba(37, 99, 235, 0.25)',
    darkBg: 'rgba(59, 130, 246, 0.16)',
    darkInk: '#93C5FD',
    darkBorder: 'rgba(96, 165, 250, 0.34)',
  },
  emerald: {
    id: 'emerald',
    label: 'Emerald',
    dotHex: '#059669',
    lightBg: 'rgba(5, 150, 105, 0.10)',
    lightInk: '#047857',
    lightBorder: 'rgba(5, 150, 105, 0.25)',
    darkBg: 'rgba(16, 185, 129, 0.16)',
    darkInk: '#6EE7B7',
    darkBorder: 'rgba(52, 211, 153, 0.34)',
  },
  amber: {
    id: 'amber',
    label: 'Amber',
    dotHex: '#D97706',
    lightBg: 'rgba(217, 119, 6, 0.11)',
    lightInk: '#B45309',
    lightBorder: 'rgba(217, 119, 6, 0.26)',
    darkBg: 'rgba(245, 158, 11, 0.16)',
    darkInk: '#FCD34D',
    darkBorder: 'rgba(251, 191, 36, 0.34)',
  },
  rose: {
    id: 'rose',
    label: 'Rose',
    dotHex: '#E11D48',
    lightBg: 'rgba(225, 29, 72, 0.10)',
    lightInk: '#BE123C',
    lightBorder: 'rgba(225, 29, 72, 0.25)',
    darkBg: 'rgba(244, 63, 94, 0.16)',
    darkInk: '#FDA4AF',
    darkBorder: 'rgba(251, 113, 133, 0.34)',
  },
  violet: {
    id: 'violet',
    label: 'Violet',
    dotHex: '#7C3AED',
    lightBg: 'rgba(124, 58, 237, 0.10)',
    lightInk: '#6D28D9',
    lightBorder: 'rgba(124, 58, 237, 0.25)',
    darkBg: 'rgba(139, 92, 246, 0.16)',
    darkInk: '#C4B5FD',
    darkBorder: 'rgba(167, 139, 250, 0.34)',
  },
  teal: {
    id: 'teal',
    label: 'Teal',
    dotHex: '#0D9488',
    lightBg: 'rgba(13, 148, 136, 0.10)',
    lightInk: '#0F766E',
    lightBorder: 'rgba(13, 148, 136, 0.25)',
    darkBg: 'rgba(20, 184, 166, 0.16)',
    darkInk: '#5EEAD4',
    darkBorder: 'rgba(45, 212, 191, 0.34)',
  },
  coral: {
    id: 'coral',
    label: 'Coral',
    dotHex: '#EA580C',
    lightBg: 'rgba(234, 88, 12, 0.10)',
    lightInk: '#C2410C',
    lightBorder: 'rgba(234, 88, 12, 0.25)',
    darkBg: 'rgba(249, 115, 22, 0.16)',
    darkInk: '#FDBA74',
    darkBorder: 'rgba(251, 146, 60, 0.34)',
  },
  slate: {
    id: 'slate',
    label: 'Slate',
    dotHex: '#475569',
    lightBg: 'rgba(71, 85, 105, 0.10)',
    lightInk: '#334155',
    lightBorder: 'rgba(71, 85, 105, 0.24)',
    darkBg: 'rgba(148, 163, 184, 0.16)',
    darkInk: '#CBD5E1',
    darkBorder: 'rgba(203, 213, 225, 0.30)',
  },
} as const;

const TOKEN_ORDER: readonly SubjectColorTokenId[] = [
  'cobalt',
  'emerald',
  'amber',
  'rose',
  'violet',
  'teal',
  'coral',
  'slate',
];

export function hashSubjectToken(subjectName: string): SubjectColorTokenId {
  const clean = subjectName.trim().toLowerCase();
  if (!clean) return 'cobalt';
  let h = 2166136261;
  for (let i = 0; i < clean.length; i += 1) {
    h ^= clean.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return TOKEN_ORDER[Math.abs(h) % TOKEN_ORDER.length] ?? 'cobalt';
}

function loadMap(): Record<string, SubjectColorTokenId> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, SubjectColorTokenId>) : {};
  } catch {
    return {};
  }
}

export interface SubjectColorStore {
  bySubject: Record<string, SubjectColorTokenId>;
  setSubjectColor: (subjectName: string, token: SubjectColorTokenId) => void;
  getPaletteForSubject: (subjectName: string) => SubjectColorPalette;
}

export const useSubjectColorStore = create<SubjectColorStore>((set, get) => ({
  bySubject: loadMap(),

  setSubjectColor: (subjectName, token) => {
    const key = subjectName.trim().toLowerCase();
    if (!key) return;
    const next = { ...get().bySubject, [key]: token };
    set({ bySubject: next });
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LS_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
    }
    void cacheBlob(
      BLOB_PATH,
      new Blob([JSON.stringify(next)], { type: 'application/json' }),
      'application/json',
    ).catch(() => undefined);
  },

  getPaletteForSubject: (subjectName) => {
    const key = subjectName.trim().toLowerCase();
    const token = (key && get().bySubject[key]) || hashSubjectToken(subjectName);
    return SUBJECT_COLOR_PALETTES[token] ?? SUBJECT_COLOR_PALETTES.cobalt;
  },
}));
