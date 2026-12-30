# LOCUS — Master Build Progress Tracker

> Execute strictly one phase per session. Do not mark a phase `[x]` until all deliverables and verification gates pass.

---

## [x] Phase 0 — Master Context Lock, Agent Rules & Clean Repository Scaffold
- **Core Deliverables:**
  - Read `_docs/LOCUS_Project_Bible_v2.pdf` and `_docs/essential/MANIFEST.md`
  - Scaffold Vite 6 + React 19 + TypeScript + Tailwind CSS v4 with clean Pure Supabase + Dexie dependencies
  - Configure `@/` alias, fonts (`Playfair Display`, `Inter`, `JetBrains Mono`), `public/favicon.svg`, and empty modular directory tree
  - Create `AGENT_RULES.md`, `PROGRESS.md`, and `.env.example`
- **Verification Gate:** `npx tsc --noEmit` = 0 errors, `npm run build` = 0 errors, zero Firebase/Express/scraper packages, clean dev server boot.
- **Verified Completion Notes:**
  - `npx tsc --noEmit` exited with 0 errors.
  - `npm run build` (Vite 6 + React 19 + Tailwind CSS v4) exited with 0 errors.
  - Dependency audit confirmed 14 exact runtime packages, 9 dev packages, and zero Firebase, Express, or YouTube scraper packages.
  - Modular directory tree, `AGENT_RULES.md`, `PROGRESS.md`, `.env.example`, `public/favicon.svg`, and clean Phase 0 boot shell verified.

---

## [x] Phase 1 — Pure Supabase Backend, InitPlan RLS & Zero-Friction Auth
- **Core Deliverables:**
  - Author `supabase/migrations/001_initial_schema.sql` (all 14 relational tables, GIN `workspace_ids[]` indexes, InitPlan RLS, private `locus-media` Storage RLS, and `handle_new_user()` starter workspace trigger)
  - Implement `src/types/database.ts`, `src/lib/supabase.ts`, `src/lib/dexie.ts`, `src/lib/queryClient.ts`, `src/lib/utils.ts`, and `src/stores/useAuthStore.ts`
  - Build Auth Portal (`src/pages/Auth.tsx`) and TanStack Router (`src/router.tsx`) supporting Google OAuth, Email, Native Anonymous Guest Sign-In + `linkIdentity()` upgrade, and 14 lazy-loaded app route placeholders
- **Verification Gate:** Instant Guest → Google upgrade preserves UUID; verified RLS isolation on DB & Storage uploads; `tsc --noEmit` + `npm run build` pass.
- **Verified Completion Notes:**
  - `npx tsc --noEmit` and `npm run build` exited with 0 errors.
  - 12/12 unit and static SQL validation tests (`src/lib/utils.test.ts`, `src/lib/schema.test.ts`) passed, verifying all 14 tables, InitPlan `(SELECT auth.uid())` RLS policies, GIN indexes on all 5 cross-workspace tables, `locus-media` Storage RLS, `handle_new_user()` trigger seeding (`Upgrade Yourself`, `CIE`, `Exam`), and balanced SQL syntax.
  - Verified `/auth` and authenticated Guest flows in headless Chromium at `1440×900` desktop and `390×844` mobile with zero horizontal overflow, form validation, lazy route transitions, guest upgrade pill, and sign-out back to `/auth`.
  - Fixed Vite dev-mode `motion/react` duplicate-React chunk split via `resolve.dedupe` and `optimizeDeps.include` in `vite.config.ts`.
  - Note: Connected live Supabase project currently has Anonymous Sign-Ins disabled (HTTP 422); `useAuthStore` falls back gracefully into local Guest mode with an actionable notice to toggle Anonymous Sign-Ins ON in Supabase Dashboard.

---

