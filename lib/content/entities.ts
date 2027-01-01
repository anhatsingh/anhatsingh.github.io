import { cache } from "react";
import { unstable_cache } from "next/cache";
import { formatPostDate } from "@/lib/format";
import { CONTENT_TAG, getSitePortfolio, getWritingBodies, getWritingBody } from "./index";
import { getCourses } from "./courses";
import { coursePath } from "./course-view";
import { blocksToPlainText, readingMinutes, type Block } from "./blocks";
import { splitProse } from "./prose";
import { tableOfContents, type TocEntry } from "./toc";
import { getPublicClient } from "@/lib/supabase/server";
import { formatMonth } from "./timeline";
import {
  entityPath,
  type Certification,
  type Education,
  type EntityType,
  type Experience,
  type Portfolio,
  type Project,
  type Skill,
  type Writing,
} from "./types";

/*
  Everything the detail pages and /blog read.

  All of it goes through the existing `getPortfolio()` rather than issuing new
  per-slug queries. That's deliberate:

   - getPortfolio is React-`cache`d, so a page rendering a detail view and the
     chatbot answering about it share one snapshot.
   - RLS already filters unpublished rows, so an unpublished slug is simply
     absent — a detail route gets a 404 for free, with no `is_published` check
     to forget.

  The whole portfolio is a few hundred rows. Fetching it to render one page is
  cheaper than the round trips a per-slug query would add, and it stays that way
  until this is a very different site.
*/

export interface ContentLink {
  postSlug: string;
  targetType: string;
  targetSlug: string;
}

/** The join table is small and read on nearly every page, so fetch it whole. */
export const getContentLinks = cache(async (): Promise<ContentLink[]> => {
  try {
    return await cachedContentLinks();
  } catch {
    return [];
  }
});

const cachedContentLinks = unstable_cache(
  async (): Promise<ContentLink[]> => {
  const db = getPublicClient();
  if (!db) return [];

  try {
    const { data, error } = await db.from("content_links").select("post_slug, target_type, target_slug");
    if (error) {
      // The table may not exist yet if schema.sql hasn't been re-run. Relations
      // are an enhancement — a missing table shouldn't take detail pages down.
      console.error("[entities] content_links unavailable:", error.message);
      return [];
    }
    return (data ?? []).map((r) => ({
      postSlug: r.post_slug as string,
      targetType: r.target_type as string,
      targetSlug: r.target_slug as string,
    }));
  } catch {
    return [];
  }
  },
  ["content-links-v1"],
  { tags: [CONTENT_TAG], revalidate: 600 },
);

/** The fields every detail page needs, whatever the underlying entity is. */
export interface DetailView {
  type: EntityType;
  slug: string;
  title: string;
  /** Small line under the title — company, category, issuer. */
  subtitle?: string;
  /** One-paragraph lead. */
  summary: string;
  /** Short achievements, where the entity has them. */
  highlights?: string[];
  body: Block[];
  heroImageUrl?: string;
  logoUrl?: string;
  showInBlogList: boolean;
  /** Right-hand facts list: dates, links, tech. */
  meta: Array<{ label: string; value: string; href?: string }>;
  tech: string[];
  readingMinutes: number;
  path: string;
}

function experienceView(e: Experience): DetailView {
  const end = e.endDate ?? "Present";
  return {
    type: "experience",
    slug: e.slug,
    title: e.role,
    subtitle: e.company,
    summary: e.summary,
    highlights: e.highlights,
    body: e.body,
    heroImageUrl: e.heroImageUrl,
    logoUrl: e.logoUrl,
    showInBlogList: e.showInBlogList,
    meta: [
      /*
        Formatted, not raw. The homepage timeline has always rendered these as
        "Sep 2022 — Dec 2022"; this list was printing the stored "2022-09",
        so the same fact appeared twice on the site in two different notations
        and the detail page looked like the one that had been forgotten.
      */
      { label: "dates", value: `${formatMonth(e.startDate)} — ${formatMonth(e.endDate)}` },
      ...(e.location ? [{ label: "location", value: e.location }] : []),
      ...(e.companyUrl ? [{ label: "company", value: e.company, href: e.companyUrl }] : []),
    ],
    tech: e.tech,
    readingMinutes: readingMinutes(e.body),
    path: entityPath("experience", e.slug),
  };
}

