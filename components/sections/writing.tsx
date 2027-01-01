"use client";

import Image from "next/image";
import { Highlightable, Section } from "./section";
import { entityPath, itemId, type Writing as WritingItem } from "@/lib/content/types";
import { formatPostDate } from "@/lib/format";

/*
  Writing entries are link cards: title, summary, image. A post hosted here
  opens its own page under /blog; one that lives elsewhere links out.

  Follows the same rules as the /blog index (getBlogEntries): an unlisted post
  isn't shown, and neither is a hosted post with no body yet, which would be
  a card that opens onto nothing.
*/
/** How many posts the homepage shows; the rest are one click away on /blog. */
const HOME_POSTS = 6;

export function Writing({ writing: all }: { writing: WritingItem[] }) {
  const listed = all
    .filter((w) => w.showInBlogList && (w.externalUrl || w.body.length > 0))
    // Featured first, then newest. Undated posts go last rather than first.
    .sort(
      (a, b) =>
        Number(b.featured) - Number(a.featured) || (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""),
    );
  if (!listed.length) return null;
  const writing = listed.slice(0, HOME_POSTS);

  return (
    <Section id="writing" eyebrow="08 — Writing" title="Things I've written">
      <div className="grid gap-6 md:grid-cols-2">
        {writing.map((w) => (
          <Highlightable key={w.slug} itemId={itemId("writing", w.slug)}>
            <a
              href={w.externalUrl ?? entityPath("posts", w.slug)}
              {...(w.externalUrl ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className="group block overflow-hidden rounded-[var(--radius)] border border-hairline bg-surface transition-colors hover:border-accent"
            >
              {(w.heroImageUrl ?? w.imageUrl) && (
                <div className="relative aspect-[2/1] w-full overflow-hidden bg-elevated">
                  <Image
                    src={(w.heroImageUrl ?? w.imageUrl)!}
                    alt=""
                    fill
                    sizes="(max-width: 768px) 100vw, 50vw"
                    className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </div>
              )}
              <div className="p-5">
                <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-muted">
                  {w.source && <span className="text-accent">{w.source}</span>}
                  {w.publishedAt && <span>· {formatPostDate(w.publishedAt)}</span>}
                </div>
                <h3 className="mt-2 font-display text-xl group-hover:text-accent">{w.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{w.summary}</p>
                <span className="mt-3 inline-block font-mono text-xs uppercase tracking-widest text-accent">
                  Read →
                </span>
              </div>
            </a>
          </Highlightable>
        ))}
      </div>
      {listed.length > writing.length && (
        <a
          href="/blog"
          className="mt-8 inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-accent hover:underline"
        >
          All {listed.length} posts →
        </a>
      )}
    </Section>
  );
}
