import JSZip from 'jszip';
import type { CustomThemeRecord } from '@/lib/dexie';
import {
  normalizeCinemaSceneRecipe,
  type CinemaSceneRecipe,
} from '@/theme/cinemaScene';
import {
  ALL_THEME_ICON_FILES,
  EXTENDED_ICON_FILES,
  EXTRA_THEME_ICON_FILES,
  THEME_ICON_FILES,
  type CoreThemeIconFileName,
  type ExtendedThemeIconFileName,
  type ExtraThemeIconFileName,
  type ThemeIconFileName,
} from '@/theme/iconRegistry';

export const CUSTOM_ICON_ORDER: readonly CoreThemeIconFileName[] =
  THEME_ICON_FILES;

export const EXTENDED_CUSTOM_ICON_ORDER: readonly ExtendedThemeIconFileName[] =
  EXTENDED_ICON_FILES;

export const EXTRA_CUSTOM_ICON_ORDER: readonly ExtraThemeIconFileName[] =
  EXTRA_THEME_ICON_FILES;

export const ALL_CUSTOM_ICON_ORDER: readonly ThemeIconFileName[] =
  ALL_THEME_ICON_FILES;

export const CUSTOM_ICON_LABELS: Record<ThemeIconFileName, string> = {
  dashboard: '1. Home',
  tasks: '2. Tasks',
  planner: '3. Planner',
  habits: '4. Habits',
  library: '5. Library',
  'sticky-walls': '6. Sticky Walls',
  tools: '7. Tools',
  music: '8. Music',
  ai: '9. AI Studio',
  analytics: '10. Analytics',
  batches: '11. Batches',
  revision: '12. Revision',
  focus: '13. Focus',
  workspace: '14. Workspace',
  settings: '15. Settings',
  standby: '16. StandBy',
  lumi: '17. LUMI Companion',
  'code-studio': '18. Code Studio',
  flashcards: '19. Flashcards',
  'formula-sheets': '20. Formula Sheets',
  whiteboard: '21. Whiteboard',
  goals: '22. Goals',
  'mind-maps': '23. Mind Maps',
  'quiz-builder': '24. Quiz Builder',
  study: '25. Study Group',
  more: '26. More (Mobile)',
  streak: '27. Study Streak',
  notifications: '28. Notifications',
};

const ICON_SET = new Set<string>(ALL_THEME_ICON_FILES);

/**
 * Generates the Pack 1 (Core 12) 4x3 AI Icon Grid prompt.
 * Never injects hardcoded seed HEX colors — lets the AI choose the authentic theme palette.
 * Weaves stylized theme characters into EVERY icon with 12 completely unique silhouettes.
 */
export function buildCustomIconPrompt(
  themeName: string,
  themeDescription = '',
): string {
  const safeName = themeName.trim() || '[THEME NAME]';
  const safeVibe = themeDescription.trim()
    ? ` (${themeDescription.trim()})`
    : '';

  return `Generate a crisp 4 columns by 3 rows grid of 12 separate bespoke studio-grade app icons inspired by "${safeName}"${safeVibe} isolated on a pure flat solid white #FFFFFF background (NO grid lines, NO borders, NO frames, NO text, NO letters, NO floor shadows, generous even white space between every icon). ZERO AI SLOP RULE: Hand-crafted art direction with tactile matte enamel, brushed metal, and woven fabric textures — strictly NO plastic/rubbery glossy 3D sheen, NO generic neon cyan-purple gradients, NO waxy faces, NO blurry glow halos, NO cluttered noise. Choose the authentic signature color palette of "${safeName}" naturally so every icon reads razor-sharp at 24px on both OLED black and crisp light surfaces. CHARACTER RULE: Involve a bespoke stylized miniature character or mascot from "${safeName}" (using iconic costumes, masks, hairstyles, silhouettes, and signature props — never photorealistic real-world actor faces) interacting with EVERY single icon, and ensure ALL 12 silhouettes are 100% visually distinct with zero repeated shapes. Exact 12 icons left-to-right, top-to-bottom: Row 1: (1) Home — mini hero perched beside an iconic sanctuary crest/citadel roof, (2) Tasks — character checking off a wax-sealed mission scroll with a glowing checkmark, (3) Planner — character adjusting a ringed astronomical calendar dial, (4) Habits — character tending a glowing botanical sprout inside a circular vitality ring; Row 2: (5) Library — character reading atop an open leather-bound codex with bookmark ribbon, (6) Sticky Walls — character pinning a folded corner memo note with a themed pushpin, (7) Tools — character holding crossed artisan wrench and drafting compass, (8) Music — character wearing sculpted studio headphones with floating soundwave arcs; Row 3: (9) AI Studio — character summoning a luminous 4-point neural star prism (zero letters), (10) Analytics — character standing beside rising stepped crystal bar pillars, (11) Batches — character projecting a layered cinema play-reel stack, (12) Revision — character riding a twin-arrow circular boomerang refresh loop. Restrained studio rim lighting, crisp silhouettes, zero text, zero watermark.`;
}

