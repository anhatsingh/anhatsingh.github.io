import type { Metadata } from "next";
import { JsonLd } from "@/components/seo/json-ld";
import { getBlogCards } from "@/lib/content/entities";
import { BlogBrowser } from "@/components/blog/blog-browser";
import { BlogChrome } from "@/components/blog/blog-chrome";
import { getSitePortfolio } from "@/lib/content";
import { SITE_URL, absoluteUrl } from "@/lib/seo";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const { profile } = await getSitePortfolio();
  const title = "Blog";
  const description = `Notes and write-ups by ${profile.name} — on system design, data platforms, AI features and what broke along the way.`;

  return {
    title,
    description,
    alternates: { canonical: absoluteUrl("/blog") },
    openGraph: { type: "website", url: absoluteUrl("/blog"), title, description },
  };
}

export default async function BlogIndex() {
  const [entries, portfolio] = await Promise.all([getBlogCards(), getSitePortfolio()]);
  const { profile } = portfolio;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Blog",
    name: `Writing — ${profile.name}`,
    url: absoluteUrl("/blog"),
    author: { "@id": `${SITE_URL}/#person` },
    blogPost: entries.slice(0, 20).map((e) => ({
      "@type": "BlogPosting",
      headline: e.title,
      url: e.externalUrl ?? absoluteUrl(e.path),
      ...(e.publishedAt ? { datePublished: e.publishedAt } : {}),
    })),
  };

  return (
    <>
      <JsonLd data={jsonLd} />

      <BlogChrome name={profile.name}>
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-accent">/// Blog</p>
        <h1 className="mt-3 font-display text-4xl leading-[1.1] md:text-5xl">
          How things were built, and what broke
        </h1>

        {entries.length === 0 ? (
          <p className="mt-8 text-muted">
            Nothing published yet. Posts written here and elsewhere will both land on this page.
          </p>
        ) : (
          <div className="mt-10">
            <BlogBrowser
              cards={entries}
              roles={portfolio.experience.map((e) => ({
                slug: e.slug,
                label: `${e.role} · ${e.company}`,
                start: e.startDate.slice(0, 7),
                end: e.endDate ? e.endDate.slice(0, 7) : null,
              }))}
            />
          </div>
        )}

      </BlogChrome>
    </>
  );
}
