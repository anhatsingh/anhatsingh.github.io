"use client";

import { mergeAttributes, Node } from "@tiptap/core";
import CodeBlock from "@tiptap/extension-code-block";
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from "@tiptap/react";
import { useEffect, useState, type ReactNode } from "react";
import { ImageField } from "../image-field";
import { ATOM_NODES, EMPTY_ATOMS, atomToBlock } from "@/lib/admin/post-doc";
import { Mermaid } from "@/components/blocks/mermaid";
import { TableView } from "@/components/blocks/block-views";
import { parseTable } from "@/lib/content/prose";
import { normalizeVideoUrl, type ImageLayout, type ImageSize } from "@/lib/content/blocks";

/*
  The editor's non-prose blocks.

  Each one is an atom node: the editor treats it as a single unit you can
  select, drag, delete or paste, and its attributes are exactly the block's
  fields (see lib/admin/post-doc.ts). Inside, it's a small form. ProseMirror
  leaves events from inputs alone, so typing in a field doesn't type into the
  document around it.
*/

const input =
  "w-full rounded-[var(--radius)] border border-hairline bg-surface px-2.5 py-1.5 font-sans text-sm normal-case tracking-normal text-text outline-none focus:border-accent";
const fieldLabel = "mb-1 block font-mono text-[10px] uppercase tracking-widest text-muted";