/**
 * Generates the Pack 2 (Extended 12) 4x3 AI Icon Grid prompt matching Pack 1,
 * with stylized characters in every icon and zero silhouette overlap with Pack 1.
 */
export function buildExtendedIconPrompt(
  themeName: string,
  themeDescription = '',
): string {
  const safeName = themeName.trim() || '[THEME NAME]';
  const safeVibe = themeDescription.trim()
    ? ` (${themeDescription.trim()})`
    : '';

  return `Generate a crisp 4 columns by 3 rows grid of 12 separate bespoke studio-grade app icons inspired by "${safeName}"${safeVibe} matching the exact same tactile material, lighting, scale, and authentic color palette as Pack 1, isolated on a pure flat solid white #FFFFFF background (NO grid lines, NO borders, NO text, NO letters, NO floor shadows, generous even white space between every icon). ZERO AI SLOP RULE: Strictly NO plastic/rubbery glossy 3D sheen, NO generic neon gradients, NO waxy airbrushing, NO cluttered noise — keep every silhouette razor-sharp at 24px. CHARACTER RULE: Feature a bespoke stylized miniature character from "${safeName}" (iconic outfits, masks, hairstyles, and signature props — never photorealistic real-world actor faces) inside EVERY icon, with 12 completely unique silhouettes that never repeat Pack 1 shapes. Exact 12 icons left-to-right, top-to-bottom: Row 1: (1) Focus — character meditating beside a glowing glass sand-hourglass, (2) Workspace — character organizing a sleek floating 3-layer modular desk folder, (3) Settings — character turning a precision metallic mechanical gear cog, (4) StandBy — character leaning on a horizontal retro flip desk-clock; Row 2: (5) LUMI Companion — friendly floating spirit orb with subtle orbiting halo, (6) Code Studio — character typing before crisp holographic angle-brackets terminal, (7) Flashcards — character flipping two fanned tilted study cards, (8) Formula Sheets — character holding a sculpted geometric sigma prism slate; Row 3: (9) Whiteboard — character sketching with a stylus on a tilted studio easel, (10) Goals — character aiming a themed arrow/dart into a circular bullseye target, (11) Mind Maps — character linking three glowing floating constellation nodes, (12) Quiz Builder — character celebrating with a lightning-bolt trivia buzzer trophy. Restrained studio rim lighting, crisp silhouettes, zero text, zero watermark.`;
}

/**
 * Generates the Pack 3 (Desktop & Mobile Extras — 4 icons in a 2x2 grid) AI Icon prompt.
 * Covers Study Group, Mobile More drawer, Study Streak badge, and Notifications bell.
 * Workspaces remain dynamic (no hardcoded workspace icons).
 */
