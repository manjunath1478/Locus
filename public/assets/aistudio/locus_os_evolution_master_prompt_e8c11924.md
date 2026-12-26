# LOCUS — Master OS Evolution & Hardening Build Prompt

Implement all sections below cleanly across the LOCUS codebase (**React 19, TypeScript, Vite, Tailwind CSS, TanStack Router, Zustand, Motion (`motion/react`), Dexie.js, 100% Pure Supabase + Vercel Hobby at ₹0/month**).

**Non-Negotiable Global Guardrails:**
- Preserve strict **StudyVibe ↔ Batchify 2-Universe Isolation**, **90/8/2 zero-gradient luxury color discipline**, and strictly **`light` (`#F8FAFC`) + `extra-dark` (`#000000` OLED)** modes (never re-introduce normal gray `dark` mode).
- Zero developer jargon (`Dexie`, `IndexedDB`, `Supabase`, `Edge Function`, `VAPID`, `PWA`, `localStorage`, `workspace_id`) on any user-facing screen—use warm, plain human copy.
- Zero `alert()` / `confirm()` dialogs, zero `dangerouslySetInnerHTML`, zero `VITE_*` secret keys.
- All animations must run strictly on GPU-composited properties (`transform`, `opacity`, `clip-path`) at 60fps and honor `prefers-reduced-motion`.

---

## PART 1 — Critical Bug Fixes (Implement First)

### 1.1 Fix Early-Terminated Timer Recording Full Duration (`src/pages/StudyMode.tsx`, `src/stores/usePomodoroStore.ts`)
- **Root Cause to Remove:** In `StudyMode.tsx` (`handleFinishSession`), remove the fallback that substitutes `meta.durationMins` when `elapsedFocusSec < 60`. In `usePomodoroStore.ts` (`completeSession`), never log `meta.durationMins` on manual early termination.
- **Exact Required Behavior:**
  - Always compute actual elapsed time:
    ```ts
    const actualElapsedSec = meta.isStopwatch
      ? Math.max(0, timeLeftSec)
      : Math.max(0, meta.durationSec - timeLeftSec);
    ```
  - **Under 1 Minute (`actualElapsedSec < 60`):** Discard the session cleanly. Do **NOT** insert a row into `focus_sessions`, do **NOT** increment streak/analytics, reset timer cleanly, and show a subtle non-blocking toast: `"Session under 1 min — not logged"`.
  - **1 Minute or More (`actualElapsedSec >= 60`):** Log the **exact actual time spent** (`duration_mins = Math.max(1, Math.round(actualElapsedSec / 60))`, `actual_seconds = actualElapsedSec`, `completed_fully = isNaturalCompletion`).
  - Display the real elapsed time (e.g., `"14m of 25m focused — Ended early"`) inside `SessionDebriefModal.tsx` and Analytics charts.

### 1.2 Fix Tools Lab Universe-Scope Items Disappearing (`src/components/tools/UniverseScopeControl.tsx`, `src/hooks/useToolCollections.ts`, `src/components/tools/ToolCollectionBar.tsx`)
- **Root Cause to Remove:** `UniverseScopePill` cycles one step at a time (`StudyVibe → Batchify → Both`). Clicking it inside StudyVibe immediately sets `Batchify`, causing `useToolCollections` to filter the item out before the user can click again to reach `Both`.
- **Exact Required Behavior:**
  - Replace the blind click-to-cycle `UniverseScopePill` with a **direct 3-option Sliding Glass Segmented Picker** (`StudyVibe` | `Batchify` | `Both`) rendered inline or inside a crisp 1-tap popover so users select their exact destination directly without passing through the hidden universe.
  - When a user intentionally moves an item out of the active universe, show a 5-second toast with a working **`Undo`** button (`"Moved to Batchify · Undo"`) that immediately reverts `universeScope`.
  - Add a subtle **`Show Other Universe (+N)`** toggle pill inside `ToolCollectionBar.tsx` (whenever `hiddenCount > 0`) so users can always view and re-scope hidden collections in 1 click without switching universes.

---

## PART 2 — iOS / macOS Sliding Liquid-Glass Interaction System

