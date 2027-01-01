"use client";

import { HeroChatPanel } from "@/components/chat/hero-chat-panel";
import { BrandIcon, DownloadIcon } from "@/components/ui/icons";
import { resumeLinks } from "@/lib/resume";
import { socialLinks, type Profile } from "@/lib/content/types";
import { ResumeButton } from "@/components/chat/resume-button";
import { FitButton } from "@/components/chat/fit-button";

/*
  What he does now, in one line a recruiter can check.

  Written once here rather than derived: the current role's own summary runs to
  a paragraph, and the hero needs the sentence, not the paragraph. It is the
  wording approved in the home page review (1 Jan 2027). The role and company
  in front of it are still read from the data, so a new job updates itself.
*/
const PROOF =
  "I designed VentaWiz, its single sign-on and an AI analyst that answers from the company's own data.";

export function Hero({ profile, current }: { profile: Profile; current?: { role: string; company: string } }) {
  const resume = resumeLinks(profile.resumeUrl);
  const socials = socialLinks(profile);

  return (
    /*
      Two columns from lg: who he is on the left, the assistant on the right.

      The single column left the right 45% of a desktop screen empty while the
      chat, the headline and five buttons queued down the left edge. Side by
      side, the first screen answers "who is this" and "what can I do here" at
      once. Below lg they stack, text first, so a phone shows the facts before
      the chat.

      Sized to leave the next section's heading in view (svh, not vh: on mobile
      vh ignores the browser chrome and would push it under the fold).
    */
    <section
      id="hero"
      className="grid min-h-[calc(100svh-12rem)] items-center gap-12 py-16 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-14"
    >
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-accent">{profile.tagline}</span>
          {profile.openToWork && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-success/40 bg-success/10 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-success">
              <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
              open to work
            </span>
          )}
        </div>

        {/* Tracking comes from .font-display (-0.03em); a tracking-* utility
            here would be silently overridden, so it's deliberately omitted. */}
        <h1 className="mt-6 font-display text-5xl leading-[1.04] sm:text-6xl">{profile.headline}</h1>

        <p className="mt-6 max-w-[40ch] text-lg leading-relaxed text-text/80">
          {current && (
            <>
              <span className="font-medium text-text">
                {current.role} at {current.company}
              </span>
              {profile.location && <>, {profile.location.split(",")[0]}</>}.{" "}
            </>
          )}
          {PROOF}
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          {resume && (
            <ResumeButton className="inline-flex items-center gap-2 rounded-[var(--radius)] bg-accent px-4 py-2.5 font-mono text-xs uppercase tracking-widest text-accent-ink transition-opacity hover:opacity-90">
              <DownloadIcon className="h-3.5 w-3.5" />
              Download CV
            </ResumeButton>
          )}
          <FitButton className="inline-flex items-center gap-2 rounded-[var(--radius)] border border-accent px-4 py-2.5 font-mono text-xs uppercase tracking-widest text-accent transition-colors hover:bg-accent hover:text-accent-ink">
            Is he a fit?
          </FitButton>

          {/*
            Socials shrink to icons here. As full labelled buttons they made a
            row of five near-equal controls; as marks they read as "also on"
            and leave the two actions alone. The name stays as the accessible
            label and the tooltip, so nothing depends on recognising the shape.
          */}
          <span className="flex items-center gap-1.5 sm:ml-2">
            {socials.map((link) => (
              <a
                key={link.key}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={link.label}
                title={link.label}
                className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius)] border border-hairline text-muted transition-colors hover:border-accent hover:text-accent"
              >
                <BrandIcon name={link.key} />
              </a>
            ))}
          </span>
        </div>
      </div>

      <div className="lg:justify-self-end lg:w-full">
        <HeroChatPanel />
      </div>
    </section>
  );
}
