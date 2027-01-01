"use client";

import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { NodeSelection } from "@tiptap/pm/state";
import { Placeholder } from "@tiptap/extensions";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ATOM_EXTENSIONS, CodeBlockWithFile } from "./nodes";
import { ATOM_NODES, EMPTY_ATOMS, blocksToDoc, docToBlocks, type DocNode } from "@/lib/admin/post-doc";
import type { Block } from "@/lib/content/blocks";

/*
  The post body editor.

  Tiptap over ProseMirror: real rich text with the usual shortcuts (⌘B, ⌘I,
  "## " for a heading, "- " for a list, "```" for code) plus every block the
  site renders, offered from the Insert menu or by typing "/" on an empty
  line. What comes out is still the block list (lib/admin/post-doc.ts), so
  the live page, the chatbot and retrieval read it exactly as before.
*/

type Chain = ReturnType<Editor["chain"]>;
type Item = { key: string; label: string; hint: string; icon: string; group: "Text" | "Blocks"; run: (c: Chain) => Chain };

const atom = (kind: keyof typeof ATOM_NODES) => (c: Chain) => {
  const { type, ...attrs } = EMPTY_ATOMS[kind];
  void type;
  return c.insertContent({ type: ATOM_NODES[kind], attrs });
};

const ITEMS: Item[] = [
  { key: "h2", label: "Heading", hint: "Starts a section", icon: "H2", group: "Text", run: (c) => c.setHeading({ level: 2 }) },
  { key: "h3", label: "Subheading", hint: "Within a section", icon: "H3", group: "Text", run: (c) => c.setHeading({ level: 3 }) },
  { key: "ul", label: "Bulleted list", hint: "Type “- ” to start one", icon: "•", group: "Text", run: (c) => c.toggleBulletList() },
  { key: "ol", label: "Numbered list", hint: "Type “1. ” to start one", icon: "1.", group: "Text", run: (c) => c.toggleOrderedList() },
  { key: "quote", label: "Quote", hint: "Type “> ” to start one", icon: "❝", group: "Text", run: (c) => c.toggleBlockquote() },
  { key: "code", label: "Code", hint: "Syntax-highlighted, with an optional filename", icon: "{ }", group: "Blocks", run: (c) => c.insertContent({ type: "codeBlock", attrs: { language: "python" } }) },
  { key: "diagram", label: "Diagram", hint: "A Mermaid flowchart or sequence diagram", icon: "◇", group: "Blocks", run: (c) => c.insertContent({ type: "codeBlock", attrs: { language: "mermaid" }, content: [{ type: "text", text: "graph TD\n  A[Start] --> B[End]" }] }) },
  { key: "image", label: "Image", hint: "Upload or paste a URL, with alt text", icon: "▣", group: "Blocks", run: atom("image") },
  { key: "video", label: "Video", hint: "YouTube, Vimeo or an .mp4", icon: "▶", group: "Blocks", run: atom("video") },
  { key: "github", label: "GitHub repo", hint: "Live stars and description", icon: "⌥", group: "Blocks", run: atom("github") },
  { key: "link", label: "Link card", hint: "A titled link out", icon: "↗", group: "Blocks", run: atom("link") },
  { key: "callout", label: "Callout", hint: "A note, warning or result", icon: "!", group: "Blocks", run: atom("callout") },
  { key: "steps", label: "Steps", hint: "A numbered how-to", icon: "1·2", group: "Blocks", run: atom("steps") },
  { key: "embed", label: "Embed", hint: "A live demo, a Space or a notebook", icon: "⧉", group: "Blocks", run: atom("embed") },
];

function ToolButton({
  onClick,
  active,
  disabled,
  label,
  shortcut,
  children,
}: {
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  label: string;
  shortcut?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      // mousedown, not click: a click would blur the editor and lose the selection first.
      onMouseDown={(e) => {
        e.preventDefault();
        onClick();
      }}
      disabled={disabled}
      aria-pressed={active}
      aria-label={label}
      title={shortcut ? `${label} (${shortcut})` : label}
      className={`flex h-8 min-w-8 items-center justify-center rounded-[var(--radius)] px-2 text-sm transition-colors disabled:opacity-30 ${
        active ? "bg-accent/10 text-accent" : "text-text hover:bg-elevated"
      }`}
    >
      {children}
    </button>
  );
}

