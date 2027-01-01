"use client";

import { useEffect, useState } from "react";
import { useChatDock } from "@/components/chat/chat-provider";
import { currentVisitId } from "@/components/visit-tracker";
import { submitPostFeedback } from "@/app/post-feedback";
import type { TocEntry } from "@/lib/content/toc";

/*
  The interactive parts of a post page. The post itself stays a server
  component; these are the small islands around it.
*/

/** Which heading the reader is in: the last one whose top has passed under the header. */
function useActiveHeading(ids: string[]) {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    if (!ids.length) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      // A heading counts as current once it reaches the top third of the screen.
      const line = Math.max(140, window.innerHeight * 0.33);
      let current: string | null = null;
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top < line) current = id;
      }
      setActive(current);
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
  }, [ids]);
  return active;
}

function TocList({ entries, active }: { entries: TocEntry[]; active: string | null }) {
  return (
    <ol className="space-y-1.5 border-l border-hairline">
      {entries.map((e) => (
        <li key={e.id}>
          <a
            href={`#${e.id}`}
            aria-current={active === e.id ? "location" : undefined}
            className={`-ml-px block border-l py-0.5 text-[0.8125rem] leading-snug transition-colors ${
              e.level === 3 ? "pl-6" : "pl-3"
            } ${
              active === e.id
                ? "border-accent text-accent"
                : "border-transparent text-muted hover:border-hairline hover:text-text"
            }`}
          >
            {e.text}
          </a>
        </li>
      ))}
    </ol>
  );
}

/*
  Contents for a long post. Left of the column on wide screens, following the
  reader and marking where they are; folded into one line above the body on
  anything narrower, where a sidebar has no room.
*/
export function PostToc({ entries }: { entries: TocEntry[] }) {
  const active = useActiveHeading(entries.map((e) => e.id));
  if (entries.length < 3) return null;
  return (
    <>
      <nav
        aria-label="On this page"
        className="fixed top-28 hidden max-h-[calc(100dvh-9rem)] w-56 overflow-y-auto min-[1340px]:block"
        // Left of the 48rem column: the right edge is where the reader settings open.
        style={{ left: "calc(50% - 40rem)" }}
      >
        <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.2em] text-muted">On this page</p>
        <TocList entries={entries} active={active} />
      </nav>
      <details className="mt-8 rounded-[var(--radius)] border border-hairline bg-surface px-4 py-3 min-[1340px]:hidden">
        <summary className="cursor-pointer font-mono text-[11px] uppercase tracking-[0.2em] text-muted">
          On this page · {entries.length} sections
        </summary>
        <div className="mt-3">
          <TocList entries={entries} active={active} />
        </div>
      </details>
    </>
  );
}

const SUGGESTIONS = [
  "Summarise this post in three points",
  "What was the hardest problem here, and why?",
  "What would you do differently now?",
  "Explain the design in simpler terms",
];

/*
  The chatbot, pointed at this post. Every message already carries the page's
  path and title, so a question asked from here is answered about this post.
*/
export function AskAboutPost() {
  const { send } = useChatDock();
  const [text, setText] = useState("");
  return (
    <section className="mt-12 rounded-[var(--radius)] border border-accent/30 bg-accent/5 p-5">
      <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-accent">Ask AI about this post</h2>
      <p className="mt-1 text-sm text-muted">Answers come from this post and the rest of the site.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {SUGGESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => send(`About this post: ${q}`)}
            className="rounded-[var(--radius)] border border-hairline bg-surface px-3 py-1.5 text-left text-sm text-text transition-colors hover:border-accent hover:text-accent"
          >
            {q}
          </button>
        ))}
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          send(`About this post: ${text.trim()}`);
          setText("");
        }}
      >
        <label className="sr-only" htmlFor="ask-post">
          Your question about this post
        </label>
        <input
          id="ask-post"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Or ask your own question…"
          className="min-w-0 flex-1 rounded-[var(--radius)] border border-hairline bg-surface px-3 py-2 text-sm placeholder:text-muted focus:border-accent focus:outline-none"
        />
        <button
          type="submit"
          className="rounded-[var(--radius)] bg-accent px-4 py-2 font-mono text-[11px] uppercase tracking-widest text-accent-ink hover:opacity-90"
        >
          Ask
        </button>
      </form>
    </section>
  );
}

/** "Was this useful?" One vote per post per visit; the totals are only shown in the admin. */
export function PostFeedback({ slug }: { slug: string }) {
  const key = `anhat.feedback.${slug}`;
  const [vote, setVote] = useState<boolean | null>(null);
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(key);
      if (saved) setVote(saved === "yes");
    } catch {}
  }, [key]);

  const cast = (helpful: boolean) => {
    setVote(helpful);
    try {
      sessionStorage.setItem(key, helpful ? "yes" : "no");
    } catch {}
    const id = currentVisitId();
    if (id) void submitPostFeedback(slug, helpful, id);
  };

  return (
    <div className="mt-10 flex flex-wrap items-center gap-3 border-t border-hairline pt-6">
      <p className="text-sm text-muted" aria-live="polite">
        {vote === null ? "Was this useful?" : vote ? "Thanks, glad it helped." : "Thanks for saying so."}
      </p>
      {[
        { v: true, t: "Yes" },
        { v: false, t: "Not really" },
      ].map((o) => (
        <button
          key={o.t}
          type="button"
          aria-pressed={vote === o.v}
          onClick={() => cast(o.v)}
          className={`rounded-[var(--radius)] border px-3 py-1 font-mono text-[11px] uppercase tracking-widest transition-colors ${
            vote === o.v ? "border-accent bg-accent/10 text-accent" : "border-hairline text-muted hover:text-text"
          }`}
        >
          {o.t}
        </button>
      ))}
    </div>
  );
}
