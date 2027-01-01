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
  ritualGreeting?: string;
  focusCta?: string;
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
    const rawGreeting = parsed.ritualGreeting ?? parsed.greeting;
    const ritualGreeting =
      typeof rawGreeting === 'string' && rawGreeting.trim()
        ? rawGreeting.trim()
        : undefined;
    const focusCta =
      typeof parsed.focusCta === 'string' && parsed.focusCta.trim()
        ? parsed.focusCta.trim()
        : undefined;
    const recipe = normalizeCinemaSceneRecipe(
      parsed as Partial<CinemaSceneRecipe>,
      primaryHex ?? fallbackPrimary,
      secondaryHex ?? fallbackSecondary,
    );
    return { recipe, primaryHex, secondaryHex, ritualGreeting, focusCta };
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
 * PROMPT 1 — Theme Blueprint (3 Sections: Icons, Scenery, Remaining Assets).
 * Never injects hardcoded seed HEX colors — the AI invents the authentic theme palette.
 */
export function buildThemeBlueprintPrompt(
  themeName: string,
  description: string,
): string {
  const safeName = themeName.trim() || '[THEME NAME]';
  const safeDesc =
    description.trim() || 'Cinematic, atmospheric, study-friendly world with deep contrast';

  return `You are a creative director designing a complete custom Cinema Theme Pack for LOCUS (a calm, OLED-first study workspace for Desktop & Mobile) inspired by "${safeName}".
Creative Direction / Vibe: ${safeDesc}

IMPORTANT RULES:
- ZERO AI SLOP RULE: Every visual must look like intentional, bespoke studio art direction — NEVER generic AI slop. Strictly forbid plastic/rubbery glossy renders, waxy airbrushed textures, generic neon cyan-magenta gradients, overblown glowing lens flares, distorted chibi/Funko-pop proportions, melted hands/props, or cluttered stock clichés. Specify authentic tactile materials (matte enamel, brushed metal, woven fabric, weathered stone/wood, real film grain, deliberate chiaroscuro lighting) and clean silhouettes that stay razor-sharp even at 24px.
- AUTHENTIC PALETTE: Choose the most authentic signature color palette for "${safeName}" yourself (do NOT use generic defaults). Ensure Primary and Secondary HEX accents stay crisp and legible on both pure OLED dark (#000000) and Apple Light (#F5F5F7).
- CHARACTER STYLIZATION RULE: To capture the true character vibe without triggering real-person/public-figure image blocks, describe characters as bespoke studio-illustrated or hand-sculpted collectible figures defined by iconic outfits, masks, hairstyles, silhouettes, and signature props (never photorealistic likenesses of real-world actors).
- UNIQUENESS RULE: Every single icon across all 28 app slots must have a 100% distinct silhouette and involve a stylized theme character interacting with the object. Never repeat similar shapes (e.g., Library vs Study Group, Tasks vs Quiz Builder, Focus vs StandBy, Habits vs Streak).

Generate your own detailed, copy-ready blueprint organized into EXACTLY these 3 sections:

### Section 1 — Icons (All 28 Fixed Desktop & Mobile Icons — Character-Infused)
Design a concise, vivid visual concept for each of the 28 unique icons (workspaces are dynamic, so only 1 generic Workspace icon is needed):
- Pack 1 (4x3 — Core 12): (1) Home, (2) Tasks, (3) Planner, (4) Habits, (5) Library, (6) Sticky Walls, (7) Tools, (8) Music, (9) AI Studio, (10) Analytics, (11) Batches, (12) Revision.
- Pack 2 (4x3 — Extended 12): (13) Focus, (14) Workspace, (15) Settings, (16) StandBy, (17) LUMI Companion, (18) Code Studio, (19) Flashcards, (20) Formula Sheets, (21) Whiteboard, (22) Goals, (23) Mind Maps, (24) Quiz Builder.
- Pack 3 (2x2 — Desktop & Mobile Extras 4): (25) Study Group, (26) More (Mobile Drawer), (27) Study Streak, (28) Notifications.

### Section 2 — Scenery & Transition
- Write a rich 16:9 widescreen Base Cinema Backdrop concept (calm negative space on left/center so study cards stay legible, zero text/watermarks).
- Write a dramatic 16:9 Universe Switch Transition backdrop concept for the StudyVibe <-> Batchify switch.
- Describe the bottom-right Character Cutout framing & rim-lighting mood.

### Section 3 — Remaining Assets (HEX Palette, Ritual Copy & Cinema Scene JSON)
Provide:
1. Authentic Primary HEX, Secondary HEX, and deep backdrop Tint HEX.
2. One short atmospheric ritualGreeting and a 2-4 word focusCta button label.
3. ONE valid ~20-line JSON block ready to paste directly into LOCUS Theme Studio:
\`\`\`json
{
  "version": 1,
  "primaryHex": "#RRGGBB",
  "secondaryHex": "#RRGGBB",
  "ritualGreeting": "Short atmospheric greeting line",
  "focusCta": "2-4 Word Focus CTA",
  "fx": "embers | rain | snow | stars | dust | petals | aurora | scanlines | none",
  "fxColor": "#RRGGBB",
  "fxSecondaryColor": "#RRGGBB",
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

/**
 * PROMPT 2 — Dedicated Background & Icons Image Generation Prompt.
 * Gives copy-ready, fully detailed image prompts for the 16:9 Scenery Backdrop
 * plus all 3 sprite sheets (Pack 1 4x3, Pack 2 4x3, Pack 3 2x2) with characters
 * woven into EVERY icon and 28 completely distinct silhouettes.
 */
export function buildBackgroundAndIconsPrompt(
  themeName: string,
  description: string,
): string {
  const safeName = themeName.trim() || '[THEME NAME]';
  const safeDesc =
    description.trim() || 'Cinematic, atmospheric, study-friendly world with deep contrast';

  return `Create bespoke, studio-grade visual assets for a custom LOCUS Cinema Theme inspired by "${safeName}" (${safeDesc}).
ZERO AI SLOP RULE: Make every asset look hand-crafted by an award-winning art director — NEVER generic AI slop. Strictly NO plastic/rubbery glossy 3D sheen, NO waxy airbrushed surfaces, NO generic neon cyan-purple glow, NO overblown lens flares, NO distorted proportions, NO cluttered noise. Use authentic tactile materials (matte enamel, brushed metal, woven cloth, subtle film texture, controlled cinematic lighting) and the authentic signature color palette of "${safeName}" naturally (no forced seed colors). Style all characters as bespoke studio-illustrated or hand-sculpted collectible figures defined by iconic outfits, masks, hairstyles, silhouettes, and signature props (never photorealistic real-world actor faces) so every image generates cleanly.

==================================================
A) 16:9 BASE CINEMA SCENERY BACKDROP (Generate 1 widescreen 16:9 image)
==================================================
Ultra-high-resolution 16:9 matte-painted cinematic environment inspired by "${safeName}" (${safeDesc}). Natural filmic color grading, subtle atmospheric depth, and calm darker negative space across the left and center-left so floating study cards remain effortless to read. Authentic architectural or landscape silhouettes in the distance, restrained natural lighting, zero AI-gloss, zero text, zero UI chrome, zero watermarks.