function Frame({
  label,
  selected,
  incomplete,
  onRemove,
  tone = "plain",
  children,
}: {
  label: string;
  selected: boolean;
  /** Said when the block is missing what it needs: it won't be saved like that. */
  incomplete?: string;
  onRemove: () => void;
  tone?: "plain" | "callout";
  children: ReactNode;
}) {
  return (
    <NodeViewWrapper
      contentEditable={false}
      className={`not-prose my-4 rounded-[var(--radius)] border ${
        selected ? "border-accent ring-2 ring-accent/20" : tone === "callout" ? "border-accent/30" : "border-hairline"
      } ${tone === "callout" ? "bg-accent/5" : "bg-bg"}`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-hairline px-2.5 py-1.5">
        <span className="flex items-center gap-2">
          <span
            data-drag-handle
            title="Drag to move"
            className="cursor-grab select-none font-mono text-xs leading-none text-muted hover:text-accent"
            aria-hidden="true"
          >
            ⠿
          </span>
          <span className="font-mono text-[10px] uppercase tracking-widest text-muted">{label}</span>
          {incomplete && (
            <span className="font-mono text-[10px] uppercase tracking-widest text-[var(--warn)]">
              · {incomplete}
            </span>
          )}
        </span>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${label.toLowerCase()} block`}
          className="font-mono text-[10px] uppercase tracking-widest text-muted hover:text-danger"
        >
          remove
        </button>
      </div>
      <div className="space-y-2 p-3">{children}</div>
    </NodeViewWrapper>
  );
}

function Text({
  label,
  value,
  onChange,
  placeholder,
  mono,
}: {
  label: string;
  value: unknown;
  onChange: (v: string) => void;
  placeholder?: string;
  mono?: boolean;
}) {
  return (
    <label className="block">
      <span className={fieldLabel}>{label}</span>
      <input
        value={typeof value === "string" ? value : value == null ? "" : String(value)}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`${input} ${mono ? "font-mono" : ""}`}
      />
    </label>
  );
}

type Kind = keyof typeof ATOM_NODES;

/** Shared props for every atom view: its attrs, a setter, and whether it would save. */
function useAtom(kind: Kind, props: NodeViewProps) {
  const a = props.node.attrs as Record<string, unknown>;
  const set = (patch: Record<string, unknown>) => props.updateAttributes(patch);
  const complete = atomToBlock(kind, a) !== null;
  return { a, set, complete, frame: { selected: props.selected, onRemove: props.deleteNode } };
}

const LAYOUTS: Array<{ value: ImageLayout; label: string; glyph: ReactNode }> = [
  { value: "full", label: "Full width", glyph: <><rect x="1" y="1" width="18" height="8" rx="1" /><path d="M1 12h18M1 15h12" /></> },
  { value: "center", label: "Centred", glyph: <><rect x="5" y="1" width="10" height="8" rx="1" /><path d="M1 12h18M1 15h12" /></> },
  { value: "left", label: "Left, text wraps", glyph: <><rect x="1" y="1" width="8" height="8" rx="1" /><path d="M11 2h8M11 5h8M11 8h6M1 12h18M1 15h12" /></> },
  { value: "right", label: "Right, text wraps", glyph: <><rect x="11" y="1" width="8" height="8" rx="1" /><path d="M1 2h8M1 5h8M1 8h6M1 12h18M1 15h12" /></> },
];
const SIZES: Array<{ value: ImageSize; label: string }> = [
  { value: "small", label: "S" },
  { value: "medium", label: "M" },
  { value: "large", label: "L" },
];

function ImageView(props: NodeViewProps) {
  const { a, set, complete, frame } = useAtom("image", props);
  const layout = (a.layout as ImageLayout | null) ?? "full";
  const size = (a.size as ImageSize | null) ?? "medium";
  const chip = (on: boolean) =>
    `rounded-[var(--radius)] border px-1.5 py-1 ${on ? "border-accent bg-accent/10 text-accent" : "border-hairline text-muted hover:text-text"}`;

  return (
    <Frame label="Image" incomplete={complete ? (a.alt ? undefined : "needs alt text") : "needs an image"} {...frame}>
      <ImageField
        id={`img-${props.getPos?.() ?? "x"}`}
        name="__block_image"
        defaultValue={String(a.url ?? "")}
        onValueChange={(url) => set({ url })}
      />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div role="group" aria-label="Image position" className="flex gap-1">
          {LAYOUTS.map((l) => (
            <button
              key={l.value}
              type="button"
              title={l.label}
              aria-label={l.label}
              aria-pressed={layout === l.value}
              onClick={() => set({ layout: l.value === "full" ? null : l.value })}
              className={chip(layout === l.value)}
            >
              <svg viewBox="0 0 20 16" className="h-4 w-5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                {l.glyph}
              </svg>
            </button>
          ))}
        </div>
        {layout !== "full" && (
          <div role="group" aria-label="Image size" className="flex gap-1">
            {SIZES.map((sz) => (
              <button
                key={sz.value}
                type="button"
                aria-label={`Size ${sz.value}`}
                aria-pressed={size === sz.value}
                onClick={() => set({ size: sz.value === "medium" ? null : sz.value })}
                className={`${chip(size === sz.value)} min-w-7 font-mono text-[11px]`}
              >
                {sz.label}
              </button>
            ))}
          </div>
        )}
        <span className="font-mono text-[10px] uppercase tracking-widest text-muted">
          {LAYOUTS.find((l) => l.value === layout)?.label}
        </span>
      </div>
      <Text label="Alt text: what the image shows (required)" value={a.alt} onChange={(alt) => set({ alt })} />
      <Text label="Caption (optional)" value={a.caption} onChange={(caption) => set({ caption })} />
    </Frame>
  );
}

function VideoView(props: NodeViewProps) {
  const { a, set, complete, frame } = useAtom("video", props);
  const url = String(a.url ?? "");
  const bad = url.trim() !== "" && !normalizeVideoUrl(url);
  return (
    <Frame label="Video" incomplete={!complete ? "needs a link" : bad ? "link not recognised" : undefined} {...frame}>
      <Text label="YouTube, Vimeo or .mp4 link" value={a.url} onChange={(v) => set({ url: v })} placeholder="https://youtu.be/…" mono />
      <Text label="Caption (optional)" value={a.caption} onChange={(caption) => set({ caption })} />
    </Frame>
  );
}

function GitHubView(props: NodeViewProps) {
  const { a, set, complete, frame } = useAtom("github", props);
  return (
    <Frame label="GitHub repo" incomplete={complete ? undefined : "needs a repo"} {...frame}>
      <Text label="Repository (owner/name, or its URL)" value={a.repo} onChange={(repo) => set({ repo })} placeholder="owner/name" mono />
      <Text label="Note (optional; replaces the repo's own description)" value={a.note} onChange={(note) => set({ note })} />
    </Frame>
  );
}

function LinkView(props: NodeViewProps) {
  const { a, set, complete, frame } = useAtom("link", props);
  return (
    <Frame label="Link card" incomplete={complete ? undefined : "needs a URL"} {...frame}>
      <Text label="URL" value={a.url} onChange={(url) => set({ url })} placeholder="https://…" mono />
      <Text label="Title" value={a.title} onChange={(title) => set({ title })} />
      <Text label="Description (optional)" value={a.description} onChange={(description) => set({ description })} />
    </Frame>
  );
}

function CalloutView(props: NodeViewProps) {
  const { a, set, complete, frame } = useAtom("callout", props);
  return (
    <Frame label="Callout" tone="callout" incomplete={complete ? undefined : "empty"} {...frame}>
      <div className="flex gap-2">
        <label className="w-36 shrink-0">
          <span className={fieldLabel}>Kind</span>
          <select value={String(a.tone ?? "note")} onChange={(e) => set({ tone: e.target.value })} className={input}>
            <option value="note">Note</option>
            <option value="warning">Watch out</option>
            <option value="success">Result</option>
          </select>
        </label>
        <label className="block flex-1">
          <span className={fieldLabel}>Text: **bold**, *italic*, `code`, [links](https://…)</span>
          <textarea
            rows={2}
            value={String(a.text ?? "")}
            onChange={(e) => set({ text: e.target.value })}
            className={`${input} resize-y`}
          />
        </label>
      </div>
    </Frame>
  );
}

function StepsView(props: NodeViewProps) {
  const { a, set, complete, frame } = useAtom("steps", props);
  const steps = (Array.isArray(a.steps) ? a.steps : []) as Array<{ title: string; body: string }>;
  const put = (next: typeof steps) => set({ steps: next });

  return (
    <Frame label="Steps" incomplete={complete ? undefined : "empty"} {...frame}>
      <ol className="space-y-3">
        {steps.map((step, i) => (
          <li key={i} className="flex gap-3">
            <span className="mt-6 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-accent/40 font-mono text-xs text-accent">
              {i + 1}
            </span>
            <div className="min-w-0 flex-1 space-y-1.5">
              <Text label="Step" value={step.title} onChange={(title) => put(steps.map((s, j) => (j === i ? { ...s, title } : s)))} />
              <textarea
                rows={2}
                value={step.body}
                aria-label={`Step ${i + 1} details`}
                placeholder="What to do. Inline markdown works."
                onChange={(e) => put(steps.map((s, j) => (j === i ? { ...s, body: e.target.value } : s)))}
                className={`${input} resize-y`}
              />
            </div>
            <button
              type="button"
              onClick={() => put(steps.filter((_, j) => j !== i))}
              disabled={steps.length === 1}
              className="mt-6 self-start font-mono text-[10px] uppercase tracking-widest text-muted hover:text-danger disabled:opacity-30"
            >
              ✕
            </button>
          </li>
        ))}
      </ol>
      <button
        type="button"
        onClick={() => put([...steps, { title: "", body: "" }])}
        className="font-mono text-[11px] uppercase tracking-widest text-accent hover:underline"
      >
        + add step
      </button>
    </Frame>
  );
}

function EmbedView(props: NodeViewProps) {
  const { a, set, complete, frame } = useAtom("embed", props);
  return (
    <Frame label="Embed" incomplete={complete ? undefined : "needs a URL"} {...frame}>
      <Text label="Page to embed (iframe URL)" value={a.url} onChange={(url) => set({ url })} placeholder="https://…" mono />
      <div className="flex gap-2">
        <div className="flex-1">
          <Text label="Title, read out by screen readers" value={a.title} onChange={(title) => set({ title })} />
        </div>
        <div className="w-32">
          <Text
            label="Height (px)"
            value={a.height ?? ""}
            onChange={(v) => set({ height: v.trim() ? Number(v.replace(/\D/g, "")) || null : null })}
            placeholder="460"
            mono
          />
        </div>
      </div>
    </Frame>
  );
}

const VIEWS: Record<Kind, (p: NodeViewProps) => ReactNode> = {
  image: ImageView,
  video: VideoView,
  github: GitHubView,
  link: LinkView,
  callout: CalloutView,
  steps: StepsView,
  embed: EmbedView,
};

/**
 * One atom node per block type. Attributes round-trip through data-* JSON so
 * copying a block and pasting it elsewhere in the post keeps its fields.
 */
function atomNode(kind: Kind) {
  const defaults = EMPTY_ATOMS[kind] as Record<string, unknown>;
  const keys = Object.keys(defaults).filter((k) => k !== "type");
  // Optional fields have no default in EMPTY_ATOMS but still need an attribute.
  const optional: Record<Kind, string[]> = {
    image: ["caption", "layout", "size"],
    video: ["caption"],
    github: ["note"],
    link: ["description"],
    callout: [],
    steps: [],
    embed: ["height"],
  };

  return Node.create({
    name: ATOM_NODES[kind],
    group: "block",
    atom: true,
    draggable: true,
    selectable: true,

    addAttributes() {
      return Object.fromEntries(
        [...keys, ...optional[kind]].map((k) => [
          k,
          {
            default: defaults[k] ?? null,
            parseHTML: (el: HTMLElement) => {
              const raw = el.getAttribute(`data-${k}`);
              if (raw == null) return defaults[k] ?? null;
              try {
                return JSON.parse(raw);
              } catch {
                return raw;
              }
            },
            renderHTML: (attrs: Record<string, unknown>) =>
              attrs[k] == null ? {} : { [`data-${k}`]: JSON.stringify(attrs[k]) },
          },
        ]),
      );
    },

    parseHTML() {
      return [{ tag: `div[data-block="${kind}"]` }];
    },

    renderHTML({ HTMLAttributes }) {
      return ["div", mergeAttributes(HTMLAttributes, { "data-block": kind })];
    },

    addNodeView() {
      return ReactNodeViewRenderer(VIEWS[kind], {
        // On the node's outer element, the document's own child, because a
        // float only wraps the paragraphs after it if it is their sibling.
        // Re-run on every update, so changing the layout moves it at once.
        // Both always sent: Tiptap only ever sets these, never removes them,
        // so "full" has to be said for a float to be undone.
        attrs: ({ node }): Record<string, string> =>
          kind === "image"
            ? { "data-layout": String(node.attrs.layout ?? "full"), "data-size": String(node.attrs.size ?? "medium") }
            : {},
      });
    },
  });
}

export const ATOM_EXTENSIONS = (Object.keys(ATOM_NODES) as Kind[]).map(atomNode);

const LANGUAGES = ["text", "python", "typescript", "javascript", "tsx", "bash", "sql", "json", "yaml", "go", "rust", "java", "c", "cpp", "html", "css", "mermaid", "table"];

function CodeView({ node, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const language = String(node.attrs.language ?? "");
  return (
    <NodeViewWrapper
      className={`not-prose my-4 overflow-hidden rounded-[var(--radius)] border ${
        selected ? "border-accent" : "border-hairline"
      } bg-surface`}
    >
      <div contentEditable={false} className="flex items-center gap-2 border-b border-hairline px-2.5 py-1.5">
        <span data-drag-handle className="cursor-grab select-none font-mono text-xs text-muted" aria-hidden="true">
          ⠿
        </span>
        <input
          list="post-editor-languages"
          value={language}
          onChange={(e) => updateAttributes({ language: e.target.value.trim().toLowerCase() || null })}
          placeholder="language"
          aria-label="Code language"
          className="w-28 rounded-[var(--radius)] border border-hairline bg-bg px-2 py-0.5 font-mono text-[11px] outline-none focus:border-accent"
        />
        {language === "mermaid" || language === "table" ? (
          <span className="font-mono text-[10px] uppercase tracking-widest text-accent">
            {language === "mermaid" ? "diagram" : "table"} · drawn below
          </span>
        ) : (
          <input
            value={String(node.attrs.filename ?? "")}
            onChange={(e) => updateAttributes({ filename: e.target.value || null })}
            placeholder="filename (optional)"
            aria-label="File name"
            className="w-44 rounded-[var(--radius)] border border-hairline bg-bg px-2 py-0.5 font-mono text-[11px] outline-none focus:border-accent"
          />
        )}
        <button
          type="button"
          onClick={deleteNode}
          className="ml-auto font-mono text-[10px] uppercase tracking-widest text-muted hover:text-danger"
        >
          remove
        </button>
        <datalist id="post-editor-languages">
          {LANGUAGES.map((l) => (
            <option key={l} value={l} />
          ))}
        </datalist>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[0.8125rem] leading-relaxed">
        <NodeViewContent<"code"> as="code" />
      </pre>
      {language === "mermaid" && <DiagramPreview code={node.textContent} />}
      {language === "table" && <TablePreview code={node.textContent} />}
    </NodeViewWrapper>
  );
}

/** The table rendered under its markdown, as the page will show it. */
function TablePreview({ code }: { code: string }) {
  const table = parseTable(code.split("\n").map((l) => l.trim()).filter(Boolean));
  return (
    <div contentEditable={false} className="border-t border-hairline bg-bg p-3">
      <span className="mb-2 block font-mono text-[10px] uppercase tracking-widest text-muted">Table</span>
      {table ? (
        <TableView table={table} />
      ) : (
        <p className="font-mono text-[11px] text-muted">
          Can&apos;t draw this yet: a table needs a header row, then a row like |---|---|
        </p>
      )}
    </div>
  );
}

/**
 * The diagram drawn under its source while it's written. Waits for a pause
 * in typing: mermaid redraws the whole diagram, and half a line of syntax
 * doesn't parse anyway.
 */
function DiagramPreview({ code }: { code: string }) {
  const [settled, setSettled] = useState(code);
  useEffect(() => {
    const t = setTimeout(() => setSettled(code), 400);
    return () => clearTimeout(t);
  }, [code]);

  return (
    <div contentEditable={false} className="border-t border-hairline bg-bg p-3">
      <span className="mb-2 block font-mono text-[10px] uppercase tracking-widest text-muted">Diagram</span>
      {settled.trim() ? (
        <Mermaid code={settled} invalid="note" />
      ) : (
        <p className="font-mono text-[11px] text-muted">Write the diagram above, e.g. graph TD; A --&gt; B</p>
      )}
    </div>
  );
}

/** The code block, with a filename and an editable language in its header. */
export const CodeBlockWithFile = CodeBlock.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      filename: {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute("data-filename"),
        renderHTML: (attrs: Record<string, unknown>) =>
          attrs.filename ? { "data-filename": String(attrs.filename) } : {},
      },
    };
  },
  addNodeView() {
    return ReactNodeViewRenderer(CodeView);
  },
});