function projectView(p: Project): DetailView {
  return {
    type: "projects",
    slug: p.slug,
    title: p.name,
    subtitle: p.featured ? "Featured project" : "Project",
    summary: p.summary || p.description,
    body: p.body,
    heroImageUrl: p.heroImageUrl ?? p.imageUrl,
    showInBlogList: p.showInBlogList,
    meta: [
      ...(p.repoUrl ? [{ label: "code", value: "GitHub", href: p.repoUrl }] : []),
      ...(p.liveUrl ? [{ label: "live", value: "Open", href: p.liveUrl }] : []),
    ],
    tech: p.tech,
    readingMinutes: readingMinutes(p.body),
    path: entityPath("projects", p.slug),
  };
}

function skillView(s: Skill): DetailView {
  return {
    type: "skills",
    slug: s.slug,
    title: s.name,
    subtitle: s.category,
    summary: "",
    body: s.body,
    heroImageUrl: s.heroImageUrl,
    showInBlogList: s.showInBlogList,
    meta: [{ label: "category", value: s.category }],
    tech: [],
    readingMinutes: readingMinutes(s.body),
    path: entityPath("skills", s.slug),
  };
}

/*
  Whether a degree has a page at all.

  Education is the one type where a published row does not automatically get a
  URL. Two of the four rows are schools, and a page with nothing on it is a thin
  entry in the sitemap rather than something a reader wants — which matters
  rather more two weeks after an indexing problem was straightened out.

  One predicate, three callers: generateStaticParams through getSlugs, the
  sitemap through getAllDetailPaths, and whether the homepage card is a link.
  They fail in different directions when they disagree, and all three failures
  are silent.
*/
export function educationHasPage(e: Education): boolean {
  // Optional-chained: a database that has not run the migration yet returns
  // rows with no body at all, and the site should degrade to "no page" rather
  // than throwing on every render.
  // A degree with courses has a page even with no write-up: the coursework
  // is the page.
  return Boolean(e.body?.length) || (e.courseCount ?? 0) > 0;
}

function educationView(e: Education): DetailView {
  const years = [e.startYear, e.endYear ?? "Present"].filter(Boolean).join(" — ");

  return {
    type: "education",
    slug: e.slug,
    title: e.degree,
    subtitle: e.institution,
    summary: e.summary,
    highlights: e.highlights,
    body: e.body,
    heroImageUrl: e.heroImageUrl,
    logoUrl: e.logoUrl,
    showInBlogList: e.showInBlogList,
    meta: [
      ...(e.field ? [{ label: "field", value: e.field }] : []),
      /*
        Labelled "years" deliberately. The share card picks a date to print by
        looking for a meta label matching /date|year|when/ — call this "dates"
        and the card loses its date line.
      */
      ...(years ? [{ label: "years", value: years }] : []),
      ...(e.note ? [{ label: "note", value: e.note }] : []),
    ],
    tech: e.tech,
    readingMinutes: readingMinutes(e.body),
    path: entityPath("education", e.slug),
  };
}

function certificationView(c: Certification): DetailView {
  return {
    type: "certifications",
    slug: c.slug,
    title: c.name,
    subtitle: c.issuer,
    summary: "",
    body: c.body,
    heroImageUrl: c.heroImageUrl,
    logoUrl: c.logoUrl,
    showInBlogList: c.showInBlogList,
    meta: [
      { label: "issuer", value: c.issuer },
      ...(c.issueDate ? [{ label: "issued", value: c.issueDate }] : []),
      ...(c.credentialUrl ? [{ label: "credential", value: "Verify", href: c.credentialUrl }] : []),
    ],
    tech: [],
    readingMinutes: readingMinutes(c.body),
    path: entityPath("certifications", c.slug),
  };
}

