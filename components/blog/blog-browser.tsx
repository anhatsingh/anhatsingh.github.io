"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { BlogCard, BlogFacet } from "@/lib/content/entities";
import { Card, Marked } from "./blog-card";

/*
  The /blog grid, its filters, and the timeline.

  Filtering happens in the browser: the server sends one small record per post
  (no bodies), so a click re-filters instantly. Words typed in the search box
  also go to /api/blog-search, which looks inside the bodies and sends back
  a snippet for each match. The state lives in the URL query, so a filtered
  view can be shared or bookmarked ("every post about DV-Auth from 2026").

  Within one facet the choices are OR (Postgres or Redis); across facets they
  are AND (Postgres, and in 2026). The count beside each choice is how many
  posts it would leave given the other facets already chosen, so a choice that
  leads to nothing shows 0 instead of being a trap.
*/

export interface TimelineRole {
  slug: string;
  label: string;
  /** YYYY-MM */
  start: string;
  /** YYYY-MM, or null for a current role. */
  end: string | null;
}

type FacetKey = "year" | "experience" | "projects" | "skills" | "series" | "format";
type Sort = "new" | "old" | "long" | "short";
type View = "grid" | "timeline";

interface State {
  q: string;
  year: string[];
  experience: string[];
  projects: string[];
  skills: string[];
  series: string[];
  format: string[];
  sort: Sort;
  view: View;
}

const EMPTY: State = {
  q: "",
  year: [],
  experience: [],
  projects: [],
  skills: [],
  series: [],
  format: [],
  sort: "new",
  view: "grid",
};
const LIST_KEYS = ["year", "experience", "projects", "skills", "series", "format"] as const;

const FORMATS: BlogFacet[] = [
  { slug: "diagrams", label: "Has diagrams" },
  { slug: "screenshots", label: "Has screenshots" },
  { slug: "quick", label: "Under 5 min" },
  { slug: "deep", label: "10+ min" },
];

const seriesKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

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
    series: list("series"),
    format: list("format"),
    sort: sort === "old" || sort === "long" || sort === "short" ? sort : "new",
    view: p.get("view") === "timeline" ? "timeline" : "grid",
  };
}

function writeUrl(s: State) {
  const p = new URLSearchParams();
  if (s.q) p.set("q", s.q);
  for (const k of LIST_KEYS) if (s[k].length) p.set(k, s[k].join(","));
  if (s.sort !== "new") p.set("sort", s.sort);
  if (s.view !== "grid") p.set("view", s.view);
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
    case "series":
      return c.series ? [seriesKey(c.series)] : [];
    case "format":
      return [
        ...(c.diagrams > 0 ? ["diagrams"] : []),
        ...(c.images > 0 ? ["screenshots"] : []),
        ...(c.readingMinutes < 5 ? ["quick"] : []),
        ...(c.readingMinutes >= 10 ? ["deep"] : []),
      ];
  }
}

const queryWords = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean);

function matches(c: BlogCard, s: State, bodyHits: Map<string, string>, skip?: FacetKey) {
  if (s.q) {
    const words = queryWords(s.q);
    if (!words.every((w) => c.haystack.includes(w)) && !bodyHits.has(c.slug)) return false;
  }
  for (const key of LIST_KEYS) {
    if (key === skip || s[key].length === 0) continue;
    const have = valuesOf(c, key);
    // "format" is AND: "diagrams" and "screenshots" both, not either.
    if (key === "format" ? !s[key].every((v) => have.includes(v)) : !s[key].some((v) => have.includes(v)))
      return false;
  }
  return true;
}

