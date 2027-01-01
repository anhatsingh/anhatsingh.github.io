"use server";

import { getServiceClient } from "@/lib/supabase/server";

/*
  "Was this useful?" from a reader.

  A visitor-caused write, so it lives apart from the admin actions (which all
  check requireAdmin), like visit-log.ts. One vote per post per tab visit:
  changing your mind updates the vote instead of adding one. Never throws;
  before the post_feedback table exists it simply records nothing.
*/
export async function submitPostFeedback(slug: string, helpful: boolean, visitId: string): Promise<void> {
  if (!/^[a-z0-9-]{1,120}$/.test(slug) || !/^[\w-]{4,40}$/.test(visitId) || typeof helpful !== "boolean") return;
  const db = getServiceClient();
  if (!db) return;
  try {
    const { error } = await db
      .from("post_feedback")
      .upsert({ post_slug: slug, helpful, visit_id: visitId }, { onConflict: "post_slug,visit_id" });
    if (error) console.error("[post-feedback]", error.message);
  } catch (err) {
    console.error("[post-feedback] failed:", err);
  }
}
