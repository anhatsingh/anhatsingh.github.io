import Link from "next/link";
import type { Course } from "@/lib/content/courses";
import { coursePath } from "@/lib/content/course-view";

/*
  What a degree covered, course by course.

  Grouped by term, one row per course, each opening the course's own page
  with its published syllabus. Titles only here: 38 syllabi on one page would
  bury the shape of the degree, which is what this list is for.
*/
export function Coursework({ courses }: { courses: Course[] }) {
  if (!courses.length) return null;

  const terms = new Map<string, Course[]>();
  for (const c of courses) {
    const key = c.category?.startsWith("Semester") ? `${c.category} · ${c.term}` : c.term;
    terms.set(key, [...(terms.get(key) ?? []), c]);
  }
  const withSyllabus = courses.filter((c) => c.syllabus.length).length;

  return (
    <section id="coursework" className="mt-16 scroll-mt-24 border-t border-hairline pt-10">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-display text-2xl">Coursework</h2>
        <p className="font-mono text-[11px] uppercase tracking-widest text-muted">
          {courses.length} courses · {withSyllabus} with the published syllabus
        </p>
      </div>

      <div className="mt-6 space-y-8">
        {[...terms].map(([term, list]) => (
          <div key={term}>
            <h3 className="font-mono text-[11px] uppercase tracking-widest text-muted">{term}</h3>
            <ul className="mt-2 divide-y divide-hairline border-y border-hairline">
              {list.map((c) => (
                <li key={c.slug}>
                  <Link href={coursePath(c)} className="group flex items-baseline gap-3 py-3">
                    <span className="w-20 shrink-0 font-mono text-xs text-muted">{c.code}</span>
                    <span className="min-w-0 flex-1 group-hover:text-accent group-hover:underline">{c.title}</span>
                    {c.category && !c.category.startsWith("Semester") && (
                      <span className="hidden shrink-0 font-mono text-[10px] uppercase tracking-widest text-muted sm:inline">
                        {c.category}
                      </span>
                    )}
                    <span aria-hidden="true" className="shrink-0 text-muted group-hover:text-accent">
                      →
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