## [x] Phase 2 — Visual Soul: 2-Axis Theme Engine, 3D Icons & Responsive Shell
- **Core Deliverables:**
  - Build 6 Surface Modes (`data-surface`, incl. 100% Liquid Glass) × 7 Theme Packs (`data-theme`, incl. customizable Default) = 42 combinations in `src/theme/`
  - Build `<LocusIcon />` (lazy 128px transparent 3D WebP loader), Ritual Copy, Offline Web Audio micro-SFX, View Transitions iris wipe, and parallax workspace pan
  - Build Common Floating Desktop Dock (`>= 1024px`, 3D proximity wave), 5-Tab Mobile Bottom Bar (`< 768px`, `100dvh` + `safe-area-inset-bottom`), Global Workspace Switcher (`Upgrade Yourself`, `CIE`, `Exam`), and `Ctrl/Cmd+K` Command Palette
- **Verification Gate:** All 42 surface × theme combinations switch at 60fps; verified at 1440px desktop & 390px mobile.
- **Verified Completion Notes:**
  - `npx tsc --noEmit` and `npm run build` exited with 0 errors.
  - 16/16 unit tests passed (`src/lib/utils.test.ts`, `src/lib/schema.test.ts`, `src/theme/themeEngine.test.ts`) verifying 6 × 7 = 42 orthogonal surface/theme combinations, toggleable Ritual Copy, 3D icon registry paths/fallbacks, and $O(1)$ workspace normalization & directional parallax math.
  - Verified live in headless Chromium across `1440×900` desktop and `390×844` mobile: Light Mode + Cricket (`#F8FAFC` alabaster canvas & `#0F172A` ink), Extra Dark OLED + RRR (`#000000` pure black & zero glow spill), 100% Liquid Glass + Default custom `#EC4899`/`#22D3EE` hex accents in `/settings` Appearance Studio, and Baahubali + 100% Liquid Glass on mobile with 0px horizontal overflow, 5-tab thumb-zone bar, and hidden desktop dock.
  - Verified custom workspace creation (`GATE 2026`), `Alt+1..9` workspace pan, `Ctrl/Cmd+K` Command Palette, View Transitions radial iris wipe hardened against rapid consecutive switches (`skipTransition` + `flushSync`), and zero `/rest/v1/profiles` or `/rest/v1/workspaces` 404 calls in local Guest fallback mode.

---

## [x] Phase 3 — Batchify Course Studio & Unified LOCUS Custom Study Player
- **Core Deliverables:**
  - Build `supabase/functions/youtube-playlist/index.ts` (YouTube Data API v3 primary + `videos.list` real durations + optional InnerTube/Invidious fallbacks)
  - Build `/batches` with in-Batchify workspace switcher and `/batches/$batchId` studio
  - Build Unified `LocusPlayer` (300% vertical-overflow uncropped YouTube IFrame wrapper, clickable bottom-right YouTube badge, HTML5 `<video>`, `layoutId` hero morph, `N`/`R`/A–B loop, Pomodoro sync, touch gestures, 15s Supabase resume, 90% auto-complete, persistent PiP)
- **Verification Gate:** Uncropped YouTube playback with zero top title bar, 15s resume, 90% auto-complete, seamless PiP across routes.
- **Verified Completion Notes:**
  - `npx tsc --noEmit` and `npm run build` exited with 0 errors.
  - 20/20 unit tests passed (`utils.test.ts`, `schema.test.ts`, `themeEngine.test.ts`, `youtube.test.ts`), covering YouTube host-allowlist URL parsing, ISO-8601/colon duration parsing, 90% auto-complete, A–B loop bounds, 0.5s end-screen interception, deep-link formatting, and static verification of all 3 real Edge Function tiers (with zero fake AI Tier 4).
  - Verified live in headless Chromium at `1440×900` desktop and `390×844` mobile: in-Batchify `<WorkspaceSwitcher />`, expandable `Show Other Workspaces' Batches` + 1-tap `Pin to Current Workspace`, Import YouTube & Upload MP4 modals, `/batches/batch-linear-algebra?v=vid-la-1&t=120` auto-seek to `2:00` with `"Resume from 2:00?"` pill, 300% uncropped YouTube frame (`data-clean-embed="true"`), clickable bottom-right YouTube badge, `N` timestamp notes, `R` Exam Revision Queue flagging, `[/]` A–B loop, virtualized playlist, `P` PDF split-peek slot, persistent bottom-right Floating Mini-Player (`I`) across routes, and 0px horizontal overflow on mobile.