export function buildExtraIconPrompt(
  themeName: string,
  themeDescription = '',
): string {
  const safeName = themeName.trim() || '[THEME NAME]';
  const safeVibe = themeDescription.trim()
    ? ` (${themeDescription.trim()})`
    : '';

  return `Generate a crisp 2 columns by 2 rows grid of 4 separate bespoke studio-grade app icons inspired by "${safeName}"${safeVibe} matching the exact same tactile material, lighting, scale, and authentic color palette as Packs 1 and 2, isolated on a pure flat solid white #FFFFFF background (NO grid lines, NO borders, NO text, NO letters, NO floor shadows, generous even white space between every icon). ZERO AI SLOP RULE: Strictly NO plastic/rubbery glossy 3D sheen, NO generic neon gradients, NO waxy airbrushing, NO cluttered noise — keep every silhouette razor-sharp at 24px. CHARACTER RULE: Feature a bespoke stylized miniature character from "${safeName}" (iconic outfits, masks, hairstyles, and signature props — never photorealistic real-world actor faces) in ALL 4 icons, with 4 completely unique silhouettes distinct from Packs 1 and 2. Exact 4 icons left-to-right, top-to-bottom: Row 1: (1) Study Group — character wearing a scholar cap holding a glowing study lantern (distinct from Library book), (2) More (Mobile Menu) — character peeking over a 4-orb rounded bento portal grid; Row 2: (3) Study Streak — character powering up inside a blazing stylized ember flame emblem, (4) Notifications — character ringing a sculpted resonant hanging signal bell. Restrained studio rim lighting, crisp silhouettes, zero text, zero watermark.`;
}

/**
 * Resolves a zip entry path to one of the 12 canonical LOCUS Dock icon slot names.
 * Supports flat files (`dashboard.webp`), nested paths (`icons/01_dashboard.png`),
 * friendly aliases, and ignores macOS resource forks (`__MACOSX/`) and hidden dotfiles.
 */
export function matchIconFileName(filePath: string): ThemeIconFileName | null {
  const normalized = filePath.replace(/\\/g, '/').trim();
  if (
    !normalized ||
    normalized.endsWith('/') ||
    normalized.startsWith('__MACOSX/') ||
    normalized.includes('/__MACOSX/')
  ) {
    return null;
  }

  const baseName = normalized.split('/').pop() ?? '';
  if (!baseName || baseName.startsWith('.')) {
    return null;
  }

  const extMatch = baseName.match(/\.(webp|png|jpe?g)$/i);
  if (!extMatch) {
    return null;
  }

  const stem = baseName
    .slice(0, -extMatch[0].length)
    .toLowerCase()
    .replace(/^\d+[_-\s]+/, '')
    .trim();

  if (ICON_SET.has(stem)) {
    return stem as ThemeIconFileName;
  }

  // Friendly aliases & backward-compatible mappings for 24-icon & legacy theme ZIPs
  const aliases: Record<string, ThemeIconFileName> = {
    home: 'dashboard',
    check: 'tasks',
    todo: 'tasks',
    schedule: 'planner',
    'study-planner': 'planner',
    study_planner: 'planner',
    calendar: 'planner',
    timer: 'focus',
    pomodoro: 'focus',
    habit: 'habits',
    rituals: 'habits',
    flame: 'streak',
    fire: 'streak',
    'study-streak': 'streak',
    study_streak: 'streak',
    book: 'library',
    books: 'library',
    notes: 'library',
    'study-group': 'study',
    study_group: 'study',
    sticky: 'sticky-walls',
    stickies: 'sticky-walls',
    'notes-wall': 'sticky-walls',
    sticky_walls: 'sticky-walls',
    stickywalls: 'sticky-walls',
    walls: 'sticky-walls',
    workspaces: 'workspace',
    wrench: 'tools',
    menu: 'more',
    drawer: 'more',
    'more-menu': 'more',
    bell: 'notifications',
    notification: 'notifications',
    alerts: 'notifications',
    audio: 'music',
    headphones: 'music',
    studio: 'ai',
    'ai-studio': 'ai',
    chart: 'analytics',
    stats: 'analytics',
    video: 'batches',
    courses: 'batches',
    refresh: 'revision',
    companion: 'lumi',
    'lumi-companion': 'lumi',
    'desk-display': 'standby',
    desk_display: 'standby',
    codestudio: 'code-studio',
    code_studio: 'code-studio',
    flashcard: 'flashcards',
    formulas: 'formula-sheets',
    formula_sheets: 'formula-sheets',
    'formula-sheet': 'formula-sheets',
    goal: 'goals',
    mindmaps: 'mind-maps',
    mind_maps: 'mind-maps',
    'mind-map': 'mind-maps',
    quizzes: 'quiz-builder',
    quiz: 'quiz-builder',
    quiz_builder: 'quiz-builder',
  };

  return aliases[stem] ?? null;
}

