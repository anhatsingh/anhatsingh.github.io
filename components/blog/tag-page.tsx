import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/seo/json-ld";
import { BlogChrome } from "./blog-chrome";
import { Card } from "./blog-card";
import { getBlogCards, seriesSlug, type BlogCard } from "@/lib/content/entities";
import { getSitePortfolio } from "@/lib/content";
import { absoluteUrl } from "@/lib/seo";

/*
  A page per skill, role and series: /blog/skill/postgresql and friends.

  /blog's filters already answer "posts about X", but a filtered view is one
  URL with a query string, which search engines treat as the same page and
  people don't think to share. These give each topic an address of its own
  with its own title and description, and link on to the full filters.
*/
export type TagKind = "skill" | "role" | "series";

interface Tag {
  eyebrow: string;
  title: string;
  description: string;
  cards: BlogCard[];
  filterHref: string;
  path: string;
  /** Series are read in order; everything else is newest first. */
  ordered: boolean;
}

async function loadTag(kind: TagKind, slug: string): Promise<Tag | null> {
  const [p, cards] = await Promise.all([getSitePortfolio(), getBlogCards()]);
  const path = `/blog/${kind}/${slug}`;
  if (kind === "skill") {
    const skill = p.skills.find((s) => s.slug === slug);
    const list = cards.filter((c) => c.skills.some((s) => s.slug === slug));
    if (!skill || !list.length) return null;
    return {
      eyebrow: "Skill",
      title: `Posts on ${skill.name}`,
      description: `${list.length} write-up${list.length === 1 ? "" : "s"} by ${p.profile.name} that use ${skill.name}: how it was designed, what went wrong, and what was learned.`,
      cards: list,
      filterHref: `/blog?skills=${slug}`,
      path,
      ordered: false,
    };
  }
  if (kind === "role") {
    const role = p.experience.find((e) => e.slug === slug);
    const list = cards.filter((c) => c.experience.some((e) => e.slug === slug));
    if (!role || !list.length) return null;
    return {
      eyebrow: "Role",
      title: `${role.role} at ${role.company}`,
      description: `${list.length} post${list.length === 1 ? "" : "s"} about the work ${p.profile.name} did as ${role.role} at ${role.company}.`,
      cards: list,
      filterHref: `/blog?experience=${slug}`,
      path,
      ordered: false,
    };
  }
  const list = cards
    .filter((c) => c.series && seriesSlug(c.series) === slug)
    .sort(
      (a, b) =>
        (a.seriesOrder ?? 999) - (b.seriesOrder ?? 999) || (a.publishedAt ?? "").localeCompare(b.publishedAt ?? ""),
    );
  if (!list.length) return null;
  return {
    eyebrow: "Series",
    title: list[0].series!,
    description: `A series of ${list.length} posts by ${p.profile.name}, meant to be read in order.`,
    cards: list,
    filterHref: `/blog?series=${slug}`,
    path,
    ordered: true,
  };
}

export async function tagMetadata(kind: TagKind, slug: string): Promise<Metadata> {
  const tag = await loadTag(kind, slug);
  if (!tag) return { title: "Not found" };
  return {
    title: tag.title,
    description: tag.description,
    alternates: { canonical: absoluteUrl(tag.path) },
    openGraph: { type: "website", url: absoluteUrl(tag.path), title: tag.title, description: tag.description },
  };
}

export async function TagPage({ kind, slug }: { kind: TagKind; slug: string }) {
  const [tag, { profile }] = await Promise.all([loadTag(kind, slug), getSitePortfolio()]);
  if (!tag) notFound();
  const cards = tag.ordered
    ? tag.cards
    : [...tag.cards].sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));

  return (
    <BlogChrome name={profile.name}>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: tag.title,
          url: absoluteUrl(tag.path),
          hasPart: cards.slice(0, 30).map((c) => ({ "@type": "BlogPosting", headline: c.title, url: absoluteUrl(c.path) })),
        }}
      />
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-accent">
        <Link href="/blog" className="hover:underline">
          /// Blog
        </Link>{" "}
        · {tag.eyebrow}
      </p>
      <h1 className="mt-3 font-display text-4xl leading-[1.1] md:text-5xl">{tag.title}</h1>
      <p className="mt-4 max-w-2xl text-muted">{tag.description}</p>
      <Link
        href={tag.filterHref}
        className="mt-4 inline-block font-mono text-xs uppercase tracking-widest text-accent hover:underline"
      >
        Narrow these down with filters →
      </Link>

      <ol className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c, i) => (
          <li key={c.slug}>
            <Card
              card={c}
              badge={
                tag.ordered ? (
                  <span className="rounded-[var(--radius)] bg-bg/85 px-2 py-0.5 font-mono text-[11px] uppercase tracking-widest text-accent">
                    Part {i + 1}
                  </span>
                ) : undefined
              }
            />
          </li>
        ))}
      </ol>
    </BlogChrome>
  );
}

/** The slugs of one kind of tag page, for its route's generateStaticParams. */
export async function tagParams(kind: "skill" | "role" | "series"): Promise<{ slug: string }[]> {
  const prefix = `/blog/${kind}/`;
  return (await getTagPaths()).filter((p) => p.startsWith(prefix)).map((p) => ({ slug: p.slice(prefix.length) }));
}

/** Every tag page that has posts, for the sitemap. */
export async function getTagPaths(): Promise<string[]> {
  const cards = await getBlogCards();
  const out = new Set<string>();
  for (const c of cards) {
    for (const s of c.skills) out.add(`/blog/skill/${s.slug}`);
    for (const e of c.experience) out.add(`/blog/role/${e.slug}`);
    if (c.series) out.add(`/blog/series/${seriesSlug(c.series)}`);
  }
  return [...out];
}
