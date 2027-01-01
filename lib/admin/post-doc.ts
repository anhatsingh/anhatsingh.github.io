import type { Block } from "@/lib/content/blocks";
import { escapeInline, tokenizeInline } from "@/lib/content/inline";
import { splitProse, type ListChunk } from "@/lib/content/prose";

/*
  BLOCKS <-> RICH TEXT
  ====================
  The post editor is a rich text editor (Tiptap), but what gets stored is
  still the block list every page, the chatbot and retrieval already read.
  This file is the only place the two meet.

  Prose maps onto the `text` block's markdown: consecutive paragraphs, lists
  and quotes are joined into ONE text block, written as the markdown that
  splitProse reads back (blank lines between paragraphs, "- " and "1. " for
  lists, "> " for quotes). Keeping a run of prose as one block keeps it as one
  retrieval chunk. Headings and code become their own blocks, and every other
  block type is an atom node in the editor whose attributes are the block's
  fields, one for one.

  Pure and framework-free, so scripts/verify-post-doc.ts can round-trip it.
*/

/** Tiptap's JSON document shape, declared here so this module needs no Tiptap import. */
export interface DocNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
  text?: string;
}

/** Editor node name for each atom block type. */
export const ATOM_NODES = {
  image: "imageBlock",
  video: "videoBlock",
  github: "githubBlock",
  link: "linkBlock",
  callout: "calloutBlock",
  steps: "stepsBlock",
  embed: "embedBlock",
} as const;

type AtomType = keyof typeof ATOM_NODES;
const ATOM_BY_NODE = Object.fromEntries(
  Object.entries(ATOM_NODES).map(([block, node]) => [node, block]),
) as Record<string, AtomType>;

/** A blank block of each atom type, as the Insert menu adds it. */
export const EMPTY_ATOMS: { [K in AtomType]: Extract<Block, { type: K }> } = {
  image: { type: "image", url: "", alt: "" },
  video: { type: "video", url: "" },
  github: { type: "github", repo: "" },
  link: { type: "link", url: "", title: "" },
  callout: { type: "callout", tone: "note", text: "" },
  steps: { type: "steps", steps: [{ title: "", body: "" }] },
  embed: { type: "embed", url: "", title: "" },
};

/* ---------------------------------------------------------------- to blocks */

const str = (v: unknown) => (typeof v === "string" ? v : "");
const opt = (v: unknown) => (typeof v === "string" && v.trim() ? v : undefined);

/**
 * Inline content → inline markdown.
 *
 * Inline markdown has no nesting: `**[a](b)**` renders as literal text. So a
 * run carrying several marks keeps the strongest one (code, then link, then
 * bold, then italic). It's a real loss, but a small one, and it's better than
 * writing markup the page would print as asterisks.
 */
export function inlineToMarkdown(nodes: DocNode[] = []): string {
  type Run = { kind: "text" | "code" | "link" | "bold" | "italic"; text: string; href?: string };
  const runs: Run[] = [];

  for (const node of nodes) {
    if (node.type === "hardBreak") {
      runs.push({ kind: "text", text: " " });
      continue;
    }
    if (node.type !== "text" || !node.text) continue;

    const marks = new Map((node.marks ?? []).map((m) => [m.type, m]));
    const link = marks.get("link");
    const href = str(link?.attrs?.href);
    const run: Run = marks.has("code")
      ? { kind: "code", text: node.text }
      : link && href
        ? { kind: "link", text: node.text, href }
        : marks.has("bold")
          ? { kind: "bold", text: node.text }
          : marks.has("italic")
            ? { kind: "italic", text: node.text }
            : { kind: "text", text: node.text };

    // Tiptap splits a run wherever any mark changes. Merging neighbours of
    // the same kind avoids writing `**a****b**` for one bold phrase.
    const last = runs[runs.length - 1];
    if (last && last.kind === run.kind && last.href === run.href) last.text += run.text;
    else runs.push(run);
  }

  return runs
    .map((r) => {
      switch (r.kind) {
        case "code":
          // Backticks can't be escaped inside a code span, so drop them.
          return `\`${r.text.replace(/`/g, "")}\``;
        case "link":
          // The label ends at the first "]", escaped or not, so brackets go.
          return `[${escapeInline(r.text.replace(/[[\]]/g, ""))}](${(r.href ?? "").replace(/[\s)]/g, "")})`;
        case "bold":
          return wrap("**", r.text);
        case "italic":
          return wrap("*", r.text);
        default:
          return escapeInline(r.text);
      }
    })
    .join("")
    .replace(/\s+/g, " ");
}

