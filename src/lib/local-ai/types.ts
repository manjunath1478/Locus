export const models = {
  pro: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
  lite: 'Llama-3.2-1B-Instruct-q4f16_1-MLC',
} as const;
export type ModelId = (typeof models)[keyof typeof models];
export type Dna = 'visual' | 'code' | 'exam';
export interface DeviceAiCapabilities {
  hasWebGpu: boolean;
  deviceMemoryGb: number | null;
  isMobile: boolean;
  isMeteredOrCellular: boolean;
}
export interface AiEmbedding {
  id: string;
  sourceType: 'note' | 'pdf_chunk' | 'lecture' | 'quote' | 'task' | 'lumi_memory';
  sourceId: string;
  workspaceId: string;
  textPreview: string;
  vector: Float32Array;
  updatedAt: number;
}
export interface CourseBlueprint {
  batchId: string;
  modePreset: string;
  difficulty: string;
  learningStyleDna: Dna;
  selectedArtifactsJson: string;
  phasesJson: string;
  edgesJson: string;
  mindMapJson: string;
  pacingJson: string;
  diagnosticSkippedIdsJson: string;
  updatedAt: number;
}
export type AiEngineSource = 'cloud-gateway' | 'deterministic-engine';
export interface AiRunMeta {
  taskName?: string;
  source: AiEngineSource;
  modelLabel: string;
  latencyMs: number;
  fallbackReason?: string;
  timestamp: number;
}
export interface LessonStudyKit {
  meta?: AiRunMeta;
  id: string;
  batchId: string;
  videoId: string;
  conceptBriefJson: string;
  formulasJson: string;
  dppJson: string;
  flashcardsJson: string;
  codeChallengeJson: string;
  diagramMermaid: string;
  generatedAt: number;
}
export interface LocalAiJob {
  id: string;
  kind: string;
  payloadJson: string;
  status: 'pending' | 'running' | 'done' | 'failed';
  progressPct: number;
  stepLabel: string;
  checkpointJson: string;
  updatedAt: number;
}
export interface QuoteFeedback {
  hash: string;
  status: 'pinned' | 'liked' | 'dismissed';
  updatedAt: number;
  liked?: boolean;
  pinned?: boolean;
}
export interface LumiCheckIn {
  id: string;
  moodTag: string;
  topicSummary: string;
  reflectionText: string;
  tinyStepTaskId: string | null;
  createdAt: number;
}
export type MasteryState =
  'upcoming' | 'in-progress' | 'watched' | 'mastered' | 'needs-refresh';
export interface TopicMastery {
  problemStatus?: 'Unsolved' | 'Solved ✓' | 'Revisit';
  id: string;
  batchId: string;
  videoId: string;
  topicKey: string;
  title: string;
  watchPct: number;
  dppScore: number | null;
  codeTestsPassed: boolean | null;
  flashcardAccuracy: number | null;
  status: MasteryState;
  lastReviewedAt: number | null;
  nextReviewAt: number | null;
  updatedAt: number;
  intervalDays?: number;
  skipped?: boolean;
}
