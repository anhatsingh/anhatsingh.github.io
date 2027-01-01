"use client";

import { Section } from "./section";
import { formatNumber } from "@/lib/format";
import type { ContributionLevel, GitHubStats } from "@/lib/github/service";

/*
  GitHub activity, framed around velocity rather than popularity.

  Deliberately no star counts anywhere: for someone with few stars they'd
  undersell real work. Contributions, merged PRs — especially into other
  people's repos — and recency are the honest signals.

  The heatmap is themed with the site accent instead of GitHub's green so it
  reads as part of the page rather than an embedded widget.
*/

const LEVEL_CLASS: Record<ContributionLevel, string> = {
  NONE: "bg-hairline",
  FIRST_QUARTILE: "bg-accent/25",
  SECOND_QUARTILE: "bg-accent/50",
  THIRD_QUARTILE: "bg-accent/75",
  FOURTH_QUARTILE: "bg-accent",
};

/*
  Slim: the year's graph and one sentence.

  It used to add six equal stats, an eight-colour language bar and a list of
  the most recently pushed public repos, which put "rubecube" with no
  description beside the work that matters. What's left is the part that says
  something: how much, how steadily, and where to check.
*/
export function GitHub({ stats }: { stats: GitHubStats | null }) {
  // No token configured, or GitHub is down — hide rather than render an empty shell.
  if (!stats) return null;

  const profile = `https://github.com/${stats.username}`;

  return (
    <Section id="github" size="minor" title="What I've been shipping">
      <p className="max-w-3xl text-lg leading-relaxed">
        <span className="font-display text-accent tabular-nums">{formatNumber(stats.totalContributions)}</span>{" "}
        contributions in the last year
        {stats.restrictedContributions > 0 && <> ({formatNumber(stats.restrictedContributions)} of them private)</>},{" "}
        <span className="font-medium tabular-nums">{formatNumber(stats.commits)}</span> commits and{" "}
        <span className="font-medium tabular-nums">{formatNumber(stats.mergedPrs)}</span> merged pull requests.
      </p>

      {/*
        Columns share the width instead of being fixed 11px squares, so the
        year fills the column rather than stopping two-thirds across. Below sm
        only the last 26 weeks show; a year of 3px squares is unreadable.
      */}
      <div
        className="mt-6 grid gap-[3px]"
        style={{ gridTemplateColumns: `repeat(${stats.weeks.length}, minmax(0, 1fr))` }}
        role="img"
        aria-label={`Contribution heatmap: ${stats.totalContributions} contributions over the past year`}
      >
        {stats.weeks.map((week, wi) => (
          <div
            key={wi}
            className={`grid grid-rows-7 gap-[3px] ${wi < stats.weeks.length - 26 ? "max-sm:hidden" : ""}`}
          >
            {week.map((day) => (
              <span
                key={day.date}
                title={`${day.count} on ${day.date}`}
                className={`aspect-square w-full rounded-[2px] ${LEVEL_CLASS[day.level]}`}
              />
            ))}
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between font-mono text-[10px] uppercase tracking-widest text-muted">
        <span>
          <span className="sm:hidden">6 months ago</span>
          <span className="hidden sm:inline">12 months ago</span>
        </span>
        <a href={profile} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">
          github.com/{stats.username} →
        </a>
        <span>this week</span>
      </div>
    </Section>
  );
}
