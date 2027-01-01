import { NextResponse } from "next/server";
import { getBlogEntries } from "@/lib/content/entities";
import { getWritingBodies } from "@/lib/content";
import { blocksToPlainText } from "@/lib/content/blocks";

/*
  Keyword search inside post bodies, for the /blog search box.

  The grid's own filter only sees titles, summaries, headings and tags, which
  is what fits in the page. Bodies are around a megabyte together, so they
  stay on the server and the box asks here once the query is three letters
  long. Every word has to appear in the post; the snippet is the sentence
  around the first one, for the card to show why it matched.
*/
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").toLowerCase().trim().slice(0, 100);
  const words = q.split(/\s+/).filter((w) => w.length >= 2);
  if (!words.length || q.length < 3) return NextResponse.json({ results: [] });

  const [bodies, entries] = await Promise.all([getWritingBodies(), getBlogEntries()]);
  const listed = new Set(entries.filter((e) => e.type === "posts").map((e) => e.slug));

  const results: Array<{ slug: string; snippet: string }> = [];
  for (const [slug, body] of Object.entries(bodies)) {
    if (!listed.has(slug)) continue;
    const w = { slug, body };
    // Prose only: diagrams and code samples would match on node ids and keywords.
    const prose = w.body.map((b) =>
      b.type === "text" ? { ...b, markdown: b.markdown.replace(/```[\s\S]*?```/g, " ") } : b,
    );
    const text = blocksToPlainText(prose).replace(/\s+/g, " ");
    const lower = text.toLowerCase();
    if (!words.every((word) => lower.includes(word))) continue;
    const at = lower.indexOf(words[0]);
    const sentence = lower.lastIndexOf(". ", at - 1);
    const start = Math.max(sentence < 0 ? 0 : sentence + 2, at - 110);
    const end = Math.min(text.length, at + 150);
    results.push({
      slug: w.slug,
      snippet: `${start > 0 ? "…" : ""}${text.slice(start, end).trim()}${end < text.length ? "…" : ""}`,
    });
  }

  return NextResponse.json(
    { results },
    { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600" } },
  );
}
