import { create } from 'zustand';
import { withSupabaseTimeout } from '@/lib/supabaseHelpers';
import {
  cacheBlob,
  deleteAllNoteMediaForNote,
  getCachedBlob,
  removeCachedBlob,
} from '@/lib/dexie';
import {
  createDefaultNoteMeta,
  injectNoteMetaHeader,
  isTrashExpired,
  parseNoteDocument,
  parseNoteMeta,
  serializeNoteDocument,
  type NoteMetadata,
} from '@/lib/noteStudioUtils';
import {
  buildPdfRevisionDeepLink,
  createMinimalSamplePdfBytes,
  validateUploadFile,
  type PageAnnotationPayload,
  type PdfCommentPin,
  type PdfShapeAnnotation,
  type PdfStroke,
  type PdfTextHighlightRect,
  type PdfTextNoteAnnotation,
  type SamplePdfPageSpec,
} from '@/lib/pdfUtils';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { debouncedStorage } from '@/lib/storage/debouncedStorage';
import { safeJsonParse } from '@/lib/utils';
import { useBatchStore } from '@/stores/useBatchStore';
import type {
  Folder,
  Json,
  Material,
  MaterialFileType,
  PdfAnnotation,
  PriorityLevel,
} from '@/types/database';

const LIBRARY_CACHE_KEY = 'locus_library_cache_v1';

