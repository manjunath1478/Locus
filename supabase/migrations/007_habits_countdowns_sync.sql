-- LOCUS v3.1 Schema Sync Migration (007)
-- Aligns public.habits and public.countdowns with current client types.
-- Idempotent: safe to re-run; preserves any legacy columns and existing rows.

-- =============================================================================
-- 1. HABITS — universe scope, canonical column names, and habit-tracker metadata
-- =============================================================================
ALTER TABLE public.habits
  ADD COLUMN IF NOT EXISTS universe_scope TEXT NOT NULL DEFAULT 'both',
  ADD COLUMN IF NOT EXISTS icon TEXT NOT NULL DEFAULT 'flame',
  ADD COLUMN IF NOT EXISTS target_per_week INTEGER NOT NULL DEFAULT 7,
  ADD COLUMN IF NOT EXISTS archived BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'Study',
  ADD COLUMN IF NOT EXISTS habit_mode TEXT NOT NULL DEFAULT 'binary',
  ADD COLUMN IF NOT EXISTS target_value INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS unit TEXT NOT NULL DEFAULT 'check',
  ADD COLUMN IF NOT EXISTS frequency_type TEXT NOT NULL DEFAULT 'daily',
  ADD COLUMN IF NOT EXISTS custom_weekdays TEXT[] DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS reminder_time TEXT DEFAULT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'habits' AND column_name = 'icon_emoji'
  ) THEN
    UPDATE public.habits
    SET icon = icon_emoji
    WHERE icon = 'flame' AND icon_emoji IS NOT NULL AND icon_emoji <> '';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'habits' AND column_name = 'target_days_per_week'
  ) THEN
    UPDATE public.habits
    SET target_per_week = target_days_per_week
    WHERE target_per_week = 7
      AND target_days_per_week IS NOT NULL
      AND target_days_per_week BETWEEN 1 AND 7;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_habits_user_archived
  ON public.habits (user_id, archived, created_at ASC);

-- =============================================================================
-- 2. COUNTDOWNS — explicit manual ordering
-- =============================================================================
ALTER TABLE public.countdowns
  ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;

WITH ranked AS (
  SELECT
    id,
    ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at ASC) - 1 AS rn
  FROM public.countdowns
)
UPDATE public.countdowns c
SET sort_order = ranked.rn
FROM ranked
WHERE c.id = ranked.id
  AND c.sort_order = 0
  AND ranked.rn > 0;

CREATE INDEX IF NOT EXISTS idx_countdowns_user_sort
  ON public.countdowns (user_id, sort_order ASC);
