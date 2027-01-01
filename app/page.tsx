import type { Metadata } from "next";
import { SiteShell } from "@/components/site-shell";
import { JsonLd } from "@/components/seo/json-ld";
import { About } from "@/components/sections/about";
import { Contact } from "@/components/sections/contact";
import { Education } from "@/components/sections/education";
import { Experience } from "@/components/sections/experience";
import { GitHub } from "@/components/sections/github";
import { Hero } from "@/components/sections/hero";
import { LeetCode } from "@/components/sections/leetcode";
import { Projects } from "@/components/sections/projects";
import { Skills } from "@/components/sections/skills";
import { Testimonials } from "@/components/sections/testimonials";
import { Writing } from "@/components/sections/writing";
import { defaultAvatar } from "@/components/ui/default-avatar";
import { getSitePortfolio, type Portfolio } from "@/lib/content";
import type { Block } from "@/lib/content/blocks";
import { getGitHubStats } from "@/lib/github/service";
import { getLeetCodeStats } from "@/lib/leetcode/service";
import { collectVocabulary } from "@/lib/content/vocabulary";
import { getContentLinks, seriesSlug } from "@/lib/content/entities";
import { buildSystems } from "@/lib/content/systems";
import { FooterAsk } from "@/components/sections/footer-ask";
import { socialLinks } from "@/lib/content/types";
import type { SeriesShelfItem } from "@/components/sections/writing";
import { entityPath } from "@/lib/content/types";
import {
  SITE_URL,
  absoluteUrl,
  buildDescription,
  buildPersonJsonLd,
  buildProjectsJsonLd,
} from "@/lib/seo";

/*
  Regenerate at most once a minute.

  Without this the page inherited a 1-hour revalidate from the GitHub fetch's
  own TTL, so a change made straight to the database took up to an hour to
  appear. Edits through /admin were fine — those call revalidatePath and update
  instantly — but anything out-of-band (a SQL editor, a maintenance script)
  looked like it simply hadn't worked.

  This costs at most one Supabase read per minute, and only when someone is
  actually visiting. The GitHub and LeetCode fetches keep their own longer TTLs
  regardless, so a faster page doesn't mean hammering third-party APIs.
*/
export const revalidate = 60;

/*
  Server component. Content and GitHub stats are both fetched here so the page
  arrives complete — no client-side waterfall, the chatbot is guaranteed to be
  reasoning over the same snapshot the visitor sees, and every word is in the
  initial HTML where a crawler can read it.
*/

/**
 * Metadata is derived from the live profile rather than hardcoded, so editing
 * the headline in /admin updates the search result and the share card too.
 */
export async function generateMetadata(): Promise<Metadata> {
  const portfolio = await getSitePortfolio();
  const { profile } = portfolio;
  const description = buildDescription(portfolio);

  const title = `${profile.name} — ${profile.tagline}`;

  return {
    title: { absolute: title },
    description,
    // Canonical stops the apex/www/vercel.app variants competing with each
    // other for the same query.
    alternates: { canonical: SITE_URL },
    keywords: [
      profile.name,
      profile.githubUsername,
      profile.tagline,
      ...portfolio.skills.slice(0, 10).map((s) => s.name),
    ].filter((k): k is string => Boolean(k)),
    authors: [{ name: profile.name, url: SITE_URL }],
    creator: profile.name,
    publisher: profile.name,
    openGraph: {
      type: "profile",
      url: SITE_URL,
      siteName: profile.name,
      title,
      description,
      locale: "en_US",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        // Lets Google show a full-length snippet and a large image rather than
        // truncating to its conservative defaults.
        "max-snippet": -1,
        "max-image-preview": "large",
        "max-video-preview": -1,
      },
    },
    verification: process.env.GOOGLE_SITE_VERIFICATION
      ? { google: process.env.GOOGLE_SITE_VERIFICATION }
      : undefined,
  };
}

