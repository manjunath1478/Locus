# LOCUS — Ultimate OS Polish, Regain Schedule, Corkboard Threads, Sticker Countdowns & Auto-Refresh Fix Prompt

You are upgrading **LOCUS** (React 19, TypeScript, Vite, Tailwind CSS, TanStack Router, Zustand, `motion/react`, Dexie.js, 100% Pure Supabase, Vercel Hobby at strictly **₹0/month**). Execute every section below surgically, preserving all existing functionality, offline-first Dexie + Supabase sync, and tests.

## Non-Negotiable Architecture & UI Guardrails
- **Zero-Cost Stack:** Strictly ₹0/month (100% Pure Supabase + Dexie offline-first + client-side Canvas/SVG/Web Audio). No paid APIs or external paid CDNs.
- **Color Modes & Surface Discipline:** Support only **Light** and **Extra Dark (`#000000` OLED)** modes. Maintain strict **90/8/2 calm matte discipline** (zero harsh neon glows or loud gradients). Apply the **15% liquid safe surface (`.locus-overlay-safe`)** to expanded Top Bar popovers, modals, and floating docks.
- **Zero Developer Jargon on UI:** Keep all labels, empty states, and toasts natural and student-friendly.
- **Test Integrity:** Keep `npm run build` and all unit tests passing, updating and adding unit tests for every modified module.

---

## 1. CRITICAL BUG FIX — Eliminate Automatic Page Refresh Loop

### Root Cause
The app currently reloads automatically without user interaction whenever the PWA Service Worker updates in the background because:
1. `vite.config.ts` (line 73) configures `registerType: 'autoUpdate'`.
2. `src/main.tsx` (line 8) invokes `registerSW({ immediate: true })`.
3. `src/sw.ts` (line 31) calls `self.skipWaiting()` automatically inside the `install` event.

### Required Fix
1. **`vite.config.ts`:** Change `registerType: 'autoUpdate'` to `registerType: 'prompt'`.
2. **`src/sw.ts`:**
   - Remove the automatic `.then(() => self.skipWaiting())` call from the `install` event handler.
   - Add a `message` event listener that calls `self.skipWaiting()` **only** when the client explicitly sends `{ type: 'SKIP_WAITING' }`.
3. **`src/main.tsx` (and a lightweight update toast in `AppShell.tsx`):**
   - Replace `registerSW({ immediate: true })` with `registerSW({ immediate: false, onNeedRefresh() { ... } })`.
   - Expose the returned `updateSW` callback via a small store/event so `AppShell.tsx` renders a calm, non-blocking bottom-right toast (`"A new version of LOCUS is ready"` with **Refresh** and **Later** buttons) using `.locus-overlay-safe`.
   - The app must **never** call `window.location.reload()` automatically in the background while the user is studying.
4. **`src/lib/phase8Utils.test.ts`:** Update the assertion on line 123 to verify `registerType: 'prompt'` instead of `registerType: 'autoUpdate'`.

---

## 2. Top Bar Music Capsule (Option 1 Locked) & Top Bar Polish

Target files: `src/components/layout/TopHud.tsx`, `src/components/layout/TopHudDynamicIslands.tsx`, `src/components/music/TopbarSyncWave.tsx`, `src/lib/musicUtils.ts`.

### 2A. Option 1 Single-Row Music Capsule (`36px` Height)
- Build the Top Bar music player as a single-row `36px` tall pill (`rounded-full`) that aligns cleanly with the `52px` Top Bar without pushing vertical layout:
  - **Left:** Circular thumbnail (`26px × 26px`, `rounded-full`, actual cover/thumbnail of the playing track) with a smooth, gentle vinyl spin while playing (paused cleanly when music pauses).
  - **Center:** Single-line track title (`max-w-[120px]` to `150px`, clean ellipsis or subtle hover-marquee if long, `12px` medium weight). Zero Prev/Next buttons inside the collapsed capsule (those stay in the expanded iOS Music popover on click).
  - **Right:** Crisp circular Play/Pause toggle button (`26px × 26px`).
- **Actual Music Progress Perimeter Ring:**
  - Render an SVG `<rect rx="18" ry="18" pathLength="100" />` overlay around the capsule's exact perimeter, measured via `ResizeObserver` so stroke geometry stays razor-sharp at any width.
  - Drive `stroke-dashoffset` from real playback progress (`currentTime / duration * 100`).
