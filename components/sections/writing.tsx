"use client";

import Link from "next/link";
import { Section } from "./section";

/*
  A shelf of series, not the six newest posts. The way to every post is a
  full-width button under the shelf, not a small link in the corner: six
  cards out of 29 series is a sample, and the heading alone undersold that.

  The six newest were all dated within four days of each other, so 229 posts
  read like a batch published last week. The series are the better map: 24
  posts on one backend says more about depth than six recent titles, and each
  card opens on the first part, where the story starts.
*/

export interface SeriesShelfItem {
  name: string;
  href: string;
  posts: number;
  first: { title: string; href: string };
}

export function Writing({
  series,
  totalPosts,
  totalSeries,
}: {
  series: SeriesShelfItem[];
  totalPosts: number;
  totalSeries: number;
}) {
  if (!series.length) return null;

  return (
    <Section
      id="writing"
      title="Things I've written"
      aside={
        <Link href="/blog" className="text-accent hover:underline">
          All {totalPosts} posts →
        </Link>
      }
    >
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {series.map((s) => (
          <li key={s.href}>
            <article className="group relative flex h-full flex-col rounded-[var(--radius)] border border-hairline bg-surface p-5 transition-colors hover:border-accent/50">
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-mono text-[10px] uppercase tracking-widest text-muted">Series</p>
                <p className="rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 font-mono text-[10px] tabular-nums text-accent">
                  {s.posts} posts
                </p>
              </div>
              <h3 className="mt-3 font-display text-xl leading-tight">
                <Link
                  href={s.href}
                  /* Stretched: the card opens the series; the first part below
                     is its own link, lifted above the overlay. */
                  className="transition-colors after:absolute after:inset-0 after:content-[''] group-hover:text-accent"
                >
                  {s.name}
                </Link>
              </h3>
              <p className="mt-auto pt-4 text-sm leading-relaxed text-muted">
                Starts with:{" "}
                <Link href={s.first.href} className="relative z-10 text-text/85 hover:text-accent hover:underline">
                  {s.first.title}
                </Link>
              </p>
            </article>
          </li>
        ))}
      </ul>

      <Link
        href="/blog"
        className="group mt-6 flex flex-col items-center justify-between gap-2 rounded-[var(--radius)] bg-accent px-6 py-5 text-accent-ink transition-opacity hover:opacity-90 sm:flex-row"
      >
        <span className="font-display text-2xl leading-tight">Read all {totalPosts} posts</span>
        <span className="font-mono text-xs uppercase tracking-widest">
          {totalSeries} series · search and filter <span aria-hidden="true">→</span>
        </span>
      </Link>
    </Section>
  );
}
