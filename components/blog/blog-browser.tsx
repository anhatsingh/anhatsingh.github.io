"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { BlogCard, BlogFacet } from "@/lib/content/entities";
import { ENTITY_LABELS } from "@/lib/content/types";
import { formatPostDate } from "@/lib/format";
import { DiagramThumb } from "./diagram-thumb";

/*
  The /blog grid and its filters.

  Everything filters in the browser: the server sends one small record per
  post (no bodies), so a click re-filters instantly with no round trip. The
  state lives in the URL query, so a filtered view can be shared or bookmarked
  ("every post about DV-Auth from 2026") and the back button undoes a filter.

  Within one facet the choices are OR (Postgres or Redis); across facets they
  are AND (Postgres, and in 2026). The count beside each choice is how many
  posts it would leave, given the other facets already chosen, so a choice
  that leads to nothing shows 0 rather than being a trap.
*/

type FacetKey = "year" | "experience" | "projects" | "skills" | "format";
type Sort = "new" | "old" | "long" | "short";

interface State {
  q: string;
  year: string[];
  experience: string[];
  projects: string[];
  skills: string[];
  format: string[];
  sort: Sort;
}

const EMPTY: State = { q: "", year: [], experience: [], projects: [], skills: [], format: [], sort: "new" };
const LIST_KEYS = ["year", "experience", "projects", "skills", "format"] as const;

const FORMATS: BlogFacet[] = [
  { slug: "diagrams", label: "Has diagrams" },
  { slug: "screenshots", label: "Has screenshots" },
  { slug: "quick", label: "Under 5 min" },
  { slug: "deep", label: "10+ min" },
];

function readUrl(): State {
  if (typeof window === "undefined") return EMPTY;
  const p = new URLSearchParams(window.location.search);
  const list = (k: string) => (p.get(k) ?? "").split(",").filter(Boolean);
  const sort = p.get("sort");
  return {
    q: p.get("q") ?? "",
    year: list("year"),
    experience: list("experience"),
    projects: list("projects"),
    skills: list("skills"),
    format: list("format"),
    sort: sort === "old" || sort === "long" || sort === "short" ? sort : "new",
  };
}

function writeUrl(s: State) {
  const p = new URLSearchParams();
  if (s.q) p.set("q", s.q);
  for (const k of LIST_KEYS) if (s[k].length) p.set(k, s[k].join(","));
  if (s.sort !== "new") p.set("sort", s.sort);
  const qs = p.toString();
  window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
}

const year = (c: BlogCard) => c.publishedAt?.slice(0, 4) ?? "Undated";

function valuesOf(c: BlogCard, key: FacetKey): string[] {
  switch (key) {
    case "year":
      return [year(c)];
    case "experience":
      return c.experience.map((f) => f.slug);
    case "projects":
      return c.projects.map((f) => f.slug);
    case "skills":
      return c.skills.map((f) => f.slug);
    case "format":
      return [
        ...(c.diagrams > 0 ? ["diagrams"] : []),
        ...(c.images > 0 ? ["screenshots"] : []),
        ...(c.readingMinutes < 5 ? ["quick"] : []),
        ...(c.readingMinutes >= 10 ? ["deep"] : []),
      ];
  }
}

/** Every word of the query has to appear somewhere in the post's text. */
function matchesQuery(c: BlogCard, q: string) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return words.every((w) => c.haystack.includes(w));
}

function matches(c: BlogCard, s: State, skip?: FacetKey) {
  if (s.q && !matchesQuery(c, s.q)) return false;
  for (const key of LIST_KEYS) {
    if (key === skip || s[key].length === 0) continue;
    const have = valuesOf(c, key);
    // "format" is AND: "diagrams" and "screenshots" both, not either.
    if (key === "format" ? !s[key].every((v) => have.includes(v)) : !s[key].some((v) => have.includes(v)))
      return false;
  }
  return true;
}