/** Wraps with a marker, keeping edge spaces outside it as markdown expects. */
function wrap(marker: string, text: string): string {
  const inner = text.trim();
  if (!inner) return text;
  const lead = text.slice(0, text.indexOf(inner[0]));
  const trail = text.slice(text.lastIndexOf(inner[inner.length - 1]) + 1);
  // A literal asterisk inside emphasis would end it early, so it goes.
  return `${lead}${marker}${escapeInline(inner.replace(/\*/g, ""))}${marker}${trail}`;
}

function plainText(nodes: DocNode[] = []): string {
  return nodes
    .map((n) => (n.type === "text" ? (n.text ?? "") : n.type === "hardBreak" ? " " : plainText(n.content)))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * A list → marker lines, nested levels indented under their item.
 *
 * Each level is indented to where its parent item's text starts ("- " is two
 * wide, "1. " three), which is what CommonMark expects; splitProse only
 * needs a deeper level to be further in. An item with no text of its own
 * can't be written as a marker line, so its nested items move up to its level.
 */
function listLines(list: DocNode, indent = ""): string[] {
  const out: string[] = [];
  const ordered = list.type === "orderedList";
  let n = 0;

  for (const item of list.content ?? []) {
    const own = (item.content ?? [])
      .filter((c) => c.type === "paragraph")
      .map((p) => inlineToMarkdown(p.content).trim())
      .filter(Boolean)
      .join(" ");
    const marker = ordered ? `${++n}. ` : "- ";
    if (own) out.push(`${indent}${marker}${own}`);
    else if (ordered) n--;

    for (const nested of item.content ?? []) {
      if (nested.type === "bulletList" || nested.type === "orderedList") {
        out.push(...listLines(nested, own ? indent + " ".repeat(marker.length) : indent));
      }
    }
  }
  return out;
}

export function docToBlocks(doc: DocNode): Block[] {
  const blocks: Block[] = [];
  let prose: string[] = [];

  const flush = () => {
    if (prose.length) blocks.push({ type: "text", markdown: prose.join("\n\n") });
    prose = [];
  };

  for (const node of doc.content ?? []) {
    switch (node.type) {
      case "paragraph": {
        const md = inlineToMarkdown(node.content).trim();
        if (md) prose.push(md);
        break;
      }
      case "bulletList":
      case "orderedList": {
        const lines = listLines(node);
        if (lines.length) prose.push(lines.join("\n"));
        break;
      }
      case "blockquote": {
        const lines = (node.content ?? [])
          .map((p) => (p.type === "paragraph" ? inlineToMarkdown(p.content).trim() : plainText(p.content)))
          .filter(Boolean);
        if (lines.length) prose.push(lines.map((l) => `> ${l}`).join("\n"));
        break;
      }
      case "heading": {
        const text = plainText(node.content);
        if (!text) break;
        flush();
        blocks.push({ type: "heading", level: node.attrs?.level === 3 ? 3 : 2, text });
        break;
      }
      case "codeBlock": {
        const code = (node.content ?? []).map((t) => t.text ?? "").join("");
        const language = str(node.attrs?.language).trim().toLowerCase() || "text";
        if (!code.trim()) break;
        // Diagrams only render from a fence inside a text block, so a mermaid
        // code block is written back as one rather than as a code block that
        // would show the diagram's source.
        if (language === "mermaid") {
          prose.push("```mermaid\n" + code.replace(/\n$/, "") + "\n```");
          break;
        }
        // A table is edited as its markdown (with a rendered preview) and
        // written back into the prose as exactly that.
        if (language === "table") {
          prose.push(code.replace(/\n$/, ""));
          break;
        }
        flush();
        blocks.push({ type: "code", language, code, ...(opt(node.attrs?.filename) ? { filename: str(node.attrs?.filename) } : {}) });
        break;
      }
      default: {
        const kind = ATOM_BY_NODE[node.type];
        if (!kind) break;
        const block = atomToBlock(kind, node.attrs ?? {});
        if (block) {
          flush();
          blocks.push(block);
        }
      }
    }
  }

  flush();
  return blocks;
}

/**
 * An atom node's attributes → a block, or null when it's still blank.
 *
 * A half-filled block is dropped rather than saved. An image with no URL or
 * an embed with no address would render as a broken box on the live page,
 * and the editor marks such blocks so it's clear they won't be kept.
 */
