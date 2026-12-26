# LOCUS 3.0 — Batchify Upgrade & Repair Progress Ledger

Tracks incremental progress across all 8 stages and findings (`B-01` – `B-24`) for the unified LOCUS Learning Operating System (StudyVibe + Batchify).

## Confirmed Architectural Decisions
- **Sequencing**: Execute Stages 0 → 2 first, then Stages 3 → 5 (completed), followed by Stages 6 → 8 in the next build pass.
- **Supabase Migration Rollout**: Forward-only SQL migration (`supabase/migrations/005_batchify_evolution.sql`) plus graceful client fallback when remote schema has not been migrated yet.
- **Planner Sync Workspace Resolution**: Use each course's linked workspace automatically; prompt inline for a target workspace only when syncing an unlinked course from *All Workspaces*.
- **C, C++, and Java Runtimes (Stage 3/6)**: Present as **Experimental** with clear local-only notice after removing mandatory public Piston execution.
- **Code Studio Entry & Stack (Stage 6)**: Launch Standalone Code Studio from BatchPlayer and Course Hub cards; full lazy-loaded local stack (Monaco Editor, xterm.js, isomorphic-git, TypeScript compiler).
- **Design Invariants**: One unified LOCUS design system (Light + `#000000` Extra-Dark OLED), `.locus-overlay-safe`, 90/8/2 calm matte restraint, 100% silent UI clicks, `motionMode === 'minimal'`.

---

## Stage Status Overview

| Stage | Scope | Status |
| :--- | :--- | :--- |
| **Stage 0** | Baseline audit, architecture guardrails, progress ledger | Completed |
| **Stage 1** | Critical Data & Persistence Repairs (`B-01`, `B-02`, `B-03`, `B-04`, `B-08`) | Completed |
| **Stage 2** | Learning Engine Correctness (`B-05`, `B-09`, `B-10`, `B-11`, `B-12`, `B-15`, `B-16`, `B-20`) | Completed |
| **Stage 3** | Runtime Reliability — Worker-Isolated Pyodide, Real TS Compiler + Diagnostics, Piston Removal & Experimental C/C++/Java (`B-06`, `B-07`, `B-14`) | Completed |
| **Stage 4** | Workspace-Aware Planner Sync & Real Velocity-Based Pacing (`B-17`, `B-18`) | Completed |
| **Stage 5** | Course Hub Completed-State Hero, Up Next Queue Controls, Smart Curriculum Validation & Exam Cram Refinement (`B-19`) | Completed |
| **Stage 6** | Full Lazy-Loaded Code Studio (Monaco + xterm.js + isomorphic-git + TS) across Integrated, Focus & Standalone modes | Completed |
| **Stage 7** | Storage Quota/Error Handling, Modular Refactoring, Vitest Runner & Local-First Limits Docs (`B-21`, `B-22`, `B-23`, `B-24`) | Completed |
| **Stage 8** | Full Regression, Visual, Extra-Dark & Keyboard QA across StudyVibe & Batchify | Completed |

---

## Detailed Findings Tracker (`B-01` – `B-24`)

### Stage 1 — Critical Data & Persistence Repairs
- [x] **B-01**: User-scoped local cache (`locus_batches_cache_v2:<userId>` + guest scope) and complete store/ObjectURL reset on sign-out or account switch.
- [x] **B-02**: Forward-only Supabase migration `005_batchify_evolution.sql` + graceful client fallback for unmigrated remotes.
- [x] **B-03**: Centralized single validated snapshot writer preserving all fields across silent checkpoints.
- [x] **B-04**: Explicit sync state (`idle | loading | saving | saved | offline | migration-pending | error`), typed errors, dirty-write retry queue, and non-silent Supabase error handling.
- [x] **B-08**: Persistent local video upload storage in IndexedDB (Dexie v12 `local_video_assets`) with managed ObjectURL revocation.

### Stage 2 — Learning Engine Correctness
- [x] **B-05**: Real Auto-Advance queue coordinator spanning canonical lectures within a batch and cross-course transitions via `upNextBatchIds`.
- [x] **B-09**: Genuine watched-time tracking (`watched_seconds`) ignoring scrub jumps; auto-completion requires real watch coverage.
- [x] **B-10**: Full skipped-lecture semantics across resume selection, Prev/Next, Auto-Advance, and progress math, plus collapsible Skipped Lectures drawer.
- [x] **B-11**: Single canonical lecture ordering selector shared by Course Timeline, Prev/Next, Auto-Advance, Roadmap, Episodes, and Resume Hero.
- [x] **B-12**: 30s Micro-Recall persisted to DB/snapshot, reflected in linked course notes, and auto-queued into Revision Queue on confidence ≤ 3.
- [x] **B-15**: Honest unknown-duration handling (`Duration pending` / `—`) with live duration backfill from YouTube/HTML5 metadata.
- [x] **B-16**: Transparent large-playlist pagination metadata and resumable **Load More Lectures** flow.
- [x] **B-20**: Real curriculum reordering via HTML5 drag-and-drop and keyboard-accessible Move Up / Move Down buttons, plus Reset Original Order.

