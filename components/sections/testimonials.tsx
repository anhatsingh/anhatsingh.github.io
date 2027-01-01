"use client";

import { Highlightable, Section } from "./section";
import { Avatar } from "@/components/ui/avatar";
import { itemId, type Testimonial } from "@/lib/content/types";

/*
  Full quotes, nothing cut off.

  They used to be four equal cards clamped to six lines, each with "Read more"
  and "Profile" — eight links, and no quote read to its point. Now each is set
  in full, in two columns, with a proper opening mark. The author's name is the
  link to their profile, so one link per person instead of two.
*/
function TestimonialCard({ t }: { t: Testimonial }) {
  return (
    <figure className="flex h-full flex-col">
      <span className="font-display text-5xl leading-[0.6] text-accent" aria-hidden="true">
        &ldquo;
      </span>
      <blockquote className="mt-3 flex-1 text-base leading-relaxed text-text/90">{t.quote}</blockquote>

      <figcaption className="mt-5 flex items-center gap-3">
        <Avatar src={t.authorImageUrl} name={t.authorName} />
        <div className="min-w-0">
          <p className="font-medium text-text">
            {t.authorUrl ? (
              <a href={t.authorUrl} target="_blank" rel="noopener noreferrer" className="hover:text-accent hover:underline">
                {t.authorName}
                <span className="sr-only"> (profile, opens in a new tab)</span>
              </a>
            ) : (
              t.authorName
            )}
          </p>
          {(t.authorTitle || t.authorCompany) && (
            <p className="font-mono text-xs text-muted">
              {[t.authorTitle, t.authorCompany].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>
      </figcaption>
    </figure>
  );
}

export function Testimonials({ testimonials }: { testimonials: Testimonial[] }) {
  if (!testimonials.length) return null;

  return (
    <Section id="testimonials" title="What people say">
      <div className="grid gap-x-14 gap-y-14 md:grid-cols-2">
        {testimonials.map((t) => (
          <Highlightable key={t.slug} itemId={itemId("testimonials", t.slug)} fill>
            <TestimonialCard t={t} />
          </Highlightable>
        ))}
      </div>
    </Section>
  );
}
