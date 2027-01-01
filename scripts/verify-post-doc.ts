/*
  Guards the conversion between stored blocks and the post editor's rich
  text document (lib/admin/post-doc.ts).

  The failure it exists for is silent loss: open a post in the editor, press
  Save without touching anything, and a code block, a link or a list has
  changed. So every block type is round-tripped, and so is the inline markup
  the editor produces.

  Run: npx tsx scripts/verify-post-doc.ts
*/

import { blocksToDoc, docToBlocks, inlineToMarkdown, type DocNode } from "../lib/admin/post-doc";
import { blocksToPlainText, parseBlocks, type Block } from "../lib/content/blocks";
import { splitProse } from "../lib/content/prose";
import { tokenizeInline } from "../lib/content/inline";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures++;
  console.log(`  [${ok ? "PASS" : "FAIL"}] ${label}${detail ? ` — ${detail}` : ""}`);
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const roundTrip = (blocks: Block[]) => docToBlocks(blocksToDoc(blocks));

console.log("\nround trip, block by block");
const every: Block[] = [
  { type: "text", markdown: "A **bold** claim, an *aside*, some `code` and a [link](https://example.com)." },
  { type: "heading", level: 2, text: "Setup" },
  { type: "heading", level: 3, text: "Details" },
  { type: "code", language: "python", code: "print('hi')\n\nprint('there')", filename: "eval.py" },
  { type: "code", language: "ts", code: "const x = 1;" },
  { type: "image", url: "https://example.com/a.png", alt: "A chart", caption: "Recall over time" },
  { type: "video", url: "https://youtu.be/abc", caption: "Demo" },
  { type: "github", repo: "owner/name", note: "The harness" },
  { type: "link", url: "https://example.com", title: "Example", description: "Somewhere" },
  { type: "callout", tone: "warning", text: "Mind the **gap**." },
  { type: "steps", steps: [{ title: "Install", body: "Run `npm i`." }, { title: "Go", body: "Done." }] },
  { type: "embed", url: "https://example.com/demo", title: "Demo", height: 500 },
];
for (const block of every) {
  const out = roundTrip([block]);
  check(`${block.type}${"level" in block ? ` h${block.level}` : ""} survives`, same(out, [block]), JSON.stringify(out));
}
check("all of them together survive, in order", same(roundTrip(every), every));

console.log("\nprose inside a text block");
const prose: Block = {
  type: "text",
  markdown: "First paragraph.\n\n- one\n- two\n\n1. first\n2. second\n\n> A quote.\n\nLast paragraph.",
};
check("paragraphs, lists and quotes stay one text block", same(roundTrip([prose]), [prose]), JSON.stringify(roundTrip([prose])));

const between: Block = { type: "text", markdown: "Before.\n\n```mermaid\ngraph TD\nA-->B\n```\n\nAfter." };
check("a mermaid fence stays a fence in its text block", same(roundTrip([between]), [between]), JSON.stringify(roundTrip([between])));

console.log("\ninline markup the editor writes");
const t = (text: string, marks: string[] = []): DocNode => ({
  type: "text",
  text,
  ...(marks.length ? { marks: marks.map((type) => ({ type })) } : {}),
});
check("underscores in plain text are escaped", inlineToMarkdown([t("snake_case_name")]) === "snake\\_case\\_name");
check(
  "…and render as underscores, not italics",
  same(tokenizeInline(inlineToMarkdown([t("snake_case_name")])), [{ kind: "text", text: "snake_case_name" }]),
);
check("asterisks in plain text survive", tokenizeInline(inlineToMarkdown([t("2 * 3 * 4")]))[0]?.text === "2 * 3 * 4");
check("adjacent bold runs merge", inlineToMarkdown([t("one ", ["bold"]), t("two", ["bold", "italic"])]) === "**one two**");
check("edge spaces stay outside the markers", inlineToMarkdown([t("a"), t(" bold ", ["bold"]), t("b")]) === "a **bold** b");
check(
  "a link keeps its href",
  inlineToMarkdown([{ type: "text", text: "docs", marks: [{ type: "link", attrs: { href: "https://x.dev" } }] }]) ===
    "[docs](https://x.dev)",
);
check("plain text drops escapes", blocksToPlainText([{ type: "text", markdown: "snake\\_case" }]) === "snake_case");

console.log("\nblank and edge cases");
check("an empty body becomes one empty paragraph", same(blocksToDoc([]), { type: "doc", content: [{ type: "paragraph" }] }));
check("an empty document saves as no blocks", docToBlocks({ type: "doc", content: [{ type: "paragraph" }] }).length === 0);
check(
  "a blank image block is dropped, not saved broken",
  docToBlocks({ type: "doc", content: [{ type: "imageBlock", attrs: { url: "", alt: "" } }] }).length === 0,
);
check(
  "a nested list keeps its nesting",
  same(
    docToBlocks({
      type: "doc",
      content: [
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                { type: "paragraph", content: [t("outer")] },
                { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [t("inner")] }] }] },
              ],
            },
          ],
        },
      ],
    }),
    [{ type: "text", markdown: "- outer\n  - inner" }],
  ),
);

