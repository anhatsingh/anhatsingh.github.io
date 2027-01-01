"use client";

import Link from "next/link";
import { Highlightable, Section } from "./section";
import { LogoPlate } from "@/components/ui/logo-plate";
import { formatMonth } from "@/lib/content/timeline";
import { entityPath, itemId, type Certification, type Education as EducationItem } from "@/lib/content/types";

/*
  One aligned list in three groups: degrees, honours, test scores.

  It was two columns, two degrees against five certifications, which left a
  tall blank under the degrees and mixed GRE scores in with a university
  medal. One column with a label gutter keeps every logo in the same slot and
  every line of text at the same indent.

  A score is told from an honour by its issuer or a "n/m" in its name, so a
  new test lands in the right group without a setting.
*/
function isTest(c: Certification): boolean {
  return /\bETS\b/i.test(c.issuer) || /test score/i.test(c.issuer) || /\d+\s*\/\s*\d+/.test(c.name);
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-x-8 gap-y-3 border-t border-hairline py-6 first:border-t-0 first:pt-0 md:grid-cols-[8rem_minmax(0,1fr)]">
      <h3 className="pt-1 font-mono text-[11px] uppercase tracking-widest text-muted">{label}</h3>
      <div className="space-y-5">{children}</div>
    </div>
  );
}

function CertRow({ c }: { c: Certification }) {
  return (
    <Highlightable itemId={itemId("certifications", c.slug)}>
      <article className="flex items-center gap-3">
        <LogoPlate src={c.logoUrl} name={c.issuer} />
        <div className="min-w-0">
          <h4 className="font-medium leading-snug">
            <Link href={entityPath("certifications", c.slug)} className="transition-colors hover:text-accent">
              {c.name}
            </Link>
          </h4>
          <p className="mt-0.5 text-sm text-muted">
            {c.issuer}
            {c.issueDate && <span className="font-mono text-xs"> · {formatMonth(c.issueDate)}</span>}
            {c.credentialUrl && (
              <a
                href={c.credentialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-3 font-mono text-[11px] uppercase tracking-widest text-accent hover:underline"
              >
                Verify →
              </a>
            )}
          </p>
        </div>
      </article>
    </Highlightable>
  );
}

export function Education({
  education,
  certifications,
}: {
  education: EducationItem[];
  certifications: Certification[];
}) {
  if (!education.length && !certifications.length) return null;

  const tests = certifications.filter(isTest);
  const honours = certifications.filter((c) => !isTest(c));

  return (
    <Section id="education" size="minor" title="Where I learned it">
      <div className="max-w-4xl">
        {education.length > 0 && (
          <Group label="Degrees">
            {education.map((e) => (
              <Highlightable key={e.slug} itemId={itemId("education", e.slug)}>
                <article className="flex items-center gap-3">
                  <LogoPlate src={e.logoUrl} name={e.institution} />
                  <div className="min-w-0">
                    {/*
                      A link only where there is a page. Education is the one
                      type where a published row may have none — see
                      educationHasPage — and a link to a 404 is worse than a
                      heading that stays a heading. Same test as that
                      predicate (a write-up or courses); this file is a client
                      component, so it is spelled out rather than imported.
                    */}
                    <h4 className="font-medium leading-snug">
                      {e.body?.length || (e.courseCount ?? 0) > 0 ? (
                        <Link href={entityPath("education", e.slug)} className="transition-colors hover:text-accent">
                          {e.field ? `${e.degree.split(" - ").at(-1)}, ${e.field}` : e.degree}
                        </Link>
                      ) : e.field ? (
                        `${e.degree.split(" - ").at(-1)}, ${e.field}`
                      ) : (
                        e.degree
                      )}
                    </h4>
                    <p className="mt-0.5 text-sm text-muted">
                      {e.institution}
                      {(e.startYear || e.endYear) && (
                        <span className="font-mono text-xs">
                          {" "}
                          · {e.startYear}–{e.endYear ?? "now"}
                        </span>
                      )}
                    </p>
                    {e.note && <p className="mt-1 font-mono text-xs text-muted">{e.note}</p>}
                  </div>
                </article>
              </Highlightable>
            ))}
          </Group>
        )}

        {honours.length > 0 && (
          <Group label="Honours">
            {honours.map((c) => (
              <CertRow key={c.slug} c={c} />
            ))}
          </Group>
        )}

        {tests.length > 0 && (
          <Group label="Test scores">
            {tests.map((c) => (
              <CertRow key={c.slug} c={c} />
            ))}
          </Group>
        )}
      </div>
    </Section>
  );
}