### Stage 3 — Runtime Reliability
- [x] **B-06**: Removed mandatory public Piston API execution (`emkc.org`); C, C++, and Java are cleanly labeled **Experimental · Local-only** while preserving local editing & snapshots.
- [x] **B-07**: Moved Python 3 (Pyodide) into a dedicated Web Worker (`PyodideWorkerRuntimeAdapter`) with timeout guard, output buffer cap, stdin hooking, and instant `Worker.terminate()` on Stop so infinite loops never freeze LOCUS.
- [x] **B-14**: Replaced fragile regex TypeScript stripping with lazy-loaded official TypeScript compiler (`compileTypeScriptSource`) surfacing accurate line/column diagnostics prior to Worker execution; unified all languages behind `RuntimeAdapter`.

### Stage 4 — Planner & Pacing
- [x] **B-17**: Eliminated hardcoded `'ws-exam'` Planner sync fallback; resolves course workspace automatically (or prompts inline if unlinked in All Workspaces), stores provenance metadata (`sourceType`, `sourceBatchId`, `sourceKey`), atomically upserts/prunes only Batchify-generated blocks without modifying user blocks, and avoids overlapping occupied study windows.
- [x] **B-18**: Replaced heuristic pacing with real 7/14-day recent completion velocity (`computeRecentCompletionVelocity`) reporting honest `Ahead | On Track | Behind | Not Enough History | Completed` alongside required and recent daily pace.

### Stage 5 — Course Hub & Curriculum Refinement
- [x] **B-19**: Prevented completed courses from being promoted to "Continue Watching"; added dedicated **All Courses Completed** Hero state and **Completed** shelf.
- [x] **Up Next Queue UX**: Added persistent queue reordering (`reorderUpNextBatch`) with Move Left/Right and Remove controls on Up Next cards.
- [x] **Smart Curriculum Validation**: Upgraded `SmartCurriculumModal` and `parseSmartCurriculumJson` with explicit diff & warning preview for duplicate references, unknown indices, omitted lectures (safely preserved, never dropped), and invalid tags.
- [x] **Exam Cram Refinement**: Added non-destructive Exam Cram filter criteria (`Priority`, `High-Yield`, `Flagged / Due`, `Core`) with live matching counts in BatchPlayer.

### Stage 6 — Batchify Code Studio (Monaco + xterm.js + isomorphic-git + TS)
- [x] **Multi-File Virtual Workspace & Dexie v13**: Added `code_studio_workspaces` table (`src/lib/dexie.ts`, `src/lib/codeStudioWorkspace.ts`) with seamless legacy `code_lab_files` migration and ZIP export (`JSZip`).
- [x] **Lazy IDE Stack**: Integrated lazy-loaded `monaco-editor` (Light + `#000000` OLED theme sync, inline TS diagnostics), `@xterm/xterm` (`StudioTerminal` + `executeStudioTerminalCommand`), and `isomorphic-git` (`StudioGitPanel` auto-init, commits, branches, status).
- [x] **Three-Mode Experience & Learning Bridge**: Compact Integrated mode default inside `BatchPlayer`, `.locus-overlay-safe` Focus Split overlay, and Standalone Code Studio (`/batches/$batchId/studio`) launched from both BatchPlayer and Course Hub cards, with Save to Notes & Flag Revision triggers.

### Stage 7 — Hardening, Refactoring, Vitest & Documentation (`B-21` – `B-24`)
- [x] **B-21**: Centralized `storageSafety.ts` (`classifyStorageError`, `safeLocalStorageWrite`, `safeLocalStorageRead`) wired into Dexie v13 Code Studio persistence and `useScheduleStore`.
- [x] **B-22**: Extracted modular `BatchCard.tsx` and `batchHubMetrics.ts` out of oversized `Batches.tsx` and isolated heavy IDE vendor chunks (`vendor-monaco`, `vendor-xterm`, `vendor-git`) in `vite.config.ts` excluded from PWA precache.
- [x] **B-23**: Configured Vitest (`vitest.config.ts`, `npm test`) for new Code Studio, Git, Terminal, and Storage Safety suites while keeping all existing `node:test` suites (`npm run test:node`) passing.
- [x] **B-24**: Authored honest local-first capabilities and boundaries documentation in `docs/BATCHIFY_LOCAL_FIRST_LIMITS.md`.

