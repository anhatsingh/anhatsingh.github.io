import { notFound } from "next/navigation";
import { PostEditor } from "@/components/admin/post-editor/post-editor";
import { getServiceClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function EditBlogPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Not a uuid, not a row: answering 404 here beats a Postgres cast error.
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const db = getServiceClient();
  if (!db) {
    return <p className="text-sm text-danger">SUPABASE_SERVICE_ROLE_KEY isn&apos;t set, so nothing can be loaded or saved.</p>;
  }

  const { data } = await db.from("writing").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();

  const { data: all } = await db.from("writing").select("*");
  const seriesNames = [...new Set((all ?? []).map((r) => r.series as string | null).filter((s): s is string => Boolean(s)))].sort();
  // The featured/series columns come from a migration; until it runs they are absent from the row.
  return <PostEditor row={data} extras={"featured" in data} seriesNames={seriesNames} />;
}
