# LOCUS — Surgical Polish Prompt (15% Safe Overlays, iOS Music Player, Playlist Persistence, Cinematic Timer + Custom Timer & Upgraded Switcher/Avatar)

Apply these **surgical upgrades** to the LOCUS codebase without breaking any existing routes, Supabase sync, or 2-Universe isolation.

**Strict Do-Not-Touch Boundaries:**
- Do **NOT** reorganize or change the existing Top Bar (`TopHud.tsx`) layout/alignment.
- Do **NOT** change the compact live Music pill in the Top Bar—keep its current compact pill intact.

---

## 1. Protected 15% Liquid Safe Surface for Overlays, Popovers, Modals & Dock (`src/theme/themes.css`)
- **Problem Solved:** When users raise Glass Liquidity toward `100%` (or switch finishes), expanded Top Bar popovers, Session Finished pop-up windows, and the Bottom Dock lose text readability over busy pages.
- **Exact Implementation:**
  - Define a dedicated protected surface token `--surface-overlay-safe` on `:root` (`extra-dark` OLED) and `html[data-mode="light"]` that stays **permanently locked at ~15% liquid translucency (85% opaque frosted base)** regardless of the user's `glassLiquidity` slider or finish preset:
    ```css
    :root {
      --surface-overlay-safe-bg: rgba(12, 13, 18, 0.85);
      --surface-overlay-safe-border: rgba(255, 255, 255, 0.14);
      --surface-overlay-safe-blur: 24px;
    }
    html[data-mode="light"] {
      --surface-overlay-safe-bg: rgba(255, 255, 255, 0.88);
      --surface-overlay-safe-border: rgba(15, 23, 42, 0.12);
    }
    .locus-overlay-safe {
      background: var(--surface-overlay-safe-bg) !important;
      backdrop-filter: blur(var(--surface-overlay-safe-blur)) saturate(150%) !important;
      -webkit-backdrop-filter: blur(var(--surface-overlay-safe-blur)) saturate(150%) !important;
      border: 1px solid var(--surface-overlay-safe-border) !important;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 20px 50px rgba(0, 0, 0, 0.45);
    }
    ```
  - Apply `.locus-overlay-safe` to:
    1. **ALL Expanded Top Bar Popovers / Dropdowns** (Expanded Timer, Expanded iOS Music Player, Countdown Popover, Quick Capture Popover, Calendar/Clock Popover, Workspace Dropdown).
    2. **Session Finished / Debrief Modals** (`SessionDebriefModal.tsx` and any Pomodoro completion dialog).
    3. **Bottom Navigation Dock** (`DesktopDock.tsx` and `MobileBottomNav.tsx`).
  - Keep user-controlled `glassLiquidity` (`0% → 100%`) applying strictly to main page cards and panels—never weakening contrast on the 3 protected surfaces above.

---

## 2. Exact iOS-Style Expanded Music Player & Persistent Last-Played Playlist (`TopHudDynamicIslands.tsx`, `useMusicStore.ts`)
- **Keep the compact live Music pill in `TopHud` untouched.**
- **Expanded Top Bar Music Popover (Exact iOS Dynamic Island / Lock-Screen Style, using `.locus-overlay-safe`):**
  - Clean `rounded-[28px]` card featuring:
    - Rounded square album art (`56×56px`) with subtle colored ambient shadow glow.
    - Track title (bold, single-line truncate) + Artist & Active Playlist subtitle + animated 4-bar audio equalizer synced to `isPlaying`.
    - Interactive iOS-style progress scrubber (`<input type="range">`) with live tabular elapsed (`1:42`) and remaining (`-1:46`) timestamps.
    - Centered large circular Play/Pause button flanked by crisp Previous & Next buttons, plus quick Ambient Soundscape / Volume toggle.
- **Fix Playlist & Last-Track Persistence Across App Close / Reload (`src/stores/useMusicStore.ts`):**
  - Persist `{ activePlaylistId, viewedPlaylistId, activeTrackId, currentTimeSec, queueTrackIds, isShuffled, repeatMode }` to `localStorage` (key `locus_music_playback_v2`) on every playlist switch, track change, pause, every `5s` during playback, and on `visibilitychange` / `beforeunload`.
  - On store hydration (`initMusic` / boot): **always restore the exact saved `activePlaylistId`, `activeTrackId`, and `currentTimeSec`** (never reset back to the default playlist when the user played a different playlist before closing the app). Ready to resume from the exact saved track and second on 1 tap.

