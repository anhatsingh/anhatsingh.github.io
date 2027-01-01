"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { Highlightable, Section } from "./section";
import { useUIControl } from "@/components/ui-control";
import { LogoPlate } from "@/components/ui/logo-plate";
import { durationMonths, formatDuration, formatMonth, monthIndex } from "@/lib/content/timeline";
import { entityPath, itemId, type Experience as ExperienceItem } from "@/lib/content/types";

/*
  Pick a role, read one at a time.

  The timeline printed every bullet and every tool for every role: 5,900px on
  a desktop, 12,500px on a phone, with 38 and 66 tool chips under single
  roles. Now every role stays visible as a list — dates and company, the scan a
  recruiter does first — and only the chosen one opens, with its strongest
  highlights and top tools. The rest is on the role's own page, one link away.

  From md the list and the open role sit side by side; below md the role opens
  in place under its row, like an accordion. The open role is rendered in both
  spots and one is display:none, so neither copy is in the accessibility tree
  twice.

  The chatbot can still point at any role: a highlight selects it.
*/

/** How many highlights and tools the open role shows before "see all". */
const TOP_HIGHLIGHTS = 4;
const TOP_TECH = 8;

function range(e: ExperienceItem): string {
  const from = formatMonth(e.startDate);
  const to = e.endDate ? formatMonth(e.endDate) : "now";
  // "Apr 2026 – Jul 2026" reads better as "Apr – Jul 2026".
  const [fm, fy] = from.split(" ");
  const [tm, ty] = to.split(" ");
  if (fy && ty && fy === ty) return `${fm} – ${tm} ${ty}`;
  return `${from} – ${to}`;
}

function RoleDetail({ e, posts }: { e: ExperienceItem; posts: number }) {
  const months = durationMonths(e.startDate, e.endDate);
  const extraHighlights = e.highlights.length - TOP_HIGHLIGHTS;
  const extraTech = e.tech.length - TOP_TECH;

  return (
    <div>
      <div className="flex items-start gap-3">
        <LogoPlate src={e.logoUrl} name={e.company} />
        <div className="min-w-0">
          <h3 className="font-display text-2xl leading-tight">
            <Link href={entityPath("experience", e.slug)} className="transition-colors hover:text-accent">
              {e.role}
            </Link>
          </h3>
          <p className="mt-0.5">
            {e.companyUrl ? (
              <a href={e.companyUrl} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">
                {e.company}
              </a>
            ) : (
              <span className="text-accent">{e.company}</span>
            )}
            <span className="font-mono text-xs text-muted">
              {" "}
              · {range(e)}
              {months > 0 && <> · {formatDuration(months)}</>}
              {e.location && <> · {e.location}</>}
            </span>
          </p>
        </div>
      </div>

      {(e.shortSummary || e.summary) && (
        <p className="mt-4 max-w-2xl leading-relaxed text-text/80">{e.shortSummary || e.summary}</p>
      )}

      {e.highlights.length > 0 && (
        <ul className="mt-4 max-w-2xl space-y-2">
          {e.highlights.slice(0, TOP_HIGHLIGHTS).map((h, i) => (
            <li key={i} className="flex gap-2 leading-relaxed text-muted">
              <span className="mt-2.5 h-1 w-1 shrink-0 rounded-full bg-accent" aria-hidden="true" />
              <span>{h}</span>
            </li>
          ))}
        </ul>
      )}

      {e.tech.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-1.5">
          {e.tech.slice(0, TOP_TECH).map((t) => (
            <li key={t} className="rounded-full border border-hairline px-2 py-0.5 font-mono text-[11px] text-muted">
              {t}
            </li>
          ))}
          {extraTech > 0 && <li className="px-1 py-0.5 font-mono text-[11px] text-muted">+{extraTech} more</li>}
        </ul>
      )}

      <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 font-mono text-[11px] uppercase tracking-widest">
        <Link href={entityPath("experience", e.slug)} className="text-accent hover:underline">
          {extraHighlights > 0 ? `All ${e.highlights.length} highlights →` : "The full role →"}
        </Link>
        {posts > 0 && (
          <Link href={`/blog/role/${e.slug}`} className="text-accent hover:underline">
            {posts} {posts === 1 ? "post" : "posts"} from this role →
          </Link>
        )}
      </div>
    </div>
  );
}

export function Experience({
  experience,
  postsByRole = {},
}: {
  experience: ExperienceItem[];
  postsByRole?: Record<string, number>;
}) {
  const roles = [...experience].sort(
    (a, b) => (monthIndex(b.startDate) ?? 0) - (monthIndex(a.startDate) ?? 0),
  );
  const [selected, setSelected] = useState(roles[0]?.slug);
  const { highlights } = useUIControl();
  const uid = useId();

  // A role the chatbot highlights becomes the open one.
  const highlightedRole = Object.keys(highlights)
    .find((k) => k.startsWith("experience:"))
    ?.slice("experience:".length);
  useEffect(() => {
    if (highlightedRole && roles.some((r) => r.slug === highlightedRole)) setSelected(highlightedRole);
    // roles is derived from props each render; the slug is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightedRole]);

  if (!roles.length) return null;
  const open = roles.find((r) => r.slug === selected) ?? roles[0];
  const first = roles.at(-1)!;

  return (
    <Section
      id="experience"
      title="Where I've worked"
      aside={`${roles.length} roles · ${first.startDate.slice(0, 4)}–now`}
    >
      <div className="grid overflow-hidden rounded-[var(--radius)] border border-hairline bg-surface md:grid-cols-[18rem_minmax(0,1fr)] lg:grid-cols-[20rem_minmax(0,1fr)]">
        <ol className="md:border-r md:border-hairline">
          {roles.map((e, i) => {
            const isOpen = e.slug === open.slug;
            return (
              <li key={e.slug} className={i > 0 ? "border-t border-hairline" : ""}>
                <Highlightable itemId={itemId("experience", e.slug)}>
                  <button
                    type="button"
                    onClick={() => setSelected(e.slug)}
                    aria-expanded={isOpen}
                    aria-controls={`${uid}-${e.slug} ${uid}-pane`}
                    className={`-ml-4 block w-[calc(100%+1rem)] border-l-2 px-4 py-3.5 text-left transition-colors ${
                      isOpen ? "border-accent bg-accent/[0.06]" : "border-transparent hover:bg-elevated/60"
                    }`}
                  >
                    <span className={`block leading-snug ${isOpen ? "font-medium text-text" : "text-text/85"}`}>
                      {e.role}
                    </span>
                    <span className="mt-1 block font-mono text-[10px] uppercase tracking-widest text-muted">
                      {e.company.replace(/\s*\(.*\)$/, "").replace(/ - .*$/, "")} · {range(e)}
                    </span>
                  </button>
                </Highlightable>

                {/* Phone: the open role unfolds under its own row. */}
                {isOpen && (
                  <div id={`${uid}-${e.slug}`} className="border-t border-hairline px-4 pb-6 pt-5 md:hidden">
                    <RoleDetail e={e} posts={postsByRole[e.slug] ?? 0} />
                  </div>
                )}
              </li>
            );
          })}
        </ol>

        <div id={`${uid}-pane`} className="hidden p-6 md:block lg:p-8">
          <RoleDetail e={open} posts={postsByRole[open.slug] ?? 0} />
        </div>
      </div>
    </Section>
  );
}
