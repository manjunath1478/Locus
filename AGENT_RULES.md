# LOCUS — Binding Agent Rules & Architecture Constitution

> **Single Source of Truth:** `_docs/LOCUS_Project_Bible_v2.pdf` overrides all other documents.
> **Behavioral Reference Only:** `_docs/essential/` (and `essential.zip`) documents draggable widget physics, music controls, and Batches extraction mechanics. **NEVER** copy, import, or re-introduce legacy Firebase, Express, or `localStorage`-only persistence from `_docs/essential/`.

---

## 1. Non-Negotiable Stack & ₹0/Month Infrastructure Laws
- **100% Pure Supabase + Dexie.js:** Auth (Google OAuth, Email, Native Anonymous Guest Sign-In + `linkIdentity()`), PostgreSQL + InitPlan RLS, Storage (`locus-media/{uid}/*`), Realtime, Edge Functions, and Dexie.js offline blob cache.
- **Strictly Forbidden Packages & Architectures:**
  - ZERO Firebase packages (`firebase`, `firestore`, `firebase-admin`).
  - ZERO Express servers (`express`, `server.ts`, custom Node API proxy servers).
  - ZERO fragile YouTube scrapers (`ytdl-core`, `ytpl`, `youtube-dl-exec`).
  - ZERO paid infrastructure or credit-card-gated services. Everything runs inside verified ₹0 free tiers: Supabase Free, YouTube Data API v3 (10,000 units/day), Google Gemini 2.5 Flash Free Tier, and Vercel Hobby (CDN + 1 daily keep-alive cron).
- **Environment Variable Hygiene:**
  - Client `.env` exposes **ONLY** `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
  - Secret keys (`YOUTUBE_API_KEY`, `GEMINI_API_KEY`) live exclusively inside Supabase Edge Function secrets—never in client bundles or committed files.
- **Postgres & Storage Security:**
  - Wrap `auth.uid()` inside `(SELECT auth.uid())` (InitPlan) on all RLS policies.
  - Index `user_id` on every user-owned table and add GIN indexes on every `workspace_ids uuid[]` column.
  - Enforce native Storage RLS on private bucket `locus-media` scoped to `(storage.foldername(name))[1] = (SELECT auth.uid()::text)`.

---

## 2. S. S. Rajamouli Visual Craft Standard (Anti-Generic-AI)
- Reject flat, repetitive AI-generated purple-card templates.
- Engineer optical depth directly into CSS tokens:
  - Pure OLED void surfaces (`#050508`), directional chiaroscuro radial flares, and `1px` top specular rim highlights (`inset 0 1px 0 rgba(255,255,255,0.12)`).
  - Subtle `2%` inline SVG film grain + throttled ambient `<canvas>` atmosphere that auto-pauses when tabs hide or battery is low.
  - Monumental typography hierarchy: `Playfair Display` (editorial display), `Inter` (ergonomic UI), and `JetBrains Mono` (fixed-width timers & telemetry).
  - Orthogonal 2-axis theme engine on `<html>`: `data-surface` (6 Surface Modes incl. `100% Liquid Glass`, `Frosted Glass`, `Light`, `Dark`, `Extra Dark OLED`, `Minimalist`) × `data-theme` (7 Theme Packs: `Default`, `Baahubali`, `RRR`, `KGF`, `Ramayana`, `Cricket`, `Custom`) = 42 zero-remount combinations.
  - Hero surfaces render lazy-loaded `128×128px` transparent 3D `.webp` icons from `public/icons/themes/<themeId>/<slot>.webp` via `<LocusIcon />`. Tiny 14–16px inline controls use crisp `lucide-react` micro-icons.
  - Tactile `motion/react` spring choreography, View Transitions API radial iris theme switching, and **zero dead controls**—every rendered button or toggle works end-to-end.

---