export interface BoundingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  isEmpty: boolean;
}

/**
 * Pure pixel-buffer edge flood-fill that strips exterior solid/near-white
 * backgrounds from a single icon cell, softens 1px bright anti-aliased fringes,
 * and returns the tight opaque bounding box for 128x128 center-fitting.
 */
export function removeExteriorWhitePixels(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): BoundingBox {
  const total = width * height;
  const visited = new Uint8Array(total);
  const stack = new Int32Array(total);
  let stackTop = 0;

  const isNearWhite = (byteIdx: number): boolean => {
    const r = rgba[byteIdx] ?? 0;
    const g = rgba[byteIdx + 1] ?? 0;
    const b = rgba[byteIdx + 2] ?? 0;
    const a = rgba[byteIdx + 3] ?? 0;
    if (a < 16) {
      return true;
    }
    const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
    const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
    return r >= 230 && g >= 230 && b >= 230 && maxC - minC <= 26;
  };

  const trySeed = (x: number, y: number) => {
    const p = y * width + x;
    if (!visited[p] && isNearWhite(p * 4)) {
      visited[p] = 1;
      stack[stackTop++] = p;
    }
  };

  for (let x = 0; x < width; x++) {
    trySeed(x, 0);
    trySeed(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    trySeed(0, y);
    trySeed(width - 1, y);
  }

  while (stackTop > 0) {
    const p = stack[--stackTop]!;
    rgba[p * 4 + 3] = 0;

    const x = p % width;
    const y = (p - x) / width;
    if (x > 0) trySeed(x - 1, y);
    if (x + 1 < width) trySeed(x + 1, y);
    if (y > 0) trySeed(x, y - 1);
    if (y + 1 < height) trySeed(x, y + 1);
  }

  // Softly feather 1px bright anti-aliased fringe touching transparent exterior
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x;
      const idx = p * 4;
      if ((rgba[idx + 3] ?? 0) > 0) {
        const r = rgba[idx] ?? 0;
        const g = rgba[idx + 1] ?? 0;
        const b = rgba[idx + 2] ?? 0;
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        if (r >= 214 && g >= 214 && b >= 214 && maxC - minC <= 28) {
          if (
            rgba[(p - 1) * 4 + 3] === 0 ||
            rgba[(p + 1) * 4 + 3] === 0 ||
            rgba[(p - width) * 4 + 3] === 0 ||
            rgba[(p + width) * 4 + 3] === 0
          ) {
            const luma = (r + g + b) / 3;
            rgba[idx + 3] = Math.max(
              0,
              Math.min(255, Math.round(((248 - luma) / 36) * 255)),
            );
          }
        }
      }
    }
  }

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((rgba[(y * width + x) * 4 + 3] ?? 0) > 18) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    isEmpty: maxX < minX || maxY < minY,
  };
}

function canvasToWebpBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        canvas.toBlob(
          (pngBlob) => {
            if (pngBlob) {
              resolve(pngBlob);
            } else {
              reject(new Error('Could not encode icon canvas to Blob.'));
            }
          },
          'image/png',
        );
      },
      'image/webp',
      0.92,
    );
  });
}

function loadImageElementFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to decode uploaded image file.'));
    };
    img.src = url;
  });
}

