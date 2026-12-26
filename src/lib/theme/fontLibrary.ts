import { offlineDb } from '@/lib/dexie';
import type { FontApplyScope, TextScalePreset } from '@/types/database';

export type FontCategoryId =
  | 'apple-sans'
  | 'coding-mono'
  | 'editorial-serif'
  | 'handwritten'
  | 'ultra-readable';

export interface FontCategoryMeta {
  id: FontCategoryId;
  label: string;
  description: string;
}

export interface CuratedFontDefinition {
  id: string;
  name: string;
  category: FontCategoryId;
  cssFamily: string;
  monoCssFamily?: string;
  googleFontsQuery: string;
  badge?: string;
  note: string;
}

export const FONT_CATEGORIES: readonly FontCategoryMeta[] = [
  {
    id: 'apple-sans',
    label: 'Apple & Clean Sans',
    description: 'Crisp, neutral UI & lecture geometry',
  },
  {
    id: 'coding-mono',
    label: 'Coding & Mono Study',
    description: 'Tabular precision for code, algorithms & math',
  },
  {
    id: 'editorial-serif',
    label: 'Editorial & Textbook Serif',
    description: 'Long-form textbook comfort for deep reading',
  },
  {
    id: 'handwritten',
    label: 'Handwritten & Notebook',
    description: 'Warm ink feel for notes, flashcards & stickies',
  },
  {
    id: 'ultra-readable',
    label: 'Ultra-Readable / Focus',
    description: 'High-legibility letterforms to reduce eye strain',
  },
];

