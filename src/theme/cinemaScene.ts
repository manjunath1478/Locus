/**
 * Cinema Theme Engine — Scene Recipe schema, 1-click local canvas palette extraction,
 * unified master AI prompt builder, and per-page visibility routing.
 * 100% local, zero video loops, zero external API dependencies (₹0/month).
 */

export type CinemaFxPreset =
  | 'none'
  | 'embers'
  | 'rain'
  | 'snow'
  | 'stars'
  | 'dust'
  | 'petals'
  | 'aurora'
  | 'scanlines';

export type CinemaDesktopAnchor =
  | 'right'
  | 'left'
  | 'bottom-right'
  | 'bottom-left'
  | 'center';

export type CinemaMobileAnchor =
  | 'bottom-right'
  | 'top-right'
  | 'bottom-center'
  | 'hidden';

export type CinemaPageKey =
  | 'home'
  | 'focus'
  | 'batches'
  | 'library'
  | 'tasks'
  | 'ai'
  | 'pdf'
  | 'player'
  | 'code'
  | 'settings';

export type CinemaFocusReaction = 'calm' | 'pulse' | 'embers-boost';

export interface CinemaSceneRecipe {
  version: 1;
  fx: CinemaFxPreset;
  fxColor: string;
  fxSecondaryColor?: string;
  fxDensity: number;
  fxSpeed: number;
  tintHex: string;
  scrimOpacity: number;
  parallaxStrength: number;
  mobileTiltEnabled: boolean;
  characterDesktopAnchor: CinemaDesktopAnchor;
  characterMobileAnchor: CinemaMobileAnchor;
  characterScale: number;
  characterOpacity: number;
  focusReaction: CinemaFocusReaction;
  pageVisibility: Record<CinemaPageKey, boolean>;
}

export const CINEMA_FX_PRESETS: readonly { id: CinemaFxPreset; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'embers', label: 'Embers' },
  { id: 'stars', label: 'Stars' },
  { id: 'rain', label: 'Rain' },
  { id: 'snow', label: 'Snow' },
  { id: 'dust', label: 'Light Dust' },
  { id: 'petals', label: 'Petals' },
  { id: 'aurora', label: 'Aurora' },
  { id: 'scanlines', label: 'Scanlines' },
] as const;

export const CINEMA_DESKTOP_ANCHORS: readonly { id: CinemaDesktopAnchor; label: string }[] = [
  { id: 'bottom-right', label: 'Bottom Right' },
  { id: 'right', label: 'Right' },
  { id: 'bottom-left', label: 'Bottom Left' },
  { id: 'left', label: 'Left' },
  { id: 'center', label: 'Center' },
] as const;

export const CINEMA_MOBILE_ANCHORS: readonly { id: CinemaMobileAnchor; label: string }[] = [
  { id: 'bottom-right', label: 'Bottom Right' },
  { id: 'top-right', label: 'Top Right' },
  { id: 'bottom-center', label: 'Bottom Center' },
  { id: 'hidden', label: 'Hidden on Mobile' },
] as const;

export const CINEMA_PAGE_META: readonly { key: CinemaPageKey; label: string; defaultOn: boolean }[] = [
  { key: 'home', label: 'Home', defaultOn: true },
  { key: 'focus', label: 'Focus', defaultOn: true },
  { key: 'batches', label: 'Batches', defaultOn: true },
  { key: 'library', label: 'Library', defaultOn: true },
  { key: 'tasks', label: 'Tasks & Planner', defaultOn: true },
  { key: 'ai', label: 'AI Studio', defaultOn: true },
  { key: 'pdf', label: 'PDF Studio', defaultOn: false },
  { key: 'player', label: 'Video Player', defaultOn: false },
  { key: 'code', label: 'Code Studio', defaultOn: false },
  { key: 'settings', label: 'Settings', defaultOn: false },
] as const;