/**
 * Slices a sprite-sheet image (4x3 for 12-icon packs, 2x2 for 4-icon Pack 3)
 * into equal cells on offscreen HTML5 canvases, strips the exterior white
 * background via flood-fill, and center-fits each icon into a 128x128 transparent WebP Blob.
 */
export async function sliceSpriteSheetToWebpBlobs(
  file: Blob,
  slotOrder: readonly ThemeIconFileName[] = CUSTOM_ICON_ORDER,
  cols = 4,
  rows = 3,
): Promise<Partial<Record<ThemeIconFileName, Blob>>> {
  const img = await loadImageElementFromBlob(file);
  const cellW = img.naturalWidth / cols;
  const cellH = img.naturalHeight / rows;

  const result: Partial<Record<ThemeIconFileName, Blob>> = {};

  for (let i = 0; i < slotOrder.length; i++) {
    const slotName = slotOrder[i]!;
    const col = i % cols;
    const row = Math.floor(i / cols);

    const sx = Math.round(col * cellW);
    const sy = Math.round(row * cellH);
    const sw = Math.max(1, Math.round((col + 1) * cellW) - sx);
    const sh = Math.max(1, Math.round((row + 1) * cellH) - sy);

    const cellCanvas = document.createElement('canvas');
    cellCanvas.width = sw;
    cellCanvas.height = sh;
    const cellCtx = cellCanvas.getContext('2d');
    if (!cellCtx) {
      throw new Error('2D canvas context is unavailable.');
    }

    cellCtx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    const imageData = cellCtx.getImageData(0, 0, sw, sh);
    const bbox = removeExteriorWhitePixels(imageData.data, sw, sh);
    cellCtx.putImageData(imageData, 0, 0);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = 128;
    outCanvas.height = 128;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) {
      throw new Error('2D output canvas context is unavailable.');
    }
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';

    if (!bbox.isEmpty) {
      const bw = bbox.maxX - bbox.minX + 1;
      const bh = bbox.maxY - bbox.minY + 1;
      const targetSize = 112;
      const scale = Math.min(targetSize / bw, targetSize / bh);
      const dw = Math.max(1, Math.round(bw * scale));
      const dh = Math.max(1, Math.round(bh * scale));
      const dx = Math.round((128 - dw) / 2);
      const dy = Math.round((128 - dh) / 2);
      outCtx.drawImage(cellCanvas, bbox.minX, bbox.minY, bw, bh, dx, dy, dw, dh);
    } else {
      outCtx.drawImage(cellCanvas, 0, 0, sw, sh, 8, 8, 112, 112);
    }

    result[slotName] = await canvasToWebpBlob(outCanvas);
  }

  return result;
}

/**
 * Strips exterior solid/near-white background from a single uploaded Character Cutout
 * or individual icon/sticker image, tight-crops to the opaque subject, and returns
 * a crisp transparent WebP Blob so AI-generated #FFFFFF cutouts never show a white box.
 */
export async function stripWhiteBackgroundFromImageBlob(
  file: Blob,
  maxDimension = 1400,
): Promise<Blob> {
  const img = await loadImageElementFromBlob(file);
  const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth, img.naturalHeight, 1));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = w;
  srcCanvas.height = h;
  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) return file;

  srcCtx.drawImage(img, 0, 0, w, h);
  const imageData = srcCtx.getImageData(0, 0, w, h);
  const bbox = removeExteriorWhitePixels(imageData.data, w, h);
  srcCtx.putImageData(imageData, 0, 0);

  if (bbox.isEmpty) return file;

  const pad = 8;
  const bw = bbox.maxX - bbox.minX + 1;
  const bh = bbox.maxY - bbox.minY + 1;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = bw + pad * 2;
  outCanvas.height = bh + pad * 2;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return file;

  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.drawImage(srcCanvas, bbox.minX, bbox.minY, bw, bh, pad, pad, bw, bh);
  return canvasToWebpBlob(outCanvas);
}