interface PersistedLibrarySnapshot {
  foldersById: Record<string, Folder>;
  folderOrder: string[];
  materialsById: Record<string, Material>;
  materialOrder: string[];
  annotationsByKey: Record<string, PdfAnnotation>;
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `lib-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function annotationKey(materialId: string, pageNumber: number): string {
  return `${materialId}:${pageNumber}`;
}

export function extractPageAnnotationPayload(
  record: PdfAnnotation | undefined,
): PageAnnotationPayload {
  if (!record) {
    return {
      strokes: [],
      highlights: [],
      comments: [],
      shapes: [],
      textNotes: [],
      textHighlights: [],
    };
  }
  const rawStrokes = Array.isArray(record.strokes_json)
    ? (record.strokes_json as unknown as Array<Record<string, unknown>>)
    : [];
  const strokes = rawStrokes.filter(
    (item) => item?.kind !== 'shape',
  ) as unknown as PdfStroke[];
  const shapes = rawStrokes.filter(
    (item) => item?.kind === 'shape',
  ) as unknown as PdfShapeAnnotation[];

  const rawHighlights = Array.isArray(record.highlights_json)
    ? (record.highlights_json as unknown as Array<Record<string, unknown>>)
    : [];
  const highlights = rawHighlights.filter(
    (item) => item?.kind !== 'text_highlight',
  ) as unknown as PdfStroke[];
  const textHighlights = rawHighlights.filter(
    (item) => item?.kind === 'text_highlight',
  ) as unknown as PdfTextHighlightRect[];

  const rawComments = Array.isArray(record.comments_json)
    ? (record.comments_json as unknown as Array<Record<string, unknown>>)
    : [];
  const comments = rawComments.filter(
    (item) => item?.kind !== 'text_note',
  ) as unknown as PdfCommentPin[];
  const textNotes = rawComments.filter(
    (item) => item?.kind === 'text_note',
  ) as unknown as PdfTextNoteAnnotation[];

  return { strokes, highlights, comments, shapes, textNotes, textHighlights };
}

const SAMPLE_PDF_SPECS: Record<
  string,
  { title: string; subtitle: string; pages: SamplePdfPageSpec[] }
> = {
  'mat-linear-algebra-notes': {
    title: 'Essence of Linear Algebra — Exam Formula Deck',
    subtitle: 'Exam Workspace · 3Blue1Brown Companion',
    pages: [
      {
        heading: 'Vectors, Basis & Linear Combinations',
        bullets: [
          'Every vector v = [x, y] represents scaling i-hat by x and j-hat by y and adding tip-to-tail.',
          'The span of two non-collinear vectors in R^2 covers the entire 2D plane.',
          'Linearly dependent vectors add zero new dimensions to the span (redundant direction).',
        ],
        callout: 'Check determinant != 0 before claiming a set of vectors forms a full basis.',
      },
      {
        heading: 'Linear Transformations & Matrix Columns',
        bullets: [
          'A linear transformation keeps grid lines parallel, evenly spaced, and the origin fixed.',
          'Columns of a 2x2 matrix A tell you exactly where i-hat and j-hat land after transformation.',
          'Matrix multiplication B*A means apply A first, then apply B (composition right-to-left).',
        ],
        callout: 'Non-commutativity: Shear then Rotate gives a different matrix than Rotate then Shear.',
      },
      {
        heading: 'Determinants, Rank & Null Space',
        bullets: [
          'det(A) measures the signed area/volume scaling factor of the linear transformation.',
          'Rank equals the true dimensionality of the output column space.',
          'Rank-Nullity Theorem: rank(A) + nullity(A) = number of columns n.',
        ],
        callout: 'If det(A) = 0, the transformation squishes space into a lower dimension (no inverse).',
      },
      {
        heading: 'Eigenvectors & Eigenvalues (Exam Core)',
        bullets: [
          'An eigenvector stays on its own span under transformation A: A*v = lambda*v.',
          'Solve characteristic polynomial det(A - lambda*I) = 0 to find all eigenvalues.',
          'Diagonalization A = P * D * P^(-1) makes computing A^k instantaneous in O(1).',
        ],
        callout: 'Quick sanity check: Trace(A) = sum of eigenvalues; det(A) = product of eigenvalues.',
      },
      {
        heading: 'Orthogonality & Gram-Schmidt Process',
        bullets: [
          'Orthogonal matrices satisfy Q^T * Q = I, preserving lengths and angles strictly.',
          'Dot product u . v = 0 iff vectors are perpendicular; projection onto u is ((v.u)/(u.u))*u.',
          'Gram-Schmidt turns any linearly independent basis into an orthonormal basis.',
        ],
        callout: 'Symmetric real matrices ALWAYS admit an orthonormal eigenbasis (Spectral Theorem).',
      },
    ],
  },
  'mat-nn-slides': {
    title: 'Neural Networks & Backpropagation — CIE Unit 3 Slides',
    subtitle: 'CIE & Exam Workspaces · Deep Learning Core',
    pages: [
      {
        heading: 'Perceptrons, Activations & Layered Representations',
        bullets: [
          'Each neuron computes z = W*x + b followed by a non-linear activation a = sigma(z).',
          'ReLU(z) = max(0, z) prevents vanishing gradients in deep hidden layers.',
          'Softmax converts final logits into a calibrated probability distribution over classes.',
        ],
        callout: 'Without non-linear activations, stacking N linear layers collapses into 1 linear matrix.',
      },
      {
        heading: 'Loss Surfaces & Stochastic Gradient Descent',
        bullets: [
          'Cross-entropy loss penalizes confident wrong predictions logarithmically.',
          'Mini-batch SGD balances gradient variance with vectorized GPU throughput.',
          'Learning rate warmup + cosine decay stabilizes convergence near sharp minima.',
        ],
        callout: 'Always verify gradient dimensions match weight matrix shapes W: (out_dim x in_dim).',
      },
      {
        heading: 'Backpropagation Chain Rule Derivation',
        bullets: [
          'Cache forward activations a^(l) and pre-activations z^(l) during the forward pass.',
          'Output delta: delta^(L) = dL/dz^(L); hidden delta: (W^(l+1)^T * delta^(l+1)) * sigma_prime(z^(l)).',
          'Weight gradient: dL/dW^(l) = delta^(l) * (a^(l-1))^T.',
        ],
        callout: 'Memorize the vector Jacobian shape rule for CIE Unit 3 derivation questions.',
      },
    ],
  },
  'mat-dsa-cheatsheet': {
    title: 'DSA Complexity & Graph Algorithms — Mastery Sheet',
    subtitle: 'Upgrade Yourself Workspace · Interview Reference',
    pages: [
      {
        heading: 'Amortized Complexity & Core Structures',
        bullets: [
          'Dynamic Array push: O(1) amortized; HashMap lookup: O(1) expected, O(n) worst-case.',
          'Balanced BST (AVL / Red-Black): O(log n) search, insert, delete, and ordered range queries.',
          'Binary Heap: O(1) peek min/max, O(log n) push/pop, O(n) bottom-up heapify.',
        ],
        callout: 'Prefer monotonic deque for sliding window maximum in strict O(n) time.',
      },
      {
        heading: 'Shortest Paths & Dynamic Programming Patterns',
        bullets: [
          'BFS solves unweighted shortest path in O(V + E); Dijkstra with min-heap solves non-negative weights in O((V + E) log V).',
          'Bellman-Ford handles negative edges in O(V * E) and detects negative cycles.',
          'DP state design: define subproblem, transition recurrence, base cases, and topological order.',
        ],
        callout: 'Verify whether overlapping subproblems + optimal substructure hold before writing DP.',
      },
      {
        heading: 'Trees, Tries & Union-Find (DSU)',
        bullets: [
          'Disjoint Set Union with path compression + union by rank achieves O(alpha(n)) near-constant ops.',
          'Kruskal MST sorts edges in O(E log E) and uses DSU to reject cycles.',
          'Trie prefix search runs in O(L) where L is query word length, independent of dictionary size.',
        ],
        callout: 'Use iterative DFS or Euler Tour flattening when recursion depth exceeds 10^4 nodes.',
      },
    ],
  },
};

function createStarterLibraryData(userId: string): PersistedLibrarySnapshot {
  const now = new Date().toISOString();

  const fExamRoot: Folder = {
    id: 'fld-exam-math',
    user_id: userId,
    parent_id: null,
    workspace_ids: ['ws-exam'],
    name: 'End-Sem Mathematics',
    color: '#F59E0B',
    created_at: now,
    updated_at: now,
  };

  const fExamSub: Folder = {
    id: 'fld-exam-linalg',
    user_id: userId,
    parent_id: fExamRoot.id,
    workspace_ids: ['ws-exam'],
    name: 'Linear Algebra Unit 1–4',
    color: '#8B5CF6',
    created_at: now,
    updated_at: now,
  };

  const fCieUnit: Folder = {
    id: 'fld-cie-ml',
    user_id: userId,
    parent_id: null,
    workspace_ids: ['ws-cie', 'ws-exam'],
    name: 'CIE Unit 3 — Neural Nets',
    color: '#A855F7',
    created_at: now,
    updated_at: now,
  };

  const fUpgradeDsa: Folder = {
    id: 'fld-upgrade-dsa',
    user_id: userId,
    parent_id: null,
    workspace_ids: ['ws-upgrade-yourself'],
    name: 'DSA & Systems Mastery',
    color: '#00F0FF',
    created_at: now,
    updated_at: now,
  };

  const mLinAlgPdf: Material = {
    id: 'mat-linear-algebra-notes',
    user_id: userId,
    folder_id: fExamSub.id,
    workspace_ids: ['ws-exam'],
    title: 'Essence of Linear Algebra — Formula Deck.pdf',
    file_type: 'pdf',
    content_md: null,
    storage_path: `${userId}/pdf/mat-linear-algebra-notes.pdf`,
    file_size_bytes: 18420,
    is_offline_pinned: false,
    linked_batch_id: 'batch-linear-algebra',
    created_at: now,
    updated_at: now,
  };

  const mExamNoteBody = `# Eigenvalues & Diagonalization\n\nKey intuition from 3Blue1Brown Chapter 14:\n\n- [ ] Verify characteristic equation $\\det(A - \\lambda I) = 0$ on 2×2 & 3×3 matrices\n- [ ] Double-check invariants: **Trace(A) = Σλ** and **det(A) = Πλ**\n- [x] Review geometric meaning of eigenvector span [p. 4]\n\n> Exam Trap: A 2×2 shear matrix has repeated eigenvalue 1, yet only a 1D eigenspace (not diagonalizable).\n\n$$\nA v = \\lambda v \\quad \\Longrightarrow \\quad A = P D P^{-1}\n$$\n\n\`\`\`\nA^k = P * D^k * P^(-1)\n\`\`\``;
  const mExamNoteContent = injectNoteMetaHeader(
    createDefaultNoteMeta({
      isPinned: true,
      cardColor: 'amber',
      paperTemplate: 'warm-cream',
      tags: ['#LinearAlgebra', '#Formulas', '#Important'],
    }),
    mExamNoteBody,
  );

  const mExamNote: Material = {
    id: 'mat-exam-eigen-note',
    user_id: userId,
    folder_id: fExamSub.id,
    workspace_ids: ['ws-exam'],
    title: 'Eigenvalues & Diagonalization — Quick Proof Sheet',
    file_type: 'note',
    content_md: mExamNoteContent,
    storage_path: null,
    file_size_bytes: mExamNoteContent.length,
    is_offline_pinned: false,
    linked_batch_id: 'batch-linear-algebra',
    created_at: now,
    updated_at: now,
  };

