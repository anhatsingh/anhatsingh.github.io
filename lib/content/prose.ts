/*
  A text block is a document, not a sentence.

  It was rendered as a single <p> with inline markdown, so every paragraph
  break inside it was thrown away and a full write-up arrived as one
  unbroken wall. Bullets fared worse: a line starting "- " rendered as a
  hyphen mid-paragraph.

  Blocks are authored in the admin as structured JSON, but the text within one
  is written as prose — which means blank lines and list markers, because that
  is how people write. This reads them.
*/
export type Chunk =
  | { kind: "p"; text: string }
  | ({ kind: "list" } & ListChunk)
  | { kind: "quote"; text: string }
  | { kind: "sub"; text: string }
  | { kind: "code"; language: string; code: string }
  | { kind: "mermaid"; code: string }
  | ({ kind: "table" } & TableChunk);

/*
  A GitHub-style table: a header row, a separator row of dashes (colons set
  the alignment), then the body. `source` keeps the markdown as written, so
  the editor can hand it back unchanged.
*/
export type TableAlign = "left" | "center" | "right" | null;
export interface TableChunk {
  header: string[];
  align: TableAlign[];
  rows: string[][];
  source: string;
}

/*
  A list, possibly nested. Written as markdown, a deeper level is simply a
  more indented marker line ("- a" then "  - b"); each level keeps its own
  kind, so a bulleted list can hold a numbered one.
*/
export interface ListChunk {
  ordered: boolean;
  items: ListItem[];
}
export interface ListItem {
  text: string;
  children?: ListChunk;
}

export function splitProse(markdown: string): Chunk[] {
  const chunks: Chunk[] = [];

  /*
    Fences come out first, before anything is split on blank lines.

    A diagram or a code sample contains blank lines of its own, and splitting
    on them first tears it into fragments that then parse as paragraphs — which
    is how a mermaid flowchart ended up on the page as several lines of literal
    "A[Prescription Data] --> B[Physician Data]".
  */
  const segments: Array<{ fence: false; text: string } | { fence: true; language: string; code: string }> = [];
  const FENCE = /^```([\w-]*)\n([\s\S]*?)^```[ \t]*$/gm;

  let cursor = 0;
  for (const match of markdown.matchAll(FENCE)) {
    const at = match.index ?? 0;
    if (at > cursor) segments.push({ fence: false, text: markdown.slice(cursor, at) });
    segments.push({ fence: true, language: (match[1] || "text").toLowerCase(), code: match[2].replace(/\n$/, "") });
    cursor = at + match[0].length;
  }
  segments.push({ fence: false, text: markdown.slice(cursor) });

  for (const segment of segments) {
    if (segment.fence) {
      chunks.push(
        segment.language === "mermaid"
          ? { kind: "mermaid", code: segment.code }
          : { kind: "code", language: segment.language, code: segment.code },
      );
      continue;
    }
    chunks.push(...splitPlain(segment.text));
  }

  return chunks;
}

/** The prose between fences. */
function splitPlain(markdown: string): Chunk[] {
  const chunks: Chunk[] = [];

  for (const paragraph of markdown.split(/\n\s*\n/)) {
    const raw = paragraph.split("\n").filter((l) => l.trim());
    const lines = raw.map((l) => l.trim());
    if (!lines.length) continue;

    // Every line a marker line, at whatever depth: that's a list. Indentation
    // is read rather than trimmed away, because it's what nests the items.
    if (lines.every((l) => LIST_MARKER.test(l))) {
      chunks.push({ kind: "list", ...parseList(raw) });
      continue;
    }

    const table = parseTable(lines);
    if (table) {
      chunks.push({ kind: "table", ...table });
      continue;
    }

    if (lines.every((l) => l.startsWith(">"))) {
      chunks.push({ kind: "quote", text: lines.map((l) => l.replace(/^>\s?/, "")).join(" ") });
      continue;
    }

    /*
      A ### inside a text block is a sub-heading somebody wrote in prose. The
      heading BLOCK type exists, but nobody drafting a paragraph stops to
      create one, and rendering the hashes literally is the worse outcome.
    */
    const heading = /^#{2,4}\s+(.*)$/.exec(lines[0]);
    if (heading && lines.length === 1) {
      chunks.push({ kind: "sub", text: heading[1] });
      continue;
    }

    chunks.push({ kind: "p", text: lines.join(" ") });
  }

  return chunks;
}

const LIST_MARKER = /^([-*•]|\d+[.)])\s+/;

/** Leading whitespace as a width, a tab counting as four spaces. */
function indentOf(line: string): number {
  const lead = /^[ \t]*/.exec(line)?.[0] ?? "";
  return lead.replace(/\t/g, "    ").length;
}

/**
 * Marker lines → a list tree. A line indented further than the one before
 * it opens a list inside that item; a line indented less closes levels until
 * one is at or below its own indent. How far a level is indented doesn't
 * matter, only that it's further than its parent's.
 */
export function parseList(lines: string[]): ListChunk {
  const entries = lines.map((line) => {
    const text = line.trim();
    return {
      indent: indentOf(line),
      ordered: /^\d/.test(text),
      text: text.replace(LIST_MARKER, ""),
    };
  });

  const root: ListChunk = { ordered: entries[0].ordered, items: [] };
  const stack: Array<{ indent: number; list: ListChunk }> = [{ indent: entries[0].indent, list: root }];

  for (const entry of entries) {
    while (stack.length > 1 && entry.indent < stack[stack.length - 1].indent) stack.pop();
    const top = stack[stack.length - 1];
    const parent = top.list.items[top.list.items.length - 1];

    if (entry.indent > top.indent && parent) {
      parent.children ??= { ordered: entry.ordered, items: [] };
      stack.push({ indent: entry.indent, list: parent.children });
    }
    stack[stack.length - 1].list.items.push({ text: entry.text });
  }

  return root;
}

const TABLE_SEPARATOR = /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/;

/** Cells of one table row. A pipe escaped as \| stays in the cell. */
function tableCells(line: string): string[] {
  const inner = line.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "");
  return inner.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
}

/**
 * Lines → a table, or null if they aren't one. Needs a header that starts
 * with a pipe and a separator row under it; body rows are padded or cut to
 * the header's width, as GitHub renders them.
 */
export function parseTable(lines: string[]): TableChunk | null {
  if (lines.length < 2 || !lines.every((l) => l.startsWith("|")) || !TABLE_SEPARATOR.test(lines[1])) return null;
  const header = tableCells(lines[0]);
  const align = tableCells(lines[1]).map((c): TableAlign =>
    c.startsWith(":") && c.endsWith(":") ? "center" : c.endsWith(":") ? "right" : c.startsWith(":") ? "left" : null,
  );
  if (align.length !== header.length) return null;
  const rows = lines.slice(2).map((l) => {
    const cells = tableCells(l).slice(0, header.length);
    while (cells.length < header.length) cells.push("");
    return cells;
  });
  return { header, align, rows, source: lines.join("\n") };
}