function postView(w: Writing): DetailView {
  return {
    type: "posts",
    slug: w.slug,
    title: w.title,
    subtitle: w.source,
    summary: w.summary,
    body: w.body,
    heroImageUrl: w.heroImageUrl ?? w.imageUrl,
    showInBlogList: w.showInBlogList,
    meta: [
      ...(w.publishedAt ? [{ label: "published", value: formatPostDate(w.publishedAt) }] : []),
      ...(w.externalUrl ? [{ label: "original", value: w.source ?? "Read there", href: w.externalUrl }] : []),
    ],
    tech: [],
    readingMinutes: w.hasBody ? w.readingMinutes : readingMinutes(w.body),
    path: entityPath("posts", w.slug),
  };
}

/** Returns null for an unknown or unpublished slug — the route turns that into a 404. */
export async function getDetail(type: EntityType, slug: string): Promise<DetailView | null> {
  const p = await getSitePortfolio();

  switch (type) {
    case "experience": {
      const row = p.experience.find((e) => e.slug === slug);
      return row ? experienceView(row) : null;
    }
    case "projects": {
      const row = p.projects.find((x) => x.slug === slug);
      return row ? projectView(row) : null;
    }
    case "skills": {
      const row = p.skills.find((x) => x.slug === slug);
      return row ? skillView(row) : null;
    }
    case "education": {
      const row = p.education.find((x) => x.slug === slug);
      /*
        No body, no page. The same predicate getSlugs and the sitemap use, so a
        hand-typed URL for a school 404s rather than rendering an empty shell.
      */
      return row && educationHasPage(row) ? educationView(row) : null;
    }
    case "certifications": {
      const row = p.certifications.find((x) => x.slug === slug);
      return row ? certificationView(row) : null;
    }
    case "posts": {
      const row = p.writing.find((x) => x.slug === slug);
      if (!row) return null;
      // The one place a post's body is needed: its own page.
      return postView({ ...row, body: row.hasBody ? await getWritingBody(slug) : [] });
    }
  }
}

/** Slugs for generateStaticParams. Unpublished rows never reach here (RLS). */
export async function getSlugs(type: EntityType): Promise<string[]> {
  const p = await getSitePortfolio();
  const source =
    type === "experience" ? p.experience
    : type === "projects" ? p.projects
    : type === "skills" ? p.skills
    /*
      Every published degree, not only the ones with a page.

      generateStaticParams answers "which of these should be prebuilt", not
      "which exist" — and returning an empty array flipped the whole route to
      static, so a request for any slug hit a page that could no longer fetch
      anything and returned 500 instead of 404. The gate lives in getDetail and
      in the sitemap, which are the two places it actually means something.
    */
    : type === "education" ? p.education
    : type === "certifications" ? p.certifications
    : p.writing;
  return source.map((row) => row.slug);
}

/** Posts explicitly linked to this entity via content_links. */
export async function getRelatedPosts(type: EntityType, slug: string): Promise<Writing[]> {
  const [p, links] = await Promise.all([getSitePortfolio(), getContentLinks()]);
  const wanted = new Set(
    links.filter((l) => l.targetType === type && l.targetSlug === slug).map((l) => l.postSlug),
  );
  return p.writing.filter((w) => wanted.has(w.slug));
}

export interface SkillEvidence {
  experience: Experience[];
  projects: Project[];
  /*
    Where it was taught, kept apart from where it was used.

    Deliberately a separate list rather than folded in with the rest: study is
    not the same claim as work, and the timeline answer is careful about
    exactly that. It also never reaches collectVocabulary or skillTenure, so
    tagging a degree with Python cannot quietly add months to "how much Python
    experience does he have".
  */
  education: Education[];
  posts: Writing[];
}

