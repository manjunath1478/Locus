import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPdfRevisionDeepLink,
  clampFloatingWindowRect,
  clampSplitRatio,
  computeFitWidthScale,
  computePinchScale,
  computeVirtualPageWindow,
  createMinimalSamplePdfBytes,
  formatBytes,
  getPdfFilterStyle,
  getPresetMaxPageWidth,
  groupCrossWorkspaceMaterials,
  MAX_STORAGE_FILE_BYTES,
  nextRotationCcw,
  nextRotationCw,
  parsePageJumpTokens,
  parseSafeMarkdownBlocks,
  validateUploadFile,
} from './pdfUtils';
import type { Material, Workspace } from '@/types/database';

test('computeVirtualPageWindow keeps mounted PDF canvases strictly O(1) even for 600-page textbooks', () => {
  assert.deepEqual(computeVirtualPageWindow(1, 600, 1), [1, 2]);
  assert.deepEqual(computeVirtualPageWindow(320, 600, 1), [319, 320, 321]);
  assert.deepEqual(computeVirtualPageWindow(600, 600, 1), [599, 600]);
  assert.equal(computeVirtualPageWindow(300, 600, 1).length <= 3, true);
  assert.deepEqual(computeVirtualPageWindow(1, 0, 1), []);
});

test('computeFitWidthScale scales standard US Letter PDF cleanly to 390px mobile without overflow', () => {
  const scale = computeFitWidthScale(358, 612, 1, 16);
  const renderedWidth = 612 * scale;
  assert.equal(renderedWidth <= 358, true);
  assert.equal(renderedWidth >= 340, true);

  const zoomed = computeFitWidthScale(900, 612, 1.5, 24);
  assert.equal(zoomed > computeFitWidthScale(900, 612, 1, 24), true);
});

test('getPdfFilterStyle returns exact eye-safe 3-mode CSS filter definitions', () => {
  assert.equal(getPdfFilterStyle('original'), 'none');
  assert.equal(
    getPdfFilterStyle('sepia'),
    'sepia(0.32) contrast(0.96) brightness(0.95)',
  );
  assert.equal(
    getPdfFilterStyle('oled'),
    'invert(0.92) hue-rotate(180deg)',
  );
});

test('validateUploadFile enforces 50 MB Supabase Free cap and categorizes file types safely', () => {
  const okPdf = validateUploadFile({
    name: 'Linear_Algebra_Notes.pdf',
    size: 4_200_000,
    type: 'application/pdf',
  });
  assert.equal(okPdf.ok, true);
  if (okPdf.ok) {
    assert.equal(okPdf.fileType, 'pdf');
    assert.equal(okPdf.ext, 'pdf');
  }

  const tooBig = validateUploadFile({
    name: 'Huge_Textbook.pdf',
    size: MAX_STORAGE_FILE_BYTES + 1,
    type: 'application/pdf',
  });
  assert.equal(tooBig.ok, false);

  const unsupported = validateUploadFile({
    name: 'payload.exe',
    size: 1024,
    type: 'application/x-msdownload',
  });
  assert.equal(unsupported.ok, false);
});

test('groupCrossWorkspaceMaterials separates non-active workspace materials by workspace badge', () => {
  const now = new Date().toISOString();
  const workspacesById: Record<string, Workspace> = {
    'ws-exam': {
      id: 'ws-exam',
      user_id: 'u1',
      name: 'Exam',
      slug: 'exam',
      icon: 'focus',
      badge_color: '#F59E0B',
      theme_override: null,
      sort_order: 2,
      is_archived: false,
      created_at: now,
      updated_at: now,
    },
    'ws-upgrade': {
      id: 'ws-upgrade',
      user_id: 'u1',
      name: 'Upgrade Yourself',
      slug: 'upgrade',
      icon: 'batches',
      badge_color: '#00F0FF',
      theme_override: null,
      sort_order: 0,
      is_archived: false,
      created_at: now,
      updated_at: now,
    },
  };

  const materials: Material[] = [
    {
      id: 'm1',
      user_id: 'u1',
      folder_id: null,
      workspace_ids: ['ws-exam'],
      title: 'Exam Sheet',
      file_type: 'pdf',
      content_md: null,
      storage_path: null,
      file_size_bytes: 1200,
      is_offline_pinned: false,
      linked_batch_id: null,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'm2',
      user_id: 'u1',
      folder_id: null,
      workspace_ids: ['ws-upgrade'],
      title: 'DSA Cheatsheet',
      file_type: 'pdf',
      content_md: null,
      storage_path: null,
      file_size_bytes: 1400,
      is_offline_pinned: false,
      linked_batch_id: null,
      created_at: now,
      updated_at: now,
    },
  ];

  const grouped = groupCrossWorkspaceMaterials(materials, workspacesById, 'ws-exam');
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].workspaceId, 'ws-upgrade');
  assert.equal(grouped[0].workspaceName, 'Upgrade Yourself');
  assert.equal(grouped[0].materials[0].id, 'm2');
});