==================================================
B) PACK 1 — CORE 12 ICONS (Generate ONE 4 columns x 3 rows grid on pure flat #FFFFFF)
==================================================
Clean 4x3 grid of 12 separate collectible 3D app icons inspired by "${safeName}" isolated on a pure flat solid white #FFFFFF background (NO grid lines, NO boxes, NO borders, NO text, NO letters, NO floor shadows, generous even white space between every icon). Involve a stylized miniature character from "${safeName}" in EVERY icon, with 12 completely unique silhouettes:
- Row 1: (1) Home — mini character beside an iconic sanctuary crest/citadel roof; (2) Tasks — character checking off a wax-sealed mission scroll; (3) Planner — character turning a ringed astronomical calendar dial; (4) Habits — character tending a glowing botanical sprout inside a circular vitality ring.
- Row 2: (5) Library — character reading atop an open leather-bound codex with ribbon; (6) Sticky Walls — character pinning a folded memo note with a themed pushpin; (7) Tools — character holding crossed artisan wrench and compass; (8) Music — character wearing sculpted studio headphones with floating soundwave arcs.
- Row 3: (9) AI Studio — character summoning a luminous 4-point neural star prism (zero letters); (10) Analytics — character standing beside rising stepped crystal bar pillars; (11) Batches — character projecting a layered cinema play-reel stack; (12) Revision — character riding a twin-arrow circular refresh boomerang loop.

==================================================
C) PACK 2 — EXTENDED 12 ICONS (Generate ONE 4 columns x 3 rows grid on pure flat #FFFFFF)
==================================================
Clean 4x3 grid of 12 separate collectible 3D app icons inspired by "${safeName}" matching the exact material, lighting, scale, and palette of Pack 1 on a pure flat solid white #FFFFFF background (NO grid lines, NO boxes, NO text, NO floor shadows, generous even white space). Involve a stylized miniature character from "${safeName}" in EVERY icon, with 12 unique silhouettes that never repeat Pack 1:
- Row 1: (13) Focus — character meditating beside a glowing glass sand-hourglass; (14) Workspace — character organizing a floating 3-layer modular desk folder; (15) Settings — character turning a precision metallic mechanical gear cog; (16) StandBy — character leaning on a horizontal retro flip desk-clock.
- Row 2: (17) LUMI Companion — friendly floating chibi spirit orb with orbiting halo; (18) Code Studio — character typing before glowing holographic angle-brackets terminal; (19) Flashcards — character flipping two fanned tilted study cards; (20) Formula Sheets — character holding a sculpted geometric sigma prism slate.
- Row 3: (21) Whiteboard — character sketching with a glowing stylus on a tilted studio easel; (22) Goals — character aiming a themed arrow into a circular bullseye target; (23) Mind Maps — character linking three glowing constellation nodes; (24) Quiz Builder — character celebrating with a lightning-bolt trivia buzzer trophy.

==================================================
D) PACK 3 — DESKTOP & MOBILE EXTRAS 4 ICONS (Generate ONE 2 columns x 2 rows grid on pure flat #FFFFFF)
==================================================
Clean 2x2 grid of 4 separate collectible 3D app icons inspired by "${safeName}" matching Packs 1 & 2 on a pure flat solid white #FFFFFF background (NO grid lines, NO boxes, NO text, NO floor shadows, generous even white space). Involve a stylized miniature character from "${safeName}" in ALL 4 icons:
- Row 1: (25) Study Group — character wearing a scholar cap holding a glowing study lantern (distinct from Library book); (26) More (Mobile Menu) — character peeking over a 4-orb rounded bento portal grid.
- Row 2: (27) Study Streak — character powering up inside a blazing stylized ember flame emblem; (28) Notifications — character ringing a sculpted resonant hanging signal bell.`;
}

/**
 * PROMPT 3 — Dedicated Character Companion PNG Prompt.
 * Standalone detailed prompt specifically for generating a crisp full-body mini
 * companion PNG that works both as a ~44px animated Desktop Cursor Companion and
 * a compact Mobile Corner Companion.
 */
export function buildCharacterCutoutPrompt(
  themeName: string,
  description: string,
): string {
  const safeName = themeName.trim() || '[THEME NAME]';
  const safeDesc =
    description.trim() || 'Cinematic, atmospheric, study-friendly world with deep contrast';

  return `Generate ONE standalone studio-grade Full-Body Mini Companion PNG inspired by "${safeName}" (${safeDesc}) designed to work as an animated ~44px desktop cursor buddy and compact mobile corner mascot.

CHARACTER & ART DIRECTION (ZERO AI SLOP):
- Bespoke studio-illustrated or hand-sculpted full-body miniature companion representing "${safeName}" (iconic costume tailoring, mask/hairstyle, expressive eyes/pose, and one signature prop — avoid photorealistic real-world actor faces so generation succeeds cleanly).
- STRICTLY NO AI SLOP: no plastic/rubbery glossy skin, no waxy airbrushing, no generic neon aura, no melted hands/extra fingers, no cluttered floating particles. Use crisp tactile materials (matte enamel, fabric weave, brushed metal, clean shading) and bold, unmistakable silhouette discipline that stays crystal clear even at 44px cursor size.
- Full-body dynamic mid-step or cheerful floating pose facing slightly right (so it naturally flips left/right while chasing the desktop cursor and pops cleanly on win animations).

BACKGROUND & LIGHTING (CRITICAL FOR CLEAN CUTOUT):
- Isolated on a 100% pure flat solid white #FFFFFF background (or native transparent PNG) with ZERO floor shadows, ZERO ground plane, ZERO smoke/fog touching the edges, ZERO detached floating debris, ZERO text, and ZERO watermark.
- Tight framing with generous clean margin around the full silhouette and subtle rim lighting in the authentic signature colors of "${safeName}" so LOCUS auto-strips the white background cleanly.`;
}

/** @deprecated Use buildThemeBlueprintPrompt instead. */
export const buildUnifiedMasterThemePrompt = buildThemeBlueprintPrompt;