/*
  A skill page assembles itself.

  Matching is on the `tech[]` arrays that already exist on experience and
  projects, compared case-insensitively — "PyTorch" in a tech list should match
  the skill whose name is "PyTorch" without anyone maintaining a third list.
*/
export async function getSkillEvidence(skill: Skill): Promise<SkillEvidence> {
  const [p, posts] = await Promise.all([getSitePortfolio(), getRelatedPosts("skills", skill.slug)]);
  const needle = skill.name.toLowerCase();
  const matches = (tech: string[]) => tech.some((t) => t.toLowerCase() === needle);

  return {
    experience: p.experience.filter((e) => matches(e.tech)),
    projects: p.projects.filter((x) => matches(x.tech)),
    education: p.education.filter((x) => matches(x.tech)),
    posts,
  };
}

export interface BlogEntry {
  type: EntityType;
  slug: string;
  title: string;
  summary: string;
  imageUrl?: string;
  /** Set when the canonical version lives elsewhere. */
  externalUrl?: string;
  source?: string;
  publishedAt?: string;
  readingMinutes: number;
  path: string;
}

/*
  Everything that belongs in /blog, from two sources:

   1. Posts (the `writing` table), internal or external.
   2. Entity pages whose author flipped show_in_blog_list on — an experience
      write-up that reads as an article rather than a CV entry.

  An entity page with an empty body is excluded even when the flag is on: a
  blog index entry that opens onto a bare heading is worse than no entry.
*/
export async function getBlogEntries(): Promise<BlogEntry[]> {
  const p = await getSitePortfolio();
  const entries: BlogEntry[] = [];

  for (const w of p.writing) {
    // An external post needs no body; an internal one is only real once written.
    if (!w.externalUrl && !w.hasBody) continue;
    if (!w.showInBlogList) continue;

    entries.push({
      type: "posts",
      slug: w.slug,
      title: w.title,
      summary: w.summary,
      imageUrl: w.heroImageUrl ?? w.imageUrl,
      externalUrl: w.externalUrl,
      source: w.source,
      publishedAt: w.publishedAt,
      readingMinutes: w.readingMinutes,
      path: entityPath("posts", w.slug),
    });
  }

  const flagged: Array<[EntityType, Array<Experience | Project | Skill | Education | Certification>]> = [
    ["experience", p.experience],
    ["projects", p.projects],
    ["skills", p.skills],
    ["education", p.education],
    ["certifications", p.certifications],
  ];

  for (const [type, rows] of flagged) {
    for (const row of rows) {
      if (!row.showInBlogList || row.body.length === 0) continue;
      const view =
        type === "experience" ? experienceView(row as Experience)
        : type === "projects" ? projectView(row as Project)
        : type === "skills" ? skillView(row as Skill)
        /*
          Explicit, not a fallthrough. The casts here mean a missing branch is
          not a compile error — education would silently render through the
          certification view and come out titled with its institution.
        */
        : type === "education" ? educationView(row as Education)
        : certificationView(row as Certification);

      entries.push({
        type,
        slug: view.slug,
        title: view.title,
        summary: view.summary || blocksToPlainText(view.body).slice(0, 160),
        imageUrl: view.heroImageUrl,
        readingMinutes: view.readingMinutes,
        path: view.path,
      });
    }
  }

  // Newest first where a date exists; undated entries sort after, by title.
  return entries.sort((a, b) => {
    if (a.publishedAt && b.publishedAt) return b.publishedAt.localeCompare(a.publishedAt);
    if (a.publishedAt) return -1;
    if (b.publishedAt) return 1;
    return a.title.localeCompare(b.title);
  });
}

