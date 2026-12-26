import JSZip from 'jszip';
import { getCodeLabLanguageMeta, type CodeLabLanguage } from '@/lib/codeLabEngine';
import {
  getCodeStudioWorkspaceRecord,
  listCodeLabFilesForBatch,
  saveCodeStudioWorkspaceRecord,
  type CodeStudioWorkspaceRecord,
} from '@/lib/dexie';
import type { StorageWriteResult } from '@/lib/storageSafety';

export interface CodeStudioFile {
  path: string;
  language: CodeLabLanguage;
  content: string;
  updatedAt: number;
}

export interface CodeStudioWorkspace {
  batchId: string;
  files: Record<string, CodeStudioFile>;
  activeFilePath: string;
  openTabs: string[];
  stdin: string;
  /** Base64-encoded map of `.git/...` virtual FS entries persisted across reloads */
  gitEntries: Record<string, string>;
  updatedAt: number;
}

export function normalizeStudioPath(raw: string): string {
  const cleaned = raw.trim().replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+/g, '/');
  if (!cleaned || cleaned === '.' || cleaned.includes('..')) {
    return 'main.js';
  }
  return cleaned;
}

export function inferLanguageFromPath(path: string): CodeLabLanguage {
  const lower = path.toLowerCase();
  if (lower.endsWith('.txt')) return 'plaintext';
  if (lower.endsWith('.sql')) return 'sql';
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'typescript';
  if (lower.endsWith('.py')) return 'python';
  if (lower.endsWith('.html') || lower.endsWith('.htm') || lower.endsWith('.css')) {
    return 'html-css';
  }
  if (lower.endsWith('.cpp') || lower.endsWith('.cc') || lower.endsWith('.hpp')) {
    return 'cpp';
  }
  if (lower.endsWith('.c') || lower.endsWith('.h')) return 'c';
  if (lower.endsWith('.java')) return 'java';
  return 'javascript';
}

export function mapToMonacoLanguage(lang: CodeLabLanguage, path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.txt')) return 'plaintext';
  if (lower.endsWith('.sql')) return 'sql';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.md')) return 'markdown';
  switch (lang) {
    case 'sql':
      return 'sql';
    case 'typescript':
      return 'typescript';
    case 'python':
      return 'python';
    case 'html-css':
      return 'html';
    case 'c':
      return 'c';
    case 'cpp':
      return 'cpp';
    case 'java':
      return 'java';
    case 'javascript':
    default:
      return 'javascript';
  }
}

export function createDefaultCodeStudioWorkspace(
  batchId: string,
  courseTitle?: string,
): CodeStudioWorkspace {
  const now = Date.now();
  const jsStarter = getCodeLabLanguageMeta('javascript').starterCode;
  const pyStarter = getCodeLabLanguageMeta('python').starterCode;
  const readmeContent = `# ${courseTitle || 'Batchify Course'} — Code Studio\n\nMulti-file local workspace persisted in IndexedDB.\n- Run JS, TS, Python 3, and HTML/CSS inside isolated browser sandboxes.\n- Open the Git panel or Terminal to commit and branch locally.\n`;

  return {
    batchId,
    files: {
      'src/main.js': {
        path: 'src/main.js',
        language: 'javascript',
        content: jsStarter,
        updatedAt: now,
      },
      'src/practice.py': {
        path: 'src/practice.py',
        language: 'python',
        content: pyStarter,
        updatedAt: now,
      },
      'README.md': {
        path: 'README.md',
        language: 'javascript',
        content: readmeContent,
        updatedAt: now,
      },
    },
    activeFilePath: 'src/main.js',
    openTabs: ['src/main.js', 'src/practice.py'],
    stdin: '',
    gitEntries: {},
    updatedAt: now,
  };
}

export function createWorkspaceFile(
  workspace: CodeStudioWorkspace,
  rawPath: string,
  initialContent?: string,
): { workspace: CodeStudioWorkspace; path: string } {
  const path = normalizeStudioPath(rawPath);
  const language = inferLanguageFromPath(path);
  const existing = workspace.files[path];
  if (existing) {
    const openTabs = workspace.openTabs.includes(path)
      ? workspace.openTabs
      : [...workspace.openTabs, path];
    return {
      path,
      workspace: {
        ...workspace,
        activeFilePath: path,
        openTabs,
      },
    };
  }
  const starter =
    initialContent !== undefined
      ? initialContent
      : getCodeLabLanguageMeta(language).starterCode;
  const nextFile: CodeStudioFile = {
    path,
    language,
    content: starter,
    updatedAt: Date.now(),
  };
  return {
    path,
    workspace: {
      ...workspace,
      files: { ...workspace.files, [path]: nextFile },
      activeFilePath: path,
      openTabs: [...workspace.openTabs, path],
      updatedAt: Date.now(),
    },
  };
}

export function updateWorkspaceFileContent(
  workspace: CodeStudioWorkspace,
  path: string,
  content: string,
): CodeStudioWorkspace {
  const existing = workspace.files[path];
  if (!existing) return workspace;
  const now = Date.now();
  return {
    ...workspace,
    files: {
      ...workspace.files,
      [path]: { ...existing, content, updatedAt: now },
    },
    updatedAt: now,
  };
}

