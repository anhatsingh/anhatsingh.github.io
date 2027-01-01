import type { Writing } from "./types";

/*
  The systems the homepage leads with.

  The projects table holds college work (2020–2023); the systems that the
  posts are actually about — VentaWiz, DV-Auth, the AI Analyst and the rest —
  were only ever described inside experience bullets. This list names them and
  ties each to the blog series that documents it, so the homepage can show the
  real work and every number on it comes from the posts themselves: how many
  write-ups, and the years they span.

  A system whose series has no published posts is dropped rather than shown
  with "0 write-ups".
*/

export interface SystemDef {
  key: string;
  name: string;
  where: string;
  /** One line for the index. */
  line: string;
  /** Longer description, for the featured card. */
  description?: string;
  /** Series that document it. The first is where the links go. */
  series: string[];
  /** Screenshot for the featured card. */
  image?: { url: string; alt: string };
  tech?: string[];
}

const MEDIA = "https://hovyqgvqkwvohxvxxluu.supabase.co/storage/v1/object/public/media/";

export const SYSTEMS: SystemDef[] = [
  {
    key: "ventawiz",
    name: "VentaWiz",
    where: "Dom Ventas Global",
    line: "The platform that replaces VentaHub",
    description:
      "The platform that replaces VentaHub. An ingestion service records every marketplace payload in an append-only log; the backend loads it by watermark, and dbt marts sit on top, with no messages passing between the two services.",
    series: ["VentaWiz: backend and marts", "VentaWiz: ingestion", "The VentaWiz web app"],
    image: {
      url: `${MEDIA}post-rebuilding-the-ventawiz-frontend-as-a-vite-spa-vw-dashb-mycml70j.webp`,
      alt: "The VentaWiz dashboard: sales KPIs, a sales-by-channel breakdown and a month-over-month chart",
    },
    tech: ["Python", "FastAPI", "PostgreSQL", "dbt", "Dagster", "React"],
  },
  {
    key: "ai-analyst",
    name: "The AI Analyst",
    where: "Dom Ventas Global",
    line: "SQL the model writes, run under the asker's own access",
    series: ["The AI Analyst"],
  },
  {
    key: "dv-auth",
    name: "DV-Auth",
    where: "Dom Ventas Global",
    line: "Single sign-on for every company app",
    series: ["One sign-in: DV-Auth"],
  },
  {
    key: "hrms",
    name: "The HRMS, rebuilt",
    where: "Dom Ventas Global",
    line: "Full history, an audit trail, document signing and onboarding",
    series: ["Rebuilding the HRMS"],
  },
  {
    key: "ventahub",
    name: "VentaHub",
    where: "Dom Ventas Global",
    line: "The operating platform for the company's marketplaces",
    series: ["Building VentaHub", "Shipping VentaHub", "Amazon Ads in VentaHub", "The report library"],
  },
  {
    key: "ventaforum",
    name: "VentaForum",
    where: "Dom Ventas Global",
    line: "A members-only forum whose AI answers from its own posts and meetings",
    series: ["VentaForum"],
  },
  {
    key: "refractiv",
    name: "Refractiv map app",
    where: "Mavenzeit",
    line: "A map-first real-estate platform for web and iOS",
    series: ["Refractiv: the map app", "Refractiv: the property data", "The real-estate AI platform"],
  },
];

export interface SystemCard extends Omit<SystemDef, "series"> {
  posts: number;
  years: string;
  /** Series slug the card links to. */
  href: string;
  series: Array<{ name: string; href: string; posts: number }>;
}

export function buildSystems(writing: Writing[], slugOf: (series: string) => string): SystemCard[] {
  const listed = writing.filter((w) => w.showInBlogList && (w.externalUrl || w.hasBody) && w.series);

  const out: SystemCard[] = [];
  for (const def of SYSTEMS) {
    const parts = def.series
      .map((name) => {
        const posts = listed.filter((w) => w.series === name);
        return { name, href: `/blog/series/${slugOf(name)}`, posts: posts.length, list: posts };
      })
      .filter((s) => s.posts > 0);
    if (!parts.length) continue;

    const yearsSeen = parts
      .flatMap((s) => s.list.map((w) => w.publishedAt?.slice(0, 4)))
      .filter((y): y is string => Boolean(y))
      .sort();
    const from = yearsSeen[0];
    const to = yearsSeen.at(-1);

    out.push({
      ...def,
      posts: parts.reduce((n, s) => n + s.posts, 0),
      years: !from ? "" : from === to ? from : `${from}–${to!.slice(2)}`,
      href: parts[0].href,
      series: parts.map(({ name, href, posts }) => ({ name, href, posts })),
    });
  }
  return out;
}
