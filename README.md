# LOCUS — Learning Operating System

**LOCUS** is a unified, mobile-first Learning Operating System merging **StudyVibe** and **Batchify** into one installable Progressive Web App running 100% on verified **₹0/month free-tier infrastructure** (**Pure Supabase Free + Dexie.js + YouTube Data API v3 + Google Gemini 2.5 Flash + Vercel Hobby**).

---

## Core Architecture
- **100% Pure Supabase + Dexie.js**: Single backend SDK (`@supabase/supabase-js`) for Google OAuth, Email Auth, Native Anonymous Guest Sign-In (`linkIdentity()` upgrade), PostgreSQL + InitPlan RLS, Private Storage (`locus-media/{uid}/*`), Realtime, Edge Functions, and local IndexedDB offline blob caching (`dexie`).
- **Multi-Workspace OS**: Instant $O(1)$ workspace switching across **Upgrade Yourself**, **CIE**, **Exam**, and unlimited custom spaces, plus active-first cross-workspace pinning (`workspace_ids uuid[]` with GIN indexes).
- **2-Axis Visual Soul Engine**: 6 Surface Modes (`100% Liquid Glass`, `Frosted Glass`, `Light`, `Dark`, `Extra Dark OLED`, `Minimalist`) × 7 Theme Packs (`Default`, `Baahubali`, `RRR`, `KGF`, `Ramayana`, `Cricket`, `Custom`) = 42 zero-remount environments with lazy 3D `.webp` icons, ritual copy, and offline Web Audio micro-SFX.
- **Unified Study Player & Virtualized PDF Studio**: Uncropped 300% vertical-overflow YouTube IFrame wrapper + HTML5 `<video>`, `N` timestamp notes, `R` Exam Revision Queue bridge, `P` PDF split-peek, persistent PiP, and `pdfjs-dist` Web Worker viewport `±1` ($O(1)$) PDF canvases.
- **100% Global Audio & Widgets**: Offline Web Audio API 5-channel procedural ambient mixer, Supabase MP3s + YouTube Lo-Fi queue, and draggable magnetic-snap Floating Music & Pomodoro widgets persisting uninterrupted across all workspaces.
- **Lazy Code Splitting & Installable PWA**: Route-level `React.lazy()`, 7 separate Tools Lab chunks, manual Rollup vendor chunks (`vendor-react`, `vendor-supabase`, `vendor-motion`, `vendor-pdf`, `vendor-charts`, `vendor-dexie`), Workbox `CacheFirst` runtime caching, and a daily Vercel Hobby cron keeping Supabase awake.

---

## 10-Minute Launch Guide (₹0/month)

### Step 1 — Run the PostgreSQL Schema & Storage RLS in Supabase (2 mins)
1. Create a free project at [supabase.com](https://supabase.com).
2. Open **Supabase Dashboard → SQL Editor → New Query**.
3. Copy and run the entire contents of [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql).
   - Creates all **14 relational tables**, `user_id` indexes, GIN indexes on `workspace_ids[]`, InitPlan `(SELECT auth.uid())` RLS policies, the private `locus-media` Storage bucket with per-user folder RLS, and the `handle_new_user()` starter workspace trigger (`Upgrade Yourself`, `CIE`, `Exam`).

### Step 2 — Enable Google OAuth & Anonymous Guest Sign-Ins (2 mins)
1. In **Google Cloud Console**, create a free Web OAuth 2.0 Client ID with Authorized Redirect URI:
   ```text
   https://<YOUR-PROJECT-REF>.supabase.co/auth/v1/callback
   ```
2. In **Supabase Dashboard → Authentication → Providers**:
   - Enable **Google** and paste your OAuth Client ID and Client Secret.
   - Enable **Anonymous Sign-Ins** (under Authentication → Settings) so new visitors enter Guest Mode immediately with a real `auth.uid()` and can permanently link Google later via `linkIdentity({ provider: 'google' })` without losing a single note or PDF.
3. In **Authentication → URL Configuration**, add your production Vercel domain (`https://your-app.vercel.app`) to **Site URL** and **Redirect URLs**.

### Step 3 — Deploy Edge Functions & Set API Secrets (3 mins)
Install the [Supabase CLI](https://supabase.com/docs/guides/cli) and link your project:

```bash
supabase login
supabase link --project-ref <YOUR-PROJECT-REF>
```

Set the two server-side free-tier API secrets (never expose these in client `VITE_*` variables):

```bash
# Free YouTube Data API v3 key (10,000 units/day from Google Cloud Console)
supabase secrets set YOUTUBE_API_KEY="your-youtube-data-api-v3-key"

# Free Google AI Studio Gemini API key (gemini-2.5-flash free tier)
supabase secrets set GEMINI_API_KEY="your-gemini-api-key"
```

Deploy both Deno Edge Functions:

```bash
supabase functions deploy youtube-playlist
supabase functions deploy gemini-chat
```

### Step 4 — Deploy to Vercel Hobby + Daily Keep-Alive Cron (3 mins)
1. Push this repository to GitHub and import it in [vercel.com](https://vercel.com) (Hobby Free tier).
2. Add the **Environment Variables** in **Vercel Project Settings → Environment Variables**:
   - `VITE_SUPABASE_URL` = `https://<YOUR-PROJECT-REF>.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` = `<your-supabase-anon-public-key>`
   - *(Optional explicit server aliases for `/api/keepalive`)* `SUPABASE_URL` and `SUPABASE_ANON_KEY` (the keep-alive function automatically falls back to `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` if unset).
3. Deploy! [`vercel.json`](vercel.json) automatically configures:
   - SPA client-side routing rewrite (`/((?!api/).*) -> /index.html`)
   - Vercel Hobby's free daily cron (`0 8 * * *` UTC) calling [`api/keepalive.ts`](api/keepalive.ts) to issue a lightweight health ping to Supabase REST API so your Supabase Free database never pauses after 7 days of inactivity.

---

## Local Development

```bash
cp .env.example .env.local
# Fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY

npm install
npm run dev        # Starts Vite dev server on http://localhost:3000
npm run typecheck  # Strict TypeScript check (tsc --noEmit)
npm run build      # Production build with PWA service worker & vendor chunks
```

---

## Free-Tier Stack Reference
| Service | Role | Free Quota |
|---|---|---|
| **Supabase Free** | Auth, Postgres + RLS, Storage, Realtime, Edge Functions | 50K MAUs, 500 MB DB, 1 GB Storage (50 MB/file), 500K Edge calls/mo |
| **YouTube Data API v3** | Batchify playlist import & real durations | 10,000 units/day (~4 units per 100-video course) |
| **Google Gemini API** | AI Studio study tutor (`gemini-2.5-flash`) | Free developer tier via Google AI Studio |
| **Vercel Hobby** | Global CDN, SPA hosting & daily Keep-Alive cron | 100 GB bandwidth, 1M function calls, 1 daily cron |