export interface ImportedZipThemeResult {
  icons: Partial<Record<ThemeIconFileName, Blob>>;
  matchedCount: number;
  manifest?: {
    name?: string;
    description?: string;
    primaryHex?: string;
    secondaryHex?: string;
    greeting?: string;
    focusCta?: string;
  };
  wallpaperBlob?: Blob | null;
  transitionImageBlob?: Blob | null;
  characterBlob?: Blob | null;
  sceneRecipe?: CinemaSceneRecipe | null;
}

function inferImageMime(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return 'application/octet-stream';
}

/**
 * Extracts matching icon files (`.webp` / `.png` / `.jpg`) from a `.zip` pack
 * directly in the browser using JSZip. Also reads optional `theme.json` and
 * `wallpaper.*` if the zip was previously exported from LOCUS.
 */
export async function extractIconsFromZip(
  file: Blob | ArrayBuffer | Uint8Array,
): Promise<ImportedZipThemeResult> {
  const zip = await JSZip.loadAsync(file);
  let remaining = 256 * 1024 * 1024;
  const readEntry = (entry: JSZip.JSZipObject, limit = 50 * 1024 * 1024) =>
    new Promise<ArrayBuffer>((resolve, reject) => {
      // JSZip exposes the entry stream at runtime but omits it from JSZipObject.
      const stream = (entry as JSZip.JSZipObject & {
        internalStream(type: 'uint8array'): JSZip.JSZipStreamHelper<Uint8Array>;
      }).internalStream('uint8array');
      const parts: Uint8Array<ArrayBuffer>[] = [];
      stream.on('data', bytes => {
        remaining -= bytes.length;
        limit -= bytes.length;
        if (limit < 0 || remaining < 0) {
          stream.pause();
          reject(Error('Theme archive exceeds the size limit.'));
          return;
        }
        parts.push(new Uint8Array(bytes));
      });
      stream.on('error', reject);
      stream.on('end', () => resolve(new Blob(parts).arrayBuffer()));
      stream.resume();
    });
  const icons: Partial<Record<ThemeIconFileName, Blob>> = {};
  let manifest: ImportedZipThemeResult['manifest'];
  let wallpaperBlob: Blob | null = null;
  let transitionImageBlob: Blob | null = null;
  let characterBlob: Blob | null = null;
  let sceneRecipe: CinemaSceneRecipe | null = null;

  const entries = Object.values(zip.files);

  for (const entry of entries) {
    if (entry.dir) continue;
    const normalized = entry.name.replace(/\\/g, '/');
    if (
      normalized.startsWith('__MACOSX/') ||
      normalized.includes('/__MACOSX/')
    ) {
      continue;
    }

    const base = (normalized.split('/').pop() ?? '').toLowerCase();
    if (base === 'theme.json') {
      try {
        const raw = new TextDecoder().decode(await readEntry(entry, 256 * 1024));
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        manifest = {
          name: typeof parsed.name === 'string' ? parsed.name : undefined,
          description:
            typeof parsed.description === 'string'
              ? parsed.description
              : undefined,
          primaryHex:
            typeof parsed.primaryHex === 'string'
              ? parsed.primaryHex
              : undefined,
          secondaryHex:
            typeof parsed.secondaryHex === 'string'
              ? parsed.secondaryHex
              : undefined,
          greeting:
            typeof parsed.greeting === 'string' ? parsed.greeting : undefined,
          focusCta:
            typeof parsed.focusCta === 'string' ? parsed.focusCta : undefined,
        };
        if (parsed.sceneRecipe && typeof parsed.sceneRecipe === 'object') {
          sceneRecipe = normalizeCinemaSceneRecipe(
            parsed.sceneRecipe as Partial<CinemaSceneRecipe>,
            manifest.primaryHex,
            manifest.secondaryHex,
          );
        }
      } catch {
        throw Error('Invalid theme manifest.');
      }
      continue;
    }

    if (base === 'scene.json') {
      try {
        const raw = new TextDecoder().decode(await readEntry(entry, 256 * 1024));
        const parsed = JSON.parse(raw) as Partial<CinemaSceneRecipe>;
        sceneRecipe = normalizeCinemaSceneRecipe(
          parsed,
          manifest?.primaryHex,
          manifest?.secondaryHex,
        );
      } catch {
        throw Error('Invalid scene recipe.');
      }
      continue;
    }

    if (/^(wallpaper|backdrop)\.(webp|png|jpe?g)$/i.test(base)) {
      const buf = await readEntry(entry);
      wallpaperBlob = new Blob([buf], { type: inferImageMime(base) });
      continue;
    }

    if (/^character\.(webp|png|jpe?g)$/i.test(base)) {
      const buf = await readEntry(entry);
      characterBlob = new Blob([buf], { type: inferImageMime(base) });
      continue;
    }

    if (/^transition\.(webp|png|jpe?g)$/i.test(base)) {
      transitionImageBlob = new Blob([await readEntry(entry)], { type: inferImageMime(base) });
      continue;
    }
    const slot = matchIconFileName(normalized);
    if (slot) {
      const buf = await readEntry(entry);
      icons[slot] = new Blob([buf], { type: inferImageMime(normalized) });
    }
  }

  return {
    icons,
    matchedCount: Object.keys(icons).length,
    manifest,
    wallpaperBlob,
    characterBlob,
    transitionImageBlob,
    sceneRecipe,
  };
}