export const DEFAULT_CINEMA_PAGE_VISIBILITY: Record<CinemaPageKey, boolean> = {
  home: true,
  focus: true,
  batches: true,
  library: true,
  tasks: true,
  ai: true,
  pdf: false,
  player: false,
  code: false,
  settings: false,
};

export const DEFAULT_CINEMA_SCENE_RECIPE: CinemaSceneRecipe = {
  version: 1,
  fx: 'dust',
  fxColor: '#38BDF8',
  fxSecondaryColor: '#F59E0B',
  fxDensity: 0.75,
  fxSpeed: 0.7,
  tintHex: '#050811',
  scrimOpacity: 0.52,
  parallaxStrength: 14,
  mobileTiltEnabled: true,
  characterDesktopAnchor: 'bottom-right',
  characterMobileAnchor: 'bottom-right',
  characterScale: 0.95,
  characterOpacity: 0.85,
  focusReaction: 'calm',
  pageVisibility: { ...DEFAULT_CINEMA_PAGE_VISIBILITY },
};

const VALID_FX = new Set<string>(CINEMA_FX_PRESETS.map((p) => p.id));
const VALID_DESKTOP_ANCHORS = new Set<string>(CINEMA_DESKTOP_ANCHORS.map((a) => a.id));
const VALID_MOBILE_ANCHORS = new Set<string>(CINEMA_MOBILE_ANCHORS.map((a) => a.id));

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function normalizeHex(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) return `#${trimmed.toUpperCase()}`;
  return fallback;
}

export function normalizeCinemaSceneRecipe(
  raw: Partial<CinemaSceneRecipe> | null | undefined,
  fallbackPrimary = '#38BDF8',
  fallbackSecondary = '#F59E0B',
): CinemaSceneRecipe {
  const base: CinemaSceneRecipe = {
    ...DEFAULT_CINEMA_SCENE_RECIPE,
    fxColor: normalizeHex(fallbackPrimary, '#38BDF8'),
    fxSecondaryColor: normalizeHex(fallbackSecondary, '#F59E0B'),
    pageVisibility: { ...DEFAULT_CINEMA_PAGE_VISIBILITY },
  };
  if (!raw || typeof raw !== 'object') return base;

  const vis: Record<CinemaPageKey, boolean> = { ...DEFAULT_CINEMA_PAGE_VISIBILITY };
  if (raw.pageVisibility && typeof raw.pageVisibility === 'object') {
    for (const item of CINEMA_PAGE_META) {
      const candidate = (raw.pageVisibility as Record<string, unknown>)[item.key];
      if (typeof candidate === 'boolean') {
        vis[item.key] = candidate;
      }
    }
  }

  return {
    version: 1,
    fx: typeof raw.fx === 'string' && VALID_FX.has(raw.fx) ? (raw.fx as CinemaFxPreset) : base.fx,
    fxColor: normalizeHex(raw.fxColor, base.fxColor),
    fxSecondaryColor: normalizeHex(raw.fxSecondaryColor, base.fxSecondaryColor ?? '#F59E0B'),
    fxDensity: clampNum(raw.fxDensity, 0.15, 1.5, base.fxDensity),
    fxSpeed: clampNum(raw.fxSpeed, 0.15, 1.6, base.fxSpeed),
    tintHex: normalizeHex(raw.tintHex, base.tintHex),
    scrimOpacity: clampNum(raw.scrimOpacity, 0.15, 0.88, base.scrimOpacity),
    parallaxStrength: clampNum(raw.parallaxStrength, 0, 26, base.parallaxStrength),
    mobileTiltEnabled:
      typeof raw.mobileTiltEnabled === 'boolean' ? raw.mobileTiltEnabled : true,
    characterDesktopAnchor:
      typeof raw.characterDesktopAnchor === 'string' &&
      VALID_DESKTOP_ANCHORS.has(raw.characterDesktopAnchor)
        ? (raw.characterDesktopAnchor as CinemaDesktopAnchor)
        : base.characterDesktopAnchor,
    characterMobileAnchor:
      typeof raw.characterMobileAnchor === 'string' &&
      VALID_MOBILE_ANCHORS.has(raw.characterMobileAnchor)
        ? (raw.characterMobileAnchor as CinemaMobileAnchor)
        : base.characterMobileAnchor,
    characterScale: clampNum(raw.characterScale, 0.5, 1.4, base.characterScale),
    characterOpacity: clampNum(raw.characterOpacity, 0.2, 1, base.characterOpacity),
    focusReaction:
      raw.focusReaction === 'pulse' || raw.focusReaction === 'embers-boost'
        ? raw.focusReaction
        : 'calm',
    pageVisibility: vis,
  };
}

