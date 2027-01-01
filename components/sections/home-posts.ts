import type { Writing as WritingItem } from "@/lib/content/types";

/** How many posts the homepage shows; the rest are one click away on /blog. */
export const HOME_POSTS = 6;

/*
  The posts the homepage shows, picked on the server so the browser is sent
  six posts rather than all of them. Featured first, then newest; undated
  posts go last rather than first.
*/
export function homePosts(all: WritingItem[]): { posts: WritingItem[]; total: number } {
  const listed = all
    .filter((w) => w.showInBlogList && (w.externalUrl || w.hasBody))
    .sort(
      (a, b) =>
        Number(b.featured) - Number(a.featured) || (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""),
    );
  return { posts: listed.slice(0, HOME_POSTS), total: listed.length };
}
