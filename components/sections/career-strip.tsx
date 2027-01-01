"use client";

import Link from "next/link";
import { entityPath, type Portfolio } from "@/lib/content/types";
import { formatMonth, monthIndex } from "@/lib/content/timeline";
import { useUIControl } from "@/components/ui-control";

/*
  The career on one axis that always fits.

  It replaces a git-network graph that scrolled sideways at a fixed 14px a
  month, so the last two and a half years (all the full-time work) were off
  screen until someone found the scroll. It gave every entry its own hue and
  named things only on hover, which on a phone meant it named nothing.

  Now the axis runs from the first entry to today and is sized to the column,
  so today is always at the right edge. One ink: every bar is the accent at a
  low wash, and the current role is the one solid bar. Names are printed in a
  label column rather than on the bars, because at this scale a three-month
  internship is thirty pixels wide and no name fits inside it. Each row links
  to its page; nothing needs a hover.
*/

interface Row {
  key: string;
  label: string;
  sub: string;
  /** Absent where the entry has no page of its own. */
  href?: string;
  start: number;
  end: number;
  current: boolean;
  range: string;
}

function RowLink({ href, ...rest }: { href?: string; className: string; title: string; children: React.ReactNode }) {
  return href ? <Link href={href} {...rest} /> : <div {...rest} />;
}

/** "Busineswise (aka LMWisemen)" → "Busineswise"; "Indian Institute of Technology, Madras" → "IIT Madras". */
function shortCompany(name: string): string {
  return name
    .replace(/\s*\(.*\)$/, "")
    .replace(/ - .*$/, "")
    .replace(/^Indian Institute of Technology,?\s*/, "IIT ")
    .replace(/,\s*[A-Z][a-z]+$/, "");
}

export function CareerStrip({ portfolio, now }: { portfolio: Portfolio; now: number }) {
  const { registerLandmark, activeLandmark } = useUIControl();
  const work: Row[] = portfolio.experience
    .map((e): Row | null => {
      const start = monthIndex(e.startDate, false);
      if (start === null) return null;
      const end = e.endDate ? (monthIndex(e.endDate, false) ?? now) : now;
      return {
        key: e.slug,
        label: e.role,
        sub: shortCompany(e.company),
        href: entityPath("experience", e.slug),
        start,
        end: Math.max(end, start),
        current: !e.endDate,
        range: `${formatMonth(e.startDate)} – ${e.endDate ? formatMonth(e.endDate) : "now"}`,
      };
    })
    .filter((r): r is Row => r !== null)
    .sort((a, b) => b.start - a.start);

  const study: Row[] = portfolio.education
    .map((e): Row | null => {
      const start = monthIndex(e.startYear, false);
      if (start === null) return null;
      // A degree that ends in a year is taken to end mid-year, the usual term.
      const end = e.endYear ? (monthIndex(e.endYear, false) ?? now) + 5 : now;
      const abbr = e.degree.split(" - ").at(-1) ?? e.degree;
      return {
        key: e.slug,
        label: e.field ? `${abbr}, ${e.field}` : e.degree,
        sub: shortCompany(e.institution),
        href: e.body?.length ? entityPath("education", e.slug) : undefined,
        start,
        end: Math.min(Math.max(end, start), now),
        current: !e.endYear,
        range: `${e.startYear} – ${e.endYear ?? "now"}`,
      };
    })
    .filter((r): r is Row => r !== null)
    .sort((a, b) => b.start - a.start);

  const all = [...work, ...study];
  if (!all.length) return null;

  // From January of the first year to the month after today.
  const from = Math.floor(Math.min(...all.map((r) => r.start)) / 12) * 12;
  const to = now + 1;
  const span = Math.max(1, to - from);
  const pct = (m: number) => ((m - from) / span) * 100;

  const years: number[] = [];
  for (let y = from / 12; y * 12 <= to; y++) years.push(y);

  const lane = (title: string, rows: Row[], kind: "work" | "study") =>
    rows.length > 0 && (
      <div className="mt-5 first:mt-0">
        <p className="mb-1.5 font-mono text-[10px] uppercase tracking-widest text-muted">{title}</p>
        <ul className="space-y-1">
          {rows.map((r) => (
            <li key={r.key}>
              <RowLink
                href={r.href}
                className="group grid items-center gap-x-4 gap-y-1 rounded-[var(--radius)] py-1 md:grid-cols-[21rem_minmax(0,1fr)]"
                title={`${r.label}, ${r.sub} · ${r.range}`}
              >
                <span className="min-w-0 truncate text-sm">
                  <span className="text-text group-hover:text-accent">{r.label}</span>
                  <span className="text-muted"> · {r.sub}</span>
                </span>
                <span className="relative block h-3.5">
                  {/* Year gridlines, so a bar's position reads without the axis. */}
                  <span aria-hidden="true" className="absolute inset-0 rounded-[2px] bg-elevated/60" />
                  <span
                    className={`absolute inset-y-0 rounded-[2px] border transition-colors ${
                      r.current
                        ? "border-accent bg-accent"
                        : kind === "work"
                          ? "border-accent/35 bg-accent/15 group-hover:bg-accent/30"
                          : "border-hairline bg-muted/15 group-hover:bg-muted/25"
                    }`}
                    style={{
                      left: `${pct(r.start)}%`,
                      width: `max(4px, ${pct(r.end + 1) - pct(r.start)}%)`,
                    }}
                  />
                  <span className="sr-only">{r.range}</span>
                </span>
              </RowLink>
            </li>
          ))}
        </ul>
      </div>
    );

  return (
    /*
      Still the "life-graph" landmark, so the tour's About stop lands here and
      rings it, exactly as it did on the old chart.
    */
    <div
      ref={(el) => registerLandmark("life-graph", el)}
      className={`mt-16 rounded-[var(--radius)] transition-shadow duration-500 ${
        activeLandmark === "life-graph"
          ? "shadow-[0_0_0_2px_var(--accent),0_0_0_10px_color-mix(in_srgb,var(--accent)_14%,transparent)]"
          : "shadow-none"
      }`}
    >
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-display text-xl">The whole thing, on one track</h3>
        <p className="font-mono text-[10px] uppercase tracking-widest text-muted">
          Filled: now · tap a row to open it
        </p>
      </div>

      {lane("Work", work, "work")}
      {lane("Study", study, "study")}

      {/* The axis, under the bar column only. */}
      <div className="mt-2 md:grid md:grid-cols-[21rem_minmax(0,1fr)] md:gap-x-4" aria-hidden="true">
        <span className="hidden md:block" />
        <div className="relative h-4 font-mono text-[10px] tabular-nums text-muted">
          {years.map((y) => {
            const left = pct(y * 12);
            if (left > 97) return null;
            return (
              <span key={y} className="absolute top-0 -translate-x-1/2 first:translate-x-0" style={{ left: `${left}%` }}>
                {/* Every other year on a phone, or the labels collide. */}
                <span className={(y - from / 12) % 2 ? "hidden sm:inline" : ""}>{y}</span>
              </span>
            );
          })}
          <span className="absolute right-0 top-0 text-accent">now</span>
        </div>
      </div>
    </div>
  );
}
