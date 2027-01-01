import Link from "next/link";
import type { ReactNode } from "react";
import { tokenizeInline, type InlineToken } from "@/lib/content/inline";

/*
  Renders the small subset of markdown that text blocks allow: bold, italic,
  inline code, and links.

  Hand-rolled rather than pulling in a markdown library, because the block model
  already handles every block-level construct — headings, code, images, lists —
  as its own type. A full parser would ship a few hundred KB to support syntax
  this schema deliberately doesn't accept.

  It builds React elements directly, so nothing ever reaches
  dangerouslySetInnerHTML and no sanitiser is needed. The tokenizer lives in
  lib/content/inline.ts, shared with the admin's rich text editor.
*/

function renderToken(token: InlineToken, key: number): ReactNode {
  switch (token.kind) {
    case "text":
      return token.text;
    case "code":
      return (
        <code key={key} className="rounded bg-elevated px-1.5 py-0.5 font-mono text-[0.9em] text-accent">
          {token.text}
        </code>
      );
    case "link": {
      // Only http(s) — a javascript: or data: href in admin-authored text would
      // still be a self-inflicted XSS, and there's no reason to allow it.
      const safe = /^https?:\/\//i.test(token.href) || token.href.startsWith("/");
      if (!safe) return <span key={key}>{token.text}</span>;

      const external = token.href.startsWith("http");
      if (!external)
        return (
          <Link
            key={key}
            href={token.href}
            className="text-accent underline decoration-accent/30 underline-offset-2 hover:decoration-accent"
          >
            {token.text}
          </Link>
        );
      return (
        <a
          key={key}
          href={token.href}
          {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          className="text-accent underline decoration-accent/30 underline-offset-2 hover:decoration-accent"
        >
          {token.text}
        </a>
      );
    }
    case "bold":
      return <strong key={key}>{token.text}</strong>;
    case "italic":
      return <em key={key}>{token.text}</em>;
  }
}

export function InlineMarkdown({ text }: { text: string }) {
  return <>{tokenizeInline(text).map(renderToken)}</>;
}
