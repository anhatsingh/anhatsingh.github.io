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
export default async function BlogPostsPage() {
  const spec = getTableSpec("writing")!;
  const db = getServiceClient();
  const rows: Record<string, unknown>[] = db
    ? ((await db.from("writing").select("id, slug, title, published_at, is_published, show_in_blog_list, external_url, source, body").order("sort_order", { ascending: true })).data ?? [])
    : [];

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl">Blog posts</h2>
          <p className="mt-1 text-sm text-muted">
            Posts for <Link href="/blog" className="text-accent hover:underline">/blog</Link>, written here or linked from elsewhere.
          </p>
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