export function BlogBrowser({ cards }: { cards: BlogCard[] }) {
  const [s, setS] = useState<State>(EMPTY);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState<FacetKey | null>(null);
  const [showAllSkills, setShowAllSkills] = useState(false);

  // From the URL after mount, so the server HTML (everything, unfiltered) and
  // the first client render agree.
  useEffect(() => {
    setS(readUrl());
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready) writeUrl(s);
  }, [s, ready]);

  const toggle = (key: FacetKey, value: string) =>
    setS((prev) => ({
      ...prev,
      [key]: prev[key].includes(value) ? prev[key].filter((v) => v !== value) : [...prev[key], value],
    }));

  /* The options for each facet, with a label and the count it would leave. */
  const facets = useMemo(() => {
    const labels: Record<FacetKey, Map<string, string>> = {
      year: new Map(),
      experience: new Map(),
      projects: new Map(),
      skills: new Map(),
      format: new Map(FORMATS.map((f) => [f.slug, f.label])),
    };
    for (const c of cards) {
      labels.year.set(year(c), year(c));
      for (const f of c.experience) labels.experience.set(f.slug, f.label);
      for (const f of c.projects) labels.projects.set(f.slug, f.label);
      for (const f of c.skills) labels.skills.set(f.slug, f.label);
    }
    const out = {} as Record<FacetKey, Array<BlogFacet & { count: number; total: number }>>;
    for (const key of LIST_KEYS) {
      const pool = cards.filter((c) => matches(c, s, key));
      const options = [...labels[key]].map(([slug, label]) => ({
        slug,
        label,
        count: pool.filter((c) => valuesOf(c, key).includes(slug)).length,
        total: cards.filter((c) => valuesOf(c, key).includes(slug)).length,
      }));
      out[key] =
        key === "year"
          ? options.sort((a, b) => b.slug.localeCompare(a.slug))
          : key === "format"
            ? FORMATS.map((f) => options.find((o) => o.slug === f.slug)!).filter((o) => o.total > 0)
            : options.sort((a, b) => b.total - a.total || a.label.localeCompare(b.label));
    }
    return out;
  }, [cards, s]);

  const shown = useMemo(() => {
    const list = cards.filter((c) => matches(c, s));
    const date = (c: BlogCard) => c.publishedAt ?? "";
    return list.sort((a, b) =>
      s.sort === "old"
        ? date(a).localeCompare(date(b))
        : s.sort === "long"
          ? b.readingMinutes - a.readingMinutes
          : s.sort === "short"
            ? a.readingMinutes - b.readingMinutes
            : date(b).localeCompare(date(a)),
    );
  }, [cards, s]);

  const active = LIST_KEYS.flatMap((key) =>
    s[key].map((slug) => ({ key, slug, label: facets[key].find((o) => o.slug === slug)?.label ?? slug })),
  );
  const filtering = active.length > 0 || s.q.length > 0;

  const DROPDOWNS: Array<{ key: FacetKey; label: string }> = [
    { key: "experience", label: "Role" },
    { key: "projects", label: "Project" },
    { key: "format", label: "Format" },
  ];

  return (
    <div>
      {/* Search, then the facets that fit on a line: years as chips, the rest as menus. */}
      <div className="space-y-4">
        <label className="relative block">
          <span className="sr-only">Search posts</span>
          <input
            type="search"
            value={s.q}
            onChange={(e) => setS((p) => ({ ...p, q: e.target.value }))}
            placeholder="Search titles, summaries, headings, tools…"
            className="w-full rounded-[var(--radius)] border border-hairline bg-surface px-4 py-3 text-[0.9375rem] text-text placeholder:text-muted focus:border-accent focus:outline-none"
          />
        </label>

        <div className="flex flex-wrap items-center gap-2">
          {facets.year.map((o) => (
            <Chip key={o.slug} on={s.year.includes(o.slug)} count={o.count} onClick={() => toggle("year", o.slug)}>
              {o.label}
            </Chip>
          ))}

          <span aria-hidden="true" className="mx-1 hidden h-5 w-px bg-hairline sm:block" />

          {DROPDOWNS.filter((d) => facets[d.key].length > 0).map((d) => (
            <div key={d.key} className="relative">
              <button
                type="button"
                aria-expanded={open === d.key}
                onClick={() => setOpen(open === d.key ? null : d.key)}
                className={`inline-flex items-center gap-1.5 rounded-[var(--radius)] border px-3 py-1.5 font-mono text-[11px] uppercase tracking-widest transition-colors ${
                  s[d.key].length ? "border-accent text-accent" : "border-hairline text-muted hover:text-text"
                }`}
              >
                {d.label}
                {s[d.key].length > 0 && <span>· {s[d.key].length}</span>}
                <span aria-hidden="true">▾</span>
              </button>
              {open === d.key && (
                <div className="absolute left-0 z-20 mt-2 max-h-80 w-72 overflow-y-auto rounded-[var(--radius)] border border-hairline bg-surface p-1.5 shadow-lg">
                  {facets[d.key].map((o) => (
                    <label
                      key={o.slug}
                      className={`flex cursor-pointer items-start gap-2.5 rounded px-2.5 py-2 text-sm hover:bg-elevated ${
                        o.count === 0 && !s[d.key].includes(o.slug) ? "opacity-45" : ""
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={s[d.key].includes(o.slug)}
                        onChange={() => toggle(d.key, o.slug)}
                        className="mt-0.5 accent-[var(--accent)]"
                      />
                      <span className="flex-1 leading-snug text-text">{o.label}</span>
                      <span className="font-mono text-[11px] text-muted">{o.count}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          ))}

          <label className="ml-auto inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-muted">
            Sort
            <select
              value={s.sort}
              onChange={(e) => setS((p) => ({ ...p, sort: e.target.value as Sort }))}
              className="rounded-[var(--radius)] border border-hairline bg-surface px-2 py-1.5 text-text"
            >
              <option value="new">Newest</option>
              <option value="old">Oldest</option>
              <option value="long">Longest</option>
              <option value="short">Shortest</option>
            </select>
          </label>
        </div>

        {/* Skills are the largest facet, so they get their own line with the busiest first. */}
        {facets.skills.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 font-mono text-[11px] uppercase tracking-widest text-muted">Skills</span>
            {(showAllSkills
              ? facets.skills
              : facets.skills.filter((o, i) => i < 14 || s.skills.includes(o.slug))
            ).map((o) => (
              <Chip
                key={o.slug}
                small
                on={s.skills.includes(o.slug)}
                count={o.count}
                onClick={() => toggle("skills", o.slug)}
              >
                {o.label}
              </Chip>
            ))}
            {facets.skills.length > 14 && (
              <button
                type="button"
                onClick={() => setShowAllSkills((v) => !v)}
                className="px-2 font-mono text-[11px] uppercase tracking-widest text-accent hover:underline"
              >
                {showAllSkills ? "fewer" : `+${facets.skills.length - 14} more`}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Close an open menu by clicking anywhere else. */}
      {open && <button aria-label="Close menu" className="fixed inset-0 z-10 cursor-default" onClick={() => setOpen(null)} />}

      <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-hairline pt-4">
        <p className="font-mono text-xs uppercase tracking-widest text-muted" aria-live="polite">
          {shown.length} {shown.length === 1 ? "post" : "posts"}
          {filtering && ` of ${cards.length}`}
        </p>
        {active.map((a) => (
          <button
            key={`${a.key}:${a.slug}`}
            type="button"
            onClick={() => toggle(a.key, a.slug)}
            className="inline-flex items-center gap-1 rounded-[var(--radius)] bg-accent/10 px-2 py-0.5 text-xs text-accent hover:bg-accent/20"
          >
            {a.label} <span aria-hidden="true">✕</span>
            <span className="sr-only">remove filter</span>
          </button>
        ))}
        {filtering && (
          <button
            type="button"
            onClick={() => setS((p) => ({ ...EMPTY, sort: p.sort }))}
            className="font-mono text-[11px] uppercase tracking-widest text-accent hover:underline"
          >
            Clear all
          </button>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="mt-10 text-muted">Nothing matches all of that. Try removing a filter.</p>
      ) : (
        <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((c) => (
            <li key={`${c.type}:${c.slug}`}>
              <Card card={c} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Chip({
  on,
  count,
  small,
  onClick,
  children,
}: {
  on: boolean;
  count: number;
  small?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      disabled={!on && count === 0}
      className={`inline-flex items-center gap-1.5 rounded-[var(--radius)] border transition-colors disabled:opacity-40 ${
        small ? "px-2 py-0.5 text-xs" : "px-3 py-1.5 font-mono text-[11px] uppercase tracking-widest"
      } ${on ? "border-accent bg-accent/10 text-accent" : "border-hairline text-muted hover:text-text"}`}
    >
      {children}
      <span className={`font-mono text-[10px] ${on ? "text-accent" : "text-muted/70"}`}>{count}</span>
    </button>
  );
}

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
      <span className="font-display text-3xl leading-none text-accent/25">{card.title.split(/\s+/).slice(0, 3).join(" ")}</span>
    </div>
  );
}

function Card({ card: c }: { card: BlogCard }) {
  const external = Boolean(c.externalUrl);
  const body = (
    <>
      <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-hairline bg-elevated">
        <Thumb card={c} />
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex flex-wrap items-center gap-x-2.5 font-mono text-[10.5px] uppercase tracking-widest text-muted">
          {c.type !== "posts" && <span className="text-accent">{ENTITY_LABELS[c.type]}</span>}
          {c.source && <span className="text-accent">{c.source}</span>}
          {c.publishedAt && <time dateTime={c.publishedAt}>{formatPostDate(c.publishedAt)}</time>}
          {!external && <span>{c.readingMinutes} min</span>}
        </div>
        <h2 className="mt-2 font-display text-lg leading-snug group-hover:text-accent">
          {c.title}
          {external && <span aria-hidden="true"> ↗</span>}
        </h2>
        {c.summary && <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted">{c.summary}</p>}
        {c.experience[0] && (
          <p className="mt-auto pt-3 font-mono text-[10.5px] uppercase tracking-widest text-muted/80">
            {c.experience[0].label.split(" · ").pop()}
          </p>
        )}
      </div>
    </>
  );
  const cls =
    "group flex h-full flex-col overflow-hidden rounded-[var(--radius)] border border-hairline bg-surface transition-colors hover:border-accent";
  return (
    <article className="relative h-full">
      {external ? (
        <a href={c.externalUrl} target="_blank" rel="noopener noreferrer" className={cls}>
          {body}
        </a>
      ) : (
        <Link href={c.path} className={cls}>
          {body}
        </Link>
      )}
    </article>
  );
}