export default async function HomePage() {
  const [portfolio, contentLinks] = await Promise.all([getSitePortfolio(), getContentLinks()]);

  /*
    The current month, resolved here and passed down so the life graph's
    "present" spans are identical on the server and in the browser. Computing
    it inside the client component would disagree across a timezone or a month
    boundary and hydrate with a mismatch. It refreshes with the page's own
    60-second revalidation, which is far finer than monthly.
  */
  const nowDate = new Date();
  const nowMonth = nowDate.getFullYear() * 12 + nowDate.getMonth();

  /*
    How many jobs and projects name each skill, for the Skills section's
    emphasis. Computed here rather than in the client component so the browser
    receives a small map of counts instead of every entry's tech array twice —
    and reusing collectVocabulary means it case-folds exactly the way the
    taxonomy does, rather than a second matching rule drifting away from it.
  */
  const skillEvidence: Record<string, number> = {};
  for (const term of collectVocabulary(portfolio)) {
    if (term.slug) skillEvidence[term.slug] = term.usedIn.length;
  }
  // Posts linked to a skill are proof of it too, and the ordering within each
  // category goes by the total.
  for (const link of contentLinks) {
    if (link.targetType !== "skills") continue;
    skillEvidence[link.targetSlug] = (skillEvidence[link.targetSlug] ?? 0) + 1;
  }

  // Neither third party can take the page down with it — both resolve to null
  // on any failure and their sections simply don't render.
  const [githubStats, leetcodeStats] = await Promise.all([
    portfolio.profile.githubUsername
      ? getGitHubStats(portfolio.profile.githubUsername, portfolio.profile.selectedRepos).catch(() => null)
      : null,
    portfolio.profile.leetcodeUsername
      ? getLeetCodeStats(portfolio.profile.leetcodeUsername).catch(() => null)
      : null,
  ]);

  const avatarUrl = portfolio.profile.avatarUrl?.trim()
    ? absoluteUrl(portfolio.profile.avatarUrl)
    : absoluteUrl(defaultAvatar.src);

  const projectsJsonLd = buildProjectsJsonLd(portfolio);

  /*
    The posts as the homepage reads them. Same rule as /blog: listed, and
    either hosted with a body or linking out.
  */
  const listed = portfolio.writing.filter((w) => w.showInBlogList && (w.externalUrl || w.hasBody));
  const systems = buildSystems(portfolio.writing, seriesSlug);

  /*
    One "how it works" series per flagship product, in this order. It used to
    be the six biggest series, which put two VentaWiz series and two DV-Auth
    series side by side and left Refractiv and this site off the page. The
    explainer is the right door for a first visit; the rest are a click away
    on each system. A series with no published posts drops out, and the
    biggest remaining ones fill the gap.
  */
  const SHELF = [
    "VentaWiz: how it works",
    "AI Analyst: how it works",
    "DV-Auth: how it works",
    "VentaHub: how it works",
    "Refractiv: how it works",
    "This site: how it works",
  ];
  const bySeries = new Map<string, typeof listed>();
  for (const w of listed) if (w.series) bySeries.set(w.series, [...(bySeries.get(w.series) ?? []), w]);
  const chosen = SHELF.filter((name) => bySeries.has(name));
  const fill = [...bySeries.keys()]
    .filter((name) => !chosen.includes(name) && !chosen.some((c) => c.split(":")[0] === name.split(":")[0]))
    .sort((a, b) => bySeries.get(b)!.length - bySeries.get(a)!.length);
  const shelf: SeriesShelfItem[] = [...chosen, ...fill]
    .slice(0, 6)
    .map((name) => [name, bySeries.get(name)!] as const)
    .map(([name, posts]) => {
      const first = [...posts].sort(
        (a, b) =>
          (a.seriesOrder ?? 999) - (b.seriesOrder ?? 999) || (a.publishedAt ?? "").localeCompare(b.publishedAt ?? ""),
      )[0];
      return {
        name,
        href: `/blog/series/${seriesSlug(name)}`,
        posts: posts.length,
        first: { title: first.title, href: first.externalUrl ?? entityPath("posts", first.slug) },
      };
    });

  // Posts per role, for "N posts from this role" in Experience.
  const listedSlugs = new Set(listed.map((w) => w.slug));
  const postsByRole: Record<string, number> = {};
  for (const l of contentLinks) {
    if (l.targetType !== "experience" || !listedSlugs.has(l.postSlug)) continue;
    postsByRole[l.targetSlug] = (postsByRole[l.targetSlug] ?? 0) + 1;
  }

  // The role the hero names: the current one, newest first if there are two.
  const currentRole = portfolio.experience
    .filter((e) => !e.endDate)
    .sort((a, b) => b.startDate.localeCompare(a.startDate))[0];

  /*
    What the browser gets. The sections below are client components, so every
    prop is serialized into the page. Entry bodies are only read on each
    entry's own page, so they are dropped here (education keeps whether it has
    one, for its "details" link); without this the homepage was 1.5 MB.
  */
  const lean = <T extends { body: Block[] }>(rows: T[]): T[] => rows.map((r) => ({ ...r, body: [] }));
  const client: Portfolio = {
    ...portfolio,
    experience: lean(portfolio.experience),
    projects: lean(portfolio.projects),
    skills: lean(portfolio.skills),
    certifications: lean(portfolio.certifications),
    education: portfolio.education.map((e) => ({ ...e, body: e.body.length ? e.body.slice(0, 1) : [] })),
    // The Writing section gets its six posts on its own, and nothing else
    // that is sent the portfolio (the About section's graph) reads posts.
    writing: [],
  };

  return (
    <>
      <JsonLd data={buildPersonJsonLd(portfolio, avatarUrl)} />
      {projectsJsonLd && <JsonLd data={projectsJsonLd} />}

      <SiteShell
        name={portfolio.profile.name}
        resumeUrl={portfolio.profile.resumeUrl}
      >
        {/*
          Who he is, then the evidence: what he built, where, what he wrote and
          who vouches for it, then the study and the numbers, then contact.
        */}
        <Hero
          profile={portfolio.profile}
          current={currentRole ? { role: currentRole.role, company: currentRole.company } : undefined}
        />
        <About profile={portfolio.profile} portfolio={client} nowMonth={nowMonth} />
        <Projects projects={client.projects} systems={systems} />
        <Experience experience={client.experience} postsByRole={postsByRole} />
        <Writing series={shelf} totalPosts={listed.length} totalSeries={bySeries.size} />
        <Testimonials testimonials={portfolio.testimonials} />
        <Education education={client.education} certifications={client.certifications} />
        <Skills skills={client.skills} evidence={skillEvidence} />
        <GitHub stats={githubStats} />
        <LeetCode stats={leetcodeStats} />
        <Contact profile={portfolio.profile} />

        <FooterAsk socials={socialLinks(portfolio.profile)} />
      </SiteShell>
    </>
  );
}
