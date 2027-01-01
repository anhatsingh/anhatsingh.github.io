import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/seo/json-ld";
import { TalkButton } from "@/components/chat/talk-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { getBlogCards } from "@/lib/content/entities";
import { BlogBrowser } from "@/components/blog/blog-browser";
import { getPortfolio } from "@/lib/content";
import { SITE_URL, absoluteUrl } from "@/lib/seo";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const { profile } = await getPortfolio();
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
  const [entries, { profile }] = await Promise.all([getBlogCards(), getPortfolio()]);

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

      <div aria-hidden="true" className="aurora">
        <div className="aurora-orb aurora-orb-a" />
        <div className="aurora-orb aurora-orb-b" />
        <div className="aurora-orb aurora-orb-c" />
      </div>
      <div aria-hidden="true" className="grain" />

      <header className="sticky top-0 z-30 border-b border-hairline bg-bg/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link
            href="/"
            className="font-mono text-sm tracking-tight text-text hover:text-accent"
          >
            {profile.name.toLowerCase().replace(/\s+/g, "")}
            <span className="text-accent">.</span>
          </Link>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <TalkButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-12 md:py-16">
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
            <BlogBrowser cards={entries} />
          </div>
        )}

        <footer className="mt-16 border-t border-hairline pt-8">
          <Link href="/" className="font-mono text-xs uppercase tracking-widest text-accent hover:underline">
            ← back to the site
          </Link>
        </footer>
      </main>
    </>
  );
}
