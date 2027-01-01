/*
  The inline markdown that text blocks allow: bold, italic, inline code and
  links, plus backslash escapes.

  One tokenizer, used by the renderer (components/blocks/inline-markdown.tsx)
  and by the admin's rich text editor when it converts to and from blocks.
  Two parsers would disagree about an edge case, and the editor would then
  show something the page doesn't.

  Escapes exist because of the editor. Someone typing `snake_case_name` or
  `2 * 3 * 4` into a rich text field means the characters literally, and
  without a way to say so the underscores would come out as italics. The
  editor writes `\_` for those and the renderer prints the bare character.
*/

export type InlineToken =
  | { kind: "text"; text: string }
  | { kind: "code"; text: string }
  | { kind: "link"; text: string; href: string }
  | { kind: "bold"; text: string }
  | { kind: "italic"; text: string };

/** Characters that can be escaped with a backslash. */
export const ESCAPABLE = /[\\`*_[\]]/g;

// Ordered by precedence: escapes, then code, so `**not bold**` inside
// backticks stays literal.
const PATTERN =
  /(\\[\\`*_[\]])|(`[^`]+`)|(\[[^\]]+\]\([^)\s]+\))|(\*\*[^*]+\*\*)|(\*[^*]+\*)|(_[^_]+_)/g;

const unescape = (s: string) => s.replace(/\\([\\`*_[\]])/g, "$1");

export function tokenizeInline(markdown: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  const pushText = (text: string) => {
    if (!text) return;
    const last = tokens[tokens.length - 1];
    if (last?.kind === "text") last.text += text;
    else tokens.push({ kind: "text", text });
  };

  let cursor = 0;
  for (const match of markdown.matchAll(PATTERN)) {
    const start = match.index ?? 0;
    if (start > cursor) pushText(markdown.slice(cursor, start));
    cursor = start + match[0].length;

    const [segment, escaped, code, link, bold] = match;
    if (escaped) pushText(segment.slice(1));
    else if (code) tokens.push({ kind: "code", text: segment.slice(1, -1) });
    else if (link) {
      const m = segment.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      if (m) tokens.push({ kind: "link", text: unescape(m[1]), href: m[2] });
      else pushText(segment);
    } else if (bold) tokens.push({ kind: "bold", text: unescape(segment.slice(2, -2)) });
    else tokens.push({ kind: "italic", text: unescape(segment.slice(1, -1)) });
  }
  if (cursor < markdown.length) pushText(markdown.slice(cursor));

  return tokens;
}

/** Plain text with the markup removed, for reading time, SEO and retrieval. */
export function inlineToPlain(markdown: string): string {
  return tokenizeInline(markdown)
    .map((t) => t.text)
    .join("");
}

export function escapeInline(text: string): string {
  return text.replace(ESCAPABLE, (c) => `\\${c}`);
}