### 2.1 Reusable Sliding Glass Engine (`src/components/ui/SlidingGlassBar.tsx`)
Build a reusable, touch- and pointer-friendly sliding indicator component powered by `motion/react`:
- **Spring Physics:** Shared `layoutId` translucent glass capsule with spring `{ type: 'spring', stiffness: 420, damping: 32, mass: 0.75 }` and subtle specular top rim (`inset 0 1px 0 rgba(255,255,255,0.22)`).
- **Pointer Drag-to-Scrub:** Support `onPointerDown`, `onPointerMove`, `onPointerUp`, and `setPointerCapture` across the bar container. As a user drags their finger or cursor across items, hit-test `[data-slide-item]` elements smoothly:
  - The glass capsule **glides and stretches subtly (`scaleX: 1.08` while scrubbing)** to follow the active finger/pointer position in real time.
  - Show a crisp floating label pill directly above the currently scrubbed icon/option on touch/mobile.
  - Trigger optional subtle Web Audio micro-tick (`sfx.ts`) when crossing item boundaries, and commit navigation/selection cleanly on pointer release.
- **Apply Everywhere Applicable:**
  1. Mobile & Tablet Bottom Bar (`MobileBottomNav.tsx`)
  2. Desktop Bottom Dock (`DesktopDock.tsx`)
  3. Tasks segmented switch (`Kanban` ↔ `Sticky Walls`)
  4. Tools Universe Scope 3-option picker (`StudyVibe` | `Batchify` | `Both`)
  5. Settings section tabs (`Appearance`, `Notifications`, `Workspaces`, `Offline`, `AI`)
  6. Study Mode clock face & timer mode switches (`Pomodoro`, `Deep 50`, `Stopwatch`)

---

## PART 3 — Option B Fixed Single-Row Mobile & Tablet Bottom Bar (Zero `More` Sheet)

### 3.1 `src/components/layout/MobileBottomNav.tsx`
- **Remove the `More ⊞` button and Bottom Sheet modal completely.**
- Because **Settings** now opens from the **Top-Right Profile Avatar**, display **every active-universe route directly in one fixed single row** with **zero horizontal scrolling** (`flex w-full items-center justify-between`, no `overflow-x-auto`):
  - **StudyVibe Universe (8–9 items):** `Home`, `Focus`, `Study`, `Tasks`, `Library`, `Tools`, `Music`, `AI`, `Analytics` (or `Revision`—keep clean equal `flex-1` slots).
  - **Batchify Universe (4–5 items):** `Batches`, `Library`, `Tools`, `AI`, `Revision`.
- **Ergonomics & Polish:**
  - On mobile (`< 768px`): Crisp icon-only single row (`20px` icons inside full-height `44px` tap slots) using `SlidingGlassBar` so the glass capsule slides smoothly between icons on tap or finger-scrub, popping a clean floating tooltip pill (`"Tasks"`, `"Library"`, etc.) above the active/scrubbed icon.
  - On tablets (`>= 768px` and `< 1024px`): Spacious single row with crisp icon + compact `10px` label underneath.
  - Respect `env(safe-area-inset-bottom)` and `100dvh` so mobile browser bars never clip the dock.

---

## PART 4 — macOS-Style Alive Top Bar & Top-Right Profile Avatar (`TopHud.tsx`)

### 4.1 Single Slim Row (`38px–42px`, Zero Wrapping)
Organize `src/components/layout/TopHud.tsx` into 3 crisp zones:
- **Left Zone:**
  - Compact **LOCUS brand emblem** (`/locus-website-logo-256.webp` or fallback monogram) — click opens `Ctrl+K` Command Palette.
  - **Workspace Dropdown Pill** (`● Exam ▾`) — 1-click workspace switcher.
- **Center Zone (Dynamic Island):**
  - Live Pomodoro countdown (`font-variant-numeric: tabular-nums`) + animated 3-bar Music/Ambient waveform when audio is active. Hovering or tapping expands a clean floating mini-controller (Play/Pause, Skip, Ambient Mixer, Quick Timer).
- **Right Zone (macOS Status Cluster + Profile Avatar):**
  - **Pinned Countdown Chip (Desktop):** Shows nearest pinned deadline (`CIE-2 · 4d 6h`) with urgency tint (`>14d` neutral, `3–14d` accent, `<72h` amber/crimson). Clicking opens the **Multi-Countdown Popover** with all countdowns, progress bars, and `+ Add Countdown`.
  - **Quick Capture (`+`) Button (Desktop):** Opens a compact popover to create a Quick Task, Note, Sticky Note, or Countdown without leaving the current page.
  - **Streak & Focus Ring Pill (Desktop):** Compact streak counter + tiny circular progress ring toward daily focus goal.
  - **Live Day, Date & Clock:** macOS format **`Sat, Nov 28  9:04 PM`** (`tabular-nums`, updates cleanly on minute tick without re-rendering parent layout). Clicking opens a sleek **Mini Calendar + Today's Habits & Agenda Popover**.
  - **Icon-Only Universe Switcher:** Triggers the selected Cinematic Universe-Switch Animation.
  - **Circular Profile Avatar (Far Top-Right):** Shows the user's Google photo, custom uploaded avatar, or styled monogram. **Clicking directly navigates to `/settings`.**
