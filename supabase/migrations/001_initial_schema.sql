-- =============================================================================
-- LOCUS — Phase 1 Initial PostgreSQL Schema, Performance Indexes, InitPlan RLS,
-- Private Storage Bucket RLS, and Auth Onboarding Trigger
-- 100% Pure Supabase Free Tier (Zero Firebase, Zero Express)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- Shared updated_at trigger helper
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- =============================================================================
-- 1. PROFILES (Global User Profile & Visual Engine Settings)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text,
  active_workspace_id uuid,
  theme_id text NOT NULL DEFAULT 'default',
  surface_mode text NOT NULL DEFAULT 'frosted-glass',
  primary_hex text NOT NULL DEFAULT '#8B5CF6',
  secondary_hex text NOT NULL DEFAULT '#00F0FF',
  ritual_copy_on boolean NOT NULL DEFAULT true,
  sfx_on boolean NOT NULL DEFAULT true,
  motion_mode text NOT NULL DEFAULT 'full',
  wallpaper_path text,
  daily_goal_mins integer NOT NULL DEFAULT 180 CHECK (daily_goal_mins > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 2. WORKSPACES (Multi-Workspace Learning OS)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  slug text NOT NULL,
  icon text NOT NULL DEFAULT 'compass',
  badge_color text NOT NULL DEFAULT '#8B5CF6',
  theme_override text,
  sort_order integer NOT NULL DEFAULT 0,
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workspaces_user_slug_unique UNIQUE (user_id, slug)
);

-- Deferred FK from profiles.active_workspace_id -> workspaces.id
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_active_workspace_id_fkey'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_active_workspace_id_fkey
      FOREIGN KEY (active_workspace_id)
      REFERENCES public.workspaces(id)
      ON DELETE SET NULL;
  END IF;
END;
$$;

-- =============================================================================
-- 3. FOLDERS (Nested Cross-Workspace Library Folders)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.folders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES public.folders(id) ON DELETE CASCADE,
  workspace_ids uuid[] NOT NULL DEFAULT '{}',
  name text NOT NULL,
  color text NOT NULL DEFAULT '#8B5CF6',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 4. MATERIALS (Notes, PDFs, Media & Links — Cross-Linkable)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.materials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  folder_id uuid REFERENCES public.folders(id) ON DELETE SET NULL,
  workspace_ids uuid[] NOT NULL DEFAULT '{}',
  title text NOT NULL,
  file_type text NOT NULL CHECK (file_type IN ('note', 'pdf', 'video', 'audio', 'image', 'link')),
  content_md text,
  storage_path text,
  file_size_bytes bigint CHECK (file_size_bytes IS NULL OR file_size_bytes >= 0),
  is_offline_pinned boolean NOT NULL DEFAULT false,
  linked_batch_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 5. PDF ANNOTATIONS (Per-Page Strokes, Highlights & Comments)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.pdf_annotations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  material_id uuid NOT NULL REFERENCES public.materials(id) ON DELETE CASCADE,
  page_number integer NOT NULL CHECK (page_number >= 1),
  strokes_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  highlights_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  comments_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pdf_annotations_user_material_page_unique UNIQUE (user_id, material_id, page_number)
);

-- =============================================================================
-- 6. BATCHES (Batchify Course Playlists — Cross-Linkable)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_ids uuid[] NOT NULL DEFAULT '{}',
  playlist_id text,
  title text NOT NULL,
  channel_title text,
  thumbnail_url text,
  linked_folder_id uuid REFERENCES public.folders(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Deferred FK from materials.linked_batch_id -> batches.id
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'materials_linked_batch_id_fkey'
  ) THEN
    ALTER TABLE public.materials
      ADD CONSTRAINT materials_linked_batch_id_fkey
      FOREIGN KEY (linked_batch_id)
      REFERENCES public.batches(id)
      ON DELETE SET NULL;
  END IF;
END;
$$;

