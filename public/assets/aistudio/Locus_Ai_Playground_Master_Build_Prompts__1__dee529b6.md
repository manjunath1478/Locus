# LOCUS AI Playground — Master Production Build Prompts (Security-First)

This guide contains two copy-pasteable engineering prompts designed to work together:
1. **Prompt 1 (Supabase MCP):** Creates the RLS-locked Postgres schema, tamper-proof 50/day quota RPC, and the auto-failover `ai-gateway` Edge Function.
2. **Prompt 2 (Google AI Studio Build):** Builds the complete **LOCUS AI Playground** frontend (synced chat history, zero-storage RAM file parsing, multi-provider BYOK vault, auto-updating live models, 2-model Arena compare, branching, `@LOCUS` context, 1-click LOCUS actions, sandboxed previews, free image generation, and external AI new-window dock).

## Step 1: Prompt for Supabase MCP (Backend, RLS & `ai-gateway`)

Copy and paste everything inside the code block below directly into your **Supabase MCP-connected agent**:

```text
You are configuring the production backend for the **LOCUS AI Playground** inside our existing Supabase project. Enforce strict Row-Level Security (RLS), zero file storage, and server-side quota enforcement. Execute all SQL migrations and deploy the Edge Function below.

### PART A: Postgres Schema & Strict RLS Policies

Run a migration that creates the following 3 tables in `public`, indexes, `updated_at` trigger, and RLS policies:

1. `public.ai_playground_threads`
   - `id` uuid PRIMARY KEY DEFAULT gen_random_uuid()
   - `user_id` uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE
   - `workspace` text NOT NULL DEFAULT 'default'
   - `title` text NOT NULL DEFAULT 'New Chat'
   - `pinned` boolean NOT NULL DEFAULT false
   - `system_prompt` text
   - `default_provider` text
   - `default_model` text
   - `temperature` numeric(3,2) DEFAULT 0.70
   - `created_at` timestamptz NOT NULL DEFAULT now()
   - `updated_at` timestamptz NOT NULL DEFAULT now()
   - Indexes: `(user_id, pinned DESC, updated_at DESC)` and `(user_id, workspace, updated_at DESC)`

2. `public.ai_playground_messages`
   - `id` uuid PRIMARY KEY DEFAULT gen_random_uuid()
   - `thread_id` uuid NOT NULL REFERENCES public.ai_playground_threads(id) ON DELETE CASCADE
   - `user_id` uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE
   - `parent_message_id` uuid REFERENCES public.ai_playground_messages(id) ON DELETE SET NULL
   - `role` text NOT NULL CHECK (role IN ('user', 'assistant', 'system'))
   - `content` text NOT NULL
   - `provider` text
   - `model` text
   - `tokens_used` integer
   - `latency_ms` integer
   - `attachment_meta` jsonb NOT NULL DEFAULT '[]'::jsonb
     (IMPORTANT: Store ONLY lightweight metadata such as [{"name":"OS_Unit3.pdf","type":"pdf","pages":"1-12","ephemeral":true}]. NEVER store file bytes, base64 images, or full PDF dumps.)
   - `created_at` timestamptz NOT NULL DEFAULT now()
   - Index: `(thread_id, created_at ASC)`

3. `public.ai_daily_usage`
   - `user_id` uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE
   - `usage_date` date NOT NULL DEFAULT CURRENT_DATE
   - `message_count` integer NOT NULL DEFAULT 0
   - `image_count` integer NOT NULL DEFAULT 0
   - `updated_at` timestamptz NOT NULL DEFAULT now()
   - PRIMARY KEY `(user_id, usage_date)`

4. Row-Level Security (RLS):
   - Enable RLS on all 3 tables.
   - `ai_playground_threads`: Create policies allowing authenticated users to SELECT, INSERT, UPDATE, DELETE ONLY where `auth.uid() = user_id` (include `WITH CHECK (auth.uid() = user_id)` on INSERT/UPDATE).
   - `ai_playground_messages`: Create policies allowing authenticated users to SELECT, INSERT, UPDATE, DELETE ONLY where `auth.uid() = user_id` AND the referenced `thread_id` belongs to `auth.uid()`.
   - `ai_daily_usage`: Create ONLY a SELECT policy where `auth.uid() = user_id`. DO NOT create INSERT, UPDATE, or DELETE policies for `authenticated` or `anon` so users can NEVER tamper with or reset their own daily quota.

5. Atomic Quota RPC Function:
   - Create `public.consume_ai_daily_quota(p_user_id uuid, p_limit integer, p_is_image boolean DEFAULT false)` returning `jsonb` (`SECURITY DEFINER`, `SET search_path = public`).
   - Inside a single atomic upsert/update statement:
     - Ensure row exists for `(p_user_id, CURRENT_DATE)`.
     - Increment `message_count` by 1 (and `image_count` by 1 if `p_is_image = true`) ONLY IF `message_count < p_limit`.
     - Return `{ "allowed": boolean, "used": int, "image_used": int, "limit": int, "remaining": int }`.
   - Security lock: `REVOKE ALL ON FUNCTION public.consume_ai_daily_quota(uuid, integer, boolean) FROM PUBLIC, anon, authenticated;` and `GRANT EXECUTE ON FUNCTION public.consume_ai_daily_quota(uuid, integer, boolean) TO service_role;`.

### PART B: Deploy Secure Edge Function `ai-gateway`

Deploy a Deno Edge Function named `ai-gateway` with JWT verification enabled (`verify_jwt: true`) implementing these exact security rules and endpoints:

1. **Global Security & CORS:**
   - Standard CORS headers (`Access-Control-Allow-Origin: *`, `Access-Control-Allow-Headers: authorization, x-client-info, apikey, content-type`) with `OPTIONS` preflight returning `200 ok`.
   - Always verify the caller's JWT via `createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { headers: { Authorization } } }).auth.getUser()`. Return `401 Unauthorized` if invalid.
   - Derive `user.id` STRICTLY from the verified JWT—never trust any `user_id` sent in `req.body`.
   - Read daily limit from `Number(Deno.env.get("DAILY_FREE_LIMIT") || "50")`.
   - Use a separate `service_role` client ONLY for calling `consume_ai_daily_quota`.
   - Enforce payload limits: reject any request where combined message text exceeds 60,000 characters with HTTP `413 Payload Too Large`.
   - NEVER log `apiKey`, `byok`, or user message bodies in `console.log`.

2. **Supported Actions (`const body = await req.json()`):**
   - `action: "quota"`
     - Query `ai_daily_usage` for `(user.id, today)` and return `{ used, image_used, limit, remaining }`.

   - `action: "models"`
     - Dynamically fetch live models from configured providers (skip any provider whose secret is unset, catch errors gracefully per provider so one failure never breaks the list):
       a) **OpenRouter:** `GET https://openrouter.ai/api/v1/models` — filter entries where `pricing?.prompt === "0"` and `pricing?.completion === "0"` (or ID ends with `:free`), plus include `{ id: "openrouter/free", name: "OpenRouter Auto Free Router", provider: "openrouter", context_length: 200000, supports_vision: true }`.
       b) **Groq** (if `GROQ_API_KEY` set): `GET https://api.groq.com/openai/v1/models` — include active chat models.
       c) **Google Gemini** (if `GEMINI_API_KEY` set): `GET https://generativelanguage.googleapis.com/v1beta/models?key=...` — filter models supporting `generateContent` (exclude deprecated/embedding-only models).
       d) **Cloudflare Workers AI** (if `CLOUDFLARE_ACCOUNT_ID` & `CLOUDFLARE_API_TOKEN` set): include default fast text fallback and Flux/Stable Diffusion image generation models.
     - Return `{ updatedAt: new Date().toISOString(), inbuiltProviders: [...], models: [...] }`.

   - `action: "chat"`
     - Input: `{ messages, provider?, model?, temperature?, max_tokens?, stream?, byok?: { provider, baseUrl, apiKey, model } }`.
     - **Mode 1 — BYOK Stateless Pass-Through (`body.byok?.apiKey` present):**
       - Do NOT consume the 50/day inbuilt quota.
       - Validate `baseUrl` is HTTPS (block `localhost`, private IPs `127.0.0.1`, `10.*`, `169.254.*`, `192.168.*` to prevent SSRF).
       - Forward the request directly to the provider's OpenAI-compatible `/chat/completions` endpoint (or Anthropic `/v1/messages` adapter if `byok.provider === "anthropic"`), streaming SSE back if `stream: true`, and NEVER logging or saving `apiKey`.
     - **Mode 2 — Inbuilt Free Mode (no `byok`):**
       - Atomically call `consume_ai_daily_quota(user.id, dailyLimit, false)` FIRST. If `!allowed`, return HTTP `429` with `{ error: "Daily free limit reached (50/50). Add a free BYOK API key or switch to Local WebLLM.", quota }`.
       - Build automatic failover chain using whichever server secrets are configured (starting with user's requested provider/model if available, then falling back cleanly on 429/5xx):
         1. `GROQ_API_KEY` → `https://api.groq.com/openai/v1/chat/completions`
         2. `GEMINI_API_KEY` → `https://generativelanguage.googleapis.com/v1beta/openai/chat/completions`
         3. `OPENROUTER_API_KEY` → `https://openrouter.ai/api/v1/chat/completions` (defaulting to `openrouter/free`)
         4. `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_API_TOKEN` → Cloudflare Workers AI OpenAI-compatible chat endpoint
       - Return normalized response `{ content, providerUsed, modelUsed, tokensUsed, latencyMs, quota }` (or SSE stream with final metadata event).

   - `action: "image"`
     - Input: `{ prompt, aspectRatio?, byokImage?: { provider, apiKey, model } }`.
     - If inbuilt mode, call `consume_ai_daily_quota(user.id, dailyLimit, true)` first (HTTP 429 if over limit).
     - Generate image via **Cloudflare Workers AI** (`@cf/black-forest-labs/flux-1-schnell` or `@cf/stabilityai/stable-diffusion-xl-base-1.0` when Cloudflare secrets exist) OR **Pollinations.ai** (`https://gen.pollinations.ai/image/<encodedPrompt>?model=flux` with `POLLINATIONS_API_KEY` header).
     - Convert image bytes to base64 `data:image/png;base64,...` and return `{ dataUrl, providerUsed, modelUsed, quota }` directly to the client (NEVER write to Supabase Storage).
```

## Step 2: Add Free Secrets in Supabase Dashboard

Before testing `ai-gateway`, open **Supabase → Edge Functions → Secrets** and add:

| Secret Name | Value / Notes | Required? |
| :--- | :--- | :--- |
| `DAILY_FREE_LIMIT` | `50` (change anytime without redeploying code) | Yes |
| `GROQ_API_KEY` | Free key from [Groq Console](https://console.groq.com/docs/rate-limits) (1,000 req/day per model) | Recommended primary |
| `OPENROUTER_API_KEY` | Free key from [OpenRouter](https://openrouter.ai/collections/free-models) (`openrouter/free` auto-router) | Recommended fallback |
| `GEMINI_API_KEY` | Free key from [Google AI Studio](https://aistudio.google.com/docs/api-key) (text/code/vision) | Recommended backup |
| `CLOUDFLARE_ACCOUNT_ID` & `CLOUDFLARE_API_TOKEN` | Free [Cloudflare Workers AI](https://www.edenai.co/post/top-free-image-generation-tools-apis-and-open-source-models) (10,000 free Neurons/day for Flux images + text) | For free image gen |
| `POLLINATIONS_API_KEY` | Alternative free key from [Pollinations.ai](https://pollinations.ai/) (`enter.pollinations.ai`) | Optional image fallback |

*(You only need at least ONE text provider secret to start—`ai-gateway` automatically skips unset providers.)*

## Step 3: Prompt for Google AI Studio Build (LOCUS AI Playground Frontend)

Copy and paste everything inside the code block below directly into **Google AI Studio Build**:

```text
Upgrade the AI Study Buddy / AI Studio section in LOCUS into the full **LOCUS AI Playground** — a high-craft, security-first, multi-provider AI workspace built for engineering students and builders.

### STRICT NON-REGRESSION & DESIGN GUARDRAILS
1. **Zero Layout Breakage:** Do NOT alter, remove, or break any existing LOCUS modules (Dashboard, Batchify, Music Studio, Notes, Flashcards, Quiz Builder, Mind Maps, Formula Sheets, Whiteboard, Tasks, Revision Queue, Top-Bar Dynamic Island widgets, or existing BYO-AI Import/Export modals).
2. **3-Section Theme Engine Fidelity:** Respect `<html data-mode data-finish data-theme>` everywhere. Keep ONLY `light` and `extra-dark` (`#000000` OLED) modes—NEVER reintroduce a normal `dark` mode. All panels, cards, modals, and code blocks must adapt cleanly across `liquid-glass`, `frosted-glass`, and `minimalist` finishes plus all 9+ theme packs.
3. **Zero Frontend Secrets:** NEVER place any inbuilt AI provider API keys in `.env`, `VITE_*` variables, or client code. All inbuilt AI requests MUST go through `supabase.functions.invoke('ai-gateway', ...)`.

### MODULAR FILE STRUCTURE (`src/features/ai-playground/`)
Create clean, well-typed modules:
- `types.ts` — Thread, Message, BranchNode, ProviderConfig, LiveModel, EphemeralAttachment, StudyTemplate, ArenaResult, QuotaState.
- `playgroundDb.ts` — Local-first Dexie.js tables (`playground_threads`, `playground_messages`) + background bidirectional sync with Supabase (`ai_playground_threads`, `ai_playground_messages`).
  - **500 MB Free-Tier Guard:** Sync the **latest 40 threads + all Pinned threads** per signed-in user to Supabase Postgres; keep unlimited older threads locally in Dexie with a 1-click full JSON backup/restore.
  - **Zero File Storage Rule:** Never write file bytes, PDFs, or base64 images to Dexie or Supabase. Save ONLY lightweight `attachment_meta` chips (e.g., `[{ name: "OS_Unit3.pdf", type: "pdf", pages: "1-12", ephemeral: true }]`).
- `ephemeralFileParser.ts` — 100% in-browser RAM file parser (React state ONLY; wiped on clear or page refresh):
  - **PDFs (`.pdf`):** Parse locally via `pdfjs-dist` (`page.getTextContent()`). For PDFs > 8 pages, display an inline page-range selector (e.g., `Pages 1–12`) plus a lightweight local keyword chunker so prompts stay inside model context windows.
  - **Word Docs (`.docx`):** Parse locally via `mammoth` (`extractRawText({ arrayBuffer })`).
  - **Images (`.png`, `.jpg`, `.webp`):** Resize/compress locally on HTML `<canvas>` (max dimension 1600px, quality 0.82) into an ephemeral base64 data URL for vision models.
  - **Code & Text (`.txt`, `.md`, `.c`, `.cpp`, `.h`, `.py`, `.js`, `.ts`, `.tsx`, `.json`, `.csv`, `.sql`, `.html`, `.css`):** Read via native `file.text()`.
  - Enforce a 10 MB per-file browser guard and show a persistent subtle privacy badge in the composer: *"Files stay in browser memory only · Never stored on servers."*
- `keyVault.ts` — Strictly client-side BYOK vault stored ONLY in `localStorage` under `locus_byok_vault_v1` (NEVER sent to Supabase tables):
  - Supports **OpenRouter**, **Google Gemini**, **Groq**, **OpenAI**, **Anthropic**, **Mistral**, **DeepSeek**, and **Custom OpenAI-Compatible Base URL**.
  - UI features masked inputs, Show/Hide toggle, per-provider **Test Key** button, and **Clear All Keys** button.
- `modelRegistry.ts` — Fetches live models from `ai-gateway` (`action: "models"`) and caches them in `localStorage` for 24 hours (with a manual "Refresh Live Models" button) so model dropdowns stay automatically up to date with the latest free & BYOK releases.
  - Also exposes an optional **Local Browser AI (WebLLM)** adapter (`@mlc-ai/web-llm`) for WebGPU-supported browsers with a clear download progress bar and VRAM note, giving users an unlimited zero-key offline option.
- `studyTemplates.ts` — Built-in + user-editable study prompt templates with `{{variable}}` inline fill-in chips:
  - *10-Mark University Exam Answer* (`{{topic}}`, `{{subject}}`)
  - *C / C++ / Python Step-by-Step Dry Run & Complexity* (`{{code_or_problem}}`)
  - *Explain Like I'm Revising 1 Hour Before Exam* (`{{concept}}`)
  - *Generate 10 Flashcards (JSON-ready)* (`{{topic}}`)
  - *Generate 5 Tricky MCQs with Explanations* (`{{topic}}`)
  - *Architecture / Algorithm Flowchart (Mermaid)* (`{{system_or_algo}}`)
- `locusBridge.ts` — Two-way deep integration with existing LOCUS stores:
  - **`@LOCUS` Context Mentions:** Typing `@` (or clicking `+ LOCUS Context`) opens a fast popover to attach an existing **Note**, **Formula Sheet**, **Flashcard Deck**, **Task List**, or **Batchify Video Note** directly from local Dexie into the current prompt RAM context.
  - **1-Click "Send to LOCUS" Actions** below every AI reply:
    1. **Save to Notes Studio** (creates a formatted note with title + workspace tag)
    2. **Push to Flashcards** (parses Q&A pairs or asks the active model for structured JSON and inserts into Flashcards)
    3. **Create Practice Quiz** (pushes MCQs into Quiz Builder)
    4. **Add to Tasks / Exam Revision Queue** (extracts action items or adds the topic directly to Revision Queue)
- `ArtifactSandbox.tsx` — High-security rich renderer for AI messages:
  - Sanitized Markdown rendering (`react-markdown` + `rehype-sanitize` or `DOMPurify` — NEVER use raw `dangerouslySetInnerHTML`).
  - Math rendering via **KaTeX** (`$...$` and `$$...$$`).
  - Syntax-highlighted code blocks with language badge, **Copy Code**, and **Download File** buttons.
  - **Live Interactive Preview Drawer / Split Tab** for `html`, `svg`, and `mermaid` code blocks:
    - **CRITICAL SECURITY RULE:** Render HTML/SVG previews STRICTLY inside `<iframe sandbox="allow-scripts" srcDoc={...} />` — **NEVER include `allow-same-origin`**, so AI-generated code can NEVER read `localStorage`, Supabase sessions, or BYOK keys.
- `ArenaCompareView.tsx` — **Side-by-Side 2-Model Arena**:
  - Toggle button in the top bar switches composer into **Compare Mode** (Model A vs Model B — mix inbuilt free models and BYOK models).
  - Sends one prompt simultaneously to both models, displaying live **Latency (ms)** and **Estimated Tokens/sec** badges on each card.
  - Clicking **"Keep Winner"** commits that reply into the main synced thread and exits Compare Mode seamlessly.
- `ExternalAIDock.tsx` — **External AI New-Window Launcher** docked cleanly at the bottom of the Playground left sidebar:
  - Compact buttons for **Gemini** (`https://gemini.google.com`), **ChatGPT** (`https://chatgpt.com`), **Claude** (`https://claude.ai`), **Perplexity** (`https://www.perplexity.ai`), and **NotebookLM** (`https://notebooklm.google.com`).
  - Opens/focuses a single reusable companion window (`window.open(url, 'locus_external_ai', 'width=540,height=820,noopener=no')`) so switching external AIs does not clutter browser tabs.
  - Includes a 1-click **"Copy Context + Prompt & Open"** toggle/action that copies any attached RAM file text + current draft prompt to clipboard before focusing the external AI window.
- `PlaygroundPage.tsx` — Main responsive 3-zone layout (desktop) / collapsible drawer (mobile):
  1. **Left Sidebar:** New Chat button, Workspace filter pills, Full-Text Search (`Ctrl/Cmd+K`), Pinned & Recent synced threads (Rename, Pin, Delete, Export `.md` / `.json`), Study Templates quick drawer, and the `ExternalAIDock` at the bottom.
  2. **Top Control Bar:** Mode badge (`Inbuilt Free` vs `BYOK` vs `Local WebLLM`), live Provider + Model selector, **Arena Compare** toggle, **Daily Quota Pill** (`X / 50 free msgs left today` synced from `ai-gateway` `action: "quota"`), **Parameters Drawer** (System Prompt, Temperature, Max Tokens), and **Key Vault** button.
  3. **Main Chat & Composer Area:**
     - Thread view with message actions on every turn: **Copy**, **Edit & Resend**, **Regenerate**, **Branch from here** (creates a forked thread preserving history up to that message), and **Send to LOCUS** action chips on assistant replies.
     - Composer with **Chat / Generate Image** mode toggle (calling `ai-gateway` `action: "image"` with inline image display + local PNG download), drag-and-drop RAM file upload, `@LOCUS` context button, Study Template chip trigger, **Live Token & Context Meter**, and **Stop Generating** button during streaming.
     - Keyboard shortcuts: `Ctrl/Cmd+K` (search chats), `Ctrl/Cmd+Shift+N` (new chat), `Ctrl/Cmd+Enter` (send).

### EDGE-CASE & ERROR HANDLING
- When `ai-gateway` returns HTTP `429` (50/50 daily free quota reached), display a clean inline banner with two 1-click recovery buttons: **"Add Free BYOK Key"** (opens Key Vault) and **"Switch to Local WebLLM"** (zero-key offline mode).
- If a user is offline, allow browsing/searching all Dexie-cached threads, editing templates, and chatting via Local WebLLM if enabled.
- Ensure zero TypeScript errors and zero console warnings.
```

## Step 4: 60-Second Post-Build Security Audit Checklist

After both agents finish, verify these 6 items before sharing LOCUS:

- [ ] **No Leaked Keys in Frontend:** Search your repo for `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `GEMINI_API_KEY`, and `CLOUDFLARE_API_TOKEN`—they must appear ONLY inside the `ai-gateway` Edge Function (`Deno.env.get(...)`), never in `src/`.
- [ ] **RLS Locked on `ai_daily_usage`:** In Supabase Dashboard → Table Editor → `ai_daily_usage` → Policies, confirm `authenticated` has ONLY a `SELECT` policy (no `INSERT`/`UPDATE`/`DELETE`).
- [ ] **50/Day Cap Enforced Server-Side:** Confirm clearing `localStorage` does NOT reset your `X / 50` counter (it must reload from `ai-gateway` `action: "quota"`).
- [ ] **Preview Sandbox Isolated:** Inspect `ArtifactSandbox.tsx` and confirm the preview iframe uses `sandbox="allow-scripts"` with **no** `allow-same-origin`.
- [ ] **Zero File Bytes in DB:** Attach a PDF or image in the Playground, send a message, then check `ai_playground_messages` in Supabase—confirm only the small `attachment_meta` filename badge is stored, never the PDF text dump or base64 image.
- [ ] **BYOK Keys Local-Only:** Save a test key in Key Vault, then check Supabase tables and Edge Function logs—confirm the key never appears anywhere on the server.
