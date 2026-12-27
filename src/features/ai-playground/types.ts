export interface AttachmentMeta {
  name: string;
  type: 'pdf' | 'docx' | 'image' | 'code' | 'text' | 'locus_context' | 'link';
  pages?: string;
  sizeBytes?: number;
  ephemeral: true;
}

export interface EphemeralAttachment {
  id: string;
  name: string;
  type: AttachmentMeta['type'];
  sizeBytes: number;
  extractedText?: string;
  imageDataUrl?: string;
  pdfPages?: string[];
  totalPages?: number;
  pageStart?: number;
  pageEnd?: number;
  locusKind?: 'note' | 'formula' | 'flashcards' | 'tasks' | 'video_note' | 'pdf';
  url?: string;
  ephemeral: true;
}

export interface Project {
  id: string;
  userId: string;
  workspace: string;
  updatedAt: string;
  name: string;
  instructions: string;
  course: string;
  folders: string[];
  files: { id: string; name: string; text: string; pages?: string[] }[];
}
export interface PlaygroundThread {
  projectId?: string;
  excluded?: string[];
  id: string;
  userId: string;
  workspace: string;
  title: string;
  pinned: boolean;
  systemPrompt: string;
  createdAt: string;
  updatedAt: string;
  syncedAt?: string | null;
}

export interface PlaygroundMessage {
  sources?: string[];
  stopped?: boolean;
  id: string;
  threadId: string;
  userId: string;
  parentMessageId: string | null;
  role: 'user' | 'assistant' | 'system';
  content: string;
  thinking?: string;
  thinkingDurationMs?: number;
  modelUsed?: string;
  attachmentMeta: AttachmentMeta[];
  createdAt: string;
  ephemeralImageDataUrl?: string | null;
  ephemeralImages?: string[];
}

export interface LocusContextItem {
  id: string;
  kind: 'note' | 'formula' | 'flashcards' | 'tasks' | 'video_note' | 'pdf';
  title: string;
  subtitle: string;
  content: string;
  materialId?: string;
}
