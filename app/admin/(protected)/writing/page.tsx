import Link from "next/link";
import { DateSort } from "@/components/admin/date-sort";
import { formatPostDate } from "@/lib/format";
import { getTableSpec } from "@/lib/admin/schema";
import { getServiceClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/*
  Blog posts: the list. Each post opens in its own full-width editor
  (./[id]) rather than expanding inline like the other sections, because an
  editor with a live preview beside it needs the room.
*/
/*
  Readers and votes per post, for this list only. Never shown on the site.

  Readers are distinct visit ids that opened /blog/<slug>: one person reading a
  post twice in a tab counts once. Feedback reads post_feedback, which exists
  once its migration has run; before that the column simply shows nothing.
*/
async function postStats(db: NonNullable<ReturnType<typeof getServiceClient>>) {
  const readers = new Map<string, Set<string>>();
  for (let from = 0; from < 200_000; from += 1000) {
    const { data, error } = await db
      .from("visits")
      .select("path, visit_id")
      .eq("event", "view")
      .like("path", "/blog/%")
      .range(from, from + 999);
    if (error || !data?.length) break;
    for (const r of data) {
      const slug = String(r.path).slice("/blog/".length).split("/")[0];
      if (!readers.has(slug)) readers.set(slug, new Set());
      readers.get(slug)!.add(String(r.visit_id));
    }
    if (data.length < 1000) break;
  }
  const votes = new Map<string, { yes: number; no: number }>();
  const { data: fb, error } = await db.from("post_feedback").select("post_slug, helpful");
  if (!error)
    for (const r of fb ?? []) {
      const v = votes.get(r.post_slug) ?? { yes: 0, no: 0 };
      if (r.helpful) v.yes++;
      else v.no++;
      votes.set(r.post_slug, v);
    }
  return { readers: new Map([...readers].map(([k, v]) => [k, v.size])), votes, feedbackReady: !error };
}

export default async function BlogPostsPage() {
  const spec = getTableSpec("writing")!;
  const db = getServiceClient();
  const rows: Record<string, unknown>[] = db
    ? ((await db.from("writing").select("id, slug, title, published_at, is_published, show_in_blog_list, external_url, source, body").order("published_at", { ascending: false, nullsFirst: false })).data ?? [])
    : [];
  const stats = db ? await postStats(db) : null;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl">Blog posts</h2>
          <p className="mt-1 text-sm text-muted">
            Posts for <Link href="/blog" className="text-accent hover:underline">/blog</Link>, written here or linked from elsewhere.
          </p>
          {stats && (
            <p className="mt-1 text-xs text-muted">
              Readers and “was this useful?” votes are visible only here.
              {!stats.feedbackReady && " Votes start recording once the post_feedback table exists (lib/db/schema.sql)."}
            </p>
          )}
        </div>
        <Link
          href="/admin/writing/new"
          className="rounded-[var(--radius)] bg-accent px-4 py-2 font-mono text-xs uppercase tracking-widest text-accent-ink"
        >
          + New blog post
        </Link>
      </div>

      {!db && (
        <p className="mt-3 text-sm text-danger">
          SUPABASE_SERVICE_ROLE_KEY isn&apos;t set, so nothing can be loaded or saved.
        </p>
      )}

      <div className="mt-6 space-y-4">
        <DateSort spec={spec} count={rows.length} />

        {rows.length === 0 ? (
          <p className="text-sm text-muted">No posts yet.</p>
        ) : (
          <ul className="divide-y divide-hairline overflow-hidden rounded-[var(--radius)] border border-hairline bg-surface">
            {rows.map((row) => {
              const live = row.is_published !== false;
              const external = Boolean(row.external_url);
              const empty = !external && !(Array.isArray(row.body) && row.body.length);
              return (
                <li key={String(row.id)}>
                  <Link href={`/admin/writing/${row.id}`} className="group flex items-center justify-between gap-4 px-4 py-3 hover:bg-elevated/60">
                    <span className="min-w-0">
                      <span className="block truncate font-medium group-hover:text-accent">
                        {String(row.title || "(untitled)")}
                        {external && <span aria-hidden="true" className="text-muted"> ↗</span>}
                      </span>
                      <span className="mt-0.5 block truncate font-mono text-xs text-muted">
                        /blog/{String(row.slug ?? "")}
                        {row.published_at ? ` · ${formatPostDate(String(row.published_at))}` : ""}
                        {external ? ` · on ${String(row.source || "another site")}` : ""}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2 font-mono text-[10px] uppercase tracking-widest">
                      {stats && (
                        <span className="tabular-nums text-muted" title="Distinct visits that opened this post">
                          {stats.readers.get(String(row.slug)) ?? 0} readers
                        </span>
                      )}
                      {stats?.votes.get(String(row.slug)) && (
                        <span className="tabular-nums text-muted" title="Was this useful? yes / not really">
                          <span className="text-success">▲{stats.votes.get(String(row.slug))!.yes}</span>{" "}
                          <span className="text-[var(--warn)]">▼{stats.votes.get(String(row.slug))!.no}</span>
                        </span>
                      )}
                      {empty && <span className="text-[var(--warn)]">no body</span>}
                      {live && row.show_in_blog_list === false && (
                        <span className="rounded-full border border-hairline px-2 py-0.5 text-muted">unlisted</span>
                      )}
                      <span
                        className={`rounded-full border px-2 py-0.5 ${live ? "border-success/40 text-success" : "border-hairline text-muted"}`}
                      >
                        {live ? "published" : "draft"}
                      </span>
                      <span className="text-muted group-hover:text-accent">edit →</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
