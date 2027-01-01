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
  | { kind: "list"; ordered: boolean; items: string[] }
  | { kind: "quote"; text: string }
  | { kind: "sub"; text: string }
  | { kind: "code"; language: string; code: string }
  | { kind: "mermaid"; code: string };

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
    const lines = paragraph.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;

    const bulleted = lines.every((l) => /^[-*•]\s+/.test(l));
    const numbered = lines.every((l) => /^\d+[.)]\s+/.test(l));

    if (bulleted || numbered) {
      chunks.push({
        kind: "list",
        ordered: numbered,
        items: lines.map((l) => l.replace(/^([-*•]|\d+[.)])\s+/, "")),
      });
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