- **Mobile (`< 768px`) Slim Row:** Show `Workspace Pill` + `Dynamic Island` + `Compact Clock (9:04 PM)` (tap opens Countdowns, Quick Capture & Agenda drawer) + `Icon-Only Universe Switcher` + `Circular Profile Avatar`.

---

## PART 5 — OriginOS 6 Rounded Corners, Adjustable Glass Liquidity & Redesigned Profile/Settings Hub

### 5.1 OriginOS 6–Style Global Rounded Corners Slider (`src/theme/themes.css`, `src/stores/useThemeStore.ts`)
- Add `radiusScale: number` (`0` to `100`, default `68`) to `useThemeStore` (persisted in `localStorage` and synced to `profiles.radius_scale`).
- Set `--radius-scale` (`0.00` to `1.00`) on `document.documentElement` and derive global radius tokens across the entire website:
  ```css
  :root {
    --radius-scale: 0.68;
    --radius-sm: calc(3px + var(--radius-scale) * 9px);     /* 3px -> 12px */
    --radius-md: calc(4px + var(--radius-scale) * 14px);    /* 4px -> 18px */
    --radius-card: calc(4px + var(--radius-scale) * 22px);  /* 4px -> 26px */
    --radius-modal: calc(6px + var(--radius-scale) * 24px); /* 6px -> 30px */
    --radius-dock: calc(8px + var(--radius-scale) * 24px);  /* 8px -> 32px */
  }
  ```
