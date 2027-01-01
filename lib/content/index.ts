import { cache } from "react";
import { unstable_cache } from "next/cache";
import type { Block } from "./blocks";
import { getPublicClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { parseBlocks, readingMinutes } from "./blocks";
import { seedPortfolio } from "./seed";
import type {
  Certification,
  Education,
  Experience,
  Portfolio,
  Profile,
  Project,
  Skill,
  Testimonial,
  Writing,
} from "./types";

/*
  Single read path for all page content.

  Wrapped in React's `cache` so one render pass hits Supabase once, no matter how
  many sections ask for data. The chat route calls the same function, so the
  chatbot can never be answering from a different snapshot than the page shows.
*/

/** The three detail-page columns every entity now carries. */
function detailFields(r: Record<string, unknown>) {
  return {
    // parseBlocks drops malformed entries rather than throwing, so a body
    // written by an older schema can't take the page down.
    body: parseBlocks(r.body),
    showInBlogList: Boolean(r.show_in_blog_list),
    heroImageUrl: (r.hero_image_url as string) ?? undefined,
  };
}

/** Rows come back snake_case from Postgres; the app speaks camelCase. */
function mapExperience(r: Record<string, unknown>): Experience {
  return {
    slug: r.slug as string,
    role: r.role as string,
    company: r.company as string,
    companyUrl: (r.company_url as string) ?? undefined,
    logoUrl: (r.logo_url as string) ?? undefined,
    startDate: r.start_date as string,
    endDate: (r.end_date as string) ?? null,
    location: (r.location as string) ?? undefined,
    summary: (r.summary as string) ?? "",
    shortSummary: (r.short_summary as string) ?? "",
    highlights: (r.highlights as string[]) ?? [],
    tech: (r.tech as string[]) ?? [],
    ...detailFields(r),
  };
}

function mapProject(r: Record<string, unknown>): Project {
  return {
    slug: r.slug as string,
    name: r.name as string,
    summary: (r.summary as string) ?? "",
    description: (r.description as string) ?? "",
    tech: (r.tech as string[]) ?? [],
    repoUrl: (r.repo_url as string) ?? undefined,
    liveUrl: (r.live_url as string) ?? undefined,
    imageUrl: (r.image_url as string) ?? undefined,
    featured: Boolean(r.featured),
    started: (r.started as string) ?? undefined,
    ended: (r.ended as string) ?? undefined,
    ...detailFields(r),
  };
}

/** What a page needs to know about a post's body without carrying it. */
function bodyInfo(body: Block[]) {
  return { hasBody: body.length > 0, readingMinutes: readingMinutes(body) };
}

function mapWriting(r: Record<string, unknown>, body: Block[]): Writing {
  return {
    slug: r.slug as string,
    title: r.title as string,
    summary: (r.summary as string) ?? "",
    imageUrl: (r.image_url as string) ?? undefined,
    externalUrl: (r.external_url as string) || undefined,
    publishedAt: (r.published_at as string) ?? undefined,
    source: (r.source as string) ?? undefined,
    // Absent until the featured/series migration runs; both read as "not set".
    featured: r.featured === true,
    series: (r.series as string) || undefined,
    seriesOrder: typeof r.series_order === "number" && r.series_order > 0 ? r.series_order : undefined,
    ...detailFields(r),
    body,
    ...bodyInfo(body),
  };
}

function mapProfile(r: Record<string, unknown>): Profile {
  return {
    name: r.name as string,
    headline: r.headline as string,
    tagline: (r.tagline as string) ?? "",
    bio: (r.bio as string) ?? "",
    location: (r.location as string) ?? undefined,
    email: r.email as string,
    avatarUrl: (r.avatar_url as string) ?? undefined,
    resumeUrl: (r.resume_url as string) ?? undefined,
    openToWork: Boolean(r.open_to_work),
    githubUsername: (r.github_username as string) ?? undefined,
    leetcodeUsername: (r.leetcode_username as string) ?? undefined,
    linkedinUrl: (r.linkedin_url as string) ?? undefined,
    xUrl: (r.x_url as string) ?? undefined,
    kaggleUrl: (r.kaggle_url as string) ?? undefined,
    huggingfaceUrl: (r.huggingface_url as string) ?? undefined,
    hashnodeUrl: (r.hashnode_url as string) ?? undefined,
    peerlistUrl: (r.peerlist_url as string) ?? undefined,
    mediumUrl: (r.medium_url as string) ?? undefined,
    stackoverflowUrl: (r.stackoverflow_url as string) ?? undefined,
    devtoUrl: (r.devto_url as string) ?? undefined,
    hiddenSocials: (r.hidden_socials as string[]) ?? [],
    selectedRepos: (r.selected_repos as string[]) ?? [],
  };
}

const WRITING_COLUMNS =
  "id, slug, title, summary, image_url, external_url, published_at, source, sort_order, is_published, updated_at, show_in_blog_list, hero_image_url, featured, series, series_order";

/** Every body, read in small cached chunks; throws if any chunk fails. */
async function readBodies(slugs: string[]): Promise<Record<string, Block[]>> {
  const sorted = [...slugs].sort();
  const chunks: string[][] = [];
  for (let i = 0; i < sorted.length; i += BODY_CHUNK) chunks.push(sorted.slice(i, i + BODY_CHUNK));
  return Object.assign({}, ...(await Promise.all(chunks.map((c) => cachedWritingBodiesChunk(c)))));
}

async function fetchFromSupabase(): Promise<Portfolio | null> {
  const db = getPublicClient();
  if (!db) return null;

  // One round trip per table, issued together. RLS restricts these to published
  // rows, so no is_published filter is needed here — but we order explicitly
  // because Postgres makes no ordering guarantee without it.
  const [profile, experience, projects, skills, education, certifications, testimonials, writing] =
    await Promise.all([
      db.from("profile").select("*").limit(1).maybeSingle(),
      // Only sort_order here. Chronological ordering is applied in the section
      // components instead, so the query never names a column that a database
      // running one migration behind doesn't have yet — ordering on a missing
      // column is a hard error that would take the whole page down.
      db.from("experience").select("*").order("sort_order", { ascending: true }),
      db.from("projects").select("*").order("sort_order", { ascending: true }),
      db.from("skills").select("*").order("sort_order", { ascending: true }),
      // With a count of its courses, which decides whether a degree has a page.
      db.from("education").select("*, courses(count)").order("sort_order", { ascending: true }),
      db.from("certifications").select("*").order("sort_order", { ascending: true }),
      db.from("testimonials").select("*").order("sort_order", { ascending: true }),
      // Newest first everywhere a list of posts appears; sort_order only breaks ties.
      db
        .from("writing")
        // Never the body here: every body together is megabytes and one read
        // of them runs into the statement timeout. Bodies come in chunks below.
        .select(WRITING_COLUMNS)
        .order("published_at", { ascending: false, nullsFirst: false })
        .order("sort_order", { ascending: true }),
    ]);

  // If the profile singleton is missing the project isn't seeded yet — fall back
  // wholesale rather than rendering a half-empty page.
  if (profile.error || !profile.data) return null;

  /*
    Any other table failing is a failed read, not an empty table.

    Each query's error used to become `data ?? []`, so a statement timeout on
    one table (seen during a build, when the posts query runs long) rendered
    the homepage with no experience or posts at all, and the cache below kept
    that for ten minutes. Throwing instead means the blip is never cached:
    this render falls back to seed content and the next one tries again.
  */
  const failed = (
    [
      ["experience", experience],
      ["projects", projects],
      ["skills", skills],
      ["education", education],
      ["certifications", certifications],
      ["testimonials", testimonials],
      ["writing", writing],
    ] as const
  ).filter(([, r]) => r.error);
  if (failed.length) {
    throw new Error(`Supabase read failed for ${failed.map(([n, r]) => `${n} (${r.error!.message})`).join(", ")}`);
  }

  return {
    profile: mapProfile(profile.data),
    experience: (experience.data ?? []).map(mapExperience),
    projects: (projects.data ?? []).map(mapProject),
    skills: (skills.data ?? []).map((r) => ({
      slug: r.slug,
      name: r.name,
      category: r.category ?? "Other",
      ...detailFields(r),
    })) as Skill[],
    education: (education.data ?? []).map((r) => ({
      slug: r.slug,
      institution: r.institution,
      degree: r.degree,
      field: r.field ?? undefined,
      startYear: r.start_year ?? undefined,
      endYear: r.end_year ?? undefined,
      note: r.note ?? undefined,
      logoUrl: r.logo_url ?? undefined,
      /*
        Defaulted rather than asserted. The cast below means a column the
        database has not caught up on would arrive undefined and reach the page
        as such — the same reason `category ?? "Other"` is written out above.
      */
      summary: (r.summary as string) ?? "",
      highlights: (r.highlights as string[]) ?? [],
      tech: (r.tech as string[]) ?? [],
      courseCount: Number((r.courses as Array<{ count: number }> | undefined)?.[0]?.count ?? 0),
      ...detailFields(r),
    })) as Education[],
    certifications: (certifications.data ?? []).map((r) => ({
      slug: r.slug,
      name: r.name,
      issuer: r.issuer,
      issueDate: r.issue_date ?? undefined,
      credentialUrl: r.credential_url ?? undefined,
      logoUrl: r.logo_url ?? undefined,
      ...detailFields(r),
    })) as Certification[],
    testimonials: (testimonials.data ?? []).map((r) => ({
      slug: r.slug,
      quote: r.quote,
      authorName: r.author_name,
      authorTitle: r.author_title ?? undefined,
      authorCompany: r.author_company ?? undefined,
      authorUrl: r.author_url ?? undefined,
      authorImageUrl: r.author_image_url ?? undefined,
      authorEmail: r.author_email ?? undefined,
      receivedAt: r.received_at ?? undefined,
    })) as Testimonial[],
    writing: await (async () => {
      const rows = (writing.data ?? []) as unknown as Record<string, unknown>[];
      const bodies = await readBodies(rows.map((r) => r.slug as string));
      return rows.map((r) => mapWriting(r, bodies[r.slug as string] ?? []));
    })(),
  };
}

/*
  Caching between requests.

  Everything under this tag is kept in Next's data cache, so a page render
  reads it from the cache in the function's own region instead of querying
  Supabase. It is cleared the moment anything is saved in the admin
  (invalidateContent in lib/content/revalidate.ts), and refreshed every ten
  minutes in case a row was changed outside the admin.

  Post bodies are cached on their own, and never as one item. Together they
  are several megabytes and the cache keeps items only up to about two: one
  entry holding every body silently stopped being stored, so every post page
  re-read every body, hit the statement timeout and rendered as a 404. A post
  page now reads just its own body; the few callers that need all of them
  (blog cards, body search, the chatbot) read them in small cached chunks.
  A failed read throws inside the cached function so a blip is never cached;
  the seed fallback happens outside it.
*/
export const CONTENT_TAG = "content";
// A backstop for rows changed outside the admin (scripts, the SQL editor),
// which nothing invalidates; admin saves clear the cache at once.
const CONTENT_TTL = 600;

const cachedSitePortfolio = unstable_cache(
  async (): Promise<Portfolio> => {
    const full = await fetchFromSupabase();
    if (!full) throw new Error("Supabase returned no profile");
    return { ...full, writing: full.writing.map((w) => ({ ...w, body: [] })) };
  },
  ["site-portfolio-v2"],
  { tags: [CONTENT_TAG], revalidate: CONTENT_TTL },
);

const cachedWritingBody = (slug: string) =>
  unstable_cache(
    async (): Promise<Block[]> => {
      const db = getPublicClient();
      if (!db) return [];
      const { data, error } = await db.from("writing").select("body").eq("slug", slug).maybeSingle();
      if (error) throw new Error(error.message);
      return parseBlocks(data?.body);
    },
    ["writing-body-v1", slug],
    { tags: [CONTENT_TAG], revalidate: CONTENT_TTL },
  )();

// Each chunk stays far under the cache's item limit (a long post is ~60 KB).
const BODY_CHUNK = 20;
const cachedWritingBodiesChunk = (slugs: string[]) =>
  unstable_cache(
    async (): Promise<Record<string, Block[]>> => {
      const db = getPublicClient();
      if (!db) return {};
      const { data, error } = await db.from("writing").select("slug, body").in("slug", slugs);
      if (error) throw new Error(error.message);
      return Object.fromEntries((data ?? []).map((r) => [r.slug as string, parseBlocks(r.body)]));
    },
    ["writing-bodies-chunk-v1", ...slugs],
    { tags: [CONTENT_TAG], revalidate: CONTENT_TTL },
  )();

/*
  One read at a time per process. unstable_cache does not merge concurrent
  misses, so a build's workers rendering ~150 pages at once each started the
  full eight-table read, over a thousand requests hit Supabase together, and
  pages stalled past the 60-second build limit. Callers that arrive while a
  read is in flight now wait for that one.
*/
let sitePortfolioInFlight: Promise<Portfolio> | null = null;
function sharedSitePortfolio(): Promise<Portfolio> {
  sitePortfolioInFlight ??= cachedSitePortfolio().finally(() => {
    sitePortfolioInFlight = null;
  });
  return sitePortfolioInFlight;
}

/**
 * The portfolio without post bodies: what every page renders from. Each post
 * still says whether it has a body (hasBody) and how long it is.
 */
export const getSitePortfolio = cache(async (): Promise<Portfolio> => {
  if (!isSupabaseConfigured) return seedPortfolio;
  try {
    return await sharedSitePortfolio();
  } catch (err) {
    /*
      Throw, don't serve seed content. Pages are regenerated in the background
      and a failed regeneration keeps the last good page, which is what a
      visitor should see. Seed content used to be rendered instead and cached:
      every post not in the seed became a 404 until the next regeneration.
    */
    console.error("[content] Supabase read failed:", err);
    throw err;
  }
});

/** One post's body, for its own page. */
export const getWritingBody = cache(async (slug: string): Promise<Block[]> => {
  if (!isSupabaseConfigured) return seedPortfolio.writing.find((w) => w.slug === slug)?.body ?? [];
  try {
    return await cachedWritingBody(slug);
  } catch (err) {
    console.error("[content] post body unavailable:", slug, err);
    throw err; // a page must not cache a 404 for a post that exists
  }
});

/** Every post's body, keyed by slug. For /blog's cards, body search and the chatbot. */
export const getWritingBodies = cache(async (): Promise<Record<string, Block[]>> => {
  if (!isSupabaseConfigured) return Object.fromEntries(seedPortfolio.writing.map((w) => [w.slug, w.body]));
  try {
    // Same chunks as the portfolio read, so these are already cached.
    return await readBodies((await getSitePortfolio()).writing.map((w) => w.slug));
  } catch (err) {
    console.error("[content] post bodies unavailable:", err);
    return {};
  }
});

/**
 * Everything, post bodies included: for the chatbot, the MCP tools and the
 * resume pipeline, which read the writing itself. Pages use getSitePortfolio.
 */
export const getPortfolio = cache(async (): Promise<Portfolio> => {
  const [site, bodies] = await Promise.all([getSitePortfolio(), getWritingBodies()]);
  if (site === seedPortfolio) return seedPortfolio;
  return { ...site, writing: site.writing.map((w) => ({ ...w, body: bodies[w.slug] ?? [] })) };
});

export * from "./types";
