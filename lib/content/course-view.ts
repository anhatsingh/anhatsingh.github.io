import type { Block } from "@/lib/content/blocks";
import type { Course } from "@/lib/content/courses";
import type { DetailView } from "@/lib/content/entities";
import { entityPath, type Education } from "@/lib/content/types";

/** /education/<degree>/courses/<code>, the code lower-cased: "cs2001". */
export function coursePath(c: Pick<Course, "educationSlug" | "code">): string {
  return `${entityPath("education", c.educationSlug)}/courses/${c.code.toLowerCase()}`;
}

/*
  A course as a detail page, so it gets the same layout, metadata and share
  card as everything else. The syllabus is the body: one heading per week or
  section, in the institution's own order and words.
*/
export function courseView(c: Course, degree: Education): DetailView {
  const body: Block[] = [];
  for (const t of c.syllabus) {
    body.push({ type: "heading", text: t.heading, level: 3 } as Block);
    body.push({ type: "text", markdown: t.topics } as Block);
  }
  const degreeName = degree.field ? `${degree.degree.replace(/\s*-\s*[A-Za-z.]+$/, "")} in ${degree.field}` : degree.degree;
  return {
    type: "education",
    slug: c.slug,
    title: c.title,
    subtitle: `${degreeName} · ${degree.institution}`,
    summary: c.summary ?? `${c.title}, taken in ${c.term} as part of the ${degreeName} at ${degree.institution}.`,
    body,
    showInBlogList: false,
    meta: [
      { label: "code", value: c.code },
      { label: "term", value: c.term },
      ...(c.category ? [{ label: c.category.startsWith("Semester") ? "semester" : "level", value: c.category }] : []),
      ...(c.credits != null ? [{ label: "credits", value: String(c.credits) }] : []),
      { label: "degree", value: degreeName, href: entityPath("education", degree.slug) },
      ...(c.sourceUrl ? [{ label: "syllabus source", value: "Published syllabus ↗", href: c.sourceUrl }] : []),
    ],
    tech: [],
    // From the syllabus text, so the layout never prints "0 min".
    readingMinutes: Math.max(1, Math.round(c.syllabus.reduce((n, t) => n + t.topics.split(/\s+/).length, 0) / 200)),
    path: coursePath(c),
  };
}