  const mNnPdf: Material = {
    id: 'mat-nn-slides',
    user_id: userId,
    folder_id: fCieUnit.id,
    workspace_ids: ['ws-cie', 'ws-exam'],
    title: 'Neural Networks & Backpropagation — Unit 3 Slides.pdf',
    file_type: 'pdf',
    content_md: null,
    storage_path: `${userId}/pdf/mat-nn-slides.pdf`,
    file_size_bytes: 14280,
    is_offline_pinned: false,
    linked_batch_id: 'batch-neural-cie',
    created_at: now,
    updated_at: now,
  };

  const mDsaPdf: Material = {
    id: 'mat-dsa-cheatsheet',
    user_id: userId,
    folder_id: fUpgradeDsa.id,
    workspace_ids: ['ws-upgrade-yourself'],
    title: 'DSA Complexity & Graph Algorithms — Mastery Sheet.pdf',
    file_type: 'pdf',
    content_md: null,
    storage_path: `${userId}/pdf/mat-dsa-cheatsheet.pdf`,
    file_size_bytes: 15100,
    is_offline_pinned: false,
    linked_batch_id: 'batch-dsa-core',
    created_at: now,
    updated_at: now,
  };

  const mDsaNoteBody = `# Sliding Window & Monotonic Stack\n\n- **Fixed window**: advance right pointer, evict \`i - k\` element.\n- **Dynamic window**: expand right until constraint breaks, shrink left until valid.\n- **Monotonic stack**: pop all smaller/larger elements before pushing to answer Next Greater Element in **O(n)**.\n\n> Useful across both Upgrade Yourself interview prep and CIE Algorithms lab.`;
  const mDsaNoteContent = injectNoteMetaHeader(
    createDefaultNoteMeta({
      cardColor: 'sky',
      tags: ['#DSA', '#Patterns'],
    }),
    mDsaNoteBody,
  );

  const mDsaNote: Material = {
    id: 'mat-dsa-patterns-note',
    user_id: userId,
    folder_id: fUpgradeDsa.id,
    workspace_ids: ['ws-upgrade-yourself'],
    title: 'Sliding Window & Monotonic Stack Patterns',
    file_type: 'note',
    content_md: mDsaNoteContent,
    storage_path: null,
    file_size_bytes: mDsaNoteContent.length,
    is_offline_pinned: false,
    linked_batch_id: 'batch-dsa-core',
    created_at: now,
    updated_at: now,
  };

  const starterAnnotation: PdfAnnotation = {
    id: 'ann-la-p1',
    user_id: userId,
    material_id: mLinAlgPdf.id,
    page_number: 1,
    strokes_json: [] as unknown as Json,
    highlights_json: [
      {
        id: 'hl-starter-1',
        tool: 'highlight',
        color: '#FACC15',
        width: 0.024,
        opacity: 0.36,
        points: [
          { x: 0.12, y: 0.19 },
          { x: 0.62, y: 0.19 },
        ],
      },
    ] as unknown as Json,
    comments_json: [
      {
        id: 'cmt-starter-1',
        x: 0.78,
        y: 0.24,
        text: 'Pair with 3Blue1Brown Ch.1 at 2:00 for geometric vs numeric vector intuition.',
        createdAt: now,
        revisionFlagged: true,
      },
    ] as unknown as Json,
    created_at: now,
    updated_at: now,
  };

  return {
    foldersById: {
      [fExamRoot.id]: fExamRoot,
      [fExamSub.id]: fExamSub,
      [fCieUnit.id]: fCieUnit,
      [fUpgradeDsa.id]: fUpgradeDsa,
    },
    folderOrder: [fExamRoot.id, fExamSub.id, fCieUnit.id, fUpgradeDsa.id],
    materialsById: {
      [mLinAlgPdf.id]: mLinAlgPdf,
      [mExamNote.id]: mExamNote,
      [mNnPdf.id]: mNnPdf,
      [mDsaPdf.id]: mDsaPdf,
      [mDsaNote.id]: mDsaNote,
    },
    materialOrder: [
      mLinAlgPdf.id,
      mExamNote.id,
      mNnPdf.id,
      mDsaPdf.id,
      mDsaNote.id,
    ],
    annotationsByKey: {
      [annotationKey(mLinAlgPdf.id, 1)]: starterAnnotation,
    },
  };
}

function loadCachedLibrary(): PersistedLibrarySnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = debouncedStorage.getItem(LIBRARY_CACHE_KEY) as string | null;
    return safeJsonParse<PersistedLibrarySnapshot | null>(raw, null);
  } catch {
    return null;
  }
}

function saveCachedLibrary(snapshot: PersistedLibrarySnapshot): void {
  if (typeof window === 'undefined') return;
  debouncedStorage.setItem(LIBRARY_CACHE_KEY, JSON.stringify(snapshot));
}

interface LibraryState extends PersistedLibrarySnapshot {
  isLoaded: boolean;
  isLoading: boolean;
  syncStatus: 'idle' | 'syncing' | 'error';
  syncError: string | null;
  isDemoMode: boolean;
  ownerUserId: string | null;
  activeMaterialId: string | null;
  activeFolderId: string | null;
  showOtherWorkspaces: boolean;
  localFileBlobs: Record<string, Blob>;

  loadLibrary: (userId: string, isDemoMode: boolean) => Promise<void>;
  retrySync: () => Promise<void>;
  resetLibrary: () => void;
  setActiveMaterialId: (id: string | null) => void;
  setActiveFolderId: (id: string | null) => void;
  setShowOtherWorkspaces: (show: boolean) => void;
  toggleShowOtherWorkspaces: () => void;

  // Folders CRUD
  createFolder: (params: {
    name: string;
    parentId: string | null;
    workspaceIds: string[];
    color?: string;
  }) => Promise<Folder>;
  renameFolder: (folderId: string, name: string) => Promise<void>;
  updateFolderColor: (folderId: string, color: string) => Promise<void>;
  deleteFolder: (folderId: string) => Promise<void>;
  pinFolderToWorkspace: (folderId: string, workspaceId: string) => Promise<void>;
  moveMaterialToFolder: (materialId: string, folderId: string | null) => Promise<void>;