### Stage 8 — Full QA & Verification
- [x] **Verified**: Zero TypeScript/lint errors, clean Vite + PWA production bundle, all Vitest and `node:test` suites passing, Light + `#000000` Extra-Dark OLED theme sync across Monaco, xterm.js, and Studio chrome.

---

## LOCUS 3.0 — Batchify Complete Transformation (Two-Phase Rollout)

### Phase 1 — P0 Navigation, Staged Hydration, Course Hub & Complete Personalized Learning Experience (**Completed**)
- [x] **P0 Navigation & Shell Preservation**: Shared `/planner`, `/habits`, `/revision` routes accessible inside Batchify without redirect loops; LOCUS Top HUD & floating Desktop Dock preserved across all normal Batchify routes (`/batches`, `/batches/:id`, `/batches/:id/roadmap`, `/batches/:id/studio`, `/code-studio`); mobile bottom bar updated with accessible **More** overflow sheet.
- [x] **Global Code Studio Restoration**: Added `/code-studio` Dock entry and `GlobalCodeStudioPage` that auto-restores the last active course workspace (or scratchpad if zero courses) with inline course switcher — never forcing a blocking workspace picker.
- [x] **3-Stage Cache-First Hydration & Schema `006`**: Upgraded `useBatchStore` to immediate local cache paint -> essential tables -> idle/on-demand secondary data with in-flight deduplication; added forward-only idempotent `supabase/migrations/006_batchify_platform.sql`.
- [x] **Course Hub Redesign**: Placed compact Course Hub header above horizontal Continue Learning Hero; replaced empty raw date input with `Set Target Date` toggle; added Lesson-Level **Up Next** strip (`deriveLessonUpNextQueue`) working cleanly even with a single course; added honest **Learning Insights** bar separating genuine Video Watch mins from Code Practice mins.
- [x] **Dual-Entry Visual Learning Roadmap & Editable AI Curriculum**: Built shared `CourseRoadmapBoard` powering both dedicated `/batches/$batchId/roadmap` (`BatchRoadmapPage`) and `BatchPlayer`'s Roadmap tab from one canonical curriculum sequence, with inline module editing, course milestones, honest explicit Module Mastery confirmation (never auto-mastered), 30s Micro-Recall linked to Notes & Revision Queue, Planner sync, and editable AI Smart Curriculum preview prior to apply.

### Phase 2 — VS Code-Style Code Studio Workbench & Lazy Browser Clang/LLVM WASM (**Completed**)
- [x] **Independent Editor Groups & Horizontal/Vertical Splits**: Single editor pane by default with one-click Vertical (`Alt+\`) and Horizontal (`Alt+Shift+\`) splits, independent editor groups with shared URI-keyed Monaco models, and HTML5 draggable tabs (reorder within group, transfer across groups, drag from Explorer).
- [x] **Real Monaco Language Workers & Multi-Session Terminal**: Wired real Vite module language workers (`editor`, `ts`, `json`, `css`, `html`) with live worker diagnostics piped into Problems, plus multi-session `xterm.js` terminal dock (`+ New`, switch, clear, kill, persistent history & transcripts).
- [x] **Command Palette, Quick Open, Cross-File Search & Configurable Shortcuts**: Added `.locus-overlay-safe` fuzzy Command Palette (`Alt+Shift+P` / `F1`), Quick Open (`Alt+P`, `:line` jump), genuine cross-file Search (literal, case-sensitive, whole-word, regex), and configurable conflict-guarded Keyboard Shortcuts avoiding browser and Batchify player shortcut collisions.
- [x] **Explicit-Only Lazy Browser Clang/LLVM WASM (Experimental)**: Implemented `ClangWasmToolchainController`, `ClangWasmRuntimeAdapter`, and real `wasi_snapshot_preview1` execution harness—zero silent downloads, explicit download size/progress/AbortController cancellation/SHA-256 integrity verification/CacheStorage controls, worker timeout & termination, and strict Experimental verification gate.
- [x] **Cross-Mode State Preservation**: Backed Code Studio with shared `useCodeStudioStore` + persistent layout/terminal storage so Integrated, Focus, and Standalone modes preserve exact editor groups, split orientation, active files, layout, and terminal sessions seamlessly.


