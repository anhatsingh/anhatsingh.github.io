import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { DetailLayout } from "@/components/detail/detail-layout";
import { JsonLd } from "@/components/seo/json-ld";
import { getDetail, getPostContext } from "@/lib/content/entities";
import { detailJsonLd, detailMetadata } from "@/lib/content/detail-meta";

export const revalidate = 60;

/*
  No post is rendered at build time. With several hundred long posts the build
  ran out of memory; each post page is rendered on its first visit instead,
  cached, and regenerated in the background like every other page.
  An external-only post (no body) still 404s or redirects in the page below.
*/
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const view = await getDetail("posts", slug);
  if (!view) return { title: "Not found" };
  return detailMetadata(view);
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const view = await getDetail("posts", slug);
  if (!view) notFound();

  // An external post with no body has no page of its own — send the visitor to
  // where it actually lives rather than showing them an empty article.
  const external = view.meta.find((m) => m.label === "original")?.href;
  if (view.body.length === 0 && external) redirect(external);
  if (view.body.length === 0) notFound();

  return (
    <>
      <JsonLd data={detailJsonLd(view)} />
      <DetailLayout view={view} post={(await getPostContext(slug)) ?? undefined} />
    </>
  );
}