/**
 * Parses a pasted JSON Scene Recipe (tolerates markdown code fences and extracts
 * optional primaryHex/secondaryHex if the AI included them in the JSON block).
 */
export function parseCinemaSceneRecipeInput(
  rawText: string,
  fallbackPrimary = '#38BDF8',
  fallbackSecondary = '#F59E0B',
): {
  recipe: CinemaSceneRecipe | null;
  primaryHex?: string;
  secondaryHex?: string;
  error?: string;
} {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) {
    return { recipe: null, error: 'Paste a JSON scene recipe first.' };
  }
  try {
    const startIdx = cleaned.indexOf('{');
    const endIdx = cleaned.lastIndexOf('}');
    const slice = startIdx >= 0 && endIdx > startIdx ? cleaned.slice(startIdx, endIdx + 1) : cleaned;
    const parsed = JSON.parse(slice) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { recipe: null, error: 'Scene recipe must be a JSON object.' };
    }
    const primaryHex =
      typeof parsed.primaryHex === 'string' && /^#?[0-9a-fA-F]{6}$/.test(parsed.primaryHex.trim())
        ? normalizeHex(parsed.primaryHex, fallbackPrimary)
        : undefined;
    const secondaryHex =
      typeof parsed.secondaryHex === 'string' && /^#?[0-9a-fA-F]{6}$/.test(parsed.secondaryHex.trim())
        ? normalizeHex(parsed.secondaryHex, fallbackSecondary)
        : undefined;
    const recipe = normalizeCinemaSceneRecipe(
      parsed as Partial<CinemaSceneRecipe>,
      primaryHex ?? fallbackPrimary,
      secondaryHex ?? fallbackSecondary,
    );
    return { recipe, primaryHex, secondaryHex };
  } catch {
    return {
      recipe: null,
      error: 'Could not parse JSON. Check for trailing commas or missing quotes.',
    };
  }
}

/**
 * Parses pasted hex strings or small palette snippets (e.g. "#38BDF8, #F59E0B" or JSON).
 */