/*
  A /blog card: everything the grid shows and every facet it filters on,
  computed on the server so the browser gets a small list rather than 80
  post bodies.

  The thumbnail is the post's cover if it has one, else its first picture,
  else its first diagram (drawn in the browser when the card scrolls into
  view), else nothing and the card draws a typographic cover.
*/
export type BlogThumb = { kind: "image"; url: string; alt: string } | { kind: "diagram"; code: string };

export interface BlogFacet {
  slug: string;
  label: string;
}

export interface BlogCard extends BlogEntry {
  featured: boolean;
  series?: string;
  seriesOrder?: number;
  thumb?: BlogThumb;
  images: number;
  diagrams: number;
  experience: BlogFacet[];
  projects: BlogFacet[];
  skills: BlogFacet[];
  /** Title, summary, headings and linked names, lower-cased, for the keyword box. */
  haystack: string;
}

function bodyMedia(body: Block[]) {
  let firstImage: { url: string; alt: string } | undefined;
  let firstDiagram: string | undefined;
  let images = 0;
  let diagrams = 0;
  for (const b of body) {
    if (b.type === "image") {
      images++;
      firstImage ??= { url: b.url, alt: b.alt };
    } else if (b.type === "code" && b.language === "mermaid") {
      diagrams++;
      firstDiagram ??= b.code;
    } else if (b.type === "text" && b.markdown.includes("```mermaid")) {
      for (const c of splitProse(b.markdown)) {
        if (c.kind !== "mermaid") continue;
        diagrams++;
        firstDiagram ??= c.code;
      }
    }
  }
  return { firstImage, firstDiagram, images, diagrams };
}

export async function getBlogCards(): Promise<BlogCard[]> {
  const [p, entries, links, postBodies] = await Promise.all([
    getSitePortfolio(),
    getBlogEntries(),
    getContentLinks(),
    getWritingBodies(),
  ]);

  const label = {
    experience: new Map(p.experience.map((e) => [e.slug, `${e.role} · ${e.company}`])),
    projects: new Map(p.projects.map((x) => [x.slug, x.name])),
    skills: new Map(p.skills.map((x) => [x.slug, x.name])),
  };
  const bodies = new Map<string, { body: Block[]; hero?: string }>();
  for (const w of p.writing)
    bodies.set(`posts:${w.slug}`, { body: postBodies[w.slug] ?? [], hero: w.heroImageUrl ?? w.imageUrl });
  for (const e of p.experience) bodies.set(`experience:${e.slug}`, { body: e.body, hero: e.heroImageUrl });
  for (const x of p.projects) bodies.set(`projects:${x.slug}`, { body: x.body, hero: x.heroImageUrl });
  for (const x of p.skills) bodies.set(`skills:${x.slug}`, { body: x.body, hero: x.heroImageUrl });

  return entries.map((entry) => {
    const { body = [], hero } = bodies.get(`${entry.type}:${entry.slug}`) ?? {};
    const media = bodyMedia(body);
    const facets = (type: "experience" | "projects" | "skills"): BlogFacet[] => {
      const slugs = new Set(
        links.filter((l) => l.postSlug === entry.slug && l.targetType === type).map((l) => l.targetSlug),
      );
      // A write-up that IS an experience or project entry counts as about itself.
      if (entry.type === type) slugs.add(entry.slug);
      return [...slugs]
        .filter((s) => label[type].has(s))
        .map((s) => ({ slug: s, label: label[type].get(s)! }))
        .sort((a, b) => a.label.localeCompare(b.label));
    };
    const experience = facets("experience");
    const projects = facets("projects");
    const skills = facets("skills");
    const headings = body.flatMap((b) => (b.type === "heading" ? [b.text] : []));
    const cover = entry.imageUrl ?? hero;

    const w = entry.type === "posts" ? p.writing.find((x) => x.slug === entry.slug) : undefined;
    return {
      ...entry,
      featured: w?.featured ?? false,
      series: w?.series,
      seriesOrder: w?.seriesOrder,
      thumb: cover
        ? { kind: "image", url: cover, alt: "" }
        : media.firstImage
          ? { kind: "image", ...media.firstImage }
          : media.firstDiagram
            ? { kind: "diagram", code: media.firstDiagram }
            : undefined,
      images: media.images,
      diagrams: media.diagrams,
      experience,
      projects,
      skills,
      haystack: [entry.title, entry.summary, ...headings, ...experience, ...projects, ...skills]
        .map((x) => (typeof x === "string" ? x : x.label))
        .join(" \n ")
        .toLowerCase(),
    } satisfies BlogCard;
  });
}

