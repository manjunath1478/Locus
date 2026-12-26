export type ThemeId =
  | 'studio-matte'
  | 'warm-paper'
  | 'botanical-sage'
  | 'nordic-code'
  | 'midnight-library'
  | 'default'
  | 'baahubali'
  | 'rrr'
  | 'kgf'
  | 'ramayana'
  | 'cricket'
  | 'spiderman'
  | 'avengers'
  | 'custom';

export type FontPairing = 'clean-sans' | 'editorial-serif' | 'technical-mono';

export type FontApplyScope = 'entire' | 'reading';

export type TextScalePreset = 'compact' | 'default' | 'comfortable';

export type UiDensity = 'spacious' | 'compact';

export type ColorMode = 'light' | 'extra-dark';

export type SurfaceFinish = 'liquid-glass' | 'frosted-glass' | 'minimalist';

export type SurfaceMode =
  | 'liquid-glass'
  | 'frosted-glass'
  | 'light'
  | 'extra-dark'
  | 'minimalist';

export type MotionMode = 'full' | 'subtle' | 'minimal';

export type MaterialFileType =
  | 'note'
  | 'pdf'
  | 'video'
  | 'audio'
  | 'image'
  | 'link';

export type VideoSourceType = 'youtube' | 'supabase';

export type RevisionSourceType =
  | 'video_note'
  | 'pdf_highlight'
  | 'manual'
  | 'module_recall';

export type PriorityLevel = 'low' | 'medium' | 'high' | 'critical';

export type MusicSourceType = 'supabase' | 'youtube';

export type ToolType =
  | 'whiteboard'
  | 'flashcards'
  | 'quizzes'
  | 'mindmaps'
  | 'planner'
  | 'goals'
  | 'formulas'
  | 'habits';

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Profile = {
  id: string;
  display_name: string | null;
  avatar_url?: string | null;
  study_bio?: string | null;
  active_workspace_id: string | null;
  theme_id: ThemeId;
  surface_mode: SurfaceMode;
  primary_hex: string;
  secondary_hex: string;
  ritual_copy_on: boolean;
  sfx_on: boolean;
  motion_mode: MotionMode;
  wallpaper_path: string | null;
  daily_goal_mins: number;
  radius_scale?: number | null;
  glass_liquidity?: number | null;
  universe_transition_style?: string | null;
  notifications_enabled?: boolean | null;
  daily_reminder_time?: string | null;
  created_at: string;
  updated_at: string;
};

export type Workspace = {
  id: string;
  user_id: string;
  name: string;
  slug: string;
  icon: string;
  badge_color: string;
  theme_override: ThemeId | null;
  sort_order: number;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
};

export type Folder = {
  id: string;
  user_id: string;
  parent_id: string | null;
  workspace_ids: string[];
  name: string;
  color: string;
  created_at: string;
  updated_at: string;
};

export type Material = {
  id: string;
  user_id: string;
  folder_id: string | null;
  workspace_ids: string[];
  title: string;
  file_type: MaterialFileType;
  content_md: string | null;
  storage_path: string | null;
  file_size_bytes: number | null;
  is_offline_pinned: boolean;
  linked_batch_id: string | null;
  created_at: string;
  updated_at: string;
};

export type PdfAnnotation = {
  id: string;
  user_id: string;
  material_id: string;
  page_number: number;
  strokes_json: Json;
  highlights_json: Json;
  comments_json: Json;
  created_at: string;
  updated_at: string;
};

export type CourseDifficulty = 'beginner' | 'intermediate' | 'advanced';

export type BatchModuleRecord = {
  id: string;
  title: string;
  summary?: string;
  objective?: string;
  prerequisites?: string[];
  recallPrompts: string[];
  videoIds: string[];
  position?: number;
  mastered?: boolean;
};