## 3. Layout & Navigation Law
- **Desktop (`>= 1024px`):** Common Floating Desktop Dock anchored at the bottom (3D proximity magnification wave, active glow pill) + slim top HUD (Workspace Switcher Pill, `Ctrl/Cmd+K` Command Palette, live Pomodoro/Music indicators). **NO wide left sidebar rail.**
- **Mobile (`< 768px`):** Fixed 5-tab thumb-zone bottom bar (`Home`, `Batches`, `Library`, `Focus`, `Settings`) using `100dvh` and `env(safe-area-inset-bottom)` so mobile browser bars never clip bottom controls.
- **Global Persistence Across Workspaces:**
  - Music Studio, Ambient Audio, and `<FloatingMusicPlayer />` are 100% global (never interrupted on workspace switch).
  - `<FloatingPomodoro />` and active timers persist globally (mounted on all routes except `/auth` and `/study`; `<FloatingMusicPlayer />` on all routes except `/auth`).
  - Library/Notes show the active workspace first with a 1-tap `Show Other Workspaces (+N)` curtain and `Pin to Current Workspace` (`workspace_ids[]` append, zero file duplication).

---

## 4. Performance & Algorithmic Complexity Law
- **State & Lookups ($O(1)$):** Normalized `Record<string, T>` Zustand stores + Postgres GIN indexes. Never run repeated $O(n)$ `.find()` / `.filter()` scans inside hot render loops.
- **Zero Re-Render Storms:** Isolate 1-second Pomodoro timer and audio playback ticks via atomic Zustand selectors bound to leaf nodes.
- **Code Splitting & Virtualization:**
  - Route-level `React.lazy()` on all pages and all 7 Tools Lab micro-modules (0 KB initial bundle tax).
  - Virtualize long playlists and library lists with `@tanstack/react-virtual` ($O(\text{visible})$ DOM nodes).
  - Virtualized PDF Studio (`pdfjs-dist` Web Worker) mounts only viewport page `±1` ($O(1)$ active canvases), uses `ResizeObserver` for zero horizontal scroll, and lazy-loads the drawing/ink layer only on demand.
- **60fps GPU-Only Motion:** Animate strictly `transform`, `opacity`, and `clip-path`. Honor `prefers-reduced-motion` and Settings Motion Intensity (`Full Cinema` / `Subtle` / `Minimal`).

---

## 5. File Naming, Code Hygiene & TypeScript Strictness
- **TypeScript:** `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`. Zero `any` escapes; prefer `unknown` with runtime narrowing.
- **Imports:** Top-level imports only. Always use the `@/` path alias (`@/stores/...`, `@/components/...`, `@/lib/...`, `@/theme/...`, `@/types/...`).
- **Naming Conventions:**
  - React components & pages: `PascalCase.tsx` (e.g., `DesktopDock.tsx`, `LocusPlayer.tsx`, `PdfStudio.tsx`).
  - Zustand stores: `use<Domain>Store.ts` inside `src/stores/`.
  - Utilities, libraries & theme modules: `camelCase.ts` inside `src/lib/` or `src/theme/`.
  - Database migrations: `NNN_descriptive_name.sql` inside `supabase/migrations/`.
  - Edge Functions: `supabase/functions/<kebab-name>/index.ts`.
- **Styling:** Tailwind CSS v4 (`@import "tailwindcss";`) and CSS custom properties in `src/theme/themes.css`. No inline `style={{}}` except dynamic GPU transform/motion values or CSS variable coordinates.
- **Clean UI:** Zero debug logs, telemetry banners, or browser `window.alert`/`window.open` calls.

---

## 6. Mandatory Phase Verification Gate
Build strictly **one phase per session**. Before marking any phase `[x]` in `PROGRESS.md`, ALL of the following must pass:
1. `npx tsc --noEmit` exits with `0` errors.
2. `npm run build` exits with `0` errors and clean bundle output.
3. Dependency audit confirms zero banned packages (`firebase`, `express`, `ytdl-core`, `ytpl`, `youtube-dl-exec`).
4. For UI phases (Phase 1–8): verify rendered layouts at both **1440px desktop** and **390px mobile** with zero horizontal overflow and zero console errors.
5. Record concise, verified completion notes in `PROGRESS.md` and stop before starting the next phase.
