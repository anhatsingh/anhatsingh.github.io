import { unstable_cache } from "next/cache";
import { getPublicClient } from "@/lib/supabase/server";
import { CONTENT_TAG } from "@/lib/content";

/*
  The courses behind each degree, with their published syllabi.

  Read with the public client, so only what the site shows comes back: RLS
  hides the compulsory non-technical papers, and grades are in a table with no
  public policy at all. Nothing here can leak a grade, because nothing here can
  read one.
*/

export interface CourseTopic {
  heading: string;
  topics: string;
}

export interface Course {
  slug: string;
  educationSlug: string;
  code: string;
  title: string;
  term: string;
  termStart: string;
  credits?: number;
  category?: string;
  summary?: string;
  syllabus: CourseTopic[];
  sourceUrl?: string;
  sourceNote?: string;
}

const COLUMNS =
  "slug, education_slug, code, title, term, term_start, credits, category, summary, syllabus, source_url, source_note, sort_order";

function mapCourse(r: Record<string, unknown>): Course {
  return {
    slug: r.slug as string,
    educationSlug: r.education_slug as string,
    code: r.code as string,
    title: r.title as string,
    term: r.term as string,
    termStart: r.term_start as string,
    credits: r.credits == null ? undefined : Number(r.credits),
    category: (r.category as string) ?? undefined,
    summary: (r.summary as string) ?? undefined,
    syllabus: Array.isArray(r.syllabus) ? (r.syllabus as CourseTopic[]) : [],
    sourceUrl: (r.source_url as string) ?? undefined,
    sourceNote: (r.source_note as string) ?? undefined,
  };
}

/** Every course the site shows, in transcript order. [] when Supabase is unavailable. */
export const getCourses = unstable_cache(
  async (): Promise<Course[]> => {
    const db = getPublicClient();
    if (!db) return [];
    const { data, error } = await db
      .from("courses")
      .select(COLUMNS)
      .order("term_start")
      .order("sort_order");
    if (error) {
      // Courses are an addition to a degree's page, not the page itself.
      console.error("[courses] unavailable:", error.message);
      return [];
    }
    return (data ?? []).map(mapCourse);
  },
  ["courses-v1"],
  { tags: [CONTENT_TAG], revalidate: 600 },
);

export async function getCoursesFor(educationSlug: string): Promise<Course[]> {
  return (await getCourses()).filter((c) => c.educationSlug === educationSlug);
}

export { courseText } from "./course-text";