function Menu({
  items,
  active,
  onPick,
  onHover,
  style,
}: {
  items: Item[];
  active: number;
  onPick: (item: Item) => void;
  onHover: (i: number) => void;
  style?: React.CSSProperties;
}) {
  if (!items.length) {
    return (
      <div style={style} className="absolute z-40 w-72 rounded-[var(--radius)] border border-hairline bg-surface p-3 text-sm text-muted shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
        No block by that name.
      </div>
    );
  }
  let lastGroup = "";
  return (
    <div
      role="menu"
      style={style}
      className="absolute z-40 max-h-96 w-80 overflow-y-auto rounded-[var(--radius)] border border-hairline bg-surface p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.12)]"
    >
      {items.map((item, i) => {
        const heading = item.group !== lastGroup ? item.group : null;
        lastGroup = item.group;
        return (
          <div key={item.key}>
            {heading && <p className="px-2 pb-1 pt-2 font-mono text-[10px] uppercase tracking-widest text-muted">{heading}</p>}
            <button
              type="button"
              role="menuitem"
              onMouseDown={(e) => {
                e.preventDefault();
                onPick(item);
              }}
              onMouseEnter={() => onHover(i)}
              className={`grid w-full grid-cols-[2rem_1fr] items-center gap-x-2.5 rounded-[var(--radius)] px-2 py-1.5 text-left ${
                i === active ? "bg-elevated" : ""
              }`}
            >
              <span className="row-span-2 flex h-8 w-8 items-center justify-center rounded-[var(--radius)] bg-accent/10 font-mono text-xs text-accent">
                {item.icon}
              </span>
              <span className="text-sm text-text">{item.label}</span>
              <span className="text-xs text-muted">{item.hint}</span>
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function RichEditor({
  initial,
  onChange,
}: {
  initial: Block[];
  onChange: (blocks: Block[]) => void;
}) {
  const shell = useRef<HTMLDivElement>(null);
  const [insertOpen, setInsertOpen] = useState(false);
  const [slash, setSlash] = useState<{ query: string; top: number; left: number } | null>(null);
  const [active, setActive] = useState(0);
  const [linkDraft, setLinkDraft] = useState<string | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const slashItems = useMemo(() => {
    const q = slash?.query.toLowerCase() ?? "";
    return q ? ITEMS.filter((i) => i.label.toLowerCase().includes(q) || i.key.includes(q)) : ITEMS;
  }, [slash]);

  // Read by the keydown handler, which ProseMirror captures once at setup.
  const menu = useRef({ slash, slashItems, active });
  menu.current = { slash, slashItems, active };

  // For handlers ProseMirror captures once at setup, like handlePaste.
  const editorRef = useRef<Editor | null>(null);

  const editor = useEditor({
    // Next renders this on the server first; ProseMirror needs the DOM.
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        codeBlock: false,
        strike: false,
        underline: false,
        horizontalRule: false,
        link: { openOnClick: false, autolink: true, defaultProtocol: "https", protocols: ["http", "https"] },
      }),
      CodeBlockWithFile,
      ...ATOM_EXTENSIONS,
      Placeholder.configure({ placeholder: "Start writing, or type / to add a heading, image, code, video…" }),
    ],
    content: blocksToDoc(initial),
    editorProps: {
      attributes: {
        class: "post-editor-doc reading min-h-[28rem] px-6 py-5 outline-none",
        "aria-label": "Post body",
      },
      /*
        Plain-text markdown with a ``` fence or an indented list is read as
        markdown: the fence becomes a code block (or, for mermaid, a
        diagram) and the list keeps its nesting. Pasted as text, both would
        arrive as flat lines of backticks and hyphens. Anything the
        clipboard also carries as HTML is left to the editor's own paste,
        which already keeps that structure.
      */
      handlePaste: (_view, event) => {
        const data = event.clipboardData;
        if (!data || data.getData("text/html")) return false;
        const text = data.getData("text/plain");
        if (!/^```/m.test(text) && !/^[ \t]+([-*•]|\d+[.)])\s/m.test(text) && !/^\|.*\n\|?\s*:?-{3,}/m.test(text)) return false;
        const doc = blocksToDoc([{ type: "text", markdown: text.replace(/\r\n?/g, "\n") }]);
        if (!doc.content?.length) return false;
        editorRef.current?.chain().focus().insertContent(doc.content).run();
        return true;
      },
      handleKeyDown: (_view, event) => {
        const { slash: open, slashItems: items, active: i } = menu.current;
        if (!open) return false;
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          const n = Math.max(items.length, 1);
          setActive((i + (event.key === "ArrowDown" ? 1 : -1) + n) % n);
          return true;
        }
        if (event.key === "Enter" && items[i]) {
          pickRef.current(items[i]);
          return true;
        }
        if (event.key === "Escape") {
          setSlash(null);
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor }) => {
      onChangeRef.current(docToBlocks(editor.getJSON() as DocNode));
      detectSlash(editor);
    },
    onSelectionUpdate: ({ editor }) => detectSlash(editor),
  });

  editorRef.current = editor;

  function detectSlash(ed: Editor) {
    const { $from, empty } = ed.state.selection;
    const text = $from.parent.textContent;
    const match = empty && $from.parent.type.name === "paragraph" && /^\/[\w ]{0,20}$/.test(text);
    if (!match || !shell.current) {
      setSlash(null);
      return;
    }
    const at = ed.view.coordsAtPos($from.pos);
    const box = shell.current.getBoundingClientRect();
    setSlash((prev) => {
      if (prev?.query !== text.slice(1)) setActive(0);
      return { query: text.slice(1), top: at.bottom - box.top + 6, left: Math.max(8, at.left - box.left) };
    });
  }

  /**
   * Where an inserted item goes:
   *   - after the block whose fields you're typing in (or that is selected),
   *   - at the cursor, when it's in the text,
   *   - at the end of the post, when the editor hasn't been focused.
   * Inserting into a selected block would replace it, and inserting at the
   * default position would put it above everything, so both open an empty
   * line first and insert there.
   */
  function pick(item: Item) {
    if (!editor) return;
    const { state, view } = editor;
    let chain = editor.chain().focus();
    const openLineAt = (pos: number) => chain.insertContentAt(pos, { type: "paragraph" }).setTextSelection(pos + 1);

    const active = document.activeElement as HTMLElement | null;
    const wrapper = active && view.dom.contains(active) ? active.closest("[data-node-view-wrapper]") : null;
    const blockPos = wrapper ? view.posAtDOM(wrapper, 0) : -1;
    const blockNode = blockPos >= 0 ? state.doc.nodeAt(blockPos) : null;

    if (blockNode && blockNode.isBlock) {
      chain = openLineAt(blockPos + blockNode.nodeSize);
    } else if (state.selection instanceof NodeSelection) {
      chain = openLineAt(state.selection.to);
    } else if (menu.current.slash) {
      // Clear the "/query" the menu was opened with before applying the item.
      const { $from } = state.selection;
      chain = chain.deleteRange({ from: $from.start(), to: $from.end() });
    } else if (!editor.isFocused) {
      const last = state.doc.lastChild;
      chain =
        last?.type.name === "paragraph" && last.content.size === 0
          ? chain.focus("end")
          : openLineAt(state.doc.content.size);
    }
    item.run(chain).run();
    setSlash(null);
    setInsertOpen(false);
  }
  const pickRef = useRef(pick);
  pickRef.current = pick;

  useEffect(() => {
    if (!insertOpen) return;
    const close = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest("[data-insert]")) setInsertOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [insertOpen]);

  const state = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e
        ? {
            bold: e.isActive("bold"),
            italic: e.isActive("italic"),
            code: e.isActive("code"),
            link: e.isActive("link"),
            href: String(e.getAttributes("link").href ?? ""),
            ul: e.isActive("bulletList"),
            ol: e.isActive("orderedList"),
            quote: e.isActive("blockquote"),
            style: e.isActive("heading", { level: 2 }) ? "h2" : e.isActive("heading", { level: 3 }) ? "h3" : "p",
            canUndo: e.can().undo(),
            canSink: e.can().sinkListItem("listItem"),
            canLift: e.isActive("listItem") && e.can().liftListItem("listItem"),
            canRedo: e.can().redo(),
          }
        : null,
  });

  function openLink() {
    if (!editor) return;
    setLinkDraft(state?.href || "https://");
  }

  function applyLink(href: string) {
    if (!editor) return;
    const chain = editor.chain().focus().extendMarkRange("link");
    if (href.trim() && href.trim() !== "https://") chain.setLink({ href: href.trim() }).run();
    else chain.unsetLink().run();
    setLinkDraft(null);
  }

  useEffect(() => {
    if (!editor) return;
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && editor.isFocused) {
        e.preventDefault();
        openLink();
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, state?.href]);

  const sep = <span className="mx-1 h-5 w-px bg-hairline" aria-hidden="true" />;

  return (
    <div ref={shell} className="relative rounded-[var(--radius)] border border-hairline bg-surface transition-colors focus-within:border-accent/60">
      <div
        role="toolbar"
        aria-label="Formatting"
        className="sticky top-0 z-20 flex flex-wrap items-center gap-0.5 rounded-t-[var(--radius)] border-b border-hairline bg-surface/95 p-1.5 backdrop-blur"
      >
        <select
          value={state?.style ?? "p"}
          aria-label="Text style"
          onChange={(e) => {
            const c = editor?.chain().focus();
            if (!c) return;
            if (e.target.value === "p") c.setParagraph().run();
            else c.setHeading({ level: e.target.value === "h2" ? 2 : 3 }).run();
          }}
          className="h-8 rounded-[var(--radius)] bg-transparent px-1.5 text-sm outline-none hover:bg-elevated"
        >
          <option value="p">Paragraph</option>
          <option value="h2">Heading</option>
          <option value="h3">Subheading</option>
        </select>
        {sep}
        <ToolButton label="Bold" shortcut="⌘B" active={state?.bold} onClick={() => editor?.chain().focus().toggleBold().run()}>
          <b>B</b>
        </ToolButton>
        <ToolButton label="Italic" shortcut="⌘I" active={state?.italic} onClick={() => editor?.chain().focus().toggleItalic().run()}>
          <i className="font-serif">I</i>
        </ToolButton>
        <ToolButton label="Inline code" shortcut="⌘E" active={state?.code} onClick={() => editor?.chain().focus().toggleCode().run()}>
          <span className="font-mono text-xs">{"</>"}</span>
        </ToolButton>
        <ToolButton label="Link" shortcut="⌘K" active={state?.link} onClick={openLink}>
          <span className="font-mono text-xs underline underline-offset-2">link</span>
        </ToolButton>
        {sep}
        <ToolButton label="Bulleted list" active={state?.ul} onClick={() => editor?.chain().focus().toggleBulletList().run()}>
          <span className="text-xs">• —</span>
        </ToolButton>
        <ToolButton label="Numbered list" active={state?.ol} onClick={() => editor?.chain().focus().toggleOrderedList().run()}>
          <span className="text-xs">1. —</span>
        </ToolButton>
        <ToolButton label="Indent list item" shortcut="Tab" disabled={!state?.canSink} onClick={() => editor?.chain().focus().sinkListItem("listItem").run()}>
          <span className="text-xs">→</span>
        </ToolButton>
        <ToolButton label="Outdent list item" shortcut="⇧Tab" disabled={!state?.canLift} onClick={() => editor?.chain().focus().liftListItem("listItem").run()}>
          <span className="text-xs">←</span>
        </ToolButton>
        <ToolButton label="Quote" active={state?.quote} onClick={() => editor?.chain().focus().toggleBlockquote().run()}>
          ❝
        </ToolButton>
        {sep}
        <ToolButton label="Undo" shortcut="⌘Z" disabled={!state?.canUndo} onClick={() => editor?.chain().focus().undo().run()}>
          ↶
        </ToolButton>
        <ToolButton label="Redo" shortcut="⇧⌘Z" disabled={!state?.canRedo} onClick={() => editor?.chain().focus().redo().run()}>
          ↷
        </ToolButton>

        <div className="relative ml-auto" data-insert>
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={insertOpen}
            onMouseDown={(e) => {
              e.preventDefault();
              setSlash(null);
              setInsertOpen((o) => !o);
            }}
            className="rounded-[var(--radius)] border border-accent px-3 py-1.5 font-mono text-[11px] uppercase tracking-widest text-accent transition-colors hover:bg-accent hover:text-accent-ink"
          >
            + Insert
          </button>
          {insertOpen && <Menu items={ITEMS} active={-1} onPick={pick} onHover={() => {}} style={{ right: 0, top: "2.5rem" }} />}
        </div>

        {linkDraft !== null && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              applyLink(linkDraft);
            }}
            className="flex w-full items-center gap-2 border-t border-hairline px-1 pb-0.5 pt-2"
          >
            <span className="font-mono text-[10px] uppercase tracking-widest text-muted">Link to</span>
            <input
              autoFocus
              value={linkDraft}
              onChange={(e) => setLinkDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setLinkDraft(null)}
              className="flex-1 rounded-[var(--radius)] border border-hairline bg-bg px-2 py-1 font-mono text-xs outline-none focus:border-accent"
            />
            <button type="submit" className="font-mono text-[11px] uppercase tracking-widest text-accent hover:underline">
              apply
            </button>
            {state?.link && (
              <button type="button" onClick={() => applyLink("")} className="font-mono text-[11px] uppercase tracking-widest text-muted hover:text-danger">
                remove link
              </button>
            )}
            <button type="button" onClick={() => setLinkDraft(null)} className="font-mono text-[11px] uppercase tracking-widest text-muted hover:text-text">
              cancel
            </button>
          </form>
        )}
      </div>

      <EditorContent editor={editor} />

      {slash && (
        <Menu items={slashItems} active={active} onPick={pick} onHover={setActive} style={{ top: slash.top, left: slash.left }} />
      )}
    </div>
  );
}
