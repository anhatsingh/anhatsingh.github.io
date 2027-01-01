"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { ResumeButton } from "@/components/chat/resume-button";
import { TalkButton } from "@/components/chat/talk-button";
import { TourButton } from "@/components/chat/tour-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { useUIControl } from "@/components/ui-control";
import { DownloadIcon } from "@/components/ui/icons";
import { resumeLinks } from "@/lib/resume";
import type { SectionId } from "@/lib/content/types";

/*
  The header lists FOUR sections, named for what they hold.

  "Work" used to sit next to "Experience" and sounded like the same thing (it
  went to college projects). Now the four are the recruiter's questions: what
  did he build, where has he worked, what has he written, how do I reach him.
  The chatbot can still jump to any section whether or not it is listed.
*/
const HEADER_LINKS: Array<{ id: SectionId; label: string }> = [
  { id: "projects", label: "Systems" },
  { id: "experience", label: "Experience" },
  { id: "writing", label: "Writing" },
  { id: "contact", label: "Contact" },
];

/*
  How far down the page the reader is, as a 2px line under the header.

  Written straight to the element's transform rather than through state: a
  re-render of the header on every scroll frame would cost more than the line
  is worth. scaleX, not width, so it never triggers layout.
*/
function ReadingProgress() {
  const bar = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const el = document.documentElement;
      const max = el.scrollHeight - el.clientHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, el.scrollTop / max)) : 0;
      if (bar.current) bar.current.style.transform = `scaleX(${p})`;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <span
      ref={bar}
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 -bottom-px h-0.5 origin-left scale-x-0 bg-accent"
    />
  );
}

/*
  Page chrome + the split-layout mechanics.

  When the chatbot focuses a section, the content column gains right padding on
  lg so the docked rail doesn't cover it. Below lg the dock is a bottom sheet
  and the content is left alone — overlaying 62vh of a phone screen is fine
  because the visitor is reading the chat at that point anyway.
*/

function Header({ name, resumeUrl }: { name: string; resumeUrl?: string }) {
  const { focusedSection, visibleSection, clearFocus } = useUIControl();
  // The chatbot's focus wins; otherwise whichever section fills the screen.
  const current = focusedSection ?? visibleSection;
  const resume = resumeLinks(resumeUrl);

  return (
    <header className="sticky top-0 z-30 border-b border-hairline bg-bg/80 backdrop-blur">
      <ReadingProgress />
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <a href="#hero" className="font-mono text-sm tracking-tight text-text hover:text-accent">
          {name.toLowerCase().replace(/\s+/g, "")}
          <span className="text-accent">.</span>
        </a>

        <nav aria-label="Sections" className="hidden items-center gap-6 md:flex">
          {HEADER_LINKS.map((link) => (
            <a
              key={link.id}
              href={`#${link.id}`}
              /*
                Smooth here rather than globally. The CSS property applied to
                every scroll on the site including the router's reset to the
                top, which turned opening a page into an animation that layout
                shifts cut short halfway down.

                The href stays real, so this still works without JavaScript and
                still opens in a new tab on middle-click.
              */
              onClick={(e) => {
                const target = document.getElementById(link.id);
                if (!target || e.metaKey || e.ctrlKey || e.shiftKey) return;
                e.preventDefault();
                target.scrollIntoView({
                  behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
                    ? "auto"
                    : "smooth",
                });
                history.replaceState(null, "", `#${link.id}`);
              }}
              aria-current={current === link.id ? "location" : undefined}
              className={`relative py-1 font-mono text-xs uppercase tracking-widest transition-colors hover:text-accent ${
                current === link.id
                  ? "text-text after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:bg-accent"
                  : "text-muted"
              }`}
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {/*
            Theme first, and away from the rest.

            It used to sit between Download CV and Talk with AI, splitting the
            two things a visitor is actually here to do with a preference
            control. Leading the group puts the utility at the quiet end and
            leaves the actions contiguous at the other.
          */}
          {/* The section links are desktop-only; the blog is worth a link on a phone too. */}
          <Link
            href="/blog"
            className="font-mono text-[11px] uppercase tracking-widest text-muted hover:text-accent md:hidden"
          >
            Blog
          </Link>
          <ThemeToggle />

          {focusedSection && (
            <button
              onClick={clearFocus}
              className="rounded-[var(--radius)] border border-accent/40 px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-widest text-accent hover:bg-accent/10"
            >
              ✕ exit focus
            </button>
          )}

          {/*
            The one filled control in the header. For a visitor who is here to
            evaluate Anhat, downloading the CV is the conversion — it stays
            reachable from every scroll position rather than only in the hero.
            Label shortens to "CV" on narrow screens so it never wraps the bar.

            It opens the chat rather than downloading: there are several
            versions of the CV, and this is the moment to find out which one
            the visitor needs. See components/chat/resume-button.tsx.
          */}
          {resume && (
            <ResumeButton className="inline-flex items-center gap-1.5 rounded-[var(--radius)] bg-accent px-2 py-1.5 font-mono text-[11px] sm:px-3 uppercase tracking-widest text-accent-ink transition-opacity hover:opacity-90">
              <DownloadIcon className="h-3 w-3" />
              <span className="hidden sm:inline">Download CV</span>
              <span className="sm:hidden">CV</span>
            </ResumeButton>
          )}

          {/* The tour stays in the header on purpose: it is the quickest way
              to see what this site does, and most visitors never open the chat
              to find the suggestion there. */}
          <TourButton />

          {/* Rightmost: the chat is the thing this site does that others
              don't, so it gets the last word in the bar. */}
          <TalkButton />
        </div>
      </div>
    </header>
  );
}

/*
  The dock's shift now happens in SiteChrome, which wraps the header too — a
  sticky header left at full width would sit underneath the panel.
*/
function Content({ children }: { children: React.ReactNode }) {
  return (
    <main>
      <div className="mx-auto max-w-5xl px-6">{children}</div>
    </main>
  );
}

/*
  The homepage's header and content column.

  The providers, the chat dock and the decorative layers used to live here;
  they moved to SiteChrome in the root layout so the chat is on every page and
  survives navigation. What's left is the part that really is homepage-only:
  a header with section links, and the content column.
*/
export function SiteShell({
  name,
  resumeUrl,
  children,
}: {
  name: string;
  resumeUrl?: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <Header name={name} resumeUrl={resumeUrl} />
      <Content>{children}</Content>
    </>
  );
}