- **Calm Dual-Color Cover Extraction:**
  - Create a lightweight client-side utility in `src/lib/musicUtils.ts` that samples the current track's cover image on an offscreen `32×32` `<canvas>` (with `crossOrigin = 'anonymous'` and a deterministic calm fallback palette when CORS blocks pixel reads).
  - Extract **two distinct, non-distracting hues** whenever the cover has multiple colors:
    1. **Capsule Base Tint:** Desaturated, soft/dim primary hue (clamped to low saturation `18%–32%`; soft light wash in Light mode, dim muted surface in OLED mode—never harsh black or neon).
    2. **Perimeter Progress Stroke:** Distinct soft secondary hue from the cover (muted pastel/amber/sage/slate contrast—never blinding vibrant neon) so the progress trace is effortlessly readable without distracting from study.

### 2B. Top Bar Layout & Icon Upgrades (`TopHud.tsx`)
- **Move Fullscreen OS Toggle to the Right-Most Edge:** Relocate the Fullscreen toggle button (`Maximize2` / `Minimize2`) to the **far-right-most** slot of `TopHud.tsx` (to the right of the Profile Avatar and all other Top Bar controls).
- **Replace Cinematic Study Mode Icon:** Replace the current AI-sparkles-like icon for Cinematic Study Mode with a bespoke, ultra-minimal **Cinema Aperture / Deep-Focus Lens** inline SVG (`viewBox="0 0 24 24"`, `strokeWidth="1.75"`, clean outer cinema frame or iris ring with inner optical aperture blades and center focus dot—zero sparkles or stars) so it unmistakably reads as immersive Cinematic Study Mode.

---

## 3. Study Planner (`/planner`) Redesign — Regain-Inspired Schedule

Target files: `src/pages/tools/StudyPlanner.tsx`, `src/stores/` (add `useScheduleStore.ts` backed by Dexie + Supabase sync).