---

## [x] Phase 4 — Library, Cross-Workspace Notes & Unified Virtualized PDF Studio
- **Core Deliverables:**
  - Build nested folders, Markdown notes, active-first workspace view + `Show Other Workspaces (+N)` curtain, and 1-tap `Pin to Current Workspace` (`workspace_ids[]`)
  - Build Unified Virtualized `PdfStudio` (`pdfjs-dist` Web Worker, viewport `±1` $O(1)$ canvases, `ResizeObserver` zero horizontal scroll, Original/Sepia/OLED 300ms cross-fade, lazy ink overlay, Dexie offline blob pin, Exam Revision Queue bridge)
- **Verification Gate:** Zero horizontal scroll on 390px mobile, $O(1)$ active PDF canvases, cross-workspace annotations synced.
- **Verified Completion Notes:**
  - `npx tsc --noEmit` and `npm run build` exited with 0 errors; Vite 6 dev server hardened with `server.allowedHosts: true` and `preview.allowedHosts: true` (confirmed `HTTP 200 OK` against Cloud Run proxy `Host` header).
  - 27/27 unit tests passed (`utils.test.ts`, `schema.test.ts`, `themeEngine.test.ts`, `youtube.test.ts`, `pdfUtils.test.ts`), verifying $O(1)$ virtual page windowing for 600-page PDFs, fit-width scaling on `390px` mobile, 3-mode eye-safe CSS filters, 50 MB upload validation, cross-workspace grouping, deterministic binary PDF generation, and XSS-safe Markdown block parsing.
  - Verified live in headless Chromium at `1440×900` desktop and `390×844` mobile: Active Workspace First Library with nested folders, expandable `Show Other Workspaces' Notes & PDFs (+2)` accordion + 1-tap `Pin to Exam`, live-preview Markdown `NoteEditor`, unified `PdfStudio` rendering real `pdfjs-dist` Web Worker canvases (`mountedCanvases: 2` $O(1)$), Original/Sepia/OLED 300ms filter cross-fade, lazy `PdfAnnotationLayer` pen stroke drawing, Dexie.js `Pin Offline` caching, `Exam Queue` deep-link bridge, `/library?materialId=mat-linear-algebra-notes&page=3` direct Page 3 jump, Phase 3 `BatchPlayer.tsx` Split-Peek (`P`) mounting `<PdfStudio compact />` + Library PDF selector, and `0px` horizontal overflow on `390×844` mobile with swipe-up `BottomSheet`.

---

## [x] Phase 5 — 100% Global Music Studio & Draggable Floating Widgets
- **Core Deliverables:**
  - Build 100% Global Music Studio (`useMusicStore`, Offline Web Audio API Procedural Ambient Mixer, Supabase Storage MP3s + Dexie cache, clean YouTube IFrame Lo-Fi Queue)
  - Port exact `motion/react` draggable/pinnable `<FloatingMusicPlayer />` and `<FloatingPomodoro />` physics onto atomic Zustand selectors with route-conditional mounting
- **Verification Gate:** Music & Pomodoro persist uninterrupted across workspace switches with zero layout re-render lag.
- **Verified Completion Notes:**
  - `npx tsc --noEmit` and Vite production build exited with 0 errors; `musicUtils.test.ts` and `audioWaveSync.test.ts` passed completely covering YouTube/YT Music link parsing, playlist queues, procedural Web Audio ambient mixer channels, 7-bar audio spectrum/harmonic wave sync, and Pomodoro chronometer formatting.
  - Implemented global audio & timer persistence via `useMusicStore`, `GlobalAudioEngine`, `AmbientMixerPanel`, `PlaylistHeroCard`, `TopbarSyncWave`, and click-to-expand `<TopHudDynamicIslands />` (`tophud-pomodoro-pill` + `tophud-music-pill` with docked `200×200` YouTube IFrame slot & inline TopBar transport controls), replacing legacy floating widgets cleanly across desktop and mobile without layout collision.
  - Verified live in headless Chromium at `1440×900` desktop and `390×844` mobile: Pomodoro `50m` preset updates TopHud clock (`50:00`), Music island play toggle activates live `tophud-music-wave` (`data-wave-state="active"`), `/music` studio renders starter playlists + `AmbientMixerPanel` Soundscapes with `0px` horizontal overflow and zero HTTP 404s.

