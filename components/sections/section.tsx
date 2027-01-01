"use client";

import { useHighlight, useSectionRef, useUIControl } from "@/components/ui-control";
import type { SectionId } from "@/lib/content/types";

/*
  Section + highlight primitives.

  Sections register themselves so the chatbot can scroll to them; cards
  subscribe to their own highlight state. Neither knows the chatbot exists —
  they only know about ids. That's what keeps the AI feature from leaking into
  every presentational component.
*/

/*
  Two heading sizes, and no numbered eyebrow.

  Every section used to open with the same "03 — Activity" label and the same
  48px heading, so ten breaks in a row carried equal weight and the numbers
  said nothing (they changed whenever a section moved). Now the sections a
  recruiter came for — what he built, where, what he wrote, who vouches, how
  to reach him — take the large heading, and the supporting ones (skills,
  study, activity) take a smaller one and sit closer together. The hairline
  above each stays, and still lights up when the chatbot focuses the section.
*/
export function Section({
  id,
  title,
  children,
  size = "major",
  aside,
  className = "",
}: {
  id: SectionId;
  title: string;
  children: React.ReactNode;
  /** major: a main section. minor: supporting detail, smaller and tighter. */
  size?: "major" | "minor";
  /** A short note or link set against the heading, on the right. */
  aside?: React.ReactNode;
  className?: string;
}) {
  const ref = useSectionRef(id);
  const { focusedSection } = useUIControl();
  const isFocused = focusedSection === id;
  const major = size === "major";

  return (
    <section
      id={id}
      ref={ref}
      // tabIndex allows programmatic focus when the chatbot navigates here,
      // which moves the screen-reader cursor rather than only the viewport.
      tabIndex={-1}
      aria-labelledby={`${id}-heading`}
      className={`scroll-mt-24 border-t outline-none transition-colors ${
        isFocused ? "border-accent/50" : "border-hairline"
      } ${major ? "py-20" : "py-14"} ${className}`}
    >
      <div
        className={`flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 ${major ? "mb-10" : "mb-7"}`}
      >
        <h2
          id={`${id}-heading`}
          className={`font-display ${major ? "text-4xl md:text-5xl" : "text-2xl md:text-3xl"} ${
            isFocused ? "text-accent" : ""
          } transition-colors`}
        >
          {title}
        </h2>
        {aside && <div className="font-mono text-xs uppercase tracking-widest text-muted">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

/**
 * Wraps any addressable card. When the chatbot highlights this item, a cyan
 * callout appears above it explaining why it's relevant.
 */
export function Highlightable({
  itemId,
  children,
  className = "",
  fill = false,
}: {
  itemId: string;
  children: React.ReactNode;
  className?: string;
  /**
   * Stretches the wrapper to the grid row's height. Card layouts need the
   * height to reach the child, and there are two wrapper divs in the way.
   */
  fill?: boolean;
}) {
  const { isHighlighted, note, ref } = useHighlight(itemId);

  return (
    <div ref={ref} className={`relative ${fill ? "flex h-full flex-col" : ""} ${className}`}>
      {isHighlighted && note && (
        <div
          role="note"
          className="animate-rise mb-2 inline-flex items-start gap-2 rounded-[var(--radius)] border border-callout-border bg-callout-bg px-3 py-2"
        >
          <span className="font-mono text-xs text-accent" aria-hidden="true">
            ⌁
          </span>
          <span className="text-sm text-text">{note}</span>
        </div>
      )}
      <div
        className={`transition-[border-color,box-shadow] duration-300 ${
          fill ? "flex-1" : ""
        } ${isHighlighted ? "border-l-2 border-accent pl-4" : "border-l-2 border-transparent pl-4"}`}
      >
        {children}
      </div>
    </div>
  );
}
