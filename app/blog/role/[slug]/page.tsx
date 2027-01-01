import type { Metadata } from "next";
import { TagPage, tagMetadata } from "@/components/blog/tag-page";

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  return tagMetadata("role", (await params).slug);
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  return <TagPage kind="role" slug={(await params).slug} />;
}
