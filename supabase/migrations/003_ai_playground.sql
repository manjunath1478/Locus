-- =============================================================================
-- LOCUS AI Playground — Migration 003
-- Strict RLS-locked Postgres schema + tamper-proof atomic 50/day quota RPC
-- Zero file storage: attachment_meta stores ONLY lightweight filename/page chips
-- =============================================================================

-- Ensure shared updated_at trigger helper exists
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. public.ai_playground_threads
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_playground_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace text NOT NULL DEFAULT 'default',
  title text NOT NULL DEFAULT 'New Chat',
  pinned boolean NOT NULL DEFAULT false,
  system_prompt text,
  default_provider text,
  default_model text,
  temperature numeric(3,2) DEFAULT 0.70,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_playground_threads_user_pinned_updated
  ON public.ai_playground_threads (user_id, pinned DESC, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_playground_threads_user_workspace_updated
  ON public.ai_playground_threads (user_id, workspace, updated_at DESC);

DROP TRIGGER IF EXISTS trg_ai_playground_threads_updated_at ON public.ai_playground_threads;
CREATE TRIGGER trg_ai_playground_threads_updated_at
  BEFORE UPDATE ON public.ai_playground_threads
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. public.ai_playground_messages
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_playground_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES public.ai_playground_threads(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  parent_message_id uuid REFERENCES public.ai_playground_messages(id) ON DELETE SET NULL,
  role text NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content text NOT NULL,
  provider text,
  model text,
  tokens_used integer,
  latency_ms integer,
  attachment_meta jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_playground_messages_thread_created
  ON public.ai_playground_messages (thread_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_ai_playground_messages_user_id
  ON public.ai_playground_messages (user_id);

-- -----------------------------------------------------------------------------
-- 3. public.ai_daily_usage
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_daily_usage (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  usage_date date NOT NULL DEFAULT CURRENT_DATE,
  message_count integer NOT NULL DEFAULT 0 CHECK (message_count >= 0),
  image_count integer NOT NULL DEFAULT 0 CHECK (image_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, usage_date)
);

DROP TRIGGER IF EXISTS trg_ai_daily_usage_updated_at ON public.ai_daily_usage;
CREATE TRIGGER trg_ai_daily_usage_updated_at
  BEFORE UPDATE ON public.ai_daily_usage
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. Row-Level Security (RLS)
-- -----------------------------------------------------------------------------
ALTER TABLE public.ai_playground_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_playground_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_daily_usage ENABLE ROW LEVEL SECURITY;

-- ai_playground_threads policies (authenticated user owns row)
DROP POLICY IF EXISTS "ai_threads_select_own" ON public.ai_playground_threads;
CREATE POLICY "ai_threads_select_own"
  ON public.ai_playground_threads
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "ai_threads_insert_own" ON public.ai_playground_threads;
CREATE POLICY "ai_threads_insert_own"
  ON public.ai_playground_threads
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "ai_threads_update_own" ON public.ai_playground_threads;
CREATE POLICY "ai_threads_update_own"
  ON public.ai_playground_threads
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "ai_threads_delete_own" ON public.ai_playground_threads;
CREATE POLICY "ai_threads_delete_own"
  ON public.ai_playground_threads
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- ai_playground_messages policies (authenticated user owns message AND parent thread)
DROP POLICY IF EXISTS "ai_messages_select_own" ON public.ai_playground_messages;
CREATE POLICY "ai_messages_select_own"
  ON public.ai_playground_messages
  FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1
      FROM public.ai_playground_threads t
      WHERE t.id = thread_id
        AND t.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "ai_messages_insert_own" ON public.ai_playground_messages;
CREATE POLICY "ai_messages_insert_own"
  ON public.ai_playground_messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1
      FROM public.ai_playground_threads t
      WHERE t.id = thread_id
        AND t.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "ai_messages_update_own" ON public.ai_playground_messages;
CREATE POLICY "ai_messages_update_own"
  ON public.ai_playground_messages
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1
      FROM public.ai_playground_threads t
      WHERE t.id = thread_id
        AND t.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1
      FROM public.ai_playground_threads t
      WHERE t.id = thread_id
        AND t.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "ai_messages_delete_own" ON public.ai_playground_messages;
CREATE POLICY "ai_messages_delete_own"
  ON public.ai_playground_messages
  FOR DELETE
  TO authenticated
  USING (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1
      FROM public.ai_playground_threads t
      WHERE t.id = thread_id
        AND t.user_id = (SELECT auth.uid())
    )
  );

-- ai_daily_usage: STRICTLY SELECT-ONLY for authenticated users (zero client writes)
DROP POLICY IF EXISTS "ai_daily_usage_select_own" ON public.ai_daily_usage;
CREATE POLICY "ai_daily_usage_select_own"
  ON public.ai_daily_usage
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- -----------------------------------------------------------------------------
-- 5. Atomic Quota RPC (service_role only)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.consume_ai_daily_quota(
  p_user_id uuid,
  p_limit integer,
  p_is_image boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_limit integer := GREATEST(1, COALESCE(p_limit, 50));
  v_used integer := 0;
  v_image_used integer := 0;
  v_allowed boolean := false;
BEGIN
  -- Ensure today's row exists atomically without failing on concurrent inserts
  INSERT INTO public.ai_daily_usage (user_id, usage_date, message_count, image_count)
  VALUES (p_user_id, CURRENT_DATE, 0, 0)
  ON CONFLICT (user_id, usage_date) DO NOTHING;

  -- Single atomic guarded increment: only succeeds if message_count < v_limit
  UPDATE public.ai_daily_usage
  SET
    message_count = message_count + 1,
    image_count = image_count + CASE WHEN p_is_image THEN 1 ELSE 0 END,
    updated_at = now()
  WHERE user_id = p_user_id
    AND usage_date = CURRENT_DATE
    AND message_count < v_limit
  RETURNING message_count, image_count INTO v_used, v_image_used;

  IF FOUND THEN
    v_allowed := true;
  ELSE
    SELECT message_count, image_count
    INTO v_used, v_image_used
    FROM public.ai_daily_usage
    WHERE user_id = p_user_id
      AND usage_date = CURRENT_DATE;
    v_used := COALESCE(v_used, v_limit);
    v_image_used := COALESCE(v_image_used, 0);
    v_allowed := false;
  END IF;

  RETURN jsonb_build_object(
    'allowed', v_allowed,
    'used', v_used,
    'image_used', v_image_used,
    'limit', v_limit,
    'remaining', GREATEST(0, v_limit - v_used)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.consume_ai_daily_quota(uuid, integer, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_ai_daily_quota(uuid, integer, boolean) TO service_role;