export type BatchModuleRow = {
  id: string;
  batch_id: string;
  user_id: string;
  title: string;
  summary: string | null;
  objective?: string | null;
  prerequisites?: Json;
  recall_prompts: Json;
  video_ids: string[];
  position: number;
  mastered: boolean;
  created_at: string;
  updated_at: string;
};

export type BatchModuleRecallRow = {
  id: string;
  user_id: string;
  batch_id: string;
  module_id: string;
  prompt: string | null;
  answer: string;
  confidence: number;
  linked_note_id: string | null;
  revision_item_id: string | null;
  created_at: string;
  updated_at: string;
};

export type Batch = {
  id: string;
  user_id: string;
  workspace_ids: string[];
  playlist_id: string | null;
  title: string;
  channel_title: string | null;
  thumbnail_url: string | null;
  linked_folder_id: string | null;
  description?: string | null;
  difficulty?: CourseDifficulty | null;
  expected_outcomes?: string[] | null;
  last_accessed_at?: string | null;
  objective?: string | null;
  target_date?: string | null;
  instructor_note?: string | null;
  modules?: BatchModuleRecord[] | null;
  import_cursor?: string | null;
  import_total_expected?: number | null;
  import_is_partial?: boolean;
  created_at: string;
  updated_at: string;
};

export type BatchVideo = {
  completed_at?: string | null;
  id: string;
  user_id: string;
  batch_id: string;
  source_type: VideoSourceType;
  youtube_id: string | null;
  storage_path: string | null;
  title: string;
  position: number;
  original_position?: number | null;
  duration_sec: number;
  last_watched_sec: number;
  watched_seconds?: number;
  is_completed: boolean;
  skipped?: boolean;
  tag?: 'core' | 'code-lab' | 'exam-high-yield' | 'optional' | null;
  module_id?: string | null;
  local_asset_id?: string | null;
  linked_material_id: string | null;
  created_at: string;
  updated_at: string;
};

export type VideoNote = {
  id: string;
  user_id: string;
  batch_id: string;
  video_id: string;
  workspace_ids: string[];
  timestamp_sec: number;
  content_md: string;
  is_revision_flagged: boolean;
  created_at: string;
  updated_at: string;
};

export type RevisionQueueItem = {
  id: string;
  user_id: string;
  workspace_ids: string[];
  source_type: RevisionSourceType;
  title: string;
  excerpt: string | null;
  deep_link: string;
  priority: PriorityLevel;
  next_review_at: string | null;
  mastery_level: number;
  is_resolved: boolean;
  created_at: string;
  updated_at: string;
};

export type Task = {
  id: string;
  user_id: string;
  workspace_id: string;
  title: string;
  notes: string | null;
  priority: PriorityLevel;
  batch_id: string | null;
  due_at: string | null;
  is_done: boolean;
  created_at: string;
  updated_at: string;
};

export type StickyNote = {
  id: string;
  user_id: string;
  workspace_id: string;
  title: string;
  body: string | null;
  color_token: string;
  col_status: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type FocusSession = {
  id: string;
  user_id: string;
  workspace_id: string | null;
  mode: string;
  duration_mins: number;
  actual_seconds?: number | null;
  completed_fully?: boolean | null;
  batch_id: string | null;
  completed_at: string;
  created_at: string;
  updated_at: string;
};

export type CountdownItem = {
  id: string;
  user_id: string;
  workspace_id: string | null;
  title: string;
  target_date: string;
  color_token: string;
  is_pinned: boolean;
  sort_order: number;
  created_at: string;
};

export type HabitCategory = 'Study' | 'Health' | 'Focus' | 'Skills';

export type HabitMode = 'binary' | 'quantitative';

export type HabitFrequencyType = 'daily' | 'weekly_target' | 'custom_days';

export type HabitItem = {
  id: string;
  user_id: string;
  workspace_id: string | null;
  universe_scope: 'studyvibe' | 'batchify' | 'both';
  title: string;
  icon: string;
  color_token: string;
  target_per_week: number;
  archived: boolean;
  created_at: string;
  /** Ultra Pro Max Habit Tracker extended metadata */
  category?: HabitCategory;
  habit_mode?: HabitMode;
  target_value?: number;
  unit?: string;
  frequency_type?: HabitFrequencyType;
  custom_weekdays?: string[];
  reminder_time?: string | null;
};

export type HabitLogItem = {
  id: string;
  user_id: string;
  habit_id: string;
  completed_date: string;
  created_at: string;
};

export type PushSubscriptionRow = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string | null;
  created_at: string;
};

