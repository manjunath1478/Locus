-- ============================================================================
-- Migration 006: Batchify Platform — Course Intelligence, Roadmap Metadata &
-- Honest Coding Practice Sessions
-- Forward-only, idempotent migration (never modifies 001..005).
-- ============================================================================

-- 1. Course Intelligence & Metadata on batches
ALTER TABLE public.batches
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS difficulty TEXT,
  ADD COLUMN IF NOT EXISTS expected_outcomes JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS last_accessed_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'batches_difficulty_check'
  ) THEN
    ALTER TABLE public.batches
      ADD CONSTRAINT batches_difficulty_check
      CHECK (difficulty IS NULL OR difficulty IN ('beginner', 'intermediate', 'advanced'));
  END IF;
END $$;

-- 2. Visual Learning Roadmap objectives & prerequisites on batch_modules
ALTER TABLE public.batch_modules
  ADD COLUMN IF NOT EXISTS objective TEXT,
  ADD COLUMN IF NOT EXISTS prerequisites JSONB DEFAULT '[]'::jsonb;

-- 3. Honest Coding Practice Sessions (distinct from video playback duration)
CREATE TABLE IF NOT EXISTS public.batch_coding_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  batch_id UUID REFERENCES public.batches(id) ON DELETE CASCADE,
  video_id UUID REFERENCES public.batch_videos(id) ON DELETE SET NULL,
  duration_sec INTEGER NOT NULL DEFAULT 0 CHECK (duration_sec >= 0),
  language TEXT,
  file_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_batch_coding_sessions_user_batch
  ON public.batch_coding_sessions (user_id, batch_id);

ALTER TABLE public.batch_coding_sessions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'batch_coding_sessions'
      AND policyname = 'Users manage own batch coding sessions'
  ) THEN
    CREATE POLICY "Users manage own batch coding sessions"
      ON public.batch_coding_sessions
      FOR ALL
      USING ((SELECT auth.uid()) = user_id)
      WITH CHECK ((SELECT auth.uid()) = user_id);
  END IF;
END $$;
