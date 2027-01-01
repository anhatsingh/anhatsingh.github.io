import { PostEditor } from "@/components/admin/post-editor/post-editor";
import { getServiceClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function NewBlogPostPage() {
  // Whether the featured/series migration has run: selecting a missing column errors.
  const db = getServiceClient();
  const probe = db ? await db.from("writing").select("featured, series").limit(200) : null;
  const extras = Boolean(probe && !probe.error);
  const seriesNames = extras
    ? [...new Set((probe!.data ?? []).map((r) => r.series as string | null).filter((s): s is string => Boolean(s)))].sort()
    : [];
  return <PostEditor row={null} extras={extras} seriesNames={seriesNames} />;
}