-- =============================================================================
-- 7. BATCH VIDEOS (YouTube & Supabase Course Lectures)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.batch_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  batch_id uuid NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
  source_type text NOT NULL CHECK (source_type IN ('youtube', 'supabase')),
  youtube_id text,
  storage_path text,
  title text NOT NULL,
  position integer NOT NULL DEFAULT 0,
  duration_sec integer NOT NULL DEFAULT 0 CHECK (duration_sec >= 0),
  last_watched_sec integer NOT NULL DEFAULT 0 CHECK (last_watched_sec >= 0),
  is_completed boolean NOT NULL DEFAULT false,
  linked_material_id uuid REFERENCES public.materials(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 8. VIDEO NOTES (Timestamped Lecture Notes — Cross-Linkable)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.video_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  batch_id uuid NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
  video_id uuid NOT NULL REFERENCES public.batch_videos(id) ON DELETE CASCADE,
  workspace_ids uuid[] NOT NULL DEFAULT '{}',
  timestamp_sec integer NOT NULL CHECK (timestamp_sec >= 0),
  content_md text NOT NULL,
  is_revision_flagged boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 9. REVISION QUEUE (Exam Deep-Linked Spaced Revision — Cross-Linkable)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.revision_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_ids uuid[] NOT NULL DEFAULT '{}',
  source_type text NOT NULL CHECK (source_type IN ('video_note', 'pdf_highlight', 'manual')),
  title text NOT NULL,
  excerpt text,
  deep_link text NOT NULL,
  priority text NOT NULL DEFAULT 'high' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  next_review_at timestamptz,
  mastery_level integer NOT NULL DEFAULT 0 CHECK (mastery_level >= 0 AND mastery_level <= 5),
  is_resolved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 10. TASKS (Workspace Mission Control)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  title text NOT NULL,
  notes text,
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  batch_id uuid REFERENCES public.batches(id) ON DELETE SET NULL,
  due_at timestamptz,
  is_done boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 11. STICKY NOTES (Workspace Kanban Sticky Walls)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.sticky_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text,
  color_token text NOT NULL DEFAULT 'amber',
  col_status text NOT NULL DEFAULT 'todo',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 12. FOCUS SESSIONS (Global Streak + Workspace Tagging)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.focus_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id uuid REFERENCES public.workspaces(id) ON DELETE SET NULL,
  mode text NOT NULL DEFAULT 'pomodoro',
  duration_mins integer NOT NULL CHECK (duration_mins > 0),
  batch_id uuid REFERENCES public.batches(id) ON DELETE SET NULL,
  completed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 13. MUSIC TRACKS (100% Globally Shared Across All Workspaces — NO workspace_id)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.music_tracks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  artist text,
  source_type text NOT NULL CHECK (source_type IN ('supabase', 'youtube')),
  storage_path text,
  youtube_id text,
  cover_url text,
  playlist_tag text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 14. TOOLS DATA (7 Lazy Tools Lab Modules Synced Per Workspace)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.tools_data (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  tool_type text NOT NULL CHECK (
    tool_type IN ('whiteboard', 'flashcards', 'quizzes', 'mindmaps', 'planner', 'goals', 'formulas')
  ),
  payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tools_data_user_workspace_tool_unique UNIQUE (user_id, workspace_id, tool_type)
);

-- =============================================================================
-- PERFORMANCE INDEXES (user_id B-Trees + GIN workspace_ids + Hot Paths)
-- =============================================================================
CREATE INDEX IF NOT EXISTS idx_workspaces_user_id ON public.workspaces (user_id);
CREATE INDEX IF NOT EXISTS idx_folders_user_id ON public.folders (user_id);
CREATE INDEX IF NOT EXISTS idx_materials_user_id ON public.materials (user_id);
CREATE INDEX IF NOT EXISTS idx_pdf_annotations_user_id ON public.pdf_annotations (user_id);
CREATE INDEX IF NOT EXISTS idx_batches_user_id ON public.batches (user_id);
CREATE INDEX IF NOT EXISTS idx_batch_videos_user_id ON public.batch_videos (user_id);
CREATE INDEX IF NOT EXISTS idx_video_notes_user_id ON public.video_notes (user_id);
CREATE INDEX IF NOT EXISTS idx_revision_queue_user_id ON public.revision_queue (user_id);
CREATE INDEX IF NOT EXISTS idx_tasks_user_id ON public.tasks (user_id);
CREATE INDEX IF NOT EXISTS idx_sticky_notes_user_id ON public.sticky_notes (user_id);
CREATE INDEX IF NOT EXISTS idx_focus_sessions_user_id ON public.focus_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_music_tracks_user_id ON public.music_tracks (user_id);
CREATE INDEX IF NOT EXISTS idx_tools_data_user_id ON public.tools_data (user_id);

-- GIN indexes for O(1) cross-workspace array lookups (workspace_ids @> ARRAY[active_id])
CREATE INDEX IF NOT EXISTS idx_folders_workspace_ids ON public.folders USING GIN (workspace_ids);
CREATE INDEX IF NOT EXISTS idx_materials_workspace_ids ON public.materials USING GIN (workspace_ids);
CREATE INDEX IF NOT EXISTS idx_batches_workspace_ids ON public.batches USING GIN (workspace_ids);
CREATE INDEX IF NOT EXISTS idx_video_notes_workspace_ids ON public.video_notes USING GIN (workspace_ids);
CREATE INDEX IF NOT EXISTS idx_revision_queue_workspace_ids ON public.revision_queue USING GIN (workspace_ids);

-- Supporting relational lookup indexes
CREATE INDEX IF NOT EXISTS idx_batch_videos_batch_pos ON public.batch_videos (batch_id, position);
CREATE INDEX IF NOT EXISTS idx_video_notes_video_ts ON public.video_notes (video_id, timestamp_sec);
CREATE INDEX IF NOT EXISTS idx_tasks_workspace_done ON public.tasks (workspace_id, is_done);
CREATE INDEX IF NOT EXISTS idx_sticky_notes_workspace_col ON public.sticky_notes (workspace_id, col_status, sort_order);
CREATE INDEX IF NOT EXISTS idx_focus_sessions_user_completed ON public.focus_sessions (user_id, completed_at DESC);

-- =============================================================================
-- UPDATED_AT TRIGGERS
-- =============================================================================
DO $$
DECLARE
  tbl text;
  tables text[] := ARRAY[
    'profiles',
    'workspaces',
    'folders',
    'materials',
    'pdf_annotations',
    'batches',
    'batch_videos',
    'video_notes',
    'revision_queue',
    'tasks',
    'sticky_notes',
    'focus_sessions',
    'music_tracks',
    'tools_data'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      tbl,
      tbl
    );
  END LOOP;
END;
$$;

-- =============================================================================
-- HIGH-SPEED INITPLAN ROW LEVEL SECURITY (RLS)
-- Wrapping auth.uid() inside (SELECT auth.uid()) caches the UID once per query.
-- =============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pdf_annotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.batch_videos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.revision_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sticky_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.focus_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tools_data ENABLE ROW LEVEL SECURITY;

-- Profiles RLS (id = (SELECT auth.uid()))
DROP POLICY IF EXISTS "user_owns_profile" ON public.profiles;
CREATE POLICY "user_owns_profile"
  ON public.profiles
  FOR ALL
  TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

-- User-owned tables RLS (user_id = (SELECT auth.uid()))
DROP POLICY IF EXISTS "user_owns_rows" ON public.workspaces;
CREATE POLICY "user_owns_rows"
  ON public.workspaces
  FOR ALL
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "user_owns_rows" ON public.folders;
CREATE POLICY "user_owns_rows"
  ON public.folders
  FOR ALL
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "user_owns_rows" ON public.materials;
CREATE POLICY "user_owns_rows"
  ON public.materials
  FOR ALL
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "user_owns_rows" ON public.pdf_annotations;
CREATE POLICY "user_owns_rows"
  ON public.pdf_annotations
  FOR ALL
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "user_owns_rows" ON public.batches;
CREATE POLICY "user_owns_rows"
  ON public.batches
  FOR ALL
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "user_owns_rows" ON public.batch_videos;
CREATE POLICY "user_owns_rows"
  ON public.batch_videos
  FOR ALL
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "user_owns_rows" ON public.video_notes;
CREATE POLICY "user_owns_rows"
  ON public.video_notes
  FOR ALL
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "user_owns_rows" ON public.revision_queue;
CREATE POLICY "user_owns_rows"
  ON public.revision_queue
  FOR ALL
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "user_owns_rows" ON public.tasks;
CREATE POLICY "user_owns_rows"
  ON public.tasks
  FOR ALL
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "user_owns_rows" ON public.sticky_notes;
CREATE POLICY "user_owns_rows"
  ON public.sticky_notes
  FOR ALL
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "user_owns_rows" ON public.focus_sessions;
CREATE POLICY "user_owns_rows"
  ON public.focus_sessions
  FOR ALL
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "user_owns_rows" ON public.music_tracks;
CREATE POLICY "user_owns_rows"
  ON public.music_tracks
  FOR ALL
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "user_owns_rows" ON public.tools_data;
CREATE POLICY "user_owns_rows"
  ON public.tools_data
  FOR ALL
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

-- =============================================================================
-- PRIVATE STORAGE BUCKET `locus-media` (50 MB MAX) & NATIVE FOLDER RLS
-- =============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('locus-media', 'locus-media', false, 52428800)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 52428800;

DROP POLICY IF EXISTS "user_owns_storage_folder" ON storage.objects;
CREATE POLICY "user_owns_storage_folder"
  ON storage.objects
  FOR ALL
  TO authenticated
  USING (
    bucket_id = 'locus-media'
    AND (storage.foldername(name))[1] = (SELECT auth.uid()::text)
  )
  WITH CHECK (
    bucket_id = 'locus-media'
    AND (storage.foldername(name))[1] = (SELECT auth.uid()::text)
  );

-- =============================================================================
-- AUTH ONBOARDING TRIGGER: Seed Profile + 3 Starter Workspaces (Active = Exam)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_display_name text;
  v_exam_workspace_id uuid;
BEGIN
  v_display_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'name'), ''),
    CASE
      WHEN NEW.email IS NOT NULL THEN split_part(NEW.email, '@', 1)
      ELSE 'Guest Scholar'
    END
  );

  INSERT INTO public.profiles (id, display_name)
  VALUES (NEW.id, v_display_name)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.workspaces (user_id, name, slug, icon, badge_color, sort_order)
  VALUES
    (NEW.id, 'Upgrade Yourself', 'upgrade-yourself', 'rocket', '#00F0FF', 0),
    (NEW.id, 'CIE', 'cie', 'book-open', '#8B5CF6', 1),
    (NEW.id, 'Exam', 'exam', 'flame', '#F59E0B', 2)
  ON CONFLICT (user_id, slug) DO NOTHING;

  SELECT id INTO v_exam_workspace_id
  FROM public.workspaces
  WHERE user_id = NEW.id AND slug = 'exam'
  LIMIT 1;

  IF v_exam_workspace_id IS NOT NULL THEN
    UPDATE public.profiles
    SET active_workspace_id = v_exam_workspace_id
    WHERE id = NEW.id AND active_workspace_id IS NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();