export function renameWorkspaceFile(
  workspace: CodeStudioWorkspace,
  oldPath: string,
  rawNewPath: string,
): CodeStudioWorkspace {
  const existing = workspace.files[oldPath];
  if (!existing) return workspace;
  const newPath = normalizeStudioPath(rawNewPath);
  if (newPath === oldPath || workspace.files[newPath]) return workspace;

  const nextFiles = { ...workspace.files };
  delete nextFiles[oldPath];
  nextFiles[newPath] = {
    ...existing,
    path: newPath,
    language: inferLanguageFromPath(newPath),
    updatedAt: Date.now(),
  };

  return {
    ...workspace,
    files: nextFiles,
    activeFilePath: workspace.activeFilePath === oldPath ? newPath : workspace.activeFilePath,
    openTabs: workspace.openTabs.map((t) => (t === oldPath ? newPath : t)),
    updatedAt: Date.now(),
  };
}

export function deleteWorkspaceFile(
  workspace: CodeStudioWorkspace,
  path: string,
): CodeStudioWorkspace {
  const keys = Object.keys(workspace.files);
  if (keys.length <= 1 || !workspace.files[path]) return workspace;
  const nextFiles = { ...workspace.files };
  delete nextFiles[path];
  const remaining = Object.keys(nextFiles).sort();
  const nextTabs = workspace.openTabs.filter((t) => t !== path);
  const nextActive =
    workspace.activeFilePath === path
      ? (nextTabs[0] ?? remaining[0] ?? '')
      : workspace.activeFilePath;

  return {
    ...workspace,
    files: nextFiles,
    activeFilePath: nextActive,
    openTabs: nextTabs.length > 0 ? nextTabs : nextActive ? [nextActive] : [],
    updatedAt: Date.now(),
  };
}

export function listSortedWorkspacePaths(workspace: CodeStudioWorkspace): string[] {
  return Object.keys(workspace.files).sort((a, b) => a.localeCompare(b));
}

export async function loadOrCreateCodeStudioWorkspace(
  batchId: string,
  courseTitle?: string,
): Promise<CodeStudioWorkspace> {
  const stored = await getCodeStudioWorkspaceRecord(batchId);
  if (stored && stored.files && Object.keys(stored.files).length > 0) {
    const activeValid = stored.files[stored.activeFilePath]
      ? stored.activeFilePath
      : Object.keys(stored.files)[0]!;
    return {
      batchId: stored.batchId,
      files: stored.files as Record<string, CodeStudioFile>,
      activeFilePath: activeValid,
      openTabs:
        stored.openTabs.filter((t) => Boolean(stored.files[t])).length > 0
          ? stored.openTabs.filter((t) => Boolean(stored.files[t]))
          : [activeValid],
      stdin: stored.stdin ?? '',
      gitEntries: stored.gitEntries ?? {},
      updatedAt: stored.updatedAt,
    };
  }

  // Seamlessly migrate any existing single-file BatchCodeLab scratchpads for this course
  const base = createDefaultCodeStudioWorkspace(batchId, courseTitle);
  const legacyFiles = await listCodeLabFilesForBatch(batchId).catch(() => []);
  if (legacyFiles.length > 0) {
    const migratedFiles: Record<string, CodeStudioFile> = { ...base.files };
    const migratedTabs = new Set<string>(base.openTabs);
    for (const lf of legacyFiles) {
      const lang = (lf.language as CodeLabLanguage) || 'javascript';
      const meta = getCodeLabLanguageMeta(lang);
      const path = normalizeStudioPath(`scratch/${lf.filename || `lecture.${meta.extension}`}`);
      migratedFiles[path] = {
        path,
        language: lang,
        content: lf.code,
        updatedAt: lf.updatedAt,
      };
      migratedTabs.add(path);
    }
    const firstLegacy = legacyFiles[0]!;
    const firstMeta = getCodeLabLanguageMeta(
      (firstLegacy.language as CodeLabLanguage) || 'javascript',
    );
    const firstPath = normalizeStudioPath(
      `scratch/${firstLegacy.filename || `lecture.${firstMeta.extension}`}`,
    );
    return {
      ...base,
      files: migratedFiles,
      activeFilePath: firstPath,
      openTabs: Array.from(migratedTabs),
      stdin: firstLegacy.stdin ?? '',
    };
  }

  return base;
}

export async function persistCodeStudioWorkspace(
  workspace: CodeStudioWorkspace,
): Promise<StorageWriteResult> {
  const record: CodeStudioWorkspaceRecord = {
    batchId: workspace.batchId,
    files: workspace.files,
    activeFilePath: workspace.activeFilePath,
    openTabs: workspace.openTabs,
    stdin: workspace.stdin,
    gitEntries: workspace.gitEntries,
    updatedAt: workspace.updatedAt,
  };
  return saveCodeStudioWorkspaceRecord(record);
}

export async function buildWorkspaceZipBlob(workspace: CodeStudioWorkspace): Promise<Blob> {
  const zip = new JSZip();
  for (const file of Object.values(workspace.files)) {
    zip.file(file.path, file.content);
  }
  return zip.generateAsync({ type: 'blob' });
}