- Bind `GlassCard`, buttons, inputs, modals, popovers, Sticky Notes, and Docks to these tokens so dragging the **`Square ────○ Round`** slider in Settings smoothly morphs the entire website's corner geometry live in `O(1)` time.
- Render a **Live Interactive Preview Card** directly above the slider in Settings (matching OriginOS 6's clean `Square` / `Round` labeled slider).

### 5.2 Adjustable Glass Liquidity Slider (`0% Matte ────○ 100% Liquid`)
- Add `glassLiquidity: number` (`0` to `100`, default `55`) to `useThemeStore` (persisted + synced to `profiles.glass_liquidity`).
- Continuously drive root CSS custom properties in `O(1)` time:
  - `--glass-blur`: `calc(var(--glass-liquidity) * 36px)` (`0px` Matte → `36px` Pure Liquid)
  - `--glass-saturate`: `calc(100% + var(--glass-liquidity) * 110%)` (`100%` → `210%`)
  - `--glass-opacity`: smoothly interpolates from solid matte (`0.96` OLED / `0.98` Light) down to translucent liquid (`0.10` OLED / `0.48` Light — clamped on Light mode to guarantee WCAG text contrast)
  - `--glass-rim-alpha`: `calc(var(--glass-liquidity) * 0.22)`
- Provide 3 quick-tap preset pills directly below the slider (`Matte 0%`, `Frosted 55%`, `Pure Liquid 100%`) using `SlidingGlassBar`.

### 5.3 Redesigned Profile & Settings Hub (`src/pages/Settings.tsx`)
- **Profile Hero Card (Top of Settings):**
  - Editable circular **Avatar** (upload image → client-side resize/compress to `256×256` WebP stored locally + synced URL, or use Google photo / monogram).
  - Editable **Display Name** & **Study Bio / Target Goal** (e.g., *"B.Tech CSE · Targeting 9.0+ CGPA"*).
  - **Account Status Badge:** Shows linked Google email or Guest badge with 1-tap *Link Google Account* (`supabase.auth.linkIdentity`).
  - **Live Activity Summary Strip:** Current Streak, Total Focus Hours, and Active Universe pill.
- **Clean Grouped Navigation (via `SlidingGlassBar` tabs):**
  1. **Appearance & Motion:** Light / OLED Black toggle, Glass Liquidity Slider + Presets, OriginOS Rounded Corners Slider + Live Preview, 9 Built-in Theme Packs + Custom Theme Pack Creator, and **Universe Switch Animation Selector** (with 1-click *Preview Transition* button).
  2. **Notifications & Reminders:** Master Push Toggle, Daily Reminder Time picker, Pomodoro Sound/Alert toggles, *Send Test Notification* button, and helpful iOS Home-Screen install tip when opened in non-installed iOS Safari.
  3. **Workspaces & Countdowns:** Manage workspaces and pinned countdowns.
  4. **Offline & Data:** Export/Import backup, clear local cache.
  5. **AI & Connected Providers:** Quick jump to AI Key Vault & daily free quota meter.

---

## PART 6 — All Cinematic Universe-Switch Animations (`UniverseTransitionOverlay.tsx`)

Upgrade `src/components/layout/UniverseTransitionOverlay.tsx` (`createPortal` at `z-[99999]`, GPU-only `transform` / `clip-path` / `opacity`) to support **6 selectable styles** stored in `useUniverseStore.animationStyle` (synced to `profiles.universe_transition_style`), defaulting to **`curtain`**:

1. **`curtain` — Theatrical Split-Curtain Reveal (Default, ~950ms):**
   - `0–320ms`: Twin dark obsidian-and-gold metallic curtains sweep inward from left and right edges (`translateX(-100% → 0%)` and `translateX(100% → 0%)`).
   - `320–500ms`: Curtains lock at center with a glowing vertical accent seam, bold destination universe title (`STUDYVIBE` / `BATCHIFY`), and subtle theme Web Audio chime. Swap active universe cleanly behind the closed curtains.
   - `500–950ms`: Curtains smoothly part outward (`cubic-bezier(0.22, 1, 0.36, 1)`) revealing the newly mounted universe with a subtle `scale(0.985 → 1.0)` settle.
2. **`blade` — Anamorphic Diagonal Blade Wipe (~850ms):**
   - A sharp `15°` glowing light slash cuts diagonally across the viewport using `clip-path: polygon(...)`, splitting the outgoing screen into two sliding halves while the incoming universe scales smoothly into focus.
3. **`shutter` — Cinematic Shutter / Iris Reveal (~900ms):**
   - Horizontal cinema letterbox shutters close from top and bottom with the theme's transition backdrop flashing briefly at center, then open cleanly into the destination universe.
4. **`rrr` — Classic RRR Anchor Portal (~950ms):** Keep existing giant glowing anchor letter + horizontal flare + theme backdrop.
5. **`fast` — Fast Cut (250ms):** Quick spring cross-fade.
6. **`off` — Instant (0ms):** Immediate switch with zero overlay.

---

## PART 7 — Multi-Countdown Widgets & Habit / Daily Ritual Tracker

### 7.1 Multi-Countdown Widgets (`src/stores/useCountdownStore.ts`, `src/components/countdowns/`)
- Store countdowns (`id`, `workspace_id`, `title`, `target_at`, `created_at`, `category`, `accent_color`, `is_pinned_topbar`) in Supabase `countdowns` + Dexie offline cache.
- **3 Synchronized Surfaces:**
  1. **Top Bar Pinned Chip & Popover:** Displays nearest pinned countdown; clicking opens all countdowns + quick add/delete/pin.
  2. **Dashboard Countdown Strip (`Dashboard.tsx`):** Clean row of up to 4 live `DD : HH : MM` tabular countdown cards with elapsed progress bar and urgency tinting.
  3. **Cinematic Study Mode:** Optional subtle milestone badge beneath the clock (`4 days until OS Exam`).

### 7.2 Habit & Daily Ritual Tracker (`src/pages/tools/HabitTracker.tsx` + Dashboard Card)
- Add **Habit & Daily Ritual Tracker** as a `React.lazy()` module inside **Tools Lab** (supporting multi-collection & `StudyVibe | Batchify | Both` scoping) AND a compact **Today's Rituals** checkable card on `Dashboard.tsx`.
- Features:
  - Create/edit daily habits (`title`, `icon`, `reminder_time`, `target_days_per_week`, `color`).
  - Interactive **7-day check strip** + **30-day completion grid** + per-habit current & best streak badges.
  - 1-tap completion fires subtle micro-SFX and updates the Dashboard streak pulse instantly.

---

## PART 8 — True Background Web Push Notifications + Local Alerts (₹0/Month)

### 8.1 Database Migration (`supabase/migrations/004_os_evolution.sql`)
Create a clean idempotent migration with InitPlan RLS (`(SELECT auth.uid()) = user_id`) on every new table:
- `ALTER TABLE public.profiles` add columns: `avatar_url text`, `study_bio text`, `radius_scale integer default 68`, `glass_liquidity integer default 55`, `universe_transition_style text default 'curtain'`, `notifications_enabled boolean default false`, `daily_reminder_time text default '20:00'`.
- `ALTER TABLE public.focus_sessions` add columns: `actual_seconds integer`, `completed_fully boolean default true`.
- `CREATE TABLE public.countdowns` (`id uuid pk`, `user_id uuid`, `workspace_id uuid`, `title text`, `target_at timestamptz`, `category text`, `accent_color text`, `is_pinned_topbar boolean default false`, `created_at timestamptz`).
- `CREATE TABLE public.habits` (`id uuid pk`, `user_id uuid`, `workspace_id uuid`, `universe_scope text default 'both'`, `title text`, `icon text`, `reminder_time text`, `is_archived boolean default false`, `created_at timestamptz`).
- `CREATE TABLE public.habit_logs` (`id uuid pk`, `user_id uuid`, `habit_id uuid fk`, `log_date date`, `completed boolean default true`, unique `(habit_id, log_date)`).
- `CREATE TABLE public.push_subscriptions` (`id uuid pk`, `user_id uuid`, `endpoint text unique`, `p256dh text`, `auth text`, `user_agent text`, `created_at timestamptz`).

### 8.2 Background Push Edge Function (`supabase/functions/send-push-reminders/index.ts`)
- **Security:** Verify `Authorization: Bearer <CRON_SECRET>` (or authenticated user JWT strictly for self-test mode `{ testOnly: true }`). Never expose `VAPID_PRIVATE_KEY` to the frontend.
- Read `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` from `Deno.env`.
- On daily cron trigger: query `push_subscriptions` joined with `profiles` (`notifications_enabled = true`), check each user's uncompleted habits for today + countdowns within 72 hours, and send a concise Web Push JSON payload (`{ title, body, url, tag }`). Automatically delete subscriptions returning HTTP `404` or `410`.
- Wire `api/keepalive.ts` (already triggered daily by Vercel Hobby cron) to also call `send-push-reminders` with `CRON_SECRET` so both Supabase keep-alive and daily push reminders run at **₹0/month**.

### 8.3 PWA Service Worker & Local Notifications (`src/sw.ts`, `src/lib/notifications.ts`)
- Configure `vite-plugin-pwa` with `strategies: 'injectManifest'` (or append custom push handlers) to handle:
  - `self.addEventListener('push', ...)`: Displays native OS notification with `/pwa-192x192.png` icon and vibration.
  - `self.addEventListener('notificationclick', ...)`: Focuses existing LOCUS tab or opens the exact deep link (`/tools?tab=habits`, `/`, `/study`).
- For live in-session Pomodoro completions & breaks while LOCUS is open/backgrounded, fire instant local notifications via `registration.showNotification(...)` so timer alerts require zero server calls.

---

## PART 9 — Mandatory Verification Gate
Before finishing, verify all of the following via `tsc --noEmit`, `npm run build`, and live browser checks at **1440px desktop** and **390px mobile**:
1. Terminating a timer at `< 60s` discards it with a toast; terminating at `>= 60s` logs the exact actual minutes spent and `completed_fully: false`.
2. Changing a Tool collection's universe scope uses the direct 3-option sliding picker, offers a working `Undo` toast, and hidden items stay accessible via `Show Other Universe (+N)`.
3. Dragging or tapping across the **Option B fixed single-row Mobile Bottom Bar** (zero `More` sheet, zero horizontal scroll) and segmented switches smoothly glides the iOS/macOS glass pill.
4. Dragging the **OriginOS Rounded Corners** and **Glass Liquidity** sliders in `/settings` updates the entire website live with zero layout glitches in both Light and OLED Black modes.
5. Clicking the **Top-Right Profile Avatar** opens the redesigned Profile + Settings Hub; all 6 Universe-Switch Animations preview and execute cleanly at 60fps.
6. Multi-Countdowns, Habit & Daily Ritual Tracker, and Notification opt-in + Test Notification flow work cleanly end-to-end with zero console errors and zero developer jargon in the UI.
