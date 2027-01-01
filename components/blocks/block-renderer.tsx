import { BlockView, GitHubCardView, type RepoData } from "./block-views";
import type { Block } from "@/lib/content/blocks";

export { splitProse } from "./block-views";

/*
  Renders a body on the live site.

  Server component throughout: these are static documents, and keeping them off
  the client means a long post ships no JavaScript beyond what the page shell
  already loads. How each block looks lives in block-views.tsx, shared with the
  admin preview. This file adds the one thing only a server can do: fetch the
  GitHub card's live repo data.
*/

/*
  Live repo metadata, fetched at render.

  Stored copies of a description and star count go stale silently; this can't.
  Unauthenticated REST is 60 req/hr per IP, but the hour-long cache plus ISR
  means a page serves thousands of visitors on one call. Any failure renders the
  plain link instead — a repo block should never be the reason a page 500s.
*/
async function fetchRepo(repo: string) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return null;

  try {
    const token = process.env.GH_STATS_PAT;
    const res = await fetch(`https://api.github.com/repos/${repo}`, {
      headers: token ? { Authorization: `bearer ${token}` } : undefined,
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;

    return (await res.json()) as RepoData;
  } catch {
    return null;
  }
}

async function GitHubCard({ repo, note }: { repo: string; note?: string }) {
  return <GitHubCardView repo={repo} note={note} data={await fetchRepo(repo)} />;
}

export function BlockRenderer({ blocks }: { blocks: Block[] }) {
  if (!blocks.length) return null;

  return (
    <div className="@container flow-root space-y-6">
      {blocks.map((block, i) => (
        <BlockView key={i} block={block} github={(b) => <GitHubCard repo={b.repo} note={b.note} />} />
      ))}
    </div>
  );
}
