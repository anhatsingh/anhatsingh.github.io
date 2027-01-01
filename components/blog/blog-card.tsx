"use client";

import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import type { BlogCard } from "@/lib/content/entities";
import { ENTITY_LABELS } from "@/lib/content/types";
import { formatPostDate } from "@/lib/format";
import { DiagramThumb } from "./diagram-thumb";

/*
  One post as a card: used by the /blog grid, the tag pages and "Read next".
*/

function Thumb({ card }: { card: BlogCard }) {
  const t = card.thumb;
  if (t?.kind === "image") {
    return (
      <Image
        src={t.url}
        alt=""
        fill
        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 22rem"
        className="object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
      />
    );
  }
  if (t?.kind === "diagram") return <DiagramThumb code={t.code} />;
  // No picture: a typographic cover, so the grid stays even.
  return (
    <div className="flex h-full items-end p-4">
      <span className="font-display text-3xl leading-none text-accent/25">
        {card.title.split(/\s+/).slice(0, 3).join(" ")}
      </span>
    </div>
  );
}

/** Marks the query's words inside a snippet, so the reader sees why it matched. */
export function Marked({ text, words }: { text: string; words: string[] }) {
  const clean = words.filter((w) => w.length >= 2).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!clean.length) return <>{text}</>;
  const parts = text.split(new RegExp(`(${clean.join("|")})`, "gi"));
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="rounded-sm bg-accent/20 px-0.5 text-text">
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
}

export function Card({
  card: c,
  snippet,
  words = [],
  badge,
}: {
  card: BlogCard;
  /** Where the search matched inside the body, when it did. */
  snippet?: string;
  words?: string[];
  badge?: ReactNode;
}) {
  const external = Boolean(c.externalUrl);
  const body = (
    <>
      <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-hairline bg-elevated">
        <Thumb card={c} />
        {badge && <div className="absolute left-3 top-3">{badge}</div>}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex flex-wrap items-center gap-x-2.5 font-mono text-[10.5px] uppercase tracking-widest text-muted">
          {c.type !== "posts" && <span className="text-accent">{ENTITY_LABELS[c.type]}</span>}
          {c.source && <span className="text-accent">{c.source}</span>}
          {c.publishedAt && <time dateTime={c.publishedAt}>{formatPostDate(c.publishedAt)}</time>}
          {!external && <span>{c.readingMinutes} min</span>}
        </div>
        <h2 className="mt-2 font-display text-lg leading-snug group-hover:text-accent">
          <Marked text={c.title} words={words} />
          {external && <span aria-hidden="true"> ↗</span>}
        </h2>
        {snippet ? (
          <p className="mt-2 line-clamp-4 border-l-2 border-accent/40 pl-2.5 text-sm leading-relaxed text-muted">
            <Marked text={snippet} words={words} />
          </p>
        ) : (
          c.summary && (
            <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted">
              <Marked text={c.summary} words={words} />
            </p>
          )
        )}
        <p className="mt-auto flex flex-wrap gap-x-3 pt-3 font-mono text-[10.5px] uppercase tracking-widest text-muted/80">
          {c.experience[0] && <span>{c.experience[0].label.split(" · ").pop()}</span>}
          {c.series && (
            <span className="text-accent/80">
              {c.series}
              {c.seriesOrder ? ` · part ${c.seriesOrder}` : ""}
            </span>
          )}
        </p>
      </div>
    </>
  );
  const cls =
    "group flex h-full flex-col overflow-hidden rounded-[var(--radius)] border border-hairline bg-surface transition-colors hover:border-accent";
  return external ? (
    <a href={c.externalUrl} target="_blank" rel="noopener noreferrer" className={cls}>
      {body}
    </a>
  ) : (
    <Link href={c.path} className={cls}>
      {body}
    </Link>
  );
}
