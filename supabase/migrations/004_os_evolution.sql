-- LOCUS OS Evolution Migration (004)
-- Idempotent schema updates for profiles, focus_sessions, countdowns, habits, habit_logs, and push_subscriptions
-- Strict InitPlan RLS using (SELECT auth.uid()) = user_id

-- 1. Profile personalization, corner geometry, glass liquidity, transitions & reminder schedule
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS study_bio TEXT,
  ADD COLUMN IF NOT EXISTS radius_scale INTEGER NOT NULL DEFAULT 68,
  ADD COLUMN IF NOT EXISTS glass_liquidity INTEGER NOT NULL DEFAULT 55,
  ADD COLUMN IF NOT EXISTS universe_transition_style TEXT NOT NULL DEFAULT 'curtain',
  ADD COLUMN IF NOT EXISTS notifications_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS daily_reminder_time TEXT DEFAULT '20:00';

-- 2. Exact actual duration tracking for early-terminated focus sessions
ALTER TABLE public.focus_sessions
  ADD COLUMN IF NOT EXISTS actual_seconds INTEGER,
  ADD COLUMN IF NOT EXISTS completed_fully BOOLEAN NOT NULL DEFAULT TRUE;

-- 3. Multi-Countdown Milestones
CREATE TABLE IF NOT EXISTS public.countdowns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id UUID REFERENCES public.workspaces(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  target_date TIMESTAMPTZ NOT NULL,
  color_token TEXT NOT NULL DEFAULT '#8B5CF6',
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_countdowns_user_target
  ON public.countdowns (user_id, target_date ASC);

ALTER TABLE public.countdowns ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "countdowns_owner_select" ON public.countdowns;
CREATE POLICY "countdowns_owner_select"
  ON public.countdowns FOR SELECT
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "countdowns_owner_insert" ON public.countdowns;
CREATE POLICY "countdowns_owner_insert"
  ON public.countdowns FOR INSERT
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "countdowns_owner_update" ON public.countdowns;
CREATE POLICY "countdowns_owner_update"
  ON public.countdowns FOR UPDATE
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "countdowns_owner_delete" ON public.countdowns;
CREATE POLICY "countdowns_owner_delete"
  ON public.countdowns FOR DELETE
  USING ((SELECT auth.uid()) = user_id);

-- 4. Daily Rituals / Habit Tracker
CREATE TABLE IF NOT EXISTS public.habits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id UUID REFERENCES public.workspaces(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  icon_emoji TEXT NOT NULL DEFAULT '🔥',
  target_days_per_week INTEGER NOT NULL DEFAULT 7,
  color_token TEXT NOT NULL DEFAULT '#8B5CF6',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_habits_user_created
  ON public.habits (user_id, created_at ASC);

ALTER TABLE public.habits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "habits_owner_select" ON public.habits;
CREATE POLICY "habits_owner_select"
  ON public.habits FOR SELECT
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "habits_owner_insert" ON public.habits;
CREATE POLICY "habits_owner_insert"
  ON public.habits FOR INSERT
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "habits_owner_update" ON public.habits;
CREATE POLICY "habits_owner_update"
  ON public.habits FOR UPDATE
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "habits_owner_delete" ON public.habits;
CREATE POLICY "habits_owner_delete"
  ON public.habits FOR DELETE
  USING ((SELECT auth.uid()) = user_id);

CREATE TABLE IF NOT EXISTS public.habit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  habit_id UUID NOT NULL REFERENCES public.habits(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  completed_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (habit_id, completed_date)
);

CREATE INDEX IF NOT EXISTS idx_habit_logs_user_date
  ON public.habit_logs (user_id, completed_date DESC);

ALTER TABLE public.habit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "habit_logs_owner_select" ON public.habit_logs;
CREATE POLICY "habit_logs_owner_select"
  ON public.habit_logs FOR SELECT
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "habit_logs_owner_insert" ON public.habit_logs;
CREATE POLICY "habit_logs_owner_insert"
  ON public.habit_logs FOR INSERT
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "habit_logs_owner_update" ON public.habit_logs;
CREATE POLICY "habit_logs_owner_update"
  ON public.habit_logs FOR UPDATE
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "habit_logs_owner_delete" ON public.habit_logs;
CREATE POLICY "habit_logs_owner_delete"
  ON public.habit_logs FOR DELETE
  USING ((SELECT auth.uid()) = user_id);

-- 5. Web Push Subscriptions for background study reminders
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user
  ON public.push_subscriptions (user_id);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "push_subscriptions_owner_select" ON public.push_subscriptions;
CREATE POLICY "push_subscriptions_owner_select"
  ON public.push_subscriptions FOR SELECT
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "push_subscriptions_owner_insert" ON public.push_subscriptions;
CREATE POLICY "push_subscriptions_owner_insert"
  ON public.push_subscriptions FOR INSERT
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "push_subscriptions_owner_update" ON public.push_subscriptions;
CREATE POLICY "push_subscriptions_owner_update"
  ON public.push_subscriptions FOR UPDATE
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "push_subscriptions_owner_delete" ON public.push_subscriptions;
CREATE POLICY "push_subscriptions_owner_delete"
  ON public.push_subscriptions FOR DELETE
  USING ((SELECT auth.uid()) = user_id);
