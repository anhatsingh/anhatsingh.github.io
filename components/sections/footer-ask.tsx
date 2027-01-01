"use client";

import Link from "next/link";
import { useState } from "react";
import { useChatDock } from "@/components/chat/chat-provider";
import type { SocialLink } from "@/lib/content/types";

/*
  The page ends on a question, not a dead end.

  Someone who has scrolled the whole page and still hasn't decided is the
  visitor most worth one more nudge, and the footer was a sentence and a link.
  Now it offers the assistant once more, then the ways out.
*/
export function FooterAsk({ socials, updated }: { socials: SocialLink[]; updated?: string }) {
  const { send } = useChatDock();
  const [value, setValue] = useState("");

  return (
    <footer className="border-t border-hairline py-12">
      <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between md:gap-10">
        <p className="font-display text-2xl">Still deciding? Ask one question.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!value.trim()) return;
            send(value);
            setValue("");
          }}
          className="flex w-full items-center gap-2 rounded-full border border-hairline bg-surface py-1.5 pl-4 pr-1.5 transition-colors focus-within:border-accent md:max-w-md"
        >
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Would he be good on a small team?"
            aria-label="Ask the assistant a question about Anhat"
            className="min-w-0 flex-1 bg-transparent text-sm text-text outline-none placeholder:text-muted"
          />
          <button
            type="submit"
            disabled={!value.trim()}
            aria-label="Ask"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink transition-opacity hover:opacity-90 disabled:opacity-30"
          >
            <span aria-hidden="true" className="text-sm leading-none">
              ↑
            </span>
          </button>
        </form>
      </div>

      <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-hairline pt-6">
        <p className="font-mono text-xs text-muted">
          Built with Next.js. The chatbot drives the page — that part was the fun bit.
          {updated && <> · Updated {updated}</>}
        </p>
        <nav aria-label="Elsewhere" className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {socials.map((s) => (
            <a
              key={s.key}
              href={s.url}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-xs uppercase tracking-widest text-muted hover:text-accent"
            >
              {s.label}
            </a>
          ))}
          <Link href="/how-it-works" className="font-mono text-xs uppercase tracking-widest text-accent hover:underline">
            How it works →
          </Link>
        </nav>
      </div>
    </footer>
  );
}