export function atomToBlock(kind: AtomType, a: Record<string, unknown>): Block | null {
  switch (kind) {
    case "image": {
      if (!str(a.url).trim()) return null;
      // Defaults aren't written: no layout is full width, no size is medium.
      const layout = a.layout === "center" || a.layout === "left" || a.layout === "right" ? a.layout : undefined;
      const size = layout && (a.size === "small" || a.size === "large") ? a.size : undefined;
      return {
        type: "image",
        url: str(a.url).trim(),
        alt: str(a.alt),
        ...(opt(a.caption) ? { caption: str(a.caption) } : {}),
        ...(layout ? { layout } : {}),
        ...(size ? { size } : {}),
      };
    }
    case "video":
      return str(a.url).trim() ? { type: "video", url: str(a.url).trim(), ...(opt(a.caption) ? { caption: str(a.caption) } : {}) } : null;
    case "github": {
      const repo = str(a.repo).trim().replace(/^https?:\/\/github\.com\//, "").replace(/\/$/, "");
      return repo ? { type: "github", repo, ...(opt(a.note) ? { note: str(a.note) } : {}) } : null;
    }
    case "link":
      return str(a.url).trim() ? { type: "link", url: str(a.url).trim(), title: str(a.title) || str(a.url).trim(), ...(opt(a.description) ? { description: str(a.description) } : {}) } : null;
    case "callout": {
      const tone = a.tone === "warning" || a.tone === "success" ? a.tone : "note";
      return str(a.text).trim() ? { type: "callout", tone, text: str(a.text) } : null;
    }
    case "steps": {
      const steps = (Array.isArray(a.steps) ? a.steps : [])
        .map((s: { title?: unknown; body?: unknown }) => ({ title: str(s?.title), body: str(s?.body) }))
        .filter((s) => s.title.trim() || s.body.trim());
      return steps.length ? { type: "steps", steps } : null;
    }
    case "embed": {
      const height = Number(a.height);
      return str(a.url).trim()
        ? { type: "embed", url: str(a.url).trim(), title: str(a.title) || "Embedded demo", ...(Number.isFinite(height) && height > 0 ? { height } : {}) }
        : null;
    }
  }
}

/* ------------------------------------------------------------------ to doc */

export function markdownToInline(markdown: string): DocNode[] {
  return tokenizeInline(markdown)
    .filter((t) => t.text)
    .map((t): DocNode => {
      switch (t.kind) {
        case "code":
          return { type: "text", text: t.text, marks: [{ type: "code" }] };
        case "link":
          return { type: "text", text: t.text, marks: [{ type: "link", attrs: { href: t.href } }] };
        case "bold":
          return { type: "text", text: t.text, marks: [{ type: "bold" }] };
        case "italic":
          return { type: "text", text: t.text, marks: [{ type: "italic" }] };
        default:
          return { type: "text", text: t.text };
      }
    });
}

const paragraph = (markdown: string): DocNode => {
  const content = markdownToInline(markdown);
  return content.length ? { type: "paragraph", content } : { type: "paragraph" };
};

function listNode(list: ListChunk): DocNode {
  return {
    type: list.ordered ? "orderedList" : "bulletList",
    content: list.items.map((item) => ({
      type: "listItem",
      content: item.children ? [paragraph(item.text), listNode(item.children)] : [paragraph(item.text)],
    })),
  };
}

export function blocksToDoc(blocks: Block[]): DocNode {
  const content: DocNode[] = [];

  for (const block of blocks) {
    switch (block.type) {
      case "text":
        for (const chunk of splitProse(block.markdown)) {
          switch (chunk.kind) {
            case "p":
              content.push(paragraph(chunk.text));
              break;
            case "list":
              content.push(listNode(chunk));
              break;
            case "quote":
              content.push({ type: "blockquote", content: [paragraph(chunk.text)] });
              break;
            case "sub":
              content.push({ type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: chunk.text }] });
              break;
            case "code":
            case "mermaid":
              content.push({
                type: "codeBlock",
                attrs: { language: chunk.kind === "mermaid" ? "mermaid" : chunk.language, filename: null },
                content: chunk.code ? [{ type: "text", text: chunk.code }] : undefined,
              });
              break;
            case "table":
              content.push({
                type: "codeBlock",
                attrs: { language: "table", filename: null },
                content: [{ type: "text", text: chunk.source }],
              });
              break;
          }
        }
        break;
      case "heading":
        content.push({
          type: "heading",
          attrs: { level: block.level },
          content: block.text ? [{ type: "text", text: block.text }] : undefined,
        });
        break;
      case "code":
        content.push({
          type: "codeBlock",
          attrs: { language: block.language, filename: block.filename ?? null },
          content: block.code ? [{ type: "text", text: block.code }] : undefined,
        });
        break;
      default: {
        const { type, ...attrs } = block;
        content.push({ type: ATOM_NODES[type], attrs });
      }
    }
  }

  if (!content.length) content.push({ type: "paragraph" });
  return { type: "doc", content };
}
