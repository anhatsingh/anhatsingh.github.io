import type { Block } from "./blocks";
import { splitProse } from "./prose";

/*
  Headings as addresses: the id each one renders with, and the table of
  contents built from the same ids, so a link in one always lands on the other.

  The id comes from the text alone, not its position, so a link shared today
  still works after a paragraph is added above the heading. Two headings with
  the same text would share an id; the TOC keeps the first, and the page's
  second copy still reads fine, it just isn't separately linkable.
*/
export function headingId(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[`*_~[\]()]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "section"
  );
}

export interface TocEntry {
  id: string;
  text: string;
  level: 2 | 3;
}

export function tableOfContents(blocks: Block[]): TocEntry[] {
  const out: TocEntry[] = [];
  const seen = new Set<string>();
  const push = (text: string, level: 2 | 3) => {
    const id = headingId(text);
    if (seen.has(id)) return;
    seen.add(id);
    out.push({ id, text: text.replace(/[`*_]/g, ""), level });
  };
  for (const b of blocks) {
    if (b.type === "heading") push(b.text, b.level === 2 ? 2 : 3);
    else if (b.type === "text" && /^#{2,4}\s/m.test(b.markdown)) {
      for (const c of splitProse(b.markdown)) if (c.kind === "sub") push(c.text, 3);
    }
  }
  return out;
}
