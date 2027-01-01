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
  /**
   * Series that document it, the "how it works" explainer first: the card's
   * own link goes there, and each series gets a link of its own labelled by
   * its angle ("building it", "ingestion").
   */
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
    series: [
      "VentaWiz: how it works",
      "VentaWiz: ingestion",
      "VentaWiz: backend and marts",
      "VentaWiz: the web app",
      "VentaWiz: replacing VentaHub",
    ],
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
    series: ["AI Analyst: how it works", "AI Analyst: building it"],
  },
  {
    key: "dv-auth",
    name: "DV-Auth",
    where: "Dom Ventas Global",
    line: "Single sign-on for every company app",
    series: ["DV-Auth: how it works", "DV-Auth: building it"],
  },
  {
    key: "hrms",
    name: "The HRMS, rebuilt",
    where: "Dom Ventas Global",
    line: "Full history, an audit trail, document signing and onboarding",
    series: ["HRMS: how it works", "HRMS: rebuilding it"],
  },
  {
    key: "ventahub",
    name: "VentaHub",
    where: "Dom Ventas Global",
    line: "The operating platform for the company's marketplaces",
    series: ["VentaHub: how it works", "VentaHub: building it", "VentaHub: Amazon Ads"],
  },
  {
    key: "ventaforum",
    name: "VentaForum",
    where: "Dom Ventas Global",
    line: "A members-only forum whose AI answers from its own posts and meetings",
    series: ["VentaForum: how it works", "VentaForum: building it"],
  },
  {
    key: "refractiv",
    name: "Refractiv map app",
    where: "Mavenzeit",
    line: "A map-first real-estate platform for web and iOS",
    series: [
      "Refractiv: how it works",
      "Refractiv: the map app",
      "Refractiv: the property data",
      "Refractiv: building it",
    ],
  },
  {
    key: "dv-learn",
    name: "DV-Learn",
    where: "Dom Ventas Global",
    line: "The company's training platform: compulsory courses, tracked lessons, quizzes and certificates",
    series: ["DV-Learn: how it works", "DV-Learn: building it"],
  },
  {
    key: "this-site",
    name: "This site",
    where: "Personal",
    line: "A portfolio a recruiter can question, with its own AI assistant and resume pipeline",
    series: ["This site: how it works", "This site: building it", "This site: the AI assistant"],
  },
];

export interface SystemCard extends Omit<SystemDef, "series"> {
  posts: number;
  years: string;
  /** Series slug the card links to. */
  href: string;
  series: Array<{ name: string; label: string; href: string; posts: number }>;
}

/*
  "VentaWiz: how it works" → "How it works". Series are named "Product: angle",
  and on a card that already names the product, the angle is the whole label.
*/
export function seriesAngle(name: string): string {
  const angle = name.includes(": ") ? name.slice(name.indexOf(": ") + 2) : name;
  return angle.charAt(0).toUpperCase() + angle.slice(1);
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
      series: parts.map(({ name, href, posts }) => ({ name, label: seriesAngle(name), href, posts })),
    });
  }
  return out;
}