console.log("\nnested lists");
const nested: Block = {
  type: "text",
  markdown: [
    "- For each store:",
    "  - Start a worker",
    "  - Store the request ids",
    "    1. first detail",
    "    2. second detail",
    "- Every 5 minutes:",
    "  - Check the table",
    "- Plain again",
  ].join("\n"),
};
check("three levels, mixed kinds, round-trip unchanged", same(roundTrip([nested]), [nested]), JSON.stringify(roundTrip([nested])));
const numberedOuter: Block = { type: "text", markdown: "1. One\n   - sub a\n   - sub b\n2. Two" };
check("bullets inside a numbered list", same(roundTrip([numberedOuter]), [numberedOuter]), JSON.stringify(roundTrip([numberedOuter])));
const list = splitProse("- a\n    - b\n  - c\n- d")[0];
check(
  "any deeper indent nests, and a shallower one steps back",
  list.kind === "list" &&
    list.items.length === 2 &&
    list.items[0].children?.items.map((i) => i.text).join() === "b,c" &&
    list.items[1].text === "d",
  JSON.stringify(list),
);
const tabbed = splitProse("- a\n\t- b")[0];
check("a tab indents", tabbed.kind === "list" && tabbed.items[0].children?.items[0].text === "b");
check("a flat list stays flat", same(roundTrip([{ type: "text", markdown: "- a\n- b" }]), [{ type: "text", markdown: "- a\n- b" }]));
check(
  "nested items survive into plain text for search",
  blocksToPlainText([nested]).includes("Store the request ids") && blocksToPlainText([nested]).includes("second detail"),
);

console.log("\nimage layout");
for (const img of [
  { type: "image", url: "https://e.com/a.png", alt: "A", layout: "left", size: "small" },
  { type: "image", url: "https://e.com/a.png", alt: "A", layout: "right" },
  { type: "image", url: "https://e.com/a.png", alt: "A", caption: "c", layout: "center", size: "large" },
] as Block[]) {
  check(`${(img as { layout: string }).layout} round-trips`, same(roundTrip([img]), [img]), JSON.stringify(roundTrip([img])));
}
check(
  "defaults aren't written: full width drops its size, medium is implied",
  same(
    docToBlocks({ type: "doc", content: [{ type: "imageBlock", attrs: { url: "https://e.com/a.png", alt: "A", layout: "full", size: "large" } }] }),
    [{ type: "image", url: "https://e.com/a.png", alt: "A" }],
  ) &&
    same(
      docToBlocks({ type: "doc", content: [{ type: "imageBlock", attrs: { url: "https://e.com/a.png", alt: "A", layout: "left", size: "medium" } }] }),
      [{ type: "image", url: "https://e.com/a.png", alt: "A", layout: "left" }],
    ),
);
const unknown = parseBlocks([{ type: "image", url: "https://e.com/a.png", alt: "A", layout: "diagonal", size: "huge" }]);
check("an unknown layout keeps the image, full width", unknown.length === 1 && unknown[0].type === "image" && !unknown[0].layout && !unknown[0].size, JSON.stringify(unknown));

console.log("\nmermaid");
const diagram: Block = { type: "text", markdown: "Before.\n\n```mermaid\ngraph TD\n  A --> B\n```\n\nAfter." };
check("a diagram between paragraphs round-trips", same(roundTrip([diagram]), [diagram]), JSON.stringify(roundTrip([diagram])));

console.log("\ntables");
const tableMd = "| Zitadel owns | DV-Auth owns |\n|---|:---:|\n| passwords | `grants` |\n| a \\| b | c |";
const tableBlock: Block = { type: "text", markdown: `Who owns what:\n\n${tableMd}\n\nAfter.` };
const tchunks = splitProse(tableMd);
check(
  "a markdown table parses with header, alignment and escaped pipes",
  tchunks.length === 1 && tchunks[0].kind === "table" && tchunks[0].header[1] === "DV-Auth owns" &&
    tchunks[0].align[1] === "center" && tchunks[0].rows[1][0] === "a | b",
  JSON.stringify(tchunks),
);
check("a table between paragraphs round-trips through the editor", same(roundTrip([tableBlock]), [tableBlock]), JSON.stringify(roundTrip([tableBlock])));
check("pipes without a separator row stay a paragraph", splitProse("| a |\n| b |")[0].kind === "p");

console.log(failures ? `\n${failures} check(s) failed.` : "\nAll post-doc checks passed.");
process.exit(failures ? 1 : 0);
