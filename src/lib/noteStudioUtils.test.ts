import assert from 'node:assert/strict';
import test from 'node:test';
import type { Material } from '@/types/database';
import {
  createDefaultNoteMeta,
  extractAllNoteTags,
  extractNoteCardSummary,
  getTrashDaysRemaining,
  hashNotePin,
  isTrashExpired,
  matchesNoteQuery,
  parseMarkdownOrAiToBlocks,
  parseNoteDocument,
  serializeNoteDocument,
  stripNoteMetaHeader,
  tokenizeRichInlineText,
} from './noteStudioUtils.ts';

function makeNoteMaterial(
  id: string,
  title: string,
  contentMd: string,
): Material {
  const now = new Date().toISOString();
  return {
    id,
    user_id: 'u1',
    folder_id: null,
    workspace_ids: ['ws-exam'],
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
}

test('serializeNoteDocument and parseNoteDocument round-trip metadata, stationery, blocks, and media markers', () => {
  const meta = createDefaultNoteMeta({
    isPinned: true,
    cardColor: 'amber',
    paperTemplate: 'cornell',
    fontFamily: 'handwritten',
    fontSize: 'lg',
    tags: ['#OS', 'Formulas', '#OS'],
    cornellCue: 'What is thrashing?',
    cornellSummary: 'Working set exceeds physical frames.',
  });

  const blocks = parseMarkdownOrAiToBlocks(`# Virtual Memory #Exam

- [ ] Review page replacement
- [x] Verify TLB hit formula

$$
E = \\alpha (t_{tlb} + t_m) + (1 - \\alpha)(t_{tlb} + 2t_m)
$$

> Exam Tip: Check [p. 14] and lecture [12:30] before test day.

<!-- locus-media:sketch:skt-1|Diagram%201 -->
<!-- locus-media:audio:aud-1|42|Quick%20Recap -->`);

  const serialized = serializeNoteDocument(meta, blocks);
  const parsed = parseNoteDocument(serialized);

  assert.equal(parsed.meta.isPinned, true);
  assert.equal(parsed.meta.cardColor, 'amber');
  assert.equal(parsed.meta.paperTemplate, 'cornell');
  assert.equal(parsed.meta.fontFamily, 'handwritten');
  assert.equal(parsed.meta.fontSize, 'lg');
  assert.deepEqual(parsed.meta.tags, ['#OS', '#Formulas', '#Exam']);
  assert.equal(parsed.meta.cornellCue, 'What is thrashing?');
  assert.equal(parsed.meta.cornellSummary, 'Working set exceeds physical frames.');
  assert.deepEqual(parsed.meta.mediaIds, ['skt-1', 'aud-1']);

  assert.equal(parsed.blocks[0]?.type, 'heading');
  assert.equal(parsed.blocks[1]?.type, 'checklist');
  if (parsed.blocks[1]?.type === 'checklist') {
    assert.equal(parsed.blocks[1].items.length, 2);
    assert.equal(parsed.blocks[1].items[0]?.checked, false);
    assert.equal(parsed.blocks[1].items[1]?.checked, true);
  }
  assert.equal(parsed.blocks[2]?.type, 'math');
  assert.equal(parsed.blocks[3]?.type, 'callout');
  assert.equal(parsed.blocks[4]?.type, 'sketch');
  assert.equal(parsed.blocks[5]?.type, 'audio');
  if (parsed.blocks[5]?.type === 'audio') {
    assert.equal(parsed.blocks[5].durationSec, 42);
    assert.equal(parsed.blocks[5].title, 'Quick Recap');
  }

  const plainMd = stripNoteMetaHeader(serialized);
  assert.equal(plainMd.includes('locus-note-meta'), false);
});

test('tokenizeRichInlineText extracts highlights, formatting, inline math, page jumps, and timestamps safely', () => {
  const tokens = tokenizeRichInlineText(
    'Study **Eigenvalues**, ==mint:Orthogonal==, <u>Basis</u>, ~~wrong~~, $A v = \\lambda v$, `O(n)`, [p. 4], and [05:18].',
  );

  const kinds = tokens.map((t) => t.kind);
  assert.ok(kinds.includes('bold'));
  assert.ok(kinds.includes('highlight'));
  assert.ok(kinds.includes('underline'));
  assert.ok(kinds.includes('strike'));
  assert.ok(kinds.includes('math'));
  assert.ok(kinds.includes('code'));
  assert.ok(kinds.includes('page_jump'));
  assert.ok(kinds.includes('timestamp_jump'));

  const hl = tokens.find((t) => t.kind === 'highlight');
  assert.deepEqual(hl, { kind: 'highlight', color: 'mint', value: 'Orthogonal' });

  const pageJump = tokens.find((t) => t.kind === 'page_jump');
  assert.deepEqual(pageJump, { kind: 'page_jump', page: 4, label: '[p. 4]' });

  const tsJump = tokens.find((t) => t.kind === 'timestamp_jump');
  assert.deepEqual(tsJump, { kind: 'timestamp_jump', seconds: 318, label: '[05:18]' });
});

test('30-day trash expiration and SHA-256 PIN hashing behave accurately', async () => {
  const now = Date.parse('2026-11-28T12:00:00.000Z');
  const twentyNineDaysAgo = new Date(now - 29 * 24 * 60 * 60 * 1000).toISOString();
  const thirtyOneDaysAgo = new Date(now - 31 * 24 * 60 * 60 * 1000).toISOString();

  assert.equal(isTrashExpired(twentyNineDaysAgo, now), false);
  assert.equal(getTrashDaysRemaining(twentyNineDaysAgo, now), 1);
  assert.equal(isTrashExpired(thirtyOneDaysAgo, now), true);
  assert.equal(getTrashDaysRemaining(thirtyOneDaysAgo, now), 0);

  const h1 = await hashNotePin('1234');
  const h2 = await hashNotePin('1234');
  const h3 = await hashNotePin('9999');
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
  assert.ok(h1.length >= 32);
});

test('extractNoteCardSummary, extractAllNoteTags, and matchesNoteQuery handle locked notes privately', async () => {
  const pinHash = await hashNotePin('4321');
  const normalContent = serializeNoteDocument(
    createDefaultNoteMeta({ tags: ['#OS', '#Important'] }),
    parseMarkdownOrAiToBlocks('- [ ] Task one\n- [x] Done task\n\nParagraph text about semaphore'),
  );
  const lockedContent = serializeNoteDocument(
    createDefaultNoteMeta({ isLocked: true, pinHash, tags: ['#SecretTag'] }),
    parseMarkdownOrAiToBlocks('Confidential exam password xyzsecret'),
  );
  const trashedContent = serializeNoteDocument(
    createDefaultNoteMeta({ trashedAt: '2026-11-27T00:00:00Z', tags: ['#TrashedTag'] }),
    parseMarkdownOrAiToBlocks('Old note'),
  );

  const m1 = makeNoteMaterial('n1', 'OS Semaphores', normalContent);
  const m2 = makeNoteMaterial('n2', 'Private Formula Vault', lockedContent);
  const m3 = makeNoteMaterial('n3', 'Old Draft', trashedContent);

  const summary = extractNoteCardSummary(m1);
  assert.equal(summary.uncheckedCount, 1);
  assert.equal(summary.checkedCount, 1);
  assert.deepEqual(summary.tags, ['#OS', '#Important']);

  assert.deepEqual(extractAllNoteTags([m1, m2, m3]), ['#OS', '#Important', '#SecretTag']);

  assert.equal(matchesNoteQuery(m1, 'semaphore'), true);
  assert.equal(matchesNoteQuery(m2, 'vault'), true);
  assert.equal(matchesNoteQuery(m2, 'xyzsecret'), false);
});

import {
  convertBlockToType,
  detectActiveInlineFormats,
  toggleInlineMarkerInText,
} from './noteStudioUtils.ts';

test('tokenizeRichInlineText supports __underline__ alongside <u> and toggleInlineMarkerInText wraps/unwraps cleanly', () => {
  const uTokens = tokenizeRichInlineText('Key __theorem__ and <u>lemma</u>');
  assert.equal(uTokens[1]?.kind, 'underline');
  assert.equal(uTokens[1] && 'value' in uTokens[1] ? uTokens[1].value : '', 'theorem');

  // Wrap selection in bold
  const wrapped = toggleInlineMarkerInText('Eigenvalues matter', 0, 11, '**', '**');
  assert.equal(wrapped.nextText, '**Eigenvalues** matter');
  assert.equal(wrapped.isActive, true);
  assert.equal(wrapped.nextStart, 2);
  assert.equal(wrapped.nextEnd, 13);

  // Unwrap inner selection
  const unwrapped = toggleInlineMarkerInText(
    wrapped.nextText,
    wrapped.nextStart,
    wrapped.nextEnd,
    '**',
    '**',
  );
  assert.equal(unwrapped.nextText, 'Eigenvalues matter');
  assert.equal(unwrapped.isActive, false);

  // Collapsed cursor inserts pair & detects active, then second click removes empty pair
  const collapsed = toggleInlineMarkerInText('Hello ', 6, 6, '__', '__');
  assert.equal(collapsed.nextText, 'Hello ____');
  assert.equal(collapsed.nextStart, 8);
  assert.equal(collapsed.isActive, true);
  const active = detectActiveInlineFormats(
    collapsed.nextText,
    collapsed.nextStart,
    collapsed.nextEnd,
  );
  assert.equal(active.underline, true);

  const cleared = toggleInlineMarkerInText(
    collapsed.nextText,
    collapsed.nextStart,
    collapsed.nextEnd,
    '__',
    '__',
  );
  assert.equal(cleared.nextText, 'Hello ');
  assert.equal(cleared.isActive, false);

  // Highlight swap yellow -> mint and toggle off mint
  const hlYellow = toggleInlineMarkerInText('Key formula', 4, 11, '==yellow:', '==');
  assert.equal(hlYellow.nextText, 'Key ==yellow:formula==');
  const hlMint = toggleInlineMarkerInText(
    hlYellow.nextText,
    hlYellow.nextStart,
    hlYellow.nextEnd,
    '==mint:',
    '==',
  );
  assert.equal(hlMint.nextText, 'Key ==mint:formula==');
  const hlOff = toggleInlineMarkerInText(
    hlMint.nextText,
    hlMint.nextStart,
    hlMint.nextEnd,
    '==mint:',
    '==',
  );
  assert.equal(hlOff.nextText, 'Key formula');
});

test('convertBlockToType converts between paragraph, headings, lists, checklist, callout, code, and math', () => {
  const p = { id: 'b1', type: 'paragraph' as const, text: 'First point\nSecond point' };
  const h1 = convertBlockToType(p, 'h1');
  assert.equal(h1.type, 'heading');
  if (h1.type === 'heading') assert.equal(h1.level, 1);

  // Toggling h1 again returns to paragraph
  const backToP = convertBlockToType(h1, 'h1');
  assert.equal(backToP.type, 'paragraph');

  const chk = convertBlockToType(p, 'checklist');
  assert.equal(chk.type, 'checklist');
  if (chk.type === 'checklist') assert.equal(chk.items.length, 2);

  const math = convertBlockToType({ id: 'b2', type: 'paragraph', text: 'E = mc^2' }, 'math');
  assert.equal(math.type, 'math');
  if (math.type === 'math') assert.equal(math.latex, 'E = mc^2');
});