Completely replace the previous Make My Day–style planner with a focused **Study Schedule** modeled on [Regain](https://regainapp.ai/)'s Schedule feature ([App Store](https://apps.apple.com/ch/app/regain-study-timer-for-focus/id6756349667?l=en-GB&platform=ipad), [StudyDuo Review](https://studyduo.app/blog/regain-app-review)):

### Core Capabilities
1. **One-Time & Recurring Focus Blocks:**
   - Clean **"+ New Schedule"** modal (`.locus-overlay-safe`) to create either a **One-Time** focus block (specific date) or a **Recurring Weekly** focus block (selectable `Mon–Sun` day pills).
   - Fields: Block Title, Subject / Workspace tag, Start Time & End Time (auto-computes duration), optional linked Exam Goal / Countdown, **Start Alarm Chime** toggle, and **Auto-Enter Cinematic Study Mode** toggle.
2. **Clean Weekly Schedule View:**
   - Top horizontal `Mon–Sun` day-strip selector showing active date, day dot indicators for scheduled blocks, and a calm summary header (total scheduled focus hours today + active schedule streak count).
   - Chronological focus block cards showing time window, title, subject pill, recurrence badge, and live status badge: **`Scheduled`**, **`Live`**, **`Paused`**, or **`Ended`**.
3. **Schedule Start Alarm & Lock-In Launch:**
   - Run a lightweight 15-second client scheduler check in `AppShell.tsx` (zero server cost). When a `Scheduled` block reaches its start time:
     - Play a gentle Web Audio schedule chime (respecting mute/SFX settings) and trigger a browser Notification if permission was granted.
     - Show a calm floating banner (`"Scheduled Focus Ready: [Block Title]"`) with a 1-tap **"Start Focus Lock-In"** CTA that transitions the block to `Live` and launches **Cinematic Study Mode** with the block's duration pre-loaded on the timer.
4. **Streak-Reset Warning Before Pausing:**
   - If the user attempts to pause or end a `Live` scheduled block before completion, show a confirmation dialog warning that pausing/stopping early will reset their active schedule streak, with **"Keep Focusing"** (primary) and **"Pause Anyway"** (secondary, sets status to `Paused`) buttons.

---

## 4. Sticky Walls (`/sticky-walls`) & Tasks (`/tasks`) Clean Split, Wall Redesign, Corkboard Threads & Dashboard Pin

Target files: `src/pages/StickyWalls.tsx`, `src/pages/Tasks.tsx`, `src/features/sticky-walls/StickyWallsBoard.tsx`, `src/features/sticky-walls/StickyNoteCard.tsx`, `src/features/sticky-walls/stickyWallUtils.ts`, `src/stores/useCommandStore.ts`, `src/pages/Dashboard.tsx`.

### 4A. Clean Separation Between Sticky Walls and Tasks Kanban
- **`StickyWalls.tsx`:** Clicking **Sticky Walls** opens **ONLY** the Sticky Wall (`StickyWallsBoard`). Remove the `Sticky Walls ↔ Kanban` view toggle and all Kanban board rendering from `StickyWalls.tsx`.
- **`Tasks.tsx`:** Upgrade the `List | Kanban` switcher (`SlidingGlassBar`) so **Tasks** owns the complete, polished Kanban experience tailored specifically to tasks:
  - Columns personalized for Tasks (e.g., `To Do`, `In Progress`, `Priority`, `Done`) with smooth drag-and-drop between columns + keyboard/button move fallback.
  - Task-specific card details: priority badge (`low`, `medium`, `high`, `critical`), due-date/overdue pill, workspace/subject tag, quick checkbox completion, inline quick-add at the top/bottom of each column, and batch/link navigation.

### 4B. Wall-First Sticky Walls Redesign (`StickyWallsBoard.tsx`)
- **Move All Controls Above the Wall:** Place `+ Add Note`, `Connect Thread`, `Organize Grid`, `Wall Backdrop`, and `Clear Board` inside a clean, slim **top toolbar above and outside the wall container**.
- **Pure Wall Canvas:** Remove floating control overlays from inside the wall area so the entire board below the toolbar feels like an unobstructed physical corkboard/studio wall where only pinned sticky notes and threads live.

### 4C. Interactive Corkboard Thread Connections (Selectable Colors + Optional Short Labels)
- **Data Model (Dexie + Supabase):** Add a `StickyThread` record:
  ```ts
  interface StickyThread {
    id: string;
    workspaceId: string;
    fromNoteId: string;
    toNoteId: string;
    color: 'red' | 'gold' | 'slate' | 'sage' | 'indigo';
    label?: string;
    createdAt: string;
  }
  ```
- **Color Palette (Calm & Tactile, Zero Neon):**
  - Classic Corkboard Red (`#C84B4B`), Warm Gold (`#C99A3B`), Charcoal Slate (`#64748B`), Sage Moss (`#5B8A72`), Muted Indigo (`#6366F1`).
- **Interaction Flow:**
  - Clicking **`Connect Thread`** in the top toolbar enters Thread Mode (showing a slim color-dot picker in the toolbar and a subtle hint: *"Click first note, then second note to connect"*).
  - Selecting Note A then Note B creates a curved SVG thread (quadratic Bézier curve with natural gravity droop) anchored directly between the top-center pushpin of Note A and Note B.
  - Immediately after connecting (or when clicking any existing thread), allow adding/editing an **optional short label** (max ~24 chars, e.g. `"Prerequisite"`, `"Exam Ch.3"`) displayed on a compact matte pill centered on the curve, plus a 1-click remove (`×`) button on hover/select.
  - **Live 60fps Tracking:** Whenever any note is dragged, organized into a grid, or resized, all connected SVG threads update their anchor coordinates and Bézier curves smoothly in real time. Deleting a note automatically cleans up its attached threads.

### 4D. Pin Sticky Note Widget to Dashboard
- Add a **`Pin to Dashboard`** icon button on each `StickyNoteCard.tsx` (persisting `pinnedToDashboard?: boolean` on `StickyNote`).
- In `src/pages/Dashboard.tsx`, render a compact **Pinned Stickies** widget (only shown when at least 1 note is pinned, or with a subtle 1-line link to pin notes) displaying pinned notes with their authentic paper tint, pushpin accent, slight organic tilt, quick unpin button, and 1-tap open into `/sticky-walls`.

---

## 5. OriginOS 7–Style Sticker Countdown Widgets on Dashboard

Target files: `src/components/countdowns/DashboardCountdownStrip.tsx`, `src/components/countdowns/CountdownPopover.tsx`, `src/stores/useCountdownStore.ts`, `src/lib/countdownUtils.ts`.

Upgrade Dashboard countdowns into customizable, expressive **OriginOS 7–inspired sticker widgets** while keeping the calm, non-distracting aesthetic:
- **4 Selectable Sticker Styles per Countdown** (`stickerStyle: 'ticket' | 'polaroid' | 'ribbon' | 'matte-sticker'`):
  1. **Ticket Stub (`ticket`):** Subtle left/right semicircular ticket notches, dashed stub divider, bold tabular day counter (`14d`), and event date stamp.
  2. **Polaroid Stamp (`polaroid`):** Clean matte border frame, gentle `-1.5deg` / `+1.5deg` organic tilt (straightening smoothly on hover), and handwritten-feel caption footer.
  3. **Ribbon Badge (`ribbon`):** Corner folded ribbon tag, miniature top tape/pushpin accent, and slim milestone progress bar.
  4. **Matte Glass Sticker (`matte-sticker`):** Die-cut squircle badge with subtle translucent border, soft muted accent wash, and bold sticker icon.
- **Personalization Controls in `CountdownPopover.tsx`:**
  - Let users choose the **Sticker Style**, **Sticker Icon** (GraduationCap, Trophy, Flame, Rocket, BookOpen, Calendar, Star, Target), and **Calm Matte Accent** (Amber, Rose, Sage, Indigo, Cyan, Slate) when creating or editing any countdown.
  - Keep strict contrast in both Light and `#000000` OLED modes, with zero harsh neon shadows.

---

## 6. Sync Custom Theme Pack Creator Icon Prompt & Registry to Current Dock

Target files: `src/theme/iconRegistry.ts`, `src/theme/customThemeEngine.ts`, `src/pages/ThemeCreator.tsx`, `src/theme/themeEngine.test.ts`.

Because the Dock Bar dropped `focus` and now includes `planner`, `habits`, and `sticky-walls`, synchronize the 12-icon custom theme pack pipeline so it maps 1:1 to the **exact 12 active Dock slots across both universes** (preserving the 4 columns × 3 rows grid slicer cleanly):

| Slot # | Canonical Icon Key | Dock Label | Universe |
| :--- | :--- | :--- | :--- |
| 1 | `dashboard` | Home | Both |
| 2 | `tasks` | Tasks | StudyVibe |
| 3 | `planner` | Schedule / Planner | StudyVibe |
| 4 | `habits` | Habits | StudyVibe |
| 5 | `library` | Library | StudyVibe |
| 6 | `sticky-walls` | Sticky Walls | StudyVibe |
| 7 | `tools` | Tools | StudyVibe |
| 8 | `music` | Music | StudyVibe |
| 9 | `ai` | AI Studio | StudyVibe |
| 10 | `analytics` | Analytics | StudyVibe |
| 11 | `batches` | Batches | Batchify |
| 12 | `revision` | Revision | Batchify |

### Required Changes
1. **`src/theme/iconRegistry.ts`:** Update `THEME_ICON_FILES` to the exact 12 canonical keys above (replacing `focus`, `settings`, `workspace` with `planner`, `habits`, `sticky-walls` in the 12-slot pack while keeping fallback Lucide icons for Top Bar utility controls like Settings/Workspace).
2. **`src/theme/customThemeEngine.ts`:**
   - Update `buildCustomIconPrompt(themeName, primaryHex, secondaryHex)` so the generated 4×3 (12-icon) AI image prompt explicitly describes these **exact 12 Dock icons** left-to-right, top-to-bottom:
     - **Row 1:** (1) Home / Dashboard emblem, (2) Tasks checklist shield, (3) Study Schedule calendar-clock, (4) Daily Habits flame/ring;
     - **Row 2:** (5) Library codex/book, (6) Pinned Sticky Note card, (7) Crossed Study Tools, (8) Headphones / Music emblem;
     - **Row 3:** (9) AI Neural Star (zero letters), (10) Rising 3-bar Analytics chart, (11) Batch Video Play stack, (12) Circular Revision loop.
   - Update `matchIconFileName()` aliases so filenames like `schedule`, `study-planner`, `habit`, `sticky`, `stickies`, `notes-wall` resolve cleanly, and gracefully ignore or map legacy `focus` files without crashing older theme ZIPs.
3. **`src/pages/ThemeCreator.tsx`:** Update helper copy, ZIP extraction error messages, and the 4×3 preview grid labels so all 12 slots display the new Dock names accurately.
4. **`src/theme/themeEngine.test.ts`:** Update unit tests for `THEME_ICON_FILES`, `buildCustomIconPrompt`, and `matchIconFileName`.

---

## 7. Verification & Acceptance Checklist
Before finishing, verify all of the following:
- [ ] `npm run build` succeeds with zero TypeScript or bundler errors.
- [ ] All unit tests pass (`phase8Utils.test.ts`, `themeEngine.test.ts`, `stickyWallUtils.test.ts`, `musicUtils.test.ts`, `countdownUtils.test.ts`).
- [ ] **No auto-refresh:** Service Worker updates show a non-blocking toast instead of forcing a reload.
- [ ] **Top Bar:** Option 1 Music Capsule (`36px`) traces real track progress with calm dual-color cover extraction; Fullscreen toggle sits at the right-most edge; Cinematic Study Mode uses the bespoke Cinema Aperture icon.
- [ ] **Planner (`/planner`):** Regain-inspired one-time/recurring schedule blocks, start alarm chime, Cinematic Study Mode launch, `Scheduled`/`Live`/`Paused`/`Ended` pills, and streak-reset warning on early pause.
- [ ] **Sticky Walls & Tasks:** Sticky Walls opens only the wall with controls in a top toolbar above the wall, live-tracking colored SVG threads with optional short labels, and 1-tap Pin to Dashboard; Tasks provides the full `List ↔ Kanban` switcher.
- [ ] **Dashboard:** Displays pinned sticky notes widget and OriginOS 7–style customizable sticker countdown widgets in both Light and `#000000` OLED modes.
- [ ] **Theme Creator:** Auto-generated 12-icon AI prompt and 4×3 slicer match the exact 12 current Dock icons.