  // Materials CRUD (Markdown Notes + Uploaded PDF/Image/Audio/Video)
  createMarkdownNote: (params: {
    title: string;
    folderId: string | null;
    workspaceIds: string[];
    contentMd?: string;
    meta?: Partial<NoteMetadata>;
    openImmediately?: boolean;
  }) => Promise<Material>;
  importMarkdownNotes: (
    workspaceId: string,
    folderId: string | null,
    items: Array<{ title: string; contentMd: string }>,
    mode: 'merge' | 'replace',
  ) => Promise<number>;
  updateMarkdownNote: (
    materialId: string,
    patch: { title?: string; contentMd?: string },
  ) => Promise<void>;
  updateNoteMeta: (
    materialId: string,
    patch: Partial<NoteMetadata>,
  ) => Promise<void>;
  togglePinNote: (materialId: string) => Promise<void>;
  toggleArchiveNote: (materialId: string) => Promise<void>;
  trashNote: (materialId: string) => Promise<void>;
  restoreNote: (materialId: string) => Promise<void>;
  permanentlyDeleteNote: (materialId: string) => Promise<void>;
  purgeExpiredTrash: () => Promise<number>;
  toggleNoteCardChecklistItem: (
    materialId: string,
    blockId: string,
    itemId: string,
  ) => Promise<void>;
  uploadMaterialFile: (params: {
    file: File;
    title?: string;
    folderId: string | null;
    workspaceIds: string[];
  }) => Promise<{ material: Material | null; error: string | null }>;
  deleteMaterial: (materialId: string) => Promise<void>;
  pinMaterialToWorkspace: (materialId: string, workspaceId: string) => Promise<void>;

  // Offline Dexie Blob Cache
  toggleOfflinePin: (materialId: string) => Promise<{ pinned: boolean; error: string | null }>;
  resolvePdfBytes: (material: Material) => Promise<{
    bytes: Uint8Array;
    source: 'dexie' | 'local' | 'supabase' | 'sample';
  }>;
  resolveMaterialMediaUrl: (material: Material) => Promise<string | null>;

  // PDF Annotations (Debounced upsert to pdf_annotations)
  savePageAnnotation: (
    materialId: string,
    pageNumber: number,
    payload: PageAnnotationPayload,
  ) => Promise<void>;

  // Exam Revision Queue Bridge
  sendPdfToRevisionQueue: (params: {
    material: Material;
    pageNumber: number;
    excerpt: string;
    activeWorkspaceId: string;
    priority?: PriorityLevel;
  }) => Promise<void>;
}

const initialCached = loadCachedLibrary();
const initialSeed = initialCached ?? createStarterLibraryData('local-guest');

const annotationSaveTimers = new Map<string, number>();
let libraryLoadSeq = 0;

