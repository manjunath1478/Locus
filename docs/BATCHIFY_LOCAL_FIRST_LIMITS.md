# Batchify & Code Studio — Honest Local-First Limits (`B-24`)

LOCUS runs **Batchify** and **Batchify Code Studio** with a local-first architecture so students can study, write code, track progress, and version files without paid cloud sandboxes or mandatory third-party execution APIs. This document states the real capabilities and hard boundaries honestly.

---

## 1. Code Studio Execution Runtimes

| Language | Runtime Engine | Capabilities | Real Boundaries |
| :--- | :--- | :--- | :--- |
| **JavaScript** (`.js`, `.mjs`) | Isolated ephemeral Web Worker (`JsWorkerRuntimeAdapter`) | Full ES2022+ execution, `console.log`/`warn`/`error`, `readline()` stdin, timeout guard (5s), 16KB output cap, instant Stop termination. | No Node.js filesystem/network APIs (`fs`, `http`, `child_process`). |
| **TypeScript** (`.ts`, `.tsx`) | Lazy-loaded official `typescript` compiler + Web Worker (`TsWorkerRuntimeAdapter`) | Real AST compilation & semantic diagnostics (`Ln, Col, TS<code>`) mapped directly to Monaco Editor markers & Problems drawer. | Single-file transpile without external `node_modules` package resolution. |
| **Python 3** (`.py`) | Dedicated Pyodide Web Worker (`PyodideWorkerRuntimeAdapter`) | Real CPython 3 execution in WebAssembly inside a dedicated Worker (never blocks main UI), `input()` stdin, timeout & worker termination. | First cold load downloads Pyodide runtime (~15–20 MB) when online; native C-extension packages not bundled with Pyodide are unavailable. |
| **HTML / CSS** (`.html`, `.css`) | Sandboxed `<iframe sandbox="allow-scripts">` | Instant local live preview without parent DOM access. | Cannot access cookies, `localStorage`, or parent LOCUS session state. |
| **C, C++, Java** (`.c`, `.cpp`, `.java`) | **Experimental · Local-only** (`ExperimentalLocalRuntimeAdapter`) | Full Monaco syntax highlighting, multi-file editing, local snapshots, local Git commits/branches, Lecture Notes/Revision bridge, and ZIP export. | **No browser execution.** Mandatory third-party remote execution (Piston) was intentionally removed to eliminate unauthenticated external dependencies. Export ZIP to compile with your local `gcc`/`g++`/`javac` toolchain. |

---

## 2. Local Git & Terminal Boundaries

- **Local Git (`isomorphic-git`)**: Auto-initializes a real `.git` repository per course workspace stored in IndexedDB (`Dexie v13 · code_studio_workspaces`). Supports real staging, commits, commit logs, branch creation, and branch checkout completely offline.
- **No Remote Push/Pull Credentials**: Browser CORS and credential security prevent direct SSH/PAT pushes to GitHub/GitLab from the client; export the workspace ZIP to push from a desktop Git CLI if needed.
- **Local Terminal (`xterm.js`)**: Runs real workspace commands (`ls`, `pwd`, `cat`, `open`, `touch`, `rm`, `run`, `git status|log|commit|branch`, `clear`) and streams Worker stdout/stderr. It is a workspace console—not a native POSIX OS shell (`gcc`, `javac`, `npm`, and OS binaries are intentionally reported as unavailable).

---

## 3. Offline Storage & Browser Quotas

- **IndexedDB (`Dexie v13`)**: Stores local MP4/WebM lecture blobs (`local_video_assets`), Code Studio workspaces & `.git/*` trees (`code_studio_workspaces`), and offline snapshots. Large local video files count toward the browser's origin storage quota and stay on the device where they were uploaded (never synced to Supabase).
- **`localStorage`**: Stores lightweight state caches (e.g., Study Planner blocks, active batch snapshot). All critical writes pass through `safeLocalStorageWrite` / `classifyStorageError` (`src/lib/storageSafety.ts`) to surface explicit recovery banners rather than crashing or silently dropping edits when storage is full or blocked in Private Browsing mode.
- **YouTube Streaming**: YouTube lectures require an internet connection to stream video frames; notes, progress, recall reviews, and Code Studio edits continue to save locally offline and show an explicit sync/retry banner until cloud connectivity resumes.

---

## 4. Zero-Cost AI & Schema Migration Boundaries

- **BYO-AI Smart Curriculum**: Works completely free with any external LLM (copy prompt -> paste JSON -> strict schema validation & preview diff before applying).
- **Supabase Schema Evolution**: Extended Batchify fields (`modules`, `skipped`, `watched_seconds`, `completed_at`, `recall_due_at`) persist locally immediately and sync to Supabase seamlessly once `supabase/migrations/005_batchify_evolution.sql` is applied on the project. If the remote migration has not been run yet, LOCUS automatically falls back to core columns and surfaces a non-blocking banner.
