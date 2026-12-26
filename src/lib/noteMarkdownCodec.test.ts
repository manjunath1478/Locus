import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeNoteMarkdown } from './noteMarkdownCodec';
import { findBacklinksForNote } from './noteStudioUtils';
const pieces = [
  '# Topic',
  '- [x] Finished',
  '| A | B |\n| --- | --- |\n| x | y |',
  '$$\nx^2\n$$',
  '```mermaid\nflowchart TD\nA-->B\n```',
  '[[Trees]]',
  '<!-- locus-media:sketch:id|Handwritten -->',
  '<!-- locus-media:audio:id2|10|Lecture -->',
];
test('visual document preserves original Markdown and mixed blocks across edits', () => {
  const md = pieces.join('\n\n') + '\n';
  const { doc, serialize } = decodeNoteMarkdown(md);
  assert.equal(serialize(doc), md);
  assert.ok(doc.content?.some((n) => n.type === 'table'));
  assert.ok(doc.content?.some((n) => n.type === 'taskList'));
  doc.content?.push({
    type: 'paragraph',
    content: [{ type: 'text', text: 'More' }],
  });
  for (const part of pieces) assert.ok(serialize(doc).includes(part), part);
});
test('backlinks match titles and ids and omit self references', () => {
  const a = { id: 'a', title: 'Trees', content_md: '[[Trees]]' };
  assert.equal(
    findBacklinksForNote(a, [
      a,
      { id: 'b', title: 'Other', content_md: 'Links [[a]] and [[Trees]]' },
    ]).length,
    1,
  );
});
test('new wikilinks keep ampersands in their raw title', () => {
  const model = decodeNoteMarkdown('');
  assert.equal(
    model.serialize({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: '[[Trees & Graphs]]' }],
        },
      ],
    }),
    '[[Trees & Graphs]]',
  );
});