export function parsePastedHexPalette(
  rawText: string,
): { primaryHex?: string; secondaryHex?: string; tintHex?: string } | null {
  const matches = rawText.match(/#[0-9a-fA-F]{6}\b/g);
  if (!matches || matches.length === 0) return null;
  const unique: string[] = [];
  for (const hex of matches) {
    const up = hex.toUpperCase();
    if (!unique.includes(up)) unique.push(up);
  }
  return {
    primaryHex: unique[0],
    secondaryHex: unique[1],
    tintHex: unique[2],
  };
}

/**
 * 1-Click local <canvas> dominant palette extractor from uploaded icon blobs.
 * Samples icons at 48x48, skips transparent/near-white/near-black pixels, and returns
 * the two most distinct vibrant accent colors at ₹0 cost.
 */
export async function extractPaletteFromIconBlobs(
  blobs: Blob[],
): Promise<{ primaryHex: string; secondaryHex: string } | null> {
  if (typeof document === 'undefined' || blobs.length === 0) return null;

  const sampleList = blobs.slice(0, 12);
  const buckets = new Map<
    number,
    { rSum: number; gSum: number; bSum: number; weight: number; hue: number }
  >();

  const loadImg = (blob: Blob): Promise<HTMLImageElement | null> =>
    new Promise((resolve) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });

  const canvas = document.createElement('canvas');
  canvas.width = 48;
  canvas.height = 48;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  for (const blob of sampleList) {
    const img = await loadImg(blob);
    if (!img) continue;
    ctx.clearRect(0, 0, 48, 48);
    ctx.drawImage(img, 0, 0, 48, 48);
    const data = ctx.getImageData(0, 0, 48, 48).data;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3] ?? 0;
      if (a < 140) continue;
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const delta = maxC - minC;
      // Ignore near-white, near-black, and flat grays
      if (maxC < 48 || (minC > 220 && delta < 24) || delta < 28) continue;

      const sat = maxC === 0 ? 0 : delta / maxC;
      let hue = 0;
      if (delta > 0) {
        if (maxC === r) hue = ((g - b) / delta) % 6;
        else if (maxC === g) hue = (b - r) / delta + 2;
        else hue = (r - g) / delta + 4;
        hue = Math.round(hue * 60);
        if (hue < 0) hue += 360;
      }
      const bucketIdx = Math.floor(hue / 15) % 24;
      const weight = sat * sat * (0.4 + maxC / 255);
      const cur = buckets.get(bucketIdx);
      if (cur) {
        cur.rSum += r * weight;
        cur.gSum += g * weight;
        cur.bSum += b * weight;
        cur.weight += weight;
      } else {
        buckets.set(bucketIdx, {
          rSum: r * weight,
          gSum: g * weight,
          bSum: b * weight,
          weight,
          hue: bucketIdx * 15,
        });
      }
    }
  }

  const ranked = [...buckets.values()].sort((a, b) => b.weight - a.weight);
  if (ranked.length === 0) return null;

  const toHex = (b: { rSum: number; gSum: number; bSum: number; weight: number }) => {
    const r = Math.max(0, Math.min(255, Math.round(b.rSum / b.weight)));
    const g = Math.max(0, Math.min(255, Math.round(b.gSum / b.weight)));
    const bl = Math.max(0, Math.min(255, Math.round(b.bSum / b.weight)));
    return `#${[r, g, bl].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
  };

  const first = ranked[0]!;
  // Pick a second color at least 45° away in hue for crisp contrast
  const second =
    ranked.find((b) => {
      const diff = Math.abs(b.hue - first.hue);
      const circular = Math.min(diff, 360 - diff);
      return circular >= 45;
    }) ??
    ranked[1] ??
    first;

  return {
    primaryHex: toHex(first),
    secondaryHex: toHex(second),
  };
}

/**
 * Resolves any LOCUS route pathname to its Cinema Theme Engine page key.
 */
export function resolveCinemaPageKey(pathname: string): CinemaPageKey {
  const p = pathname.toLowerCase();
  if (p === '/' || p === '') return 'home';
  if (p.startsWith('/focus') || p.startsWith('/standby')) return 'focus';
  if (/^\/batches\/[^/]+\/?$/.test(p) || p.startsWith('/player')) return 'player';
  if (p === '/study' || p === '/study-mode') return 'pdf';
  if (p.startsWith('/batches')) return 'batches';
  if (p.startsWith('/pdf')) return 'pdf';
  if (p.startsWith('/code')) return 'code';
  if (p.startsWith('/settings') || p.startsWith('/themes')) return 'settings';
  if (p.startsWith('/ai') || p.startsWith('/playground') || p.startsWith('/lumi')) return 'ai';
  if (
    p.startsWith('/tasks') ||
    p.startsWith('/planner') ||
    p.startsWith('/habits') ||
    p.startsWith('/goals')
  ) {
    return 'tasks';
  }
  return 'library';
}

/**
 * Builds ONE unified Master Prompt that any external AI (ChatGPT, Gemini, Claude)
 * can use to generate a complete LOCUS Cinema Theme Pack:
 * palette HEX + Pack 1 & Pack 2 icon prompts + Backdrop & Character PNG prompts + ~25-line JSON Scene Recipe.
 */
export function buildUnifiedMasterThemePrompt(
  themeName: string,
  description: string,
  primaryHex: string,
  secondaryHex: string,
): string {
  const safeName = themeName.trim() || '[THEME NAME]';
  const safeDesc =
    description.trim() || 'Cinematic, calm, study-friendly atmosphere with deep contrast';
  const safePrimary = primaryHex.trim().toUpperCase() || '#38BDF8';
  const safeSecondary = secondaryHex.trim().toUpperCase() || '#F59E0B';

  return `You are designing a complete custom Cinema Theme Pack for LOCUS (a calm, OLED-first study workspace) inspired by "${safeName}".
Creative Direction / Vibe: ${safeDesc}
Suggested Seed Colors: Primary ${safePrimary}, Secondary ${safeSecondary} (feel free to refine for maximum harmony & legibility on OLED dark + Warm Alabaster light).

Return ALL 4 sections below in one clean response:

### 1. Color Palette (HEX)
Provide exact #RRGGBB values for:
- primaryHex
- secondaryHex
- tintHex (deep dark backdrop scrim tint)
- ritualGreeting (1 short atmospheric greeting line)
- focusCta (2-4 word focus button label)

### 2. Cinema Visual Image Prompts (2-Layer Depth Parallax — NO video)
A) **Backdrop Scene Prompt (16:9 widescreen, high contrast, calm negative space on left/center for UI readability, zero text/watermarks)** tailored to "${safeName}" (${safeDesc}).
B) **Optional Character / Focal Cutout Prompt (transparent PNG or pure flat #FFFFFF background for easy cutout, clean silhouette, dramatic rim lighting matching ${safePrimary} & ${safeSecondary}, positioned to anchor cleanly at bottom-right, zero text)**.

### 3. Icon Grid Prompts (4x3 Sprite Sheets on pure flat #FFFFFF background, zero grid lines, zero text, generous even whitespace)
A) **Pack 1 (Core 12 Icons)**: Row 1: (1) Home, (2) Tasks, (3) Planner, (4) Habits; Row 2: (5) Library, (6) Sticky Walls, (7) Tools, (8) Music; Row 3: (9) AI Neural Star, (10) Analytics, (11) Batches Video Stack, (12) Revision Loop.
B) **Pack 2 (Extended 12 Icons)**: Row 1: (1) Focus Timer, (2) Workspaces, (3) Settings Gear, (4) StandBy Clock; Row 2: (5) LUMI Orb, (6) Code Studio, (7) Flashcards, (8) Formula Sheets; Row 3: (9) Whiteboard, (10) Goals, (11) Mind Maps, (12) Quiz Builder.

### 4. LOCUS Cinema Scene Recipe JSON (paste directly into LOCUS Theme Studio)
Output ONE valid JSON block (~20 lines) following this exact schema:
\`\`\`json
{
  "version": 1,
  "primaryHex": "${safePrimary}",
  "secondaryHex": "${safeSecondary}",
  "fx": "embers | rain | snow | stars | dust | petals | aurora | scanlines | none",
  "fxColor": "${safePrimary}",
  "fxSecondaryColor": "${safeSecondary}",
  "fxDensity": 0.75,
  "fxSpeed": 0.7,
  "tintHex": "#050811",
  "scrimOpacity": 0.52,
  "parallaxStrength": 14,
  "mobileTiltEnabled": true,
  "characterDesktopAnchor": "bottom-right",
  "characterMobileAnchor": "bottom-right",
  "characterScale": 0.95,
  "characterOpacity": 0.85,
  "focusReaction": "calm"
}
\`\`\``;
}
