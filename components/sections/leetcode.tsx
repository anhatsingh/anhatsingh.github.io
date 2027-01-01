"use client";

import { Section } from "./section";
import { formatNumber } from "@/lib/format";
import type { LeetCodeStats } from "@/lib/leetcode/service";

/*
  Problem solving, smaller and honest.

  It used to be a full section with the display heading, a global rank, and
  bars filled to 62 of 983 and 10 of 1,006 — the design itself pointing at how
  much was left. Now it states the counts as counts, names the strongest
  topics, and links to the profile. The difficulty colours went with the bars;
  the rest of the page uses one ink.
*/
export function LeetCode({ stats }: { stats: LeetCodeStats | null }) {
  // No username set, unknown user, or LeetCode is unreachable — hide entirely
  // rather than render an empty shell.
  if (!stats || stats.totalSolved === 0) return null;

  const counts = [
    { label: "solved", value: stats.totalSolved },
    ...stats.breakdown.map((d) => ({ label: d.difficulty.toLowerCase(), value: d.solved })),
  ];

  return (
    <Section
      id="leetcode"
      size="minor"
      title="Problem solving"
      aside={
        <a href={stats.profileUrl} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">
          LeetCode · @{stats.username} →
        </a>
      }
    >
      <div className="flex flex-wrap items-end gap-x-12 gap-y-8">
        <dl className="flex flex-wrap gap-x-10 gap-y-4">
          {counts.map((c) => (
            // Label after the number visually, but first in the markup, as a dl expects.
            <div key={c.label} className="flex flex-col-reverse">
              <dt className="mt-1 font-mono text-[11px] uppercase tracking-widest text-muted">{c.label}</dt>
              <dd className="font-display text-4xl tabular-nums">{formatNumber(c.value)}</dd>
            </div>
          ))}
        </dl>

        {stats.topTags.length > 0 && (
          <div className="min-w-0 flex-1 md:max-w-md md:ml-auto">
            <h3 className="mb-2.5 font-mono text-[11px] uppercase tracking-widest text-muted">Strongest topics</h3>
            <ul className="flex flex-wrap gap-2">
              {stats.topTags.slice(0, 6).map((t) => (
                <li
                  key={t.name}
                  className="rounded-full border border-accent/30 bg-accent/10 px-2.5 py-1 font-mono text-xs text-accent"
                >
                  {t.name}
                  <span className="ml-1.5 tabular-nums opacity-70">{t.solved}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Section>
  );
}