export const useLibraryStore = create<LibraryState>((set, get) => {
  const persist = () => {
    const s = get();
    saveCachedLibrary({
      foldersById: s.foldersById,
      folderOrder: s.folderOrder,
      materialsById: s.materialsById,
      materialOrder: s.materialOrder,
      annotationsByKey: s.annotationsByKey,
    });
  };

  return {
    ...initialSeed,
    isLoaded: true,
    isLoading: false,
    syncStatus: 'idle',
    syncError: null,
    isDemoMode: true,
    ownerUserId: null,
    activeMaterialId: null,
    activeFolderId: null,
    showOtherWorkspaces: false,
    localFileBlobs: {},

    resetLibrary: () => {
      libraryLoadSeq += 1;
      set({
        isLoading: false,
        syncStatus: 'idle',
        syncError: null,
        ownerUserId: null,
        activeMaterialId: null,
        activeFolderId: null,
      });
    },

    retrySync: async () => {
      const s = get();
      if (!s.ownerUserId) return;
      await get().loadLibrary(s.ownerUserId, s.isDemoMode);
    },

    loadLibrary: async (userId, isDemoMode) => {
      const seq = ++libraryLoadSeq;
      if (!isSupabaseConfigured || isDemoMode) {
        const s = get();
        const hasAny = s.materialOrder.length > 0;
        const next = hasAny ? s : createStarterLibraryData(userId);
        set({
          foldersById: next.foldersById,
          folderOrder: next.folderOrder,
          materialsById: next.materialsById,
          materialOrder: next.materialOrder,
          annotationsByKey: next.annotationsByKey,
          isDemoMode: true,
          ownerUserId: userId,
          isLoaded: true,
          isLoading: false,
          syncStatus: 'idle',
          syncError: null,
        });
        persist();
        void get().purgeExpiredTrash();
        return;
      }

      // Immediately render local cached/Dexie library data; sync Supabase in the background (5s timeout)
      set({
        isDemoMode: false,
        ownerUserId: userId,
        isLoaded: true,
        isLoading: false,
        syncStatus: 'syncing',
        syncError: null,
      });

      try {
        const [foldersRes, materialsRes, annotationsRes] = await withSupabaseTimeout(
          Promise.all([
            supabase
              .from('folders')
              .select('*')
              .eq('user_id', userId)
              .order('created_at', { ascending: true }),
            supabase
              .from('materials')
              .select('*')
              .eq('user_id', userId)
              .order('updated_at', { ascending: false }),
            supabase.from('pdf_annotations').select('*').eq('user_id', userId),
          ]),
          5000,
          'Library sync',
        );

        if (seq !== libraryLoadSeq || get().ownerUserId !== userId || get().isDemoMode) {
          return;
        }

        if (foldersRes.error || materialsRes.error) {
          const err = foldersRes.error ?? materialsRes.error;
          console.warn('[LOCUS Library] Supabase sync error:', err);
          set({
            syncStatus: 'error',
            syncError: 'Sync failed · Retry',
            isLoaded: true,
            isLoading: false,
          });
          return;
        }

        const foldersById: Record<string, Folder> = {};
        const folderOrder: string[] = [];
        for (const f of Array.isArray(foldersRes.data) ? foldersRes.data : []) {
          if (!f?.id) continue;
          foldersById[f.id] = {
            ...f,
            workspace_ids: Array.isArray(f.workspace_ids) ? f.workspace_ids : [],
          };
          folderOrder.push(f.id);
        }

        const materialsById: Record<string, Material> = {};
        const materialOrder: string[] = [];
        for (const m of Array.isArray(materialsRes.data) ? materialsRes.data : []) {
          if (!m?.id) continue;
          materialsById[m.id] = {
            ...m,
            workspace_ids: Array.isArray(m.workspace_ids) ? m.workspace_ids : [],
          };
          materialOrder.push(m.id);
        }

        const annotationsByKey: Record<string, PdfAnnotation> = {};
        for (const a of Array.isArray(annotationsRes.data) ? annotationsRes.data : []) {
          if (!a?.material_id) continue;
          annotationsByKey[annotationKey(a.material_id, a.page_number)] = a;
        }

        // If remote account is brand new with 0 materials, preserve starter cohort locally for instant exploration
        if (materialOrder.length === 0 && folderOrder.length === 0) {
          const starter = createStarterLibraryData(userId);
          set({
            ...starter,
            isDemoMode: false,
            ownerUserId: userId,
            isLoaded: true,
            isLoading: false,
            syncStatus: 'idle',
            syncError: null,
          });
          persist();
          return;
        }

        set({
          foldersById,
          folderOrder,
          materialsById,
          materialOrder,
          annotationsByKey,
          isDemoMode: false,
          ownerUserId: userId,
          isLoaded: true,
          isLoading: false,
          syncStatus: 'idle',
          syncError: null,
        });
        persist();
        void get().purgeExpiredTrash();
      } catch (err) {
        if (seq !== libraryLoadSeq) return;
        console.warn('[LOCUS Library] Background sync failed:', err);
        set({
          syncStatus: 'error',
          syncError: 'Sync failed · Retry',
          isLoaded: true,
          isLoading: false,
        });
      }
    },

    setActiveMaterialId: (activeMaterialId) => set({ activeMaterialId }),
    setActiveFolderId: (activeFolderId) => set({ activeFolderId }),
    setShowOtherWorkspaces: (showOtherWorkspaces) => set({ showOtherWorkspaces }),
    toggleShowOtherWorkspaces: () =>
      set((s) => ({ showOtherWorkspaces: !s.showOtherWorkspaces })),

    createFolder: async ({ name, parentId, workspaceIds, color = '#8B5CF6' }) => {
      const state = get();
      const userId = state.ownerUserId ?? 'local-guest';
      const now = new Date().toISOString();
      const cleanName = name.trim() || 'Untitled Folder';
      const uniqueWs = Array.from(new Set(workspaceIds));

      let created: Folder = {
        id: makeUuid(),
        user_id: userId,
        parent_id: parentId,
        workspace_ids: uniqueWs,
        name: cleanName,
        color,
        created_at: now,
        updated_at: now,
      };

      if (isSupabaseConfigured && !state.isDemoMode && state.ownerUserId) {
        const { data } = await supabase
          .from('folders')
          .insert({
            user_id: state.ownerUserId,
            parent_id: parentId,
            workspace_ids: uniqueWs,
            name: cleanName,
            color,
          })
          .select('*')
          .single();
        if (data) created = data;
      }

      set((s) => ({
        foldersById: { ...s.foldersById, [created.id]: created },
        folderOrder: [...s.folderOrder, created.id],
      }));
      persist();
      return created;
    },

    renameFolder: async (folderId, name) => {
      const folder = get().foldersById[folderId];
      const cleanName = name.trim();
      if (!folder || !cleanName) return;

      const updated: Folder = {
        ...folder,
        name: cleanName,
        updated_at: new Date().toISOString(),
      };
      set((s) => ({
        foldersById: { ...s.foldersById, [folderId]: updated },
      }));
      persist();

      if (isSupabaseConfigured && !get().isDemoMode && get().ownerUserId) {
        await supabase
          .from('folders')
          .update({ name: cleanName })
          .eq('id', folderId);
      }
    },

    updateFolderColor: async (folderId, color) => {
      const folder = get().foldersById[folderId];
      if (!folder || !color.trim()) return;
      const updated: Folder = {
        ...folder,
        color,
        updated_at: new Date().toISOString(),
      };
      set((s) => ({
        foldersById: { ...s.foldersById, [folderId]: updated },
      }));
      persist();

      if (isSupabaseConfigured && !get().isDemoMode && get().ownerUserId) {
        await supabase
          .from('folders')
          .update({ color })
          .eq('id', folderId);
      }
    },

    deleteFolder: async (folderId) => {
      set((s) => {
        const nextFolders = { ...s.foldersById };
        delete nextFolders[folderId];

        const nextMaterials = { ...s.materialsById };
        for (const id of s.materialOrder) {
          const mat = nextMaterials[id];
          if (mat && mat.folder_id === folderId) {
            nextMaterials[id] = { ...mat, folder_id: null };
          }
        }

        return {
          foldersById: nextFolders,
          folderOrder: s.folderOrder.filter((id) => id !== folderId),
          materialsById: nextMaterials,
          activeFolderId: s.activeFolderId === folderId ? null : s.activeFolderId,
        };
      });
      persist();

      if (isSupabaseConfigured && !get().isDemoMode && get().ownerUserId) {
        await supabase.from('folders').delete().eq('id', folderId);
      }
    },

    pinFolderToWorkspace: async (folderId, workspaceId) => {
      const folder = get().foldersById[folderId];
      if (!folder || folder.workspace_ids.includes(workspaceId)) return;
      const nextWs = [...folder.workspace_ids, workspaceId];
      set((s) => ({
        foldersById: {
          ...s.foldersById,
          [folderId]: {
            ...folder,
            workspace_ids: nextWs,
            updated_at: new Date().toISOString(),
          },
        },
      }));
      persist();

      if (isSupabaseConfigured && !get().isDemoMode && get().ownerUserId) {
        await supabase
          .from('folders')
          .update({ workspace_ids: nextWs })
          .eq('id', folderId);
      }
    },

    moveMaterialToFolder: async (materialId, folderId) => {
      const existing = get().materialsById[materialId];
      if (!existing || existing.folder_id === folderId) return;
      const updated: Material = {
        ...existing,
        folder_id: folderId,
        updated_at: new Date().toISOString(),
      };
      set((s) => ({
        materialsById: { ...s.materialsById, [materialId]: updated },
      }));
      persist();

      if (isSupabaseConfigured && !get().isDemoMode && get().ownerUserId) {
        await supabase
          .from('materials')
          .update({ folder_id: folderId })
          .eq('id', materialId);
      }
    },

    createMarkdownNote: async ({
      title,
      folderId,
      workspaceIds,
      contentMd = '# New Study Note\n\n- Key takeaway\n',
      meta,
      openImmediately = true,
    }) => {
      const state = get();
      const userId = state.ownerUserId ?? 'local-guest';
      const now = new Date().toISOString();
      const cleanTitle = title.trim() || 'Untitled Note';
      const uniqueWs = Array.from(new Set(workspaceIds));
      const finalContent = meta
        ? injectNoteMetaHeader(
            createDefaultNoteMeta({
              ...parseNoteMeta(contentMd),
              ...meta,
            }),
            contentMd,
          )
        : contentMd;

      let created: Material = {
        id: makeUuid(),
        user_id: userId,
        folder_id: folderId,
        workspace_ids: uniqueWs,
        title: cleanTitle,
        file_type: 'note',
        content_md: finalContent,
        storage_path: null,
        file_size_bytes: finalContent.length,
        is_offline_pinned: false,
        linked_batch_id: null,
        created_at: now,
        updated_at: now,
      };

      if (isSupabaseConfigured && !state.isDemoMode && state.ownerUserId) {
        const { data } = await supabase
          .from('materials')
          .insert({
            user_id: state.ownerUserId,
            folder_id: folderId,
            workspace_ids: uniqueWs,
            title: cleanTitle,
            file_type: 'note',
            content_md: finalContent,
            file_size_bytes: finalContent.length,
          })
          .select('*')
          .single();
        if (data) created = data;
      }

      set((s) => ({
        materialsById: { [created.id]: created, ...s.materialsById },
        materialOrder: [created.id, ...s.materialOrder],
        activeMaterialId: openImmediately ? created.id : s.activeMaterialId,
      }));
      persist();
      return created;
    },

    importMarkdownNotes: async (workspaceId, folderId, items, mode) => {
      const state = get();
      const userId = state.ownerUserId ?? 'local-guest';
      const now = new Date().toISOString();

      const createdList: Material[] = items
        .filter((it) => it.title.trim() || it.contentMd.trim())
        .map((it, idx) => {
          const title = it.title.trim() || `Study Note ${idx + 1}`;
          const contentMd = it.contentMd.trim() || `# ${title}\n`;
          return {
            id: makeUuid(),
            user_id: userId,
            folder_id: folderId,
            workspace_ids: [workspaceId],
            title,
            file_type: 'note',
            content_md: contentMd,
            storage_path: null,
            file_size_bytes: contentMd.length,
            is_offline_pinned: false,
            linked_batch_id: null,
            created_at: now,
            updated_at: now,
          };
        });

      if (createdList.length === 0) return 0;

      const removedIds: string[] = [];
      set((s) => {
        const nextMap: Record<string, Material> = {};
        const nextOrder: string[] = [];

        if (mode === 'replace') {
          for (const id of s.materialOrder) {
            const existing = s.materialsById[id];
            if (!existing) continue;
            if (
              existing.file_type === 'note' &&
              existing.workspace_ids.includes(workspaceId)
            ) {
              removedIds.push(id);
            } else {
              nextMap[id] = existing;
              nextOrder.push(id);
            }
          }
        } else {
          Object.assign(nextMap, s.materialsById);
          nextOrder.push(...s.materialOrder);
        }

        const newIds: string[] = [];
        for (const note of createdList) {
          nextMap[note.id] = note;
          newIds.push(note.id);
        }

        return {
          materialsById: nextMap,
          materialOrder: [...newIds, ...nextOrder],
        };
      });
      persist();

      if (isSupabaseConfigured && !state.isDemoMode && state.ownerUserId) {
        if (mode === 'replace' && removedIds.length > 0) {
          await supabase.from('materials').delete().in('id', removedIds);
        }
        await supabase.from('materials').insert(
          createdList.map((n) => ({
            id: n.id,
            user_id: state.ownerUserId as string,
            folder_id: n.folder_id,
            workspace_ids: n.workspace_ids,
            title: n.title,
            file_type: 'note',
            content_md: n.content_md,
            file_size_bytes: n.file_size_bytes,
          })),
        );
      }

      return createdList.length;
    },

    updateMarkdownNote: async (materialId, patch) => {
      const existing = get().materialsById[materialId];
      if (!existing) return;
      const nextTitle = patch.title !== undefined ? patch.title : existing.title;
      const nextContent =
        patch.contentMd !== undefined ? patch.contentMd : existing.content_md;
      const updated: Material = {
        ...existing,
        title: nextTitle,
        content_md: nextContent,
        file_size_bytes: (nextContent ?? '').length,
        updated_at: new Date().toISOString(),
      };

      set((s) => ({
        materialsById: { ...s.materialsById, [materialId]: updated },
      }));
      persist();

      if (isSupabaseConfigured && !get().isDemoMode && get().ownerUserId) {
        await supabase
          .from('materials')
          .update({
            title: nextTitle,
            content_md: nextContent,
            file_size_bytes: updated.file_size_bytes,
          })
          .eq('id', materialId);
      }
    },

    updateNoteMeta: async (materialId, patch) => {
      const existing = get().materialsById[materialId];
      if (!existing || existing.file_type !== 'note') return;
      const currentMeta = parseNoteMeta(existing.content_md);
      const nextMeta: NoteMetadata = { ...currentMeta, ...patch };
      const nextContent = injectNoteMetaHeader(
        nextMeta,
        existing.content_md ?? '',
      );
      await get().updateMarkdownNote(materialId, { contentMd: nextContent });
    },

    togglePinNote: async (materialId) => {
      const existing = get().materialsById[materialId];
      if (!existing || existing.file_type !== 'note') return;
      const meta = parseNoteMeta(existing.content_md);
      await get().updateNoteMeta(materialId, {
        isPinned: !meta.isPinned,
        isArchived: false,
        trashedAt: null,
      });
    },

    toggleArchiveNote: async (materialId) => {
      const existing = get().materialsById[materialId];
      if (!existing || existing.file_type !== 'note') return;
      const meta = parseNoteMeta(existing.content_md);
      const nextArchived = !meta.isArchived;
      await get().updateNoteMeta(materialId, {
        isArchived: nextArchived,
        isPinned: nextArchived ? false : meta.isPinned,
        trashedAt: null,
      });
    },

    trashNote: async (materialId) => {
      const existing = get().materialsById[materialId];
      if (!existing || existing.file_type !== 'note') return;
      await get().updateNoteMeta(materialId, {
        trashedAt: new Date().toISOString(),
        isPinned: false,
        isArchived: false,
      });
    },

    restoreNote: async (materialId) => {
      const existing = get().materialsById[materialId];
      if (!existing || existing.file_type !== 'note') return;
      await get().updateNoteMeta(materialId, {
        trashedAt: null,
        isArchived: false,
      });
    },

    permanentlyDeleteNote: async (materialId) => {
      try {
        await deleteAllNoteMediaForNote(materialId);
      } catch {
        // Non-fatal if IndexedDB unavailable
      }
      await get().deleteMaterial(materialId);
    },

    purgeExpiredTrash: async () => {
      const state = get();
      const now = Date.now();
      const expiredIds: string[] = [];
      for (const id of state.materialOrder) {
        const mat = state.materialsById[id];
        if (!mat || mat.file_type !== 'note') continue;
        const meta = parseNoteMeta(mat.content_md);
        if (meta.trashedAt && isTrashExpired(meta.trashedAt, now)) {
          expiredIds.push(id);
        }
      }
      for (const id of expiredIds) {
        await get().permanentlyDeleteNote(id);
      }
      return expiredIds.length;
    },

    toggleNoteCardChecklistItem: async (materialId, blockId, itemId) => {
      const existing = get().materialsById[materialId];
      if (!existing || existing.file_type !== 'note') return;
      const doc = parseNoteDocument(existing.content_md);
      let changed = false;
      const nextBlocks = doc.blocks.map((block) => {
        if (block.id !== blockId || block.type !== 'checklist') return block;
        return {
          ...block,
          items: block.items.map((it) => {
            if (it.id !== itemId) return it;
            changed = true;
            return { ...it, checked: !it.checked };
          }),
        };
      });
      if (!changed) return;
      const nextMd = serializeNoteDocument(doc.meta, nextBlocks);
      await get().updateMarkdownNote(materialId, { contentMd: nextMd });
    },

    uploadMaterialFile: async ({ file, title, folderId, workspaceIds }) => {
      const validation = validateUploadFile(file);
      if (!validation.ok) {
        return { material: null, error: validation.error };
      }

      const state = get();
      const userId = state.ownerUserId ?? 'local-guest';
      const now = new Date().toISOString();
      const materialId = makeUuid();
      const cleanTitle = title?.trim() || file.name;
      const uniqueWs = Array.from(new Set(workspaceIds));

      // Handle uploaded text/markdown notes directly as Markdown materials
      if (validation.fileType === 'note') {
        const text = await file.text();
        const created = await get().createMarkdownNote({
          title: cleanTitle.replace(/\.(md|txt|markdown)$/i, ''),
          folderId,
          workspaceIds: uniqueWs,
          contentMd: text,
        });
        return { material: created, error: null };
      }

      const storagePath = `${userId}/${validation.fileType}/${materialId}.${validation.ext}`;

      if (isSupabaseConfigured && !state.isDemoMode && state.ownerUserId) {
        const { error: uploadErr } = await supabase.storage
          .from('locus-media')
          .upload(storagePath, file, {
            cacheControl: '3600',
            upsert: false,
            contentType: file.type || undefined,
          });
        if (uploadErr) {
          return {
            material: null,
            error: `Storage upload failed: ${uploadErr.message}`,
          };
        }
      }

      // Immediately cache uploaded PDF in Dexie for instant 0ms open
      let pinned = false;
      if (validation.fileType === 'pdf') {
        try {
          await cacheBlob(storagePath, file, 'application/pdf');
          pinned = true;
        } catch {
          // Non-fatal if IndexedDB unavailable
        }
      }

      let created: Material = {
        id: materialId,
        user_id: userId,
        folder_id: folderId,
        workspace_ids: uniqueWs,
        title: cleanTitle,
        file_type: validation.fileType as MaterialFileType,
        content_md: null,
        storage_path: storagePath,
        file_size_bytes: file.size,
        is_offline_pinned: pinned,
        linked_batch_id: null,
        created_at: now,
        updated_at: now,
      };

      if (isSupabaseConfigured && !state.isDemoMode && state.ownerUserId) {
        const { data } = await supabase
          .from('materials')
          .insert({
            id: materialId,
            user_id: state.ownerUserId,
            folder_id: folderId,
            workspace_ids: uniqueWs,
            title: cleanTitle,
            file_type: validation.fileType,
            storage_path: storagePath,
            file_size_bytes: file.size,
            is_offline_pinned: pinned,
          })
          .select('*')
          .single();
        if (data) created = data;
      }

      set((s) => ({
        materialsById: { [created.id]: created, ...s.materialsById },
        materialOrder: [created.id, ...s.materialOrder],
        localFileBlobs: { ...s.localFileBlobs, [created.id]: file },
        activeMaterialId: created.id,
      }));
      persist();
      return { material: created, error: null };
    },

    deleteMaterial: async (materialId) => {
      const target = get().materialsById[materialId];
      if (target?.storage_path) {
        void removeCachedBlob(target.storage_path).catch(() => undefined);
      }
      if (target?.file_type === 'note') {
        void deleteAllNoteMediaForNote(materialId).catch(() => undefined);
      }

      set((s) => {
        const nextMaterials = { ...s.materialsById };
        delete nextMaterials[materialId];
        const nextBlobs = { ...s.localFileBlobs };
        delete nextBlobs[materialId];
        return {
          materialsById: nextMaterials,
          materialOrder: s.materialOrder.filter((id) => id !== materialId),
          localFileBlobs: nextBlobs,
          activeMaterialId:
            s.activeMaterialId === materialId ? null : s.activeMaterialId,
        };
      });
      persist();

      if (isSupabaseConfigured && !get().isDemoMode && get().ownerUserId) {
        if (target?.storage_path) {
          await supabase.storage
            .from('locus-media')
            .remove([target.storage_path]);
        }
        await supabase.from('materials').delete().eq('id', materialId);
      }
    },

    pinMaterialToWorkspace: async (materialId, workspaceId) => {
      const mat = get().materialsById[materialId];
      if (!mat || mat.workspace_ids.includes(workspaceId)) return;

      const nextWs = [...mat.workspace_ids, workspaceId];
      const updated: Material = {
        ...mat,
        workspace_ids: nextWs,
        updated_at: new Date().toISOString(),
      };

      set((s) => ({
        materialsById: { ...s.materialsById, [materialId]: updated },
      }));
      persist();

      if (isSupabaseConfigured && !get().isDemoMode && get().ownerUserId) {
        await supabase
          .from('materials')
          .update({ workspace_ids: nextWs })
          .eq('id', materialId);
      }
    },

    resolvePdfBytes: async (material) => {
      const storageKey = material.storage_path ?? `local/pdf/${material.id}.pdf`;

      // 1. Check Dexie.js offline cache FIRST for 0ms instant rendering
      try {
        const cached = await getCachedBlob(storageKey);
        if (cached?.blob) {
          const buf = await cached.blob.arrayBuffer();
          return { bytes: new Uint8Array(buf), source: 'dexie' };
        }
      } catch {
        // IndexedDB fallback
      }

      // 2. Check in-memory uploaded File blob
      const localBlob = get().localFileBlobs[material.id];
      if (localBlob) {
        const buf = await localBlob.arrayBuffer();
        return { bytes: new Uint8Array(buf), source: 'local' };
      }

      // 3. Fetch from Supabase private locus-media bucket via signed URL
      if (
        isSupabaseConfigured &&
        !get().isDemoMode &&
        material.storage_path &&
        !SAMPLE_PDF_SPECS[material.id]
      ) {
        try {
          const { data } = await supabase.storage
            .from('locus-media')
            .createSignedUrl(material.storage_path, 3600);
          if (data?.signedUrl) {
            const res = await fetch(data.signedUrl);
            if (res.ok) {
              const buf = await res.arrayBuffer();
              return { bytes: new Uint8Array(buf), source: 'supabase' };
            }
          }
        } catch {
          // Fall through to deterministic sample PDF
        }
      }

      // 4. Built-in real binary PDF deck for starter cohorts
      const spec = SAMPLE_PDF_SPECS[material.id] ?? {
        title: material.title,
        subtitle: 'LOCUS Study Material',
        pages: [
          {
            heading: material.title,
            bullets: [
              'Select any sentence to highlight, copy, add to notes, or ask AI.',
              'Switch between Light, Warm Sepia, and Dark mode for comfortable reading.',
              'Tap Markup to draw, sketch shapes, place text notes, or capture a snip.',
            ],
            callout: 'Save offline from the menu to keep this PDF ready anywhere.',
          },
        ],
      };

      const bytes = createMinimalSamplePdfBytes(
        spec.title,
        spec.subtitle,
        spec.pages,
      );
      return { bytes, source: 'sample' };
    },

    resolveMaterialMediaUrl: async (material) => {
      const localBlob = get().localFileBlobs[material.id];
      if (localBlob) {
        return URL.createObjectURL(localBlob);
      }
      if (material.storage_path) {
        try {
          const cached = await getCachedBlob(material.storage_path);
          if (cached?.blob) return URL.createObjectURL(cached.blob);
        } catch {
          // Ignore Dexie errors
        }
        if (isSupabaseConfigured && !get().isDemoMode) {
          const { data } = await supabase.storage
            .from('locus-media')
            .createSignedUrl(material.storage_path, 3600);
          return data?.signedUrl ?? null;
        }
      }
      return null;
    },

    toggleOfflinePin: async (materialId) => {
      const mat = get().materialsById[materialId];
      if (!mat) return { pinned: false, error: 'Material not found.' };

      const storageKey = mat.storage_path ?? `local/pdf/${mat.id}.pdf`;
      const nextPinned = !mat.is_offline_pinned;

      try {
        if (nextPinned) {
          const { bytes } = await get().resolvePdfBytes(mat);
          const blob = new Blob([bytes.slice().buffer], { type: 'application/pdf' });
          await cacheBlob(storageKey, blob, 'application/pdf');
        } else {
          await removeCachedBlob(storageKey);
        }
      } catch {
        return {
          pinned: mat.is_offline_pinned,
          error: 'Could not save an offline copy in this browser.',
        };
      }

      const updated: Material = {
        ...mat,
        is_offline_pinned: nextPinned,
        updated_at: new Date().toISOString(),
      };

      set((s) => ({
        materialsById: { ...s.materialsById, [materialId]: updated },
      }));
      persist();

      if (isSupabaseConfigured && !get().isDemoMode && get().ownerUserId) {
        await supabase
          .from('materials')
          .update({ is_offline_pinned: nextPinned })
          .eq('id', materialId);
      }

      return { pinned: nextPinned, error: null };
    },

    savePageAnnotation: async (materialId, pageNumber, payload) => {
      const state = get();
      const userId = state.ownerUserId ?? 'local-guest';
      const key = annotationKey(materialId, pageNumber);
      const existing = state.annotationsByKey[key];
      const now = new Date().toISOString();

      const packedStrokes = [
        ...(payload.strokes ?? []),
        ...(payload.shapes ?? []),
      ];
      const packedHighlights = [
        ...(payload.highlights ?? []),
        ...(payload.textHighlights ?? []),
      ];
      const packedComments = [
        ...(payload.comments ?? []),
        ...(payload.textNotes ?? []),
      ];

      const record: PdfAnnotation = {
        id: existing?.id ?? makeUuid(),
        user_id: userId,
        material_id: materialId,
        page_number: pageNumber,
        strokes_json: packedStrokes as unknown as Json,
        highlights_json: packedHighlights as unknown as Json,
        comments_json: packedComments as unknown as Json,
        created_at: existing?.created_at ?? now,
        updated_at: now,
      };

      set((s) => ({
        annotationsByKey: { ...s.annotationsByKey, [key]: record },
      }));
      persist();

      // Debounce remote Postgres upsert (600ms) so fast pen strokes stay 60fps
      if (isSupabaseConfigured && !state.isDemoMode && state.ownerUserId) {
        const prevTimer = annotationSaveTimers.get(key);
        if (prevTimer !== undefined) {
          window.clearTimeout(prevTimer);
        }
        const timerId = window.setTimeout(() => {
          annotationSaveTimers.delete(key);
          void supabase.from('pdf_annotations').upsert(
            {
              user_id: state.ownerUserId as string,
              material_id: materialId,
              page_number: pageNumber,
              strokes_json: record.strokes_json,
              highlights_json: record.highlights_json,
              comments_json: record.comments_json,
            },
            { onConflict: 'user_id,material_id,page_number' },
          );
        }, 600);
        annotationSaveTimers.set(key, timerId);
      }
    },

    sendPdfToRevisionQueue: async ({
      material,
      pageNumber,
      excerpt,
      activeWorkspaceId,
      priority = 'high',
    }) => {
      const state = get();
      const userId = state.ownerUserId ?? 'local-guest';
      const now = new Date().toISOString();
      const deepLink = buildPdfRevisionDeepLink(material.id, pageNumber);
      const wsIds =
        material.workspace_ids.length > 0
          ? material.workspace_ids
          : activeWorkspaceId !== 'all'
            ? [activeWorkspaceId]
            : [];

      const item = {
        id: makeUuid(),
        user_id: userId,
        workspace_ids: wsIds,
        source_type: 'pdf_highlight' as const,
        title: `${material.title} — Page ${pageNumber}`,
        excerpt: excerpt.trim() || `Highlighted exam checkpoint on page ${pageNumber}.`,
        deep_link: deepLink,
        priority,
        next_review_at: now,
        mastery_level: 0,
        is_resolved: false,
        created_at: now,
        updated_at: now,
      };

      // Update shared revisionQueue in useBatchStore so all modules (Phase 4 & Phase 6) see it immediately
      useBatchStore.setState((s) => ({
        revisionQueue: [item, ...s.revisionQueue],
      }));

      if (isSupabaseConfigured && !state.isDemoMode && state.ownerUserId) {
        await supabase.from('revision_queue').insert({
          user_id: state.ownerUserId,
          workspace_ids: wsIds,
          source_type: 'pdf_highlight',
          title: item.title,
          excerpt: item.excerpt,
          deep_link: deepLink,
          priority,
        });
      }
    },
  };
});