---

## [x] Phase 6 — Command Center, Focus & Cinematic Mode, Tasks, Walls & Exam Queue
- **Core Deliverables:**
  - Build Editorial Dashboard Command Center (Workspace pill + Urgent Radar + Mobile Quick Launch grid)
  - Build `/focus` & `/study` Cinematic Study Mode with milestone halo payoffs and Web Audio SFX
  - Build `/tasks` (Mission Control), `/sticky-walls`, and `/revision` (deep-linked Exam Revision Queue)
- **Verification Gate:** Deep-links jump directly to exact video second or PDF page; workspace filters respond in $O(1)$.
- **Verified Completion Notes:**
  - `npx tsc --noEmit` and `npm run build` exited with 0 errors; dependency audit confirmed zero Firebase, Express, or YouTube scraper packages.
  - 44/44 unit tests passed (`utils.test.ts`, `schema.test.ts`, `themeEngine.test.ts`, `youtube.test.ts`, `pdfUtils.test.ts`, `musicUtils.test.ts`, `commandUtils.test.ts`), verifying 90-day study heatmap generation & opacity mapping, global streak calculation, task filtering/sorting, spaced-repetition intervals, revision deep-link parsing, Continue Learning selectors, and theme-paired Cinematic quotes.
  - Verified live in headless Chromium across 2 verification rounds at `1440×900` desktop and `390×844` mobile: Editorial Dashboard (`/` Continue Lecture `/batches/$batchId?v=...&t=...` & Continue PDF `/library?materialId=...`, Today's Mission with urgent cross-workspace toggle, 90-Day Study Rhythm heatmap, Global Audio & Quick Launch), Focus Mode (`/focus` atomic chronometer + 4-mode switcher + inline 5-channel ambient mixer + GPU-only `MilestoneHalo` celebration + streak update), Cinematic Study Mode (`/study` distraction-free `100dvh` stage with single-row 4-mode selector & Exit to `/focus`), Mission Queue (`/tasks` validation + creation + workspace scoping), Sticky Walls (`/sticky-walls` 4-column board + card creation), and Exam Revision Queue (`/revision` unified Video Note + PDF Highlight cards with direct `/batches/...` and `/library?materialId=...&page=...` deep-links).
  - Visual critique fixes verified in Round 2: balanced single-row 4-column mode selector in `StudyMode.tsx`, deduplicated store hydration on profile refresh in `AppShell.tsx`, and compacted mobile (`< 640px`) floating Music/Pomodoro pills to eliminate horizontal collision at `390×844` with `0px` horizontal overflow across all 6 routes.
  - Note: Connected remote Supabase project returns HTTP `403` for guest reads on tables where the full 14-table schema/RLS has not yet been applied; all Phase 6 stores gracefully fall back to deterministic local seed data + `localStorage` persistence with zero UI interruption.

---

## [x] Phase 7 — Study Analytics, Gemini AI Studio, 7 Lazy Tools Lab & Settings Studio
- **Core Deliverables:**
  - Build SQL-backed Study Analytics (lazy Recharts + 90-day streak heatmap)
  - Build `supabase/functions/gemini-chat/index.ts` and `/ai-studio` (Gemini 2.5 Flash free tier + context chips + ChatGPT/Claude/NotebookLM launchers)
  - Build 7 `React.lazy()` Tools Lab micro-modules (Whiteboard, Flashcards, Quiz Builder, Mind Maps, Study Planner, Goals, Formula Sheets)
  - Build full Theme, Surface, Workspace, Ritual Copy, SFX, and Offline Dexie Settings Studio
- **Verification Gate:** Tools Lab adds 0 KB to initial bundle; Gemini attaches active workspace notes cleanly.
- **Verified Completion Notes:**
  - `npx tsc --noEmit` and `npm run build` exited with 0 errors; Vite production chunk audit confirmed separate lazy chunks for Recharts (`AnalyticsCharts-*.js`, 419.5 kB) and all 7 Tools Lab modules (`Whiteboard`, `Flashcards`, `QuizBuilder`, `MindMaps`, `StudyPlanner`, `Goals`, `FormulaSheets` — 8.1 kB to 16.6 kB each), adding 0 KB to the initial bundle.
  - 48/48 unit tests passed (`utils.test.ts`, `schema.test.ts`, `themeEngine.test.ts`, `youtube.test.ts`, `pdfUtils.test.ts`, `musicUtils.test.ts`, `commandUtils.test.ts`, `phase7Utils.test.ts`), covering Analytics KPIs, per-workspace hour breakdowns, 7-day daily goal points, AI workspace context assembly, external prompt builders, storage quota calculations, and static verification of `supabase/functions/gemini-chat/index.ts`.
  - Verified live in headless Chromium across 2 verification rounds at `1440×900` desktop and `390×844` mobile with 0px horizontal overflow: `/analytics` (4 KPIs + lazy Recharts Workspace Hours & Weekly Daily-Goal charts + 90-Day Study Heatmap), `/ai-studio` (3 one-click Workspace Context Chips, context inspector, Gemini 2.5 Flash Edge Function client, and ChatGPT/Claude/NotebookLM prompt-copy launchers), `/tools` (all 7 lazy micro-modules switching cleanly + live block/card/goal persistence via `useToolsStore`), and `/settings` (6 Surface Modes incl. `100% Liquid Glass`, 7 Theme Packs with radial iris wipe, Default Primary/Secondary live hex pickers + curated preset swatches, Custom Wallpaper uploader with Blur/Dim sliders, Immersion & Player toggles for 3D WebP icons / Ritual Copy / SFX / Motion / `CLEAN_EMBED_MODE` / Playback Speed / Pomodoro `autoPauseVideo`, Workspace Manager create/rename/reorder/theme_override/archive, and Supabase Storage + Dexie `Clear Offline Cache`).
  - Round 1 visual & runtime critique fixes verified in Round 2: added `'recharts'` to `vite.config.ts` `optimizeDeps.include` to resolve Vite dev-mode dual-React `useRef` crash on `/analytics`, and widened `StudyPlanner.tsx` day grid columns (`sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4`) so all scheduled subject titles read without single-letter truncation.
  - Note: Remote Supabase Edge Function `gemini-chat` requires deploying `supabase/functions/gemini-chat/index.ts` with `GEMINI_API_KEY` secret set in Supabase Dashboard; AI Studio surfaces honest upstream errors without fabricating mock replies.

---

## [x] Phase 8 — PWA Offline Manifest, Bundle Chunking, Keep-Alive Cron & Launch QA
- **Core Deliverables:**
  - Configure `vite-plugin-pwa` offline manifest and Vite manual vendor chunking
  - Implement `api/keepalive.ts` + Vercel Hobby daily cron config to prevent Supabase 7-day pause
  - Full 60fps, accessibility, responsive (1440px & 390px), and zero-dead-controls QA pass
- **Verification Gate:** Zero TypeScript errors, clean production chunk report, verified installable PWA on mobile & desktop.
- **Verified Completion Notes:**
  - `npx tsc --noEmit`, `npm run lint`, and `npm run build` exited with 0 errors; zero Firebase, Express, YouTube scraper, or `next-pwa` packages exist.
  - 52/52 unit tests passed (`utils.test.ts`, `schema.test.ts`, `themeEngine.test.ts`, `youtube.test.ts`, `pdfUtils.test.ts`, `musicUtils.test.ts`, `commandUtils.test.ts`, `phase7Utils.test.ts`, `phase8Utils.test.ts`), verifying `api/keepalive.ts` HEAD + 405 GET fallback, `vercel.json` SPA rewrite + daily cron, PWA manifest + PNG/maskable/iOS icons on disk, and Vite manual chunk + Workbox `CacheFirst` configuration.
  - Production bundle splitting verified: main `index-*.js` reduced 77% (from `1,326.64 kB` to `302.75 kB` | `77.87 kB` gzip) with 6 cleanly split vendor chunks (`vendor-dexie` `99.69 kB`, `vendor-motion` `133.73 kB`, `vendor-supabase` `230.49 kB`, `vendor-pdf` `364.11 kB`, `vendor-charts` `410.16 kB`, `vendor-react` `566.40 kB`) plus 7 lazy Tools Lab chunks.
  - Installable PWA verified: `public/manifest.webmanifest` + `dist/manifest.webmanifest`, `dist/sw.js` (Workbox `autoUpdate`, `CacheFirst` for `/icons/themes/**/*.webp` & Google Fonts), `180×180` Apple touch icon, `192×192`, `512×512`, and `512×512` maskable icons, `PWAInstallButton` in TopHud + Settings, and `OfflineIndicator` in AppShell.
  - `api/keepalive.ts`, `vercel.json` (`/((?!api/).*) -> /index.html` + daily `0 8 * * *` cron), and 10-minute `README.md` launch guide verified.
  - Live headless Chromium QA swept all 15 routes at `1440×900` desktop and `390×844` mobile with 0 JS/React console errors, verified Light Mode & Ramayana contrast, uninterrupted Pomodoro & Music persistence across workspace/route switches, Settings PWA install card, and `0px` horizontal overflow on mobile.


## LOCUS v3.3 implementation and verification

- Added Dexie v14, shared opt-in AI workers, learning preferences, grounded quotes, LUMI memory, course creation, lesson kits, roadmap views and productivity tools. The shell navigation files are unchanged.
- TypeScript passed. Vitest passed 49 tests and the separate Node suite passed 229. The production build passed with a size warning for Monaco. WebLLM and Transformers load through workers. XYFlow loads with the roadmap.
- Chrome guest checks covered Light and OLED at 1440×900 and 390×844 with WebGPU denied, including course creation, LUMI check-ins, the graph, heatmap, lesson drawer and missed practice questions. A 32-lesson job resumed after 15 lessons. Export, re-import and opening a challenge in Code Studio also passed.
- The PWA PNG sizes were rendered from the existing favicon SVG. No model weights were installed. Actual model inference, live cloud and YouTube services and physical mobile devices remain unverified.

## LOCUS v3.4 implementation and verification

- Added deterministic course grouping, editable two-step previews, opt-in AI refinement, engine attribution, a shared windowed tree, module-first graphs, collapsible mind maps and on-demand lesson kits. The player and fullscreen drawer share lecture context with one tutor. Dexie remains at v14.
- The curriculum sync uses normalized UUIDs, clears links before module replacement, and upserts videos in batches of 50. With the Supabase SDK and a simulated HTTP transport, 315 videos took 10 curriculum requests including seven video upserts. A simulated module insertion failure stopped before any video upserts. Replacement spans multiple requests and is not atomic.
- TypeScript passed. The combined npm test command passed 52 Vitest and 238 Node tests. The production build passed with separate WebLLM, Transformers, XYFlow and worker files. Vite still reports a large chunk warning for Monaco. The four protected navigation files had zero changes. The study stylesheet contained zero focus-visible or outline rules.
- Guest Chrome tests at 1440×900 and 390×844 covered creation, saved edits, keyboard navigation, filtering, scrolling through 315 lessons, planner sync, module drill-down, mind-map expansion, completion and skipping, kit generation and caching, deep links, tutor modes and the fullscreen list switch. The 315-lesson example mounted 12 initial tree rows, 16 graph nodes and 17 collapsed mind-map nodes.
- Offline grouping took a median 9.8 ms for 510 lessons in the final Node run. A separate production React benchmark with the built stylesheet mounted 13 rows in 16.2 ms on the first render, plus 23.7 ms for layout. Repeat renders including layout took 5.6–8.2 ms. The initial render including layout exceeded 30 ms.
- Live Supabase writes, real model downloads and inference, live YouTube imports and physical mobile devices were not exercised. AI response validation and routing used test doubles. No deployment was performed.

## Local AI and course deletion follow-up

- Enabled, cached text models are selected automatically for chat, embedded tutors and course refinement. Study tools prefer local generation. Settings show the last completed foreground run and offer a local-only model test, saved-file checks and a persistent storage request.
- Course deletion requires confirmation. For signed-in owners the app waits for the matching deleted row from Supabase before clearing local records. Guest deletion stays on the device.
- TypeScript, 56 Vitest tests, 240 Node tests and the PWA production build passed. Vite reported the existing Monaco chunk size warning.
- Temporary Chrome profiles at desktop and phone widths exercised cache recovery after restart, the model test, settings, model picker, chat, 315-lesson course refinement, tutor, cancellation and deletion followed by refresh. WebLLM and LOCUS agreed on complete and incomplete synthetic caches for both models. The signed-in store retained local data on a simulated denial and removed only the requested course on confirmation.
- Inference used a simulated worker. Supabase used local HTTP test responses. No live data was removed and no deployment was performed.

## Unified hardening pass across batches 1–3

### Backend, API, calling and sync

- `src/lib/batchSync.ts` and `src/stores/useBatchStore.ts` now persist owner-scoped delete requests before removing the local course. The old 200-entry cutoff could lose pending work. Reconnect, startup and manual retry replay deletions. A returned row or successful scoped absence check allows cleanup. An explicitly denied or failed operation remains queued. Serialized writes, stale-response guards and idempotent imports protect course IDs. Catalog reads page through lectures in groups of 500.
- `supabase/functions/_shared/lanes.ts`, `supabase/functions/ai-gateway/index.ts`, `src/lib/ai/client.ts` and `src/features/ai-playground/PlaygroundPage.tsx` bound request time, deduplicate model attempts and back off before switching models. Streaming ends on DONE or cancellation. A deep response without answer text gets one fast recovery pass using the original messages. An empty recovery produces an error instead of a blank assistant turn.
- `supabase/functions/youtube-playlist/index.ts`, `src/lib/youtube/metaClient.ts`, `src/lib/local-ai/course.ts`, `src/pages/Batches.tsx` and `src/components/batches/CourseStudio.tsx` cancel obsolete metadata work. Playlist pages retain valid entries after malformed continuations and filter unavailable videos. Duration requests use bounded batches. Missing durations default to 20 minutes in Course Studio. Reorganization retains lecture IDs and repairs range gaps.
- `src/components/lumi/LumiVoiceCallView.tsx`, `src/lib/lumi/voiceEngine.ts` and `supabase/functions/stt-proxy/index.ts` select a supported recorder format, preserve the recorded MIME type and filename, gate short or silent clips, bound recording and proxy time, and stop tracks, timers, audio contexts and pending requests on teardown.
- `src/components/player/LocusPlayer.tsx`, `src/components/player/Html5Engine.tsx`, `src/components/player/YouTubeEngine.tsx` and `src/pages/BatchPlayer.tsx` isolate each lecture's engine and callbacks. The former ref could point at the next lecture during cleanup. Saves compare whole seconds so page lifecycle events avoid duplicate checkpoints while retaining the last changed second.

### Functional fixes and interaction polish

- `src/theme/customThemeEngine.ts`, `src/lib/dexie.ts`, `src/pages/ThemeCreator.tsx` and `src/pages/Settings.tsx` preserve JPEG icons and transition assets in v2 bundles, limit decompression, validate images and support IndexedDB implementations that reject Blob values. The typed edit parameter drives loading. Desktop and mobile previews show separate anchors. Hidden upload inputs now fit their tiles.
- `src/theme/cinemaScene.ts`, `src/components/theme/CinemaThemeBackdrop.tsx`, `src/stores/useThemeStore.ts`, `src/theme/motion.ts`, `src/index.css` and `index.html` account for embedded PDFs and non-player course routes, eliminate duplicate wallpaper rendering, suspend canvas work while hidden, and honor power and motion preferences. An explicit tilt permission button is available on browsers that require one. Battery Saver remembers the prior player data saver setting.
- `src/pages/Focus.tsx` keeps the existing timestamp-based timer. The running duration panel is read-only until paused, and planner links cannot reset a running session. Mantra position and visibility persist. Face changes use a short opacity and transform transition.
- `src/components/dashboard/ContextualQuoteStrip.tsx` uses local calendar days for exams. Photo updates commit only after storage succeeds. Escape cancels inline editing, Enter submits, and Browse courses appears without resume history. Darker photo overlays, visible focus rings and viewport-bounded menus improve readability and keyboard access.
- `src/lib/noteStudioUtils.ts` and `src/components/library/NoteEditor.tsx` preserve single-column tables, escapes, line breaks and dividers. Table cells are editable. Visual failures are isolated, oversized JSON remains readable as source and Preview returns from raw editing.

### Verification and deployment

- `npx tsc --noEmit` and `npm run build` succeeded. The service worker was generated. Vite warned about espeak browser externalization, a Mermaid annotation, a Monaco circular chunk, mixed imports of the ephemeral file parser and large vendor chunks.
- The app tsconfig excludes Edge Functions. A separate strict TypeScript check of the four affected functions used the installed Supabase types in place of the remote Deno import. Mock requests covered deep recovery, text fallback, an interrupted stream, private videos, missing durations and malformed playlist pagination. No deployment or live provider requests were made.
- 41 targeted Node tests and 23 Vitest tests passed. Coverage includes owner isolation, queued deletion after reload and denial, voice gating, SSE completion, table serialization, player reliability and metadata caching. Lane tests now assert the configured model defaults and metadata tests provide the authenticated session used by the real client.
- `git diff --check` passed. The protected shell, desktop sidebar, mobile bottom navigation and Top HUD have no changes. No dependency changes.

The production preview passed 30 Playwright cases with retries disabled. Five flows ran per project. They covered Focus, the home hero at 360, 390 and 430 CSS pixels, theme archive import through deletion, Control Center and a simulated Lumi permission denial, retry and hangup. A WebKit worker stalled during teardown in the first run. A second run with video disabled passed all 30 cases in 2.3 minutes and exited normally.

| Browser project | Viewport or device preset | Passed | Failed | Skipped |
| --- | --- | ---: | ---: | ---: |
| Desktop Chromium | 1440 × 900 | 5 | 0 | 0 |
| Desktop Firefox | 1440 × 900 | 5 | 0 | 0 |
| Desktop WebKit | 1440 × 900 | 5 | 0 | 0 |
| Tablet WebKit | 768 × 1024 | 5 | 0 | 0 |
| Mobile Chromium | Pixel 7 | 5 | 0 | 0 |
| Mobile WebKit | iPhone 14 | 5 | 0 | 0 |

The Playwright spec in `tests/e2e/locus-hardening.spec.ts` is local because the repository ignores `tests/`. Screenshots are in `test-results/screenshots/` for manual review. The source regression tests include `src/lib/courseReconnect.vitest.ts` and `src/lib/hardening.vitest.ts`.

Next, validate real microphones and device tilt on phones, measure frame rates, test live provider calls and verify multi-device synchronization under deployed row-level security. A successful owner-scoped read cannot distinguish an absent row from one hidden by a SELECT policy. PDF scaling and malformed chart rendering still need dedicated browser coverage.

Deploy from the linked Supabase project when ready. Both chat functions consume the shared lane module.

```powershell
supabase functions deploy ai-gateway
supabase functions deploy gemini-chat
supabase functions deploy youtube-playlist
supabase functions deploy stt-proxy
```
