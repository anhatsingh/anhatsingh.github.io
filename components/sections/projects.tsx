"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Highlightable, Section } from "./section";
import { useUIControl } from "@/components/ui-control";
import type { SystemCard } from "@/lib/content/systems";
import { entityPath, itemId, type Project } from "@/lib/content/types";

/*
  A card grid rather than a vertical stack.

  With a dozen projects, printing name + one-liner + full description down a
  single column pushed everything below it off the page, and the descriptions
  repeated what the detail page already says better. So the card carries only
  what helps you choose which one to open: what it is, when, and what it was
  built with. The description lives on the project's own page.

  Order comes from sort_order, set in the admin panel — there's a "sort by
  date" control there that renumbers it. Re-sorting here would silently
  override whatever was chosen on that screen.
*/

/** "2020-11" → "2020". Projects are dated to the month at best. */
function year(value?: string): string | null {
  return value ? value.slice(0, 4) : null;
}

/** "2020" or "2020 — 2021", collapsing a same-year range to one number. */
function span(p: Project): string | null {
  const from = year(p.started);
  const to = year(p.ended);
  if (!from) return null;
  if (!to) return from;
  return from === to ? from : `${from} — ${to}`;
}

/*
  Systems first, college projects folded away.

  The section used to be ten college projects in a masonry grid with holes in
  it, four of them marked "featured". The systems the 200-odd posts are about
  never appeared. Now one system leads with a real screenshot, the rest are an
  index you can scan in seconds, and the college work sits behind one row at
  the end, still a click away and still addressable by the chatbot.
*/
export function Projects({ projects, systems }: { projects: Project[]; systems: SystemCard[] }) {
  const [featured, ...rest] = systems;
  const [earlierOpen, setEarlierOpen] = useState(false);
  const { highlights } = useUIControl();

  // The chatbot can still point at a college project; open the list if it does,
  // or the highlight would land on something collapsed out of sight.
  const projectHighlighted = Object.keys(highlights).some((k) => k.startsWith("projects:"));
  useEffect(() => {
    if (projectHighlighted) setEarlierOpen(true);
  }, [projectHighlighted]);

  if (!systems.length && !projects.length) return null;

  return (
    <Section id="projects" title="Systems I've built">
      {featured && (
        <article className="grid items-center gap-8 rounded-[var(--radius)] border border-hairline bg-surface p-5 md:p-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-widest text-muted">
              {featured.where}
              {featured.years && <> · {featured.years}</>}
            </p>
            <h3 className="mt-3 font-display text-3xl leading-tight">{featured.name}</h3>
            {featured.description && (
              <p className="mt-3 max-w-prose leading-relaxed text-text/80">{featured.description}</p>
            )}
            {featured.tech && (
              <ul className="mt-5 flex flex-wrap gap-1.5">
                {featured.tech.map((t) => (
                  <li key={t} className="rounded-full border border-hairline px-2 py-0.5 font-mono text-[11px] text-muted">
                    {t}
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-6">
              <p className="font-mono text-[11px] uppercase tracking-widest text-muted">
                {featured.posts} write-ups
              </p>
              <ul className="mt-2 space-y-1.5">
                {featured.series.map((s) => (
                  <li key={s.href}>
                    <Link href={s.href} className="group inline-flex items-baseline gap-2 text-accent">
                      <span className="group-hover:underline">{s.label}</span>
                      <span className="font-mono text-[11px] tabular-nums text-muted">{s.posts}</span>
                      <span aria-hidden="true">→</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {featured.image && (
            <div className="relative aspect-[16/11] overflow-hidden rounded-[var(--radius)] border border-hairline bg-elevated">
              <Image
                src={featured.image.url}
                alt={featured.image.alt}
                fill
                sizes="(max-width: 1024px) 100vw, 34rem"
                className="object-cover object-top"
              />
            </div>
          )}
        </article>
      )}

      {rest.length > 0 && (
        <ul className="mt-4 divide-y divide-hairline border-y border-hairline">
          <li
            aria-hidden="true"
            className="hidden grid-cols-[minmax(0,1fr)_10rem_5rem_6rem] gap-4 py-2.5 font-mono text-[10px] uppercase tracking-widest text-muted md:grid"
          >
            <span>System</span>
            <span>Where</span>
            <span>Years</span>
            <span className="text-right">Write-ups</span>
          </li>
          {rest.map((s) => (
            /*
              Not one link per row any more: each series is its own link, so
              "how it works" and "building it" are one click from the homepage
              rather than two. The name opens the explainer.
            */
            <li
              key={s.key}
              className="grid gap-x-4 gap-y-1 py-3.5 md:grid-cols-[minmax(0,1fr)_10rem_5rem_6rem] md:items-baseline"
            >
              <div className="min-w-0">
                <p>
                  <Link href={s.href} className="font-medium text-text hover:text-accent hover:underline">
                    {s.name}
                  </Link>
                  <span className="text-muted"> · {s.line}</span>
                </p>
                <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-sm">
                  {s.series.map((x) => (
                    <li key={x.href}>
                      <Link href={x.href} className="group inline-flex items-baseline gap-1 text-accent">
                        <span className="group-hover:underline">{x.label}</span>
                        <span className="font-mono text-[10px] tabular-nums text-muted">{x.posts}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
              <span className="font-mono text-xs text-muted md:font-sans md:text-sm">
                {s.where}
                <span className="md:hidden"> · {s.years} · {s.posts} write-ups</span>
              </span>
              <span className="hidden font-mono text-xs tabular-nums text-muted md:block">{s.years}</span>
              <span className="hidden text-right font-mono text-xs tabular-nums text-muted md:block">{s.posts}</span>
            </li>
          ))}
        </ul>
      )}

      {projects.length > 0 && (
        <div className="mt-4">
          <button
            type="button"
            onClick={() => setEarlierOpen((v) => !v)}
            aria-expanded={earlierOpen}
            aria-controls="earlier-projects"
            className="flex w-full items-center justify-between gap-4 rounded-[var(--radius)] border border-dashed border-hairline px-4 py-3.5 text-left transition-colors hover:border-accent/50"
          >
            <span>
              <span className="font-medium">Earlier projects</span>
              <span className="text-muted">
                {" "}
                · {projects.length} from college
                {(() => {
                  const ys = projects.map((p) => year(p.started)).filter(Boolean).sort();
                  return ys.length ? `, ${ys[0]}–${ys.at(-1)}` : "";
                })()}
              </span>
            </span>
            <span className="shrink-0 font-mono text-[11px] uppercase tracking-widest text-accent">
              {earlierOpen ? "Hide ↑" : "Show ↓"}
            </span>
          </button>

          {/* Mounted only when open, so a card the chatbot asked for registers
              (and scrolls itself into view) after it is actually visible. */}
          <div id="earlier-projects" className="mt-4">
            {earlierOpen && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {projects.map((p) => (
                  <ProjectCard key={p.slug} p={p} />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Section>
  );
}

/* Uniform cards: no featured spans, so the grid has no holes. */
function ProjectCard({ p }: { p: Project }) {
  const dates = span(p);
  return (
    <Highlightable itemId={itemId("projects", p.slug)} fill>
      <article className="group relative flex h-full flex-col rounded-[var(--radius)] border border-hairline bg-surface p-5 transition-colors hover:border-accent/40">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="font-display text-lg leading-tight">
            <Link
              href={entityPath("projects", p.slug)}
              /* Stretched link: the whole card is the hit target, but the
                 markup stays a single anchor for screen readers. */
              className="transition-colors after:absolute after:inset-0 after:content-[''] group-hover:text-accent"
            >
              {p.name}
            </Link>
          </h3>
          {dates && <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted">{dates}</span>}
        </div>

        {p.summary && <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted">{p.summary}</p>}

        {p.tech.length > 0 && (
          <ul className="mt-auto flex flex-wrap gap-1.5 pt-4">
            {p.tech.slice(0, 4).map((t) => (
              <li key={t} className="rounded-full border border-hairline px-2 py-0.5 font-mono text-[10px] text-muted">
                {t}
              </li>
            ))}
            {p.tech.length > 4 && <li className="px-1 py-0.5 font-mono text-[10px] text-muted">+{p.tech.length - 4}</li>}
          </ul>
        )}

        {/* Above the stretched link's overlay, or these stop being clickable. */}
        {(p.repoUrl || p.liveUrl) && (
          <div className="relative z-10 mt-3 flex gap-4">
            {p.repoUrl && (
              <a href={p.repoUrl} target="_blank" rel="noopener noreferrer" className="font-mono text-[11px] uppercase tracking-widest text-accent hover:underline">
                Code →
              </a>
            )}
            {p.liveUrl && (
              <a href={p.liveUrl} target="_blank" rel="noopener noreferrer" className="font-mono text-[11px] uppercase tracking-widest text-accent hover:underline">
                Live →
              </a>
            )}
          </div>
        )}
      </article>
    </Highlightable>
  );
}
