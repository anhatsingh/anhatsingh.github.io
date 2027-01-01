import type { Metadata } from "next";
import { TagPage, tagMetadata, tagParams } from "@/components/blog/tag-page";

export const revalidate = 60;

// Built ahead, and a tag that gains its first post later renders on its first visit.
export function generateStaticParams() {
  return tagParams("role");
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  return tagMetadata("role", (await params).slug);
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  return <TagPage kind="role" slug={(await params).slug} />;
}
