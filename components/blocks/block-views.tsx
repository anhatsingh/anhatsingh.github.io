import Image from "next/image";
import type { ReactNode } from "react";
import { InlineMarkdown } from "./inline-markdown";
import { Mermaid } from "./mermaid";
import { GitHubIcon } from "@/components/ui/icons";
import { formatNumber } from "@/lib/format";
import { normalizeVideoUrl, type Block } from "@/lib/content/blocks";
import { splitProse } from "@/lib/content/prose";

export { splitProse };

/*
  How every block looks.

  Presentation only, with nothing that has to run on the server, so the same
  components render the live page (through BlockRenderer) and the admin's
  live preview. Two copies would drift, and then the preview would stop
  being a preview.

  The one block that differs is GitHub: the live page fetches the repo's
  description and stars at render, which a client can't do, so BlockView
  takes the GitHub card as an optional render prop and falls back to the
  plain card without live data.

  Every block is self-contained and degrades on its own: a dead image, an
  unreachable repo or an unparseable video URL costs that block, not the page.
*/

/*
  Body copy, and it is the reader's primary text rather than a caption.

  It was --muted, which is the grey this site uses for secondary information —
  right for a date or a label, wrong for eight paragraphs somebody is expected
  to actually read. Long-form at reduced contrast is what makes a page look
  like filler around the facts above it.
*/
/*
  Colour only. Size, family, leading and measure are set by the .reading
  wrapper from the reader's own preferences — repeating them here would win on
  specificity and quietly ignore every control on the panel.
*/
const PROSE = "text-text/90";

export type RepoData = {
  description: string | null;
  stargazers_count: number;
  language: string | null;
  html_url: string;
};