test('createMinimalSamplePdfBytes builds valid multi-page PDF binary structure and deep-links format cleanly', () => {
  const bytes = createMinimalSamplePdfBytes('Test Deck', 'Unit 1', [
    { heading: 'Vectors', bullets: ['Basis vectors span R^2'], callout: 'Check norm' },
    { heading: 'Eigenvalues', bullets: ['det(A - lambda I) = 0'], callout: 'Trace = sum' },
  ]);
  const text = new TextDecoder().decode(bytes);
  assert.equal(text.startsWith('%PDF-1.4'), true);
  assert.equal(text.includes('/Count 2'), true);
  assert.equal(text.includes('%%EOF'), true);

  assert.equal(
    buildPdfRevisionDeepLink('mat-linear-algebra-notes', 3),
    '/library?materialId=mat-linear-algebra-notes&page=3',
  );
  assert.equal(formatBytes(2048), '2.0 KB');
});

test('parseSafeMarkdownBlocks extracts structured blocks safely without raw HTML', () => {
  const blocks = parseSafeMarkdownBlocks(
    '# Heading 1\n\nIntro paragraph.\n\n- Point A\n- Point B\n\n> Important note\n\n```\nA*v = lambda*v\n```',
  );
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[1].type, 'paragraph');
  assert.equal(blocks[2].type, 'list');
  assert.equal(blocks[3].type, 'quote');
  assert.equal(blocks[4].type, 'code');
});

test('clampSplitRatio clamps split divider strictly between 30% and 70%', () => {
  assert.equal(clampSplitRatio(0.1), 0.3);
  assert.equal(clampSplitRatio(0.92), 0.7);
  assert.equal(clampSplitRatio(0.45), 0.45);
  assert.equal(clampSplitRatio(Number.NaN), 0.5);
});

test('computePinchScale scales proportionally and clamps within bounds', () => {
  assert.equal(computePinchScale(1, 100, 150), 1.5);
  assert.equal(computePinchScale(2, 100, 250), 3.0);
  assert.equal(computePinchScale(1, 100, 20), 0.65);
  assert.equal(computePinchScale(1.2, 0, 120), 1.2);
});

test('clampFloatingWindowRect keeps window inside viewport and snaps corners on mobile', () => {
  const desktop = clampFloatingWindowRect(
    { x: 1300, y: 800, width: 420, height: 500 },
    1440,
    900,
    { minWidth: 280, minHeight: 240, margin: 12 },
  );
  assert.equal(desktop.x + desktop.width <= 1440 - 12, true);
  assert.equal(desktop.y + desktop.height <= 900 - 12, true);

  const mobileSnap = clampFloatingWindowRect(
    { x: 180, y: 520, width: 280, height: 260 },
    390,
    844,
    { minWidth: 240, minHeight: 220, margin: 12, snapCorner: true },
  );
  assert.equal(mobileSnap.x >= 12 && mobileSnap.x + mobileSnap.width <= 378, true);
  assert.equal(mobileSnap.y >= 12 && mobileSnap.y + mobileSnap.height <= 832, true);
  assert.equal(mobileSnap.x === 12 || mobileSnap.x === 390 - mobileSnap.width - 12, true);
});

test('parsePageJumpTokens extracts clickable [p. X] and [Page X] references cleanly', () => {
  const tokens = parsePageJumpTokens(
    'See [p. 14] for eigenvectors and compare with [Page 27] proof.',
  );
  assert.deepEqual(tokens, [
    { kind: 'text', value: 'See ' },
    { kind: 'page', page: 14, label: '[p. 14]' },
    { kind: 'text', value: ' for eigenvectors and compare with ' },
    { kind: 'page', page: 27, label: '[Page 27]' },
    { kind: 'text', value: ' proof.' },
  ]);
});

test('nextRotationCw, nextRotationCcw, and getPresetMaxPageWidth return expected values', () => {
  assert.equal(nextRotationCw(0), 90);
  assert.equal(nextRotationCw(270), 0);
  assert.equal(nextRotationCcw(0), 270);
  assert.equal(nextRotationCcw(90), 0);

  assert.equal(getPresetMaxPageWidth('compact'), 640);
  assert.equal(getPresetMaxPageWidth('standard'), 840);
  assert.equal(getPresetMaxPageWidth('full'), 1240);
});