---

## 3. Cinematic Live Timer Pill, Expanded `Stop Session` & Global Custom User Timer (`TopHudDynamicIslands.tsx`, `usePomodoroStore.ts`, `Focus.tsx`, `StudyMode.tsx`)
- **Cinematic Effect on Live Timer Pill ONLY:**
  - Upgrade the compact live **Timer** pill in `TopHud` with a subtle obsidian-metallic lens finish, animated specular light-sweep shimmer along the rim (`5.5s` GPU-only `transform` sweep, disabled on `prefers-reduced-motion`), and a soft breathing accent pulse dot while running. (Do **not** alter the compact live Music pill.)
- **Expanded Top Bar Timer Popover (using `.locus-overlay-safe`):**
  - Add a prominent **`Stop Session`** button alongside **`Pause / Resume`** and **`Reset`**.
  - Clicking **`Stop Session`** calls the exact same early-termination handler in `usePomodoroStore`:
    - If `actualElapsedSec < 60`: discards cleanly with toast `"Session under 1 min — not logged"`.
    - If `actualElapsedSec >= 60`: records exact `actual_seconds` & `duration_mins` (`completed_fully: false`) and opens the protected `.locus-overlay-safe` Session Debrief modal.
- **User-Selectable Custom Timer Everywhere (`1–240 min`):**
  - Add `customDurationMins: number` and `setCustomTimer(mins: number)` to `usePomodoroStore.ts` (persisted in `localStorage`).
  - Expose a clean **`Custom [ __ ] min → Set`** control (validated `1–240` min, alongside existing presets like `25m` / `50m`) in **every timer UI across the app**:
    1. Expanded Top Bar Timer Popover (`TopHudDynamicIslands.tsx`)
    2. Focus Page (`src/pages/Focus.tsx`)
    3. Cinematic Study Mode Pre-Flight Lock-In & Controls (`src/pages/StudyMode.tsx`, `SessionLockInModal.tsx`)
    4. Any floating timer widget

---

## 4. Aesthetic, Eye-Catching Universe Switcher & Profile Avatar (`TopHud.tsx`)
- **Upgraded Universe Switcher (Far Top-Right):**
  - Replace the plain small switcher icon with a crafted, eye-catching **dual-tone metallic glow badge** (`h-8`, rounded-full, crisp `1px` accent border, inner specular highlight, subtle ambient glow + hover lift):
    - Inside **StudyVibe**: warm royal-gold/amber rim badge with crisp Play/Batchify icon (showing destination clearly on desktop, icon-badge on compact mobile).
    - Inside **Batchify**: cool electric-indigo/cyan rim badge with crisp StudyVibe orb/focus icon.
- **Upgraded Profile Avatar (Far Top-Right, Click Opens `/settings`):**
  - Replace the plain short icon with a **`32px–34px` circular Profile Avatar wrapped in a live conic-gradient Focus Progress Ring** (visually filling around the avatar border based on today's focused minutes vs. `daily_goal_mins`), displaying the user's uploaded/Google avatar or bold metallic monogram plus a tiny emerald online status dot.

---

## Verification Gate
Before finishing, verify with `tsc --noEmit`, `npm run build`, and live desktop (`1440px`) + mobile (`390px`) browser checks:
1. Setting Page Glass Liquidity to `100%` still keeps **all expanded Top Bar popovers**, **Session Finished modals**, and the **Bottom Dock** crystal-clear at the protected ~15% liquid safe surface in both Light and OLED Black modes.
2. Playing a non-default playlist, closing/reloading the browser tab, and reopening LOCUS restores that exact playlist and last played track automatically.
3. Top Bar alignment and the compact live Music pill remain untouched; expanding Music shows the exact iOS-style player; expanding Timer shows the cinematic pill, working **`Stop Session`** (`< 60s` discard, `>= 60s` exact elapsed log), and **`Custom [__] min`** input (also available in Focus & Study Mode).
4. Upgraded Universe Switcher badge and Streak-Ring Profile Avatar look crisp and navigate cleanly to universe switch / `/settings`.
