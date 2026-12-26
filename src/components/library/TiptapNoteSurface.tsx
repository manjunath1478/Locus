import { useEffect, useMemo, useRef, useState } from 'react';
import {
  EditorContent,
  useEditor,
  ReactNodeViewRenderer,
  NodeViewWrapper,
  NodeViewContent,
  type NodeViewProps,
  type Editor,
} from '@tiptap/react';
import { Extension } from '@tiptap/core';
import { CodeBlock } from '@tiptap/extension-code-block';
import { Plugin } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import Placeholder from '@tiptap/extension-placeholder';
import Typography from '@tiptap/extension-typography';
import { useNavigate } from '@tanstack/react-router';
import { useBatchStore } from '@/stores/useBatchStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { decodeNoteMarkdown, noteExtensions } from '@/lib/noteMarkdownCodec';
import {
  parseNoteMeta,
  parseMarkdownOrAiToBlocks,
  serializeBlocksToMarkdown,
} from '@/lib/noteStudioUtils';
import { NoteInlineImageBlock, NoteInlineAudioBlock } from './NoteLocalMedia';
import { NoteMath } from './NoteRichRenderer';
import { MermaidBlock } from './MermaidBlock';
import { NoteSlashMenu, type MenuItem } from './NoteSlashMenu';
const langs = ['c', 'cpp', 'python', 'javascript', 'typescript', 'sql', 'bash'];
function Block({
  node,
  updateAttributes,
  deleteNode,
  editor,
  getPos,
}: NodeViewProps) {
  const lang = String(node.attrs.language ?? ''),
    text = node.textContent;
  const [expanded, open] = useState(false);
  function replace(value: string) {
    const pos = getPos();
    if (pos !== undefined)
      editor.commands.insertContentAt(
        { from: pos + 1, to: pos + node.nodeSize - 1 },
        { type: 'text', text: value },
      );
  }
  if (lang === 'locus-media') {
    const item = parseMarkdownOrAiToBlocks(text)[0];
    return (
      <NodeViewWrapper contentEditable={false}>
        {item?.type === 'audio' ? (
          <NoteInlineAudioBlock
            mediaId={item.mediaId}
            durationSec={item.durationSec}
            title={item.title}
            onRemove={deleteNode}
            onChangeTitle={(title) =>
              replace(serializeBlocksToMarkdown([{ ...item, title }]))
            }
          />
        ) : item?.type === 'sketch' || item?.type === 'image' ? (
          <NoteInlineImageBlock
            kind={item.type}
            mediaId={item.mediaId}
            caption={item.caption}
            onRemove={deleteNode}
            onChangeCaption={(caption) =>
              replace(serializeBlocksToMarkdown([{ ...item, caption }]))
            }
          />
        ) : (
          text
        )}
      </NodeViewWrapper>
    );
  }
  return (
    <NodeViewWrapper className="my-3 overflow-hidden rounded-locus-sm bg-[var(--bg-elevated)] p-3">
      {lang === 'locus-toggle' ? (
        <button contentEditable={false} onClick={() => open(!expanded)}>
          {expanded ? '▾ Edit question & answer' : '▸ ' + text.split('\n')[0]}
        </button>
      ) : (
        !lang.startsWith('locus-') && (
          <select
            contentEditable={false}
            className="bg-transparent text-xs"
            aria-label="Code language"
            value={lang}
            onChange={(e) => updateAttributes({ language: e.target.value })}
          >
            {[...new Set([lang, ...langs, 'mermaid'])].map((l) => (
              <option key={l} value={l}>
                {l || 'Plain text'}
              </option>
            ))}
          </select>
        )
      )}
      <pre
        hidden={lang === 'locus-toggle' && !expanded}
        className="overflow-auto whitespace-pre-wrap"
      >
        <NodeViewContent />
      </pre>
      {lang === 'mermaid' && <MermaidBlock code={text} />}
      {lang === 'locus-math' && (
        <div contentEditable={false}>
          <NoteMath latex={text} displayMode />
        </div>
      )}
    </NodeViewWrapper>
  );
}
const Wikis = Extension.create({
  name: 'wikiPills',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          decorations(state) {
            const marks: Decoration[] = [];
            state.doc.descendants((n, pos, parent) => {
              if (!n.isText || parent?.type.spec.code) return;
              for (const m of (n.text ?? '').matchAll(/\[\[([^\]\n]+)\]\]/g)) {
                const start = pos + m.index!;
                marks.push(
                  Decoration.inline(start, start + m[0].length, {
                    'data-wiki': m[1],
                    class:
                      'cursor-pointer rounded-locus-xs bg-[var(--accent-soft)] px-1 text-[var(--accent-primary)]',
                  }),
                );
              }
            });
            return DecorationSet.create(state.doc, marks);
          },
        },
      }),
    ];
  },
});
const extensions = [
  ...noteExtensions,
  CodeBlock.extend({
    addNodeView() {
      return ReactNodeViewRenderer(Block);
    },
  }),
  Wikis,
  Placeholder.configure({ placeholder: 'Type / for blocks or [[ to link…' }),
  Typography,
];
interface Props {
  value: string;
  onChange: (md: string) => void;
  sketch: () => void;
  audio: () => void;
  image: () => void;
}
export default function TiptapNoteSurface(props: Props) {
  const navigate = useNavigate();
  const materials = useLibraryStore((s) => s.materialsById),
    batches = useBatchStore((s) => s.batches),
    videos = useBatchStore((s) => s.videosByBatch);
  const targets = useMemo(
    () => [
      ...Object.values(materials)
        .filter(
          (m) =>
            ['pdf', 'note'].includes(m.file_type) &&
            !parseNoteMeta(m.content_md).trashedAt,
        )
        .map((m) => ({
          id: m.id,
          label: m.title,
          run: () =>
            void navigate({ to: '/library', search: { materialId: m.id } }),
        })),
      ...Object.values(batches).flatMap((b) => [
        {
          id: b.id,
          label: b.title,
          run: () =>
            void navigate({
              to: '/batches/$batchId',
              params: { batchId: b.id },
            }),
        },
        ...(videos[b.id] ?? []).map((v) => ({
          id: v.id,
          label: v.title,
          run: () =>
            void navigate({
              to: '/batches/$batchId',
              params: { batchId: b.id },
              search: { v: v.id },
            }),
        })),
      ]),
    ],
    [materials, batches, videos, navigate],
  );
  const [codec] = useState(() => decodeNoteMarkdown(props.value));
  const current = useRef(codec),
    last = useRef(props.value);
  const [menu, set] = useState<{
    x: number;
    y: number;
    items: MenuItem[];
    index: number;
  } | null>(null);
  const latest = useRef({ props, targets, menu });
  latest.current = { props, targets, menu };
  const [table, inTable] = useState(false);
  function actions(e: Editor) {
    const chain = () => e.chain().focus();
    const code = (language: string, text: string) =>
      chain()
        .insertContent({
          type: 'codeBlock',
          attrs: { language },
          content: [{ type: 'text', text }],
        })
        .run();
    return [
      ...([1, 2, 3] as const).map((level) => ({
        label: 'Heading ' + level,
        run: () => chain().toggleHeading({ level }).run(),
      })),
      { label: 'To-Do Checklist', run: () => chain().toggleTaskList().run() },
      ...['Tip', 'Important', 'Exam Warning'].map((t) => ({
        label: 'Callout Box · ' + t,
        run: () =>
          chain()
            .setBlockquote()
            .insertContent('[!' + t.toUpperCase() + '] ')
            .run(),
      })),
      { label: 'Code Block', run: () => code('python', 'pass') },
      { label: 'Math Equation', run: () => code('locus-math', 'E = mc^2') },
      {
        label: 'Table 3×3',
        run: () =>
          chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
      },
      {
        label: 'Mermaid Diagram',
        run: () => code('mermaid', 'flowchart TD\n  A[Start] --> B[Learn]'),
      },
      {
        label: 'Toggle Section',
        run: () => code('locus-toggle', 'Question\nAnswer'),
      },
      { label: 'Excalidraw Sketch', run: latest.current.props.sketch },
      { label: 'Audio Memo', run: latest.current.props.audio },
    ];
  }
  function suggest(e: Editor) {
    inTable(e.isActive('table'));
    const { $from, empty } = e.state.selection;
    const before = $from.parent.textBetween(0, $from.parentOffset, '\n', ' ');
    const m = before.match(/(?:^|\s)(\/[^\s/]*)$|(\[\[[^\]\n]*)$/);
    if (!empty || !m || e.isActive('codeBlock')) {
      set(null);
      return;
    }
    const wiki = !!m[2],
      match = m[1] ?? m[2],
      query = match.slice(wiki ? 2 : 1).toLowerCase();
    const from = $from.pos - match.length,
      to = $from.pos;
    const list = wiki
      ? latest.current.targets.map((t) => ({
          label: t.label,
          run: () =>
            e.commands.insertContent({
              type: 'text',
              text: '[[' + t.label + ']] ',
            }),
        }))
      : actions(e);
    const items = list
      .filter((it) => it.label.toLowerCase().includes(query))
      .slice(0, 40)
      .map((it) => ({
        label: it.label,
        run: () => {
          set(null);
          e.chain().focus().deleteRange({ from, to }).run();
          it.run();
          set(null);
        },
      }));
    const { left: x, bottom: y } = e.view.coordsAtPos(to);
    set(items.length ? { x, y, items, index: 0 } : null);
  }
  const editor = useEditor({
    extensions,
    content: codec.doc,
    editorProps: {
      attributes: {
        class:
          'min-h-[48dvh] outline-none focus:outline-none break-words leading-7',
        'aria-label': 'Visual note',
      },
      handleClick: (_, __, event) => {
        const key = (event.target as HTMLElement).closest<HTMLElement>(
          '[data-wiki]',
        )?.dataset.wiki;
        if (!key) return false;
        const target = latest.current.targets.find(
          (t) => t.id === key || t.label.toLowerCase() === key.toLowerCase(),
        );
        target?.run();
        return !!target;
      },
      handleKeyDown: (_, ev) => {
        const menu = latest.current.menu;
        if (
          !menu ||
          !['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].includes(ev.key)
        )
          return false;
        ev.preventDefault();
        if (ev.key === 'Escape') set(null);
        else if (ev.key === 'Enter') menu.items[menu.index].run();
        else
          set({
            ...menu,
            index:
              (menu.index +
                (ev.key === 'ArrowDown' ? 1 : -1) +
                menu.items.length) %
              menu.items.length,
          });
        return true;
      },
    },
    onSelectionUpdate: ({ editor }) => suggest(editor),
    onUpdate: ({ editor }) => {
      const md = current.current.serialize(editor.getJSON());
      last.current = md;
      latest.current.props.onChange(md);
      suggest(editor);
    },
  });
  useEffect(() => {
    if (editor && props.value !== last.current) {
      current.current = decodeNoteMarkdown(props.value);
      last.current = props.value;
      editor.commands.setContent(current.current.doc, { emitUpdate: false });
    }
  }, [props.value, editor]);
  if (!editor) return null;
  const run = actions(editor),
    c = () => editor.chain().focus();
  const controls: [string, () => unknown][] = [
    ['/', () => c().insertContent(' /').run()],
    ['H2', run[1].run],
    ['B', () => c().toggleBold().run()],
    ['I', () => c().toggleItalic().run()],
    ['Checklist', run[3].run],
    ['Code', run[7].run],
    ['Math $$', run[8].run],
    ['Table', run[9].run],
    ['Undo', () => c().undo().run()],
    ['Redo', () => c().redo().run()],
    ['Highlight', () => c().toggleHighlight().run()],
    ['Image', props.image],
    ['Sketch', props.sketch],
    ['Audio', props.audio],
  ];
  if (table)
    controls.unshift(
      ['+ Row', () => c().addRowAfter().run()],
      ['− Row', () => c().deleteRow().run()],
      ['+ Column', () => c().addColumnAfter().run()],
      ['− Column', () => c().deleteColumn().run()],
    );
  return (
    <div className="flex min-w-0 flex-col-reverse gap-3 md:flex-col">
      <div className="sticky bottom-1 z-10 flex max-w-full gap-1 overflow-x-auto rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 md:top-0 md:flex-wrap">
        {controls.map(([label, fn]) => (
          <button
            type="button"
            key={label}
            className="min-h-[44px] min-w-9 shrink-0 rounded-locus-sm px-2 text-xs hover:bg-[var(--accent-soft)] focus:outline-none md:min-h-8"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => fn()}
          >
            {label}
          </button>
        ))}
      </div>
      <EditorContent
        editor={editor}
        className="min-w-0 max-w-full text-[var(--text-primary)] [&_h1]:text-3xl [&_h2]:text-2xl [&_h3]:text-xl [&_h1]:font-bold [&_h2]:font-bold [&_h3]:font-semibold [&_blockquote]:border-l-4 [&_blockquote]:border-[var(--accent-primary)] [&_blockquote]:bg-[var(--accent-soft)] [&_blockquote]:p-3 [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-5 [&_ol]:pl-5 [&_li[data-checked]]:flex [&_li[data-checked]]:gap-2 [&_table]:w-full [&_table]:table-fixed [&_td]:border [&_th]:border [&_td]:p-2 [&_th]:p-2 [&_td]:border-[var(--border-subtle)] [&_th]:border-[var(--border-subtle)] [&_a]:text-[var(--accent-primary)] [&_.is-editor-empty]:before:float-left [&_.is-editor-empty]:before:text-[var(--text-muted)] [&_.is-editor-empty]:before:content-[attr(data-placeholder)]"
      />
      {menu && <NoteSlashMenu {...menu} />}
    </div>
  );
}