export const CURATED_FONTS: readonly CuratedFontDefinition[] = [
  // 1. Apple & Clean Sans (4)
  {
    id: 'sf-inter',
    name: 'SF Pro / Inter',
    category: 'apple-sans',
    cssFamily:
      '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Inter", system-ui, sans-serif',
    googleFontsQuery: 'Inter:wght@400;500;600;700',
    badge: 'Default',
    note: 'Apple-native geometric clarity',
  },
  {
    id: 'plus-jakarta-sans',
    name: 'Plus Jakarta Sans',
    category: 'apple-sans',
    cssFamily: '"Plus Jakarta Sans", -apple-system, system-ui, sans-serif',
    googleFontsQuery: 'Plus+Jakarta+Sans:wght@400;500;600;700',
    note: 'Balanced modern studio sans',
  },
  {
    id: 'dm-sans',
    name: 'DM Sans',
    category: 'apple-sans',
    cssFamily: '"DM Sans", -apple-system, system-ui, sans-serif',
    googleFontsQuery: 'DM+Sans:ital,opsz,wght@0,9..40,400..700;1,9..40,400',
    note: 'Low-contrast optical precision',
  },
  {
    id: 'outfit',
    name: 'Outfit',
    category: 'apple-sans',
    cssFamily: '"Outfit", -apple-system, system-ui, sans-serif',
    googleFontsQuery: 'Outfit:wght@400;500;600;700',
    note: 'Clean friendly geometric curves',
  },

  // 2. Coding & Mono Study (4)
  {
    id: 'geist',
    name: 'Geist Sans + Geist Mono',
    category: 'coding-mono',
    cssFamily: '"Geist", -apple-system, system-ui, sans-serif',
    monoCssFamily: '"Geist Mono", ui-monospace, SFMono-Regular, monospace',
    googleFontsQuery:
      'Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500;600',
    note: 'Developer-first paired sans & mono',
  },
  {
    id: 'jetbrains-mono',
    name: 'JetBrains Mono',
    category: 'coding-mono',
    cssFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
    monoCssFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
    googleFontsQuery: 'JetBrains+Mono:wght@400;500;600;700',
    note: 'Tall x-height code & formula clarity',
  },
  {
    id: 'ibm-plex-mono',
    name: 'IBM Plex Mono',
    category: 'coding-mono',
    cssFamily: '"IBM Plex Mono", ui-monospace, SFMono-Regular, monospace',
    monoCssFamily: '"IBM Plex Mono", ui-monospace, SFMono-Regular, monospace',
    googleFontsQuery: 'IBM+Plex+Mono:wght@400;500;600;700',
    note: 'Engineered technical monospace',
  },
  {
    id: 'fira-code',
    name: 'Fira Code',
    category: 'coding-mono',
    cssFamily: '"Fira Code", ui-monospace, SFMono-Regular, monospace',
    monoCssFamily: '"Fira Code", ui-monospace, SFMono-Regular, monospace',
    googleFontsQuery: 'Fira+Code:wght@400;500;600;700',
    note: 'Readable ligature-ready coding mono',
  },

  // 3. Editorial & Textbook Serif (4)
  {
    id: 'source-serif-4',
    name: 'Source Serif 4',
    category: 'editorial-serif',
    cssFamily: '"Source Serif 4", Georgia, Cambria, serif',
    googleFontsQuery: 'Source+Serif+4:ital,opsz,wght@0,8..60,400..700;1,8..60,400',
    note: 'Academic textbook elegance',
  },
  {
    id: 'newsreader',
    name: 'Newsreader',
    category: 'editorial-serif',
    cssFamily: '"Newsreader", Georgia, Cambria, serif',
    googleFontsQuery: 'Newsreader:ital,opsz,wght@0,6..72,400..600;1,6..72,400',
    note: 'Optical editorial reading serif',
  },
  {
    id: 'merriweather',
    name: 'Merriweather',
    category: 'editorial-serif',
    cssFamily: '"Merriweather", Georgia, Cambria, serif',
    googleFontsQuery: 'Merriweather:ital,wght@0,400;0,700;1,400',
    note: 'Sturdy screen-optimized serif',
  },
  {
    id: 'lora',
    name: 'Lora',
    category: 'editorial-serif',
    cssFamily: '"Lora", Georgia, Cambria, serif',
    googleFontsQuery: 'Lora:ital,wght@0,400..700;1,400..600',
    note: 'Warm literary essay calligraphy',
  },

  // 4. Handwritten & Notebook (4)
  {
    id: 'patrick-hand',
    name: 'Patrick Hand',
    category: 'handwritten',
    cssFamily: '"Patrick Hand", cursive, sans-serif',
    googleFontsQuery: 'Patrick+Hand',
    note: 'Neat pen-on-paper margin notes',
  },
  {
    id: 'kalam',
    name: 'Kalam',
    category: 'handwritten',
    cssFamily: '"Kalam", cursive, sans-serif',
    googleFontsQuery: 'Kalam:wght@400;700',
    badge: 'Devanagari + EN',
    note: 'Great Devanagari/Hindi + English handwriting',
  },
  {
    id: 'caveat',
    name: 'Caveat',
    category: 'handwritten',
    cssFamily: '"Caveat", cursive, sans-serif',
    googleFontsQuery: 'Caveat:wght@500;600;700',
    note: 'Expressive sticky-note brush flow',
  },
  {
    id: 'architects-daughter',
    name: 'Architects Daughter',
    category: 'handwritten',
    cssFamily: '"Architects Daughter", cursive, sans-serif',
    googleFontsQuery: 'Architects+Daughter',
    note: 'Clean architectural blueprint lettering',
  },

  // 5. Ultra-Readable / Focus (2)
  {
    id: 'lexend',
    name: 'Lexend',
    category: 'ultra-readable',
    cssFamily: '"Lexend", -apple-system, system-ui, sans-serif',
    googleFontsQuery: 'Lexend:wght@400;500;600;700',
    note: 'Scientifically tuned reading fluency',
  },
  {
    id: 'atkinson-hyperlegible',
    name: 'Atkinson Hyperlegible',
    category: 'ultra-readable',
    cssFamily: '"Atkinson Hyperlegible", -apple-system, system-ui, sans-serif',
    googleFontsQuery: 'Atkinson+Hyperlegible:ital,wght@0,400;0,700;1,400',
    note: 'Unambiguous glyphs (I / l / 1, O / 0)',
  },
];

