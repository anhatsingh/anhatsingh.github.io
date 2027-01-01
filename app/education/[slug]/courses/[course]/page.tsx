import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { DetailLayout } from "@/components/detail/detail-layout";
import { getSitePortfolio } from "@/lib/content";
import { getCoursesFor } from "@/lib/content/courses";
import { courseView, coursePath } from "@/lib/content/course-view";
import { detailMetadata } from "@/lib/content/detail-meta";
import { educationHasPage } from "@/lib/content/entities";

export const revalidate = 600;

// Rendered on first visit, like posts: 76 pages are not worth a build's time.
export async function generateStaticParams() {
  return [];
}

async function load(slug: string, code: string) {
  const portfolio = await getSitePortfolio();
  const degree = portfolio.education.find((e) => e.slug === slug);
  if (!degree || !educationHasPage(degree)) return null;
  const courses = await getCoursesFor(slug);
  const i = courses.findIndex((c) => c.code.toLowerCase() === code.toLowerCase());
  if (i < 0) return null;
  return { degree, course: courses[i], prev: courses[i - 1], next: courses[i + 1] };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; course: string }>;
}): Promise<Metadata> {
  const { slug, course } = await params;
  const found = await load(slug, course);
  if (!found) return { title: "Not found" };
  return detailMetadata(courseView(found.course, found.degree));
}

export default async function Page({ params }: { params: Promise<{ slug: string; course: string }> }) {
  const { slug, course } = await params;
  const found = await load(slug, course);
  if (!found) notFound();
  const { degree, course: c, prev, next } = found;

  return (
    <DetailLayout view={courseView(c, degree)} emptyNote={false}>
      <section className="mt-12 border-t border-hairline pt-6 text-sm">
        {c.syllabus.length === 0 && <p className="text-muted">No published syllabus for this course.</p>}
        {c.sourceNote && <p className="text-xs text-muted">{c.sourceNote}</p>}
        <nav className="mt-6 grid gap-3 sm:grid-cols-2" aria-label="Other courses">
          {prev ? (
            <Link href={coursePath(prev)} className="rounded-[var(--radius)] border border-hairline p-3 hover:border-accent/50">
              <span className="block font-mono text-[10px] uppercase tracking-widest text-muted">← Previous course</span>
              {prev.title}
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link
              href={coursePath(next)}
              className="rounded-[var(--radius)] border border-hairline p-3 text-right hover:border-accent/50"
            >
              <span className="block font-mono text-[10px] uppercase tracking-widest text-muted">Next course →</span>
              {next.title}
            </Link>
          )}
        </nav>
        <Link
          href={`/education/${degree.slug}#coursework`}
          className="mt-6 inline-block font-mono text-xs uppercase tracking-widest text-accent hover:underline"
        >
          ← All courses in this degree
        </Link>
      </section>
    </DetailLayout>
  );
}
