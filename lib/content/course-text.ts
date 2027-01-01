import type { Course } from "./courses";

/** A course as plain text: for the search index and the resume drafter. */
export function courseText(
  c: Pick<Course, "code" | "title" | "term" | "category" | "summary" | "syllabus">, options: { topics?: boolean } = { topics: true }): string {
  const head = `${c.title} (${c.code}, ${c.term}${c.category ? `, ${c.category}` : ""})`;
  const lines = [head];
  if (c.summary) lines.push(c.summary);
  if (options.topics !== false) {
    for (const t of c.syllabus) if (t.heading !== "Books") lines.push(`${t.heading}: ${t.topics}`);
  }
  return lines.join("\n");
}
