-- =============================================================================
-- LOCUS 3.0 — Batchify Evolution & Persistence Parity Migration (005)
-- Forward-only, idempotent migration (never mutates 001-004).
-- Strict InitPlan RLS: ((SELECT auth.uid()) = user_id)
-- =============================================================================

-- 1. Extend batches with objective, target_date, instructor_note, and resumable import metadata
ALTER TABLE public.batches
  ADD COLUMN IF NOT EXISTS objective TEXT,
  ADD COLUMN IF NOT EXISTS target_date TEXT,
  ADD COLUMN IF NOT EXISTS instructor_note TEXT,
  ADD COLUMN IF NOT EXISTS import_cursor TEXT,
  ADD COLUMN IF NOT EXISTS import_total_expected INTEGER,
  ADD COLUMN IF NOT EXISTS import_is_partial BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Normalized curriculum modules table
CREATE TABLE IF NOT EXISTS public.batch_modules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  summary TEXT,
  recall_prompts JSONB NOT NULL DEFAULT '[]'::jsonb,
  video_ids TEXT[] NOT NULL DEFAULT '{}',
  position INTEGER NOT NULL DEFAULT 0,
  mastered BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_batch_modules_batch_pos
  ON public.batch_modules(batch_id, position);
CREATE INDEX IF NOT EXISTS idx_batch_modules_user_batch
  ON public.batch_modules(user_id, batch_id);

ALTER TABLE public.batch_modules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS batch_modules_owner_all ON public.batch_modules;
CREATE POLICY batch_modules_owner_all
  ON public.batch_modules
  FOR ALL
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP TRIGGER IF EXISTS trg_batch_modules_updated_at ON public.batch_modules;
CREATE TRIGGER trg_batch_modules_updated_at
  BEFORE UPDATE ON public.batch_modules
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 3. Extend batch_videos with module assignment, tags, skip state, real watched seconds,
--    recoverable original playlist position, and local IndexedDB asset linkage
ALTER TABLE public.batch_videos
  ADD COLUMN IF NOT EXISTS module_id UUID REFERENCES public.batch_modules(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS tag TEXT,
  ADD COLUMN IF NOT EXISTS skipped BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS watched_seconds INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS original_position INTEGER,
  ADD COLUMN IF NOT EXISTS local_asset_id TEXT;

-- Add non-destructive check constraints if missing
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'batch_videos_tag_check'
  ) THEN
    ALTER TABLE public.batch_videos
      ADD CONSTRAINT batch_videos_tag_check
      CHECK (tag IS NULL OR tag IN ('core', 'code-lab', 'exam-high-yield', 'optional'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'batch_videos_watched_seconds_check'
  ) THEN
    ALTER TABLE public.batch_videos
      ADD CONSTRAINT batch_videos_watched_seconds_check
      CHECK (watched_seconds >= 0);
  END IF;
END $$;

UPDATE public.batch_videos
  SET original_position = position
  WHERE original_position IS NULL;

CREATE INDEX IF NOT EXISTS idx_batch_videos_batch_module_pos
  ON public.batch_videos(batch_id, module_id, position);

-- 4. Expand revision_queue.source_type to support module_recall alongside existing types
DO $$
DECLARE
  existing_constraint TEXT;
BEGIN
  SELECT conname INTO existing_constraint
  FROM pg_constraint
  WHERE conrelid = 'public.revision_queue'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%source_type%';

  IF existing_constraint IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.revision_queue DROP CONSTRAINT %I', existing_constraint);
  END IF;

  ALTER TABLE public.revision_queue
    ADD CONSTRAINT revision_queue_source_type_check
    CHECK (source_type IN ('video_note', 'pdf_highlight', 'manual', 'module_recall'));
END $$;

-- 5. Module Micro-Recall persistence table (linked to video_notes & revision_queue)
CREATE TABLE IF NOT EXISTS public.batch_module_recalls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  batch_id UUID NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
  module_id TEXT NOT NULL,
  prompt TEXT,
  answer TEXT NOT NULL DEFAULT '',
  confidence INTEGER NOT NULL DEFAULT 3 CHECK (confidence BETWEEN 1 AND 5),
  linked_note_id UUID REFERENCES public.video_notes(id) ON DELETE SET NULL,
  revision_item_id UUID REFERENCES public.revision_queue(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, batch_id, module_id)
);

CREATE INDEX IF NOT EXISTS idx_batch_module_recalls_user_batch
  ON public.batch_module_recalls(user_id, batch_id);

ALTER TABLE public.batch_module_recalls ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS batch_module_recalls_owner_all ON public.batch_module_recalls;
CREATE POLICY batch_module_recalls_owner_all
  ON public.batch_module_recalls
  FOR ALL
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP TRIGGER IF EXISTS trg_batch_module_recalls_updated_at ON public.batch_module_recalls;
CREATE TRIGGER trg_batch_module_recalls_updated_at
  BEFORE UPDATE ON public.batch_module_recalls
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();