export function GitHubCardView({ repo, note, data }: { repo: string; note?: string; data?: RepoData | null }) {
  const href = data?.html_url ?? `https://github.com/${repo}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex gap-3 rounded-[var(--radius)] border border-hairline bg-surface p-4 transition-colors hover:border-accent"
    >
      <GitHubIcon className="mt-0.5 h-5 w-5 shrink-0 text-muted group-hover:text-accent" />
      <span className="min-w-0 flex-1">
        <span className="block font-mono text-sm text-text group-hover:text-accent">{repo}</span>
        {(note || data?.description) && (
          <span className="mt-1 block text-sm text-muted">{note ?? data?.description}</span>
        )}
        {data && (
          <span className="mt-2 flex flex-wrap gap-x-4 font-mono text-[11px] text-muted">
            {data.language && <span>{data.language}</span>}
            {data.stargazers_count > 0 && <span>★ {formatNumber(data.stargazers_count)}</span>}
          </span>
        )}
      </span>
    </a>
  );
}

function VideoBlock({ url, caption }: { url: string; caption?: string }) {
  const video = normalizeVideoUrl(url);
  if (!video) return null;

  return (
    <figure className="space-y-2">
      <div className="overflow-hidden rounded-[var(--radius)] border border-hairline bg-elevated">
        {video.kind === "direct" ? (
          // A real <video> for direct files: keyboard accessible, and it won't
          // autoplay past a reduced-motion preference the way an embed can.
          <video src={video.src} controls preload="metadata" className="aspect-video w-full">
            <track kind="captions" />
          </video>
        ) : (
          <iframe
            src={video.src}
            title={caption ?? "Embedded video"}
            allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            loading="lazy"
            className="aspect-video w-full border-0"
          />
        )}
      </div>
      {caption && <figcaption className="text-sm text-muted">{caption}</figcaption>}
    </figure>
  );
}

const CALLOUT_STYLE = {
  note: { border: "border-accent/40", bg: "bg-accent/5", mark: "text-accent", label: "Note" },
  warning: { border: "border-[var(--warn)]/40", bg: "bg-[var(--warn)]/5", mark: "text-[var(--warn)]", label: "Watch out" },
  success: { border: "border-success/40", bg: "bg-success/5", mark: "text-success", label: "Result" },
} as const;

export function BlockView({
  block,
  github,
}: {
  block: Block;
  /** Renders the GitHub block. Omitted, the card shows without live repo data. */
  github?: (block: Extract<Block, { type: "github" }>) => ReactNode;
}) {
  switch (block.type) {
    case "text": {
      const chunks = splitProse(block.markdown);
      return (
        <div className="space-y-4">
          {chunks.map((chunk, i) => {
            if (chunk.kind === "sub") {
              return (
                <h3 key={i} className="pt-2 font-display text-xl text-text">
                  {chunk.text}
                </h3>
              );
            }

            if (chunk.kind === "quote") {
              return (
                <blockquote
                  key={i}
                  className="border-l-2 border-accent/40 pl-4 text-[1.0625rem] italic leading-relaxed text-muted"
                >
                  <InlineMarkdown text={chunk.text} />
                </blockquote>
              );
            }

            if (chunk.kind === "mermaid") {
              return <Mermaid key={i} code={chunk.code} />;
            }

            if (chunk.kind === "code") {
              return (
                <figure
                  key={i}
                  className="overflow-hidden rounded-[var(--radius)] border border-hairline bg-surface"
                >
                  <figcaption className="border-b border-hairline px-3 py-1.5 font-mono text-[11px] uppercase tracking-widest text-muted">
                    {chunk.language}
                  </figcaption>
                  <pre className="overflow-x-auto p-4 font-mono text-[0.8125rem] leading-relaxed">
                    <code>{chunk.code}</code>
                  </pre>
                </figure>
              );
            }

            if (chunk.kind === "list") {
              const Tag = chunk.ordered ? "ol" : "ul";
              return (
                <Tag
                  key={i}
                  className={`${PROSE} ml-5 space-y-1.5 ${
                    chunk.ordered ? "list-decimal" : "list-disc"
                  } marker:text-accent`}
                >
                  {chunk.items.map((item, j) => (
                    <li key={j} className="pl-1">
                      <InlineMarkdown text={item} />
                    </li>
                  ))}
                </Tag>
              );
            }

            return (
              <p key={i} className={PROSE}>
                <InlineMarkdown text={chunk.text} />
              </p>
            );
          })}
        </div>
      );
    }

    case "heading":
      /*
        Padding, not margin. The list wrapper below sets space-y, whose
        `margin-top` on every sibling beats an `mt-*` utility on specificity —
        so the mt-4 that used to sit here did nothing at all, and a heading was
        spaced exactly like the paragraph before it. Which is to say it did not
        read as a heading.
      */
      // h2/h3 only — the page title owns h1, so heading order stays valid.
      return block.level === 2 ? (
        <h2 className="pt-6 font-display text-2xl text-text md:text-3xl">{block.text}</h2>
      ) : (
        <h3 className="pt-4 font-display text-xl text-text">{block.text}</h3>
      );

    case "code":
      return (
        <figure className="overflow-hidden rounded-[var(--radius)] border border-hairline bg-surface">
          <figcaption className="flex items-center justify-between border-b border-hairline px-3 py-1.5 font-mono text-[11px] uppercase tracking-widest text-muted">
            <span>{block.filename ?? block.language}</span>
            {block.filename && <span>{block.language}</span>}
          </figcaption>
          <pre className="overflow-x-auto p-4 font-mono text-[0.8125rem] leading-relaxed">
            <code>{block.code}</code>
          </pre>
        </figure>
      );

    case "image":
      return (
        <figure className="space-y-2">
          <div className="relative overflow-hidden rounded-[var(--radius)] border border-hairline bg-elevated">
            <Image
              src={block.url}
              alt={block.alt}
              width={1200}
              height={675}
              sizes="(max-width: 768px) 100vw, 42rem"
              className="h-auto w-full object-contain"
            />
          </div>
          {block.caption && <figcaption className="text-sm text-muted">{block.caption}</figcaption>}
        </figure>
      );

    case "video":
      return <VideoBlock url={block.url} caption={block.caption} />;

    case "github":
      return github ? github(block) : <GitHubCardView repo={block.repo} note={block.note} />;

    case "link":
      return (
        <a
          href={block.url}
          target="_blank"
          rel="noopener noreferrer"
          className="group block rounded-[var(--radius)] border border-hairline bg-surface p-4 transition-colors hover:border-accent"
        >
          <span className="block text-text group-hover:text-accent">
            {block.title} <span aria-hidden="true">↗</span>
          </span>
          {block.description && (
            <span className="mt-1 block text-sm text-muted">{block.description}</span>
          )}
          <span className="mt-2 block truncate font-mono text-[11px] text-muted">{block.url}</span>
        </a>
      );

    case "callout": {
      const style = CALLOUT_STYLE[block.tone];
      return (
        <aside className={`rounded-[var(--radius)] border ${style.border} ${style.bg} p-4`}>
          <p className={`font-mono text-[11px] uppercase tracking-widest ${style.mark}`}>
            {style.label}
          </p>
          <p className="mt-1.5 leading-relaxed">
            <InlineMarkdown text={block.text} />
          </p>
        </aside>
      );
    }

    case "steps":
      return (
        <ol className="space-y-4">
          {block.steps.map((step, i) => (
            <li key={i} className="flex gap-4">
              <span
                className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-accent/40 font-mono text-xs text-accent"
                aria-hidden="true"
              >
                {i + 1}
              </span>
              <span className="min-w-0">
                <span className="block font-medium text-text">{step.title}</span>
                <span className={`mt-1 block ${PROSE}`}>
                  <InlineMarkdown text={step.body} />
                </span>
              </span>
            </li>
          ))}
        </ol>
      );

    case "embed":
      return (
        <div className="overflow-hidden rounded-[var(--radius)] border border-hairline bg-elevated">
          <iframe
            src={block.url}
            title={block.title}
            loading="lazy"
            style={{ height: block.height ?? 460 }}
            // sandbox without allow-same-origin would break most demos; scripts
            // and forms are the point of an embed. It's still a separate origin
            // with no access to this page's DOM or cookies.
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            className="w-full border-0"
          />
        </div>
      );
  }
}
