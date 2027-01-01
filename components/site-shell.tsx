"use client";

import Link from "next/link";
import { ResumeButton } from "@/components/chat/resume-button";
import { TalkButton } from "@/components/chat/talk-button";
import { TourButton } from "@/components/chat/tour-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { useUIControl } from "@/components/ui-control";
import { DownloadIcon } from "@/components/ui/icons";
import { resumeLinks } from "@/lib/resume";
import type { SectionId } from "@/lib/content/types";

/*
  The header lists FOUR sections, not every navigable one.

  Every section the chatbot can reach used to appear here, which meant nine
  links competing with the one control that matters — Download CV. A visitor
  scanning a portfolio wants the work, the history, and a way to get in touch;
  the rest they'll find by scrolling, and the chatbot can jump to any of them
  on request regardless of whether it's listed.
*/
const HEADER_LINKS: Array<{ id: SectionId; label: string }> = [
  { id: "about", label: "About" },
  { id: "projects", label: "Work" },
  { id: "experience", label: "Experience" },
  { id: "contact", label: "Contact" },
];

/*
  Page chrome + the split-layout mechanics.

  When the chatbot focuses a section, the content column gains right padding on
  lg so the docked rail doesn't cover it. Below lg the dock is a bottom sheet
  and the content is left alone — overlaying 62vh of a phone screen is fine
  because the visitor is reading the chat at that point anyway.
*/

function Header({ name, resumeUrl }: { name: string; resumeUrl?: string }) {
  const { focusedSection, clearFocus } = useUIControl();
  const resume = resumeLinks(resumeUrl);

  return (
    <header className="sticky top-0 z-30 border-b border-hairline bg-bg/80 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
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
              className={`font-mono text-xs uppercase tracking-widest transition-colors hover:text-accent ${
                focusedSection === link.id ? "text-accent" : "text-muted"
              }`}
            >
              {link.label}
            </a>
          ))}
          {/* A page, not a section, so a plain link and no smooth scroll. */}
          <Link
            href="/blog"
            className="font-mono text-xs uppercase tracking-widest text-muted transition-colors hover:text-accent"
          >
            Blog
          </Link>
        </nav>

        <div className="flex items-center gap-2">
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
            <ResumeButton className="inline-flex items-center gap-1.5 rounded-[var(--radius)] bg-accent px-3 py-1.5 font-mono text-[11px] uppercase tracking-widest text-accent-ink transition-opacity hover:opacity-90">
              <DownloadIcon className="h-3 w-3" />
              <span className="hidden sm:inline">Download CV</span>
              <span className="sm:hidden">CV</span>
            </ResumeButton>
          )}

          {/* The tour was reachable only from inside the chat, which is the
              step most visitors skip. Outlined and quiet — it sits beside the
              CV without competing with it. */}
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