export function slugifyThemeFilename(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'custom-theme';
}

/**
 * Packages a custom theme record (metadata, all icons, and optional wallpaper)
 * into a shareable `.zip` Blob using JSZip.
 */
export async function exportCustomThemeZip(
  theme: Pick<
    CustomThemeRecord,
    | 'id'
    | 'name'
    | 'description'
    | 'primaryHex'
    | 'secondaryHex'
    | 'greeting'
    | 'focusCta'
    | 'icons'
    | 'wallpaperBlob'
    | 'characterBlob'
    | 'transitionImageBlob'
    | 'sceneRecipe'
  >,
): Promise<Blob> {
  const zip = new JSZip();

  const manifest = {
    version: 2,
    id: theme.id,
    name: theme.name,
    description: theme.description ?? '',
    primaryHex: theme.primaryHex,
    secondaryHex: theme.secondaryHex,
    greeting: theme.greeting ?? '',
    focusCta: theme.focusCta ?? '',
    sceneRecipe: theme.sceneRecipe ?? null,
    exportedAt: new Date().toISOString(),
  };

  zip.file('theme.json', JSON.stringify(manifest, null, 2));

  if (theme.sceneRecipe) {
    zip.file('scene.json', JSON.stringify(theme.sceneRecipe, null, 2));
  }

  const iconsFolder = zip.folder('icons');
  for (const slot of ALL_CUSTOM_ICON_ORDER) {
    const blob = theme.icons[slot];
    if (blob && iconsFolder) {
      const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/jpeg' ? 'jpg' : 'webp';
      iconsFolder.file(`${slot}.${ext}`, blob);
    }
  }

  if (theme.wallpaperBlob) {
    const wpExt =
      theme.wallpaperBlob.type === 'image/png'
        ? 'png'
        : theme.wallpaperBlob.type === 'image/jpeg'
          ? 'jpg'
          : 'webp';
    zip.file(`wallpaper.${wpExt}`, theme.wallpaperBlob);
  }

  if (theme.characterBlob) {
    const charExt =
      theme.characterBlob.type === 'image/png'
        ? 'png'
        : theme.characterBlob.type === 'image/jpeg'
          ? 'jpg'
          : 'webp';
    zip.file(`character.${charExt}`, theme.characterBlob);
  }

  if (theme.transitionImageBlob) {
    const blob = theme.transitionImageBlob;
    const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/jpeg' ? 'jpg' : 'webp';
    zip.file(`transition.${ext}`, blob);
  }
  return zip.generateAsync({ type: 'blob' });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  try { link.click(); }
  finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
}