/*
  Everything around a post's body: its contents, the skills it is tagged with,
  where it sits in a series, and what to read next.

  "Related" scores other posts by what they share with this one: the same role
  counts for three, each shared skill for one. Parts of the same series are
  left out of it, since the series list already shows them.
*/
export interface PostContext {
  toc: TocEntry[];
  skills: BlogFacet[];
  experience: BlogFacet[];
  series?: { name: string; slug: string; index: number; parts: Array<{ slug: string; title: string; path: string }> };
  related: BlogCard[];
}

export function seriesSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

export async function getPostContext(slug: string): Promise<PostContext | null> {
  const [p, cards] = await Promise.all([getSitePortfolio(), getBlogCards()]);
  const post = p.writing.find((w) => w.slug === slug);
  if (!post) return null;
  const me = cards.find((c) => c.type === "posts" && c.slug === slug);

  let series: PostContext["series"];
  if (post.series) {
    const parts = cards
      .filter((c) => c.type === "posts" && c.series === post.series)
      .sort(
        (a, b) =>
          (a.seriesOrder ?? 999) - (b.seriesOrder ?? 999) || (a.publishedAt ?? "").localeCompare(b.publishedAt ?? ""),
      )
      .map((c) => ({ slug: c.slug, title: c.title, path: c.path }));
    series = { name: post.series, slug: seriesSlug(post.series), index: parts.findIndex((x) => x.slug === slug), parts };
  }

  const mySkills = new Set(me?.skills.map((s) => s.slug));
  const myRoles = new Set(me?.experience.map((s) => s.slug));
  const related = cards
    .filter((c) => c.slug !== slug && !(post.series && c.series === post.series))
    .map((c) => ({
      c,
      score:
        c.skills.filter((s) => mySkills.has(s.slug)).length + 3 * c.experience.filter((e) => myRoles.has(e.slug)).length,
      gap: Math.abs(Date.parse(c.publishedAt ?? "2000") - Date.parse(post.publishedAt ?? "2000")),
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.gap - b.gap)
    .slice(0, 3)
    .map((x) => x.c);

  const body = await getWritingBody(slug);
  return { toc: tableOfContents(body), skills: me?.skills ?? [], experience: me?.experience ?? [], series, related };
}

/** Every detail page that exists, for the sitemap. */
export async function getAllDetailPaths(): Promise<string[]> {
  const p: Portfolio = await getSitePortfolio();
  return [
    ...p.experience.map((e) => entityPath("experience", e.slug)),
    ...p.projects.map((x) => entityPath("projects", x.slug)),
    ...p.skills.map((x) => entityPath("skills", x.slug)),
    // Only the ones with something on them — see educationHasPage.
    ...p.education.filter(educationHasPage).map((x) => entityPath("education", x.slug)),
    ...p.certifications.map((x) => entityPath("certifications", x.slug)),
    // External-only posts have no page here, so they don't belong in the sitemap.
    ...p.writing.filter((w) => w.hasBody).map((w) => entityPath("posts", w.slug)),
    // Each course of a degree that has a page.
    ...(await getCourses())
      .filter((c) => p.education.some((e) => e.slug === c.educationSlug && educationHasPage(e)))
      .map(coursePath),
  ];
}
