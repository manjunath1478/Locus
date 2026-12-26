import { describe, expect, it } from 'vitest';
import {
  buildWorkspaceZipBlob,
  createDefaultCodeStudioWorkspace,
  createWorkspaceFile,
  deleteWorkspaceFile,
  inferLanguageFromPath,
  listSortedWorkspacePaths,
  mapToMonacoLanguage,
  normalizeStudioPath,
  renameWorkspaceFile,
  updateWorkspaceFileContent,
} from '@/lib/codeStudioWorkspace';

describe('codeStudioWorkspace virtual multi-file system', () => {
  it('normalizes paths safely and rejects traversal', () => {
    expect(normalizeStudioPath('/src//algo.ts')).toBe('src/algo.ts');
    expect(normalizeStudioPath('  \\nested\\index.html ')).toBe('nested/index.html');
    expect(normalizeStudioPath('../secrets.txt')).toBe('main.js');
    expect(normalizeStudioPath('')).toBe('main.js');
  });

  it('infers languages and Monaco syntax IDs accurately', () => {
    expect(inferLanguageFromPath('src/dp.ts')).toBe('typescript');
    expect(inferLanguageFromPath('main.py')).toBe('python');
    expect(inferLanguageFromPath('ui/card.html')).toBe('html-css');
    expect(inferLanguageFromPath('algo.cpp')).toBe('cpp');
    expect(inferLanguageFromPath('Solution.java')).toBe('java');

    expect(mapToMonacoLanguage('html-css', 'styles.css')).toBe('css');
    expect(mapToMonacoLanguage('javascript', 'README.md')).toBe('markdown');
    expect(mapToMonacoLanguage('typescript', 'app.ts')).toBe('typescript');
  });

  it('supports create, update, rename, and guarded delete operations', () => {
    let ws = createDefaultCodeStudioWorkspace('batch-1', 'DSA Sprint');
    expect(listSortedWorkspacePaths(ws)).toEqual([
      'README.md',
      'src/main.js',
      'src/practice.py',
    ]);

    const created = createWorkspaceFile(ws, 'src/solver.ts', 'export const x: number = 42;');
    ws = created.workspace;
    expect(ws.activeFilePath).toBe('src/solver.ts');
    expect(ws.files['src/solver.ts']?.language).toBe('typescript');

    ws = updateWorkspaceFileContent(ws, 'src/solver.ts', 'export const x: number = 99;');
    expect(ws.files['src/solver.ts']?.content).toContain('99');

    ws = renameWorkspaceFile(ws, 'src/solver.ts', 'src/dp.ts');
    expect(ws.files['src/solver.ts']).toBeUndefined();
    expect(ws.files['src/dp.ts']?.content).toContain('99');
    expect(ws.activeFilePath).toBe('src/dp.ts');

    ws = deleteWorkspaceFile(ws, 'src/dp.ts');
    ws = deleteWorkspaceFile(ws, 'README.md');
    ws = deleteWorkspaceFile(ws, 'src/practice.py');
    expect(Object.keys(ws.files)).toEqual(['src/main.js']);

    // Guard: cannot delete the last remaining file
    const afterGuardedDelete = deleteWorkspaceFile(ws, 'src/main.js');
    expect(Object.keys(afterGuardedDelete.files)).toEqual(['src/main.js']);
  });

  it('exports the full multi-file workspace as a non-empty ZIP blob', async () => {
    const ws = createDefaultCodeStudioWorkspace('batch-zip', 'Systems 101');
    const blob = await buildWorkspaceZipBlob(ws);
    expect(blob.size).toBeGreaterThan(50);
  });
});