export const TEXT_SCALE_OPTIONS: ReadonlyArray<{
  id: TextScalePreset;
  label: string;
  shortLabel: string;
  pctLabel: string;
  factor: number;
}> = [
  {
    id: 'compact',
    label: 'Compact (94%)',
    shortLabel: 'Compact',
    pctLabel: '94%',
    factor: 0.94,
  },
  {
    id: 'default',
    label: 'Default (100%)',
    shortLabel: 'Default',
    pctLabel: '100%',
    factor: 1,
  },
  {
    id: 'comfortable',
    label: 'Comfortable (108%)',
    shortLabel: 'Comfortable',
    pctLabel: '108%',
    factor: 1.08,
  },
];

export const FONT_SCOPE_OPTIONS: ReadonlyArray<{
  id: FontApplyScope;
  label: string;
  description: string;
}> = [
  {
    id: 'entire',
    label: 'Entire Website',
    description: 'Applies across navigation, cards, controls, and reading panes',
  },
  {
    id: 'reading',
    label: 'Notes & Reading Only',
    description: 'Applies to Notes, Flashcards, Stickies & AI panes; keeps UI crisp',
  },
];

const FONT_MAP = new Map<string, CuratedFontDefinition>(
  CURATED_FONTS.map((f) => [f.id, f]),
);

const loadedFontIds = new Set<string>();

export function getFontById(fontId: string | null | undefined): CuratedFontDefinition {
  if (fontId && FONT_MAP.has(fontId)) {
    return FONT_MAP.get(fontId)!;
  }
  return CURATED_FONTS[0];
}

export function resolveTextScaleFactor(preset: TextScalePreset | string | null | undefined): number {
  const match = TEXT_SCALE_OPTIONS.find((opt) => opt.id === preset);
  return match ? match.factor : 1;
}

export function buildGoogleFontStylesheetUrl(font: CuratedFontDefinition): string {
  return `https://fonts.googleapis.com/css2?family=${font.googleFontsQuery}&display=swap`;
}

/**
 * Lazily injects a single `<link rel="stylesheet">` for the requested font ID
 * when previewed or selected — zero initial bundle/network bloat.
 */
export function loadFontFamily(fontId: string): CuratedFontDefinition {
  const font = getFontById(fontId);
  if (typeof document === 'undefined') {
    return font;
  }
  if (loadedFontIds.has(font.id)) {
    return font;
  }
  const linkId = `locus-google-font-${font.id}`;
  if (document.getElementById(linkId)) {
    loadedFontIds.add(font.id);
    return font;
  }
  const link = document.createElement('link');
  link.id = linkId;
  link.rel = 'stylesheet';
  link.href = buildGoogleFontStylesheetUrl(font);
  link.crossOrigin = 'anonymous';
  document.head.appendChild(link);
  loadedFontIds.add(font.id);
  return font;
}

const DEXIE_FONT_PREFS_KEY = 'locus:font_prefs_v1';

export interface PersistedFontPrefsPayload {
  fontId: string;
  fontScope: FontApplyScope;
  textScale: TextScalePreset;
}

export async function saveFontPrefsToDexie(
  payload: PersistedFontPrefsPayload,
): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const json = JSON.stringify(payload);
    await offlineDb.blobs.put({
      storagePath: DEXIE_FONT_PREFS_KEY,
      blob: new Blob([json], { type: 'application/json' }),
      mimeType: 'application/json',
      sizeBytes: json.length,
      cachedAt: Date.now(),
    });
  } catch {
    // Non-fatal offline preference mirror
  }
}

export async function loadFontPrefsFromDexie(): Promise<PersistedFontPrefsPayload | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const rec = await offlineDb.blobs.get(DEXIE_FONT_PREFS_KEY);
    if (!rec?.blob) return null;
    const text = await rec.blob.text();
    const parsed = JSON.parse(text) as Partial<PersistedFontPrefsPayload>;
    if (!parsed || typeof parsed !== 'object') return null;
    const font = getFontById(parsed.fontId);
    const fontScope: FontApplyScope =
      parsed.fontScope === 'reading' ? 'reading' : 'entire';
    const textScale: TextScalePreset =
      parsed.textScale === 'compact' || parsed.textScale === 'comfortable'
        ? parsed.textScale
        : 'default';
    return {
      fontId: font.id,
      fontScope,
      textScale,
    };
  } catch {
    return null;
  }
}