export type MusicTrack = {
  id: string;
  user_id: string;
  title: string;
  artist: string | null;
  source_type: MusicSourceType;
  storage_path: string | null;
  youtube_id: string | null;
  cover_url: string | null;
  playlist_tag: string | null;
  created_at: string;
  updated_at: string;
};

export type ToolsData = {
  id: string;
  user_id: string;
  workspace_id: string;
  tool_type: ToolType;
  payload_json: Json;
  created_at: string;
  updated_at: string;
};

export type AiPlaygroundThreadRow = {
  project_id?:string|null; excluded_sources?:string[];
  id: string;
  user_id: string;
  workspace: string;
  title: string;
  pinned: boolean;
  system_prompt: string | null;
  default_provider: string | null;
  default_model: string | null;
  temperature: number | null;
  created_at: string;
  updated_at: string;
};

export type AiPlaygroundMessageRow = {
  stopped?:boolean; context_sources?:string[];
  id: string;
  thread_id: string;
  user_id: string;
  parent_message_id: string | null;
  role: 'user' | 'assistant' | 'system';
  content: string;
  provider: string | null;
  model: string | null;
  tokens_used: number | null;
  latency_ms: number | null;
  attachment_meta: Json;
  created_at: string;
};

export type AiDailyUsageRow = {
  user_id: string;
  usage_date: string;
  message_count: number;
  image_count: number;
  updated_at: string;
};

type TableDefinition<Row extends Record<string, unknown>> = {
  Row: Row;
  Insert: Partial<Row>;
  Update: Partial<Row>;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      profiles: TableDefinition<Profile>;
      workspaces: TableDefinition<Workspace>;
      folders: TableDefinition<Folder>;
      materials: TableDefinition<Material>;
      pdf_annotations: TableDefinition<PdfAnnotation>;
      batches: TableDefinition<Batch>;
      batch_modules: TableDefinition<BatchModuleRow>;
      batch_module_recalls: TableDefinition<BatchModuleRecallRow>;
      batch_videos: TableDefinition<BatchVideo>;
      video_notes: TableDefinition<VideoNote>;
      revision_queue: TableDefinition<RevisionQueueItem>;
      tasks: TableDefinition<Task>;
      sticky_notes: TableDefinition<StickyNote>;
      focus_sessions: TableDefinition<FocusSession>;
      music_tracks: TableDefinition<MusicTrack>;
      tools_data: TableDefinition<ToolsData>;
      study_shares:TableDefinition<{id:string;user_id:string;title:string;content:string;kind:string;created_at:string}>;
      study_preferences:TableDefinition<{user_id:string;mantra:string;favorite:string;changed:number}>;
      ai_projects: TableDefinition<{id:string;user_id:string;workspace:string;updated_at:string;data:Json}>;
      ai_playground_threads: TableDefinition<AiPlaygroundThreadRow>;
      ai_playground_messages: TableDefinition<AiPlaygroundMessageRow>;
      ai_daily_usage: TableDefinition<AiDailyUsageRow>;
      countdowns: TableDefinition<CountdownItem>;
      habits: TableDefinition<HabitItem>;
      habit_logs: TableDefinition<HabitLogItem>;
      push_subscriptions: TableDefinition<PushSubscriptionRow>;
    };
    Views: Record<string, never>;
    Functions: {read_study_share:{Args:{token:string};Returns:{title:string;content:string;kind:string}[]}};
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
