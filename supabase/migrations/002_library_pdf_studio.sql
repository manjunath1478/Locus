-- =============================================================================
-- LOCUS — Library & Virtualized PDF Studio SQL Schema
-- Standalone idempotent migration for:
--   1. folders          (Nested cross-workspace folders)
--   2. materials        (Markdown notes, PDFs, media & links with offline pin)
--   3. pdf_annotations  (Per-page ink strokes, highlights & sticky comments)
--   4. revision_queue   (Deep-linked Exam Revision Queue items)
-- Plus composite hot-path indexes, GIN workspace_ids[] indexes, InitPlan RLS,
-- updated_at triggers, and private `locus-media` (50 MB) Storage bucket RLS.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Shared updated_at trigger helper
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
-- 1. FOLDERS (Nested Cross-Workspace Library Folders)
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
-- 2. MATERIALS (Notes, PDFs, Media & Links — Cross-Workspace Pinning)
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
-- 3. PDF ANNOTATIONS (Per-Page Ink Strokes, Highlights & Sticky Comments)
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
-- 4. REVISION QUEUE (Deep-Linked Exam Revision Queue — Video & PDF Jumps)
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
-- INDEXES (User B-Trees, GIN Cross-Workspace Arrays & Composite Hot Paths)
-- =============================================================================
CREATE INDEX IF NOT EXISTS idx_folders_user_id ON public.folders (user_id);
CREATE INDEX IF NOT EXISTS idx_folders_user_parent ON public.folders (user_id, parent_id);
CREATE INDEX IF NOT EXISTS idx_folders_workspace_ids ON public.folders USING GIN (workspace_ids);

CREATE INDEX IF NOT EXISTS idx_materials_user_id ON public.materials (user_id);
CREATE INDEX IF NOT EXISTS idx_materials_user_folder_updated ON public.materials (user_id, folder_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_materials_workspace_ids ON public.materials USING GIN (workspace_ids);

CREATE INDEX IF NOT EXISTS idx_pdf_annotations_user_id ON public.pdf_annotations (user_id);
CREATE INDEX IF NOT EXISTS idx_pdf_annotations_material_page ON public.pdf_annotations (material_id, page_number);

CREATE INDEX IF NOT EXISTS idx_revision_queue_user_id ON public.revision_queue (user_id);
CREATE INDEX IF NOT EXISTS idx_revision_queue_user_due ON public.revision_queue (user_id, is_resolved, next_review_at);
CREATE INDEX IF NOT EXISTS idx_revision_queue_workspace_ids ON public.revision_queue USING GIN (workspace_ids);

-- =============================================================================
-- UPDATED_AT TRIGGERS
-- =============================================================================
DO $$
DECLARE
  tbl text;
  tables text[] := ARRAY['folders', 'materials', 'pdf_annotations', 'revision_queue'];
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
-- INITPLAN ROW LEVEL SECURITY (RLS)
-- =============================================================================
ALTER TABLE public.folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pdf_annotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.revision_queue ENABLE ROW LEVEL SECURITY;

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

DROP POLICY IF EXISTS "user_owns_rows" ON public.revision_queue;
CREATE POLICY "user_owns_rows"
  ON public.revision_queue
  FOR ALL
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

-- =============================================================================
-- PRIVATE STORAGE BUCKET `locus-media` (50 MB MAX) & NATIVE FOLDER RLS
-- Path layout: locus-media/{uid}/{file_type}/{material_id}.{ext}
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