/** Body matches for the query, fetched once it is three letters long and the typing pauses. */
function useBodySearch(q: string) {
  const [hits, setHits] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    const query = q.trim();
    if (query.length < 3) {
      setHits(new Map());
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/blog-search?q=${encodeURIComponent(query)}`, { signal: ctrl.signal });
        const data = (await res.json()) as { results: Array<{ slug: string; snippet: string }> };
        setHits(new Map(data.results.map((r) => [r.slug, r.snippet])));
      } catch {
        // Aborted by the next keystroke, or offline: the title/summary filter still works.
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);
  return hits;
}

export function BlogBrowser({ cards, roles = [] }: { cards: BlogCard[]; roles?: TimelineRole[] }) {
  const [s, setS] = useState<State>(EMPTY);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState<FacetKey | null>(null);
  const [showAllSkills, setShowAllSkills] = useState(false);
  const bodyHits = useBodySearch(s.q);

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
      series: new Map(),
      format: new Map(FORMATS.map((f) => [f.slug, f.label])),
    };
    for (const c of cards) {
      labels.year.set(year(c), year(c));
      for (const f of c.experience) labels.experience.set(f.slug, f.label);
      for (const f of c.projects) labels.projects.set(f.slug, f.label);
      for (const f of c.skills) labels.skills.set(f.slug, f.label);
      if (c.series) labels.series.set(seriesKey(c.series), c.series);
    }
    const out = {} as Record<FacetKey, Array<BlogFacet & { count: number; total: number }>>;
    for (const key of LIST_KEYS) {
      const pool = cards.filter((c) => matches(c, s, bodyHits, key));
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
            : key === "series"
              ? // Alphabetical: series are named "Product: angle", so this keeps
                // each product's series together.
                options.sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: "base" }))
              : options.sort((a, b) => b.total - a.total || a.label.localeCompare(b.label));
    }
    return out;
  }, [cards, s, bodyHits]);

  const shown = useMemo(() => {
    const list = cards.filter((c) => matches(c, s, bodyHits));
    const date = (c: BlogCard) => c.publishedAt ?? "";
    /*
      Inside a series filter, oldest and newest follow the part number first
      and the date second: parts are often published on the same day, or out
      of order, and "oldest" should read a series from part 1.
    */
    const inSeries = s.series.length > 0;
    const part = (c: BlogCard) => c.seriesOrder ?? Number.MAX_SAFE_INTEGER;
    const byPart = (a: BlogCard, b: BlogCard) =>
      (a.series ?? "").localeCompare(b.series ?? "") || part(a) - part(b) || date(a).localeCompare(date(b));
    return list.sort((a, b) =>
      inSeries && s.sort === "old"
        ? byPart(a, b)
        : inSeries && s.sort === "new"
          ? byPart(b, a)
          : s.sort === "old"
        ? date(a).localeCompare(date(b))
        : s.sort === "long"
          ? b.readingMinutes - a.readingMinutes
          : s.sort === "short"
            ? a.readingMinutes - b.readingMinutes
            : date(b).localeCompare(date(a)),
    );
  }, [cards, s, bodyHits]);

  const active = LIST_KEYS.flatMap((key) =>
    s[key].map((slug) => ({ key, slug, label: facets[key].find((o) => o.slug === slug)?.label ?? slug })),
  );
  const filtering = active.length > 0 || s.q.length > 0;
  const words = queryWords(s.q);

  // Pinned posts lead the unfiltered grid, and aren't repeated below it.
  const featured = !filtering && s.view === "grid" && s.sort === "new" ? shown.filter((c) => c.featured) : [];
  const rest = featured.length ? shown.filter((c) => !c.featured) : shown;

  /*
    Year is a dropdown like the rest. As seven chips it took most of the row
    and pushed the layout and sort controls onto a second line.
  */
  const DROPDOWNS: Array<{ key: FacetKey; label: string }> = [
    { key: "year", label: "Year" },
    { key: "experience", label: "Role" },
    { key: "projects", label: "Project" },
    { key: "series", label: "Series" },
    { key: "format", label: "Format" },
  ];

  return (
    <div>
      <div className="space-y-4">
        <label className="relative block">
          <span className="sr-only">Search posts</span>
          <input
            type="search"
            value={s.q}
            onChange={(e) => setS((p) => ({ ...p, q: e.target.value }))}
            placeholder="Search every post: titles, tools, and the text itself…"
            className="w-full rounded-[var(--radius)] border border-hairline bg-surface px-4 py-3 text-[0.9375rem] text-text placeholder:text-muted focus:border-accent focus:outline-none"
          />
        </label>

        <div className="flex flex-wrap items-center gap-2">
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

          <div className="ml-auto flex items-center gap-3">
            <div
              role="radiogroup"
              aria-label="Layout"
              className="inline-flex overflow-hidden rounded-[var(--radius)] border border-hairline"
            >
              {(["grid", "timeline"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={s.view === v}
                  onClick={() => setS((p) => ({ ...p, view: v }))}
                  className={`px-3 py-1.5 font-mono text-[11px] uppercase tracking-widest transition-colors [&+&]:border-l [&+&]:border-hairline ${
                    s.view === v ? "bg-accent/10 text-accent" : "text-muted hover:text-text"
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
            <label className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-muted">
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
        </div>

        {/* Skills are the largest facet, so they get their own line with the busiest first. */}
        {facets.skills.length > 0 && (
          /*
            One line until opened: the chips that fit, fading out at the edge,
            with "more" pinned at the end so it is never the chip that falls
            off. Selected skills come first so a choice never hides.
          */
          <div className="flex items-start gap-1.5">
            <span className="mr-1 shrink-0 pt-1 font-mono text-[11px] uppercase tracking-widest text-muted">Skills</span>
            <div
              className={`flex min-w-0 flex-1 gap-1.5 ${
                showAllSkills
                  ? "flex-wrap"
                  : "flex-nowrap overflow-hidden [mask-image:linear-gradient(to_right,black_88%,transparent)]"
              }`}
            >
              {[...facets.skills]
                .sort((a, b) => Number(s.skills.includes(b.slug)) - Number(s.skills.includes(a.slug)))
                .map((o) => (
                  <span key={o.slug} className="shrink-0">
                    <Chip small on={s.skills.includes(o.slug)} count={o.count} onClick={() => toggle("skills", o.slug)}>
                      {o.label}
                    </Chip>
                  </span>
                ))}
            </div>
            <button
              type="button"
              onClick={() => setShowAllSkills((v) => !v)}
              className="shrink-0 px-2 pt-1 font-mono text-[11px] uppercase tracking-widest text-accent hover:underline"
            >
              {showAllSkills ? "fewer" : `all ${facets.skills.length}`}
            </button>
          </div>
        )}
      </div>

      {/* Close an open menu by clicking anywhere else. */}
      {open && (
        <button aria-label="Close menu" className="fixed inset-0 z-10 cursor-default" onClick={() => setOpen(null)} />
      )}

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
            onClick={() => setS((p) => ({ ...EMPTY, sort: p.sort, view: p.view }))}
            className="font-mono text-[11px] uppercase tracking-widest text-accent hover:underline"
          >
            Clear all
          </button>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="mt-10 text-muted">Nothing matches all of that. Try removing a filter.</p>
      ) : s.view === "timeline" ? (
        <Timeline cards={shown} roles={roles} words={words} oldestFirst={s.sort === "old"} bodyHits={bodyHits} />
      ) : (
        <>
          {featured.length > 0 && (
            <section className="mt-6">
              <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-accent">Featured</h2>
              <ul className="mt-3 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {featured.map((c) => (
                  <li key={`${c.type}:${c.slug}`}>
                    <Card card={c} />
                  </li>
                ))}
              </ul>
              <h2 className="mt-10 font-mono text-[11px] uppercase tracking-[0.2em] text-muted">Everything else</h2>
            </section>
          )}
          <ul className={`${featured.length ? "mt-3" : "mt-6"} grid gap-5 sm:grid-cols-2 lg:grid-cols-3`}>
            {rest.map((c) => (
              <li key={`${c.type}:${c.slug}`}>
                <Card card={c} words={words} snippet={bodyHits.get(c.slug)} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/*
  The same posts by month, against the roles held at the time. A month shows
  the role or roles that were current then, so the writing reads as a record of
  the work as it happened.
*/
function Timeline({
  cards,
  roles,
  words,
  oldestFirst,
  bodyHits,
}: {
  cards: BlogCard[];
  roles: TimelineRole[];
  words: string[];
  oldestFirst: boolean;
  bodyHits: Map<string, string>;
}) {
  const months = new Map<string, BlogCard[]>();
  for (const c of cards) {
    const m = c.publishedAt?.slice(0, 7) ?? "undated";
    months.set(m, [...(months.get(m) ?? []), c]);
  }
  const keys = [...months.keys()].sort((a, b) =>
    a === "undated" ? 1 : b === "undated" ? -1 : oldestFirst ? a.localeCompare(b) : b.localeCompare(a),
  );
  const label = (m: string) =>
    m === "undated"
      ? "Undated"
      : new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  const rolesIn = (m: string) => roles.filter((r) => m !== "undated" && r.start <= m && (r.end === null || m <= r.end));

  return (
    <ol className="mt-8">
      {keys.map((m) => (
        <li key={m} className="grid gap-x-8 gap-y-3 border-l border-hairline pb-10 pl-6 md:grid-cols-[13rem_1fr]">
          <div className="relative">
            <span aria-hidden="true" className="absolute -left-[1.85rem] top-1.5 h-2.5 w-2.5 rounded-full bg-accent" />
            <h3 className="font-display text-lg">{label(m)}</h3>
            <ul className="mt-1.5 space-y-1">
              {rolesIn(m).map((r) => (
                <li key={r.slug} className="font-mono text-[10.5px] uppercase leading-snug tracking-widest text-muted">
                  {r.label}
                </li>
              ))}
            </ul>
          </div>
          <ul className="space-y-2">
            {months.get(m)!.map((c) => {
              const snippet = bodyHits.get(c.slug);
              return (
                <li key={`${c.type}:${c.slug}`}>
                  <Link
                    href={c.externalUrl ?? c.path}
                    className="group block rounded-[var(--radius)] border border-hairline bg-surface px-4 py-3 transition-colors hover:border-accent"
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="font-medium text-text group-hover:text-accent">{c.title}</span>
                      <span className="shrink-0 font-mono text-[10.5px] uppercase tracking-widest text-muted">
                        {c.readingMinutes} min
                      </span>
                    </span>
                    <span className="mt-1 line-clamp-2 block text-sm text-muted">
                      <Marked text={snippet ?? c.summary} words={words} />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ol>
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
