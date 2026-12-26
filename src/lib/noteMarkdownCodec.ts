import { getSchema, type JSONContent } from '@tiptap/core';
import { MarkdownManager } from '@tiptap/markdown';
import StarterKit from '@tiptap/starter-kit';
import { TableKit } from '@tiptap/extension-table';
import TaskItem from '@tiptap/extension-task-item';
import TaskList from '@tiptap/extension-task-list';
import Highlight from '@tiptap/extension-highlight';
import Link from '@tiptap/extension-link';

export const noteExtensions = [
  StarterKit.configure({ link: false, codeBlock: false, trailingNode: false }),
  Link.configure({ openOnClick: false, autolink: false }),
  TableKit,
  TaskList,
  TaskItem.configure({ nested: true }),
  Highlight,
];
const codecExtensions = [
  StarterKit.configure({ link: false, trailingNode: false }),
  ...noteExtensions.slice(1),
];
const manager = new MarkdownManager({ extensions: codecExtensions });
const schema = getSchema(codecExtensions);
const fenced = (language: string, text: string): JSONContent => ({
  type: 'codeBlock',
  attrs: { language },
  content: text ? [{ type: 'text', text }] : [],
});
const signature = (n: JSONContent) =>
  JSON.stringify(schema.nodeFromJSON(n).toJSON());
function encode(n: JSONContent) {
  const lang = n.attrs?.language,
    text = n.content?.map((t) => t.text).join('') ?? '';
  if (n.type === 'codeBlock') {
    if (lang === 'locus-math') return '$$\n' + text + '\n$$';
    if (lang === 'locus-media' || lang === 'locus-raw') return text;
    if (lang === 'locus-toggle')
      return (
        '<details>\n<summary>' +
        text.split('\n')[0] +
        '</summary>\n\n' +
        text.split('\n').slice(1).join('\n') +
        '\n\n</details>'
      );
  }
  return manager
    .serialize({ type: 'doc', content: [n] })
    .replace(/\\\[\\\[(.*?)\\\]\\\]/g, '[[$1]]')
    .replace(/\[\[[^\]\n]+\]\]/g, (token) => token.replaceAll('&amp;', '&'));
}
// Keep untouched source blocks verbatim. Only changed nodes go through Markdown normalization.
export function decodeNoteMarkdown(markdown: string) {
  const original = new Map<string, string>();
  const nodes: JSONContent[] = [];
  const fence = '~'.repeat(3);
  const specials: string[] = [];
  const prepared = markdown.replace(
    /^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[ \t]*$|^\$\$([\s\S]*?)\$\$[ \t]*$|^<!--\s*locus-media:.*?-->[ \t]*$|^<details>\s*<summary>(.*?)<\/summary>([\s\S]*?)<\/details>/gm,
    (all, code, math, title, answer) => {
      if (code) return all;
      specials.push(all);
      const [kind, text] =
        math !== undefined
          ? ['math', math.trim()]
          : title !== undefined
            ? ['toggle', title + '\n' + answer.trim()]
            : ['media', all];
      return (
        '\n\n' + fence + 'locus-' + kind + '\n' + text + '\n' + fence + '\n\n'
      );
    },
  );
  for (const token of manager.instance.lexer(prepared)) {
    if (token.type === 'space') continue;
    const raw = token.raw.trimEnd();
    let children: JSONContent[] = [];
    try {
      children =
        token.type === 'html'
          ? [fenced('locus-raw', raw)]
          : (manager.parse(raw).content ?? []);
    } catch {}
    if (!children.length) children = [fenced('locus-raw', raw)];
    for (const child of children) {
      nodes.push(child);
      const special =
        child.type === 'codeBlock' &&
        ['locus-math', 'locus-toggle', 'locus-media'].includes(
          String(child.attrs?.language),
        );
      if (children.length === 1)
        original.set(
          signature(child),
          special ? (specials.shift() ?? encode(child)) : raw,
        );
    }
  }
  if (!nodes.length) nodes.push({ type: 'paragraph' });
  const doc: JSONContent = { type: 'doc', content: nodes };
  const initial = signature(doc);
  return {
    doc,
    serialize(next: JSONContent) {
      if (signature(next) === initial) return markdown;
      return (next.content ?? [])
        .map((n) => original.get(signature(n)) ?? encode(n))
        .join('\n\n');
    },
  };
}
