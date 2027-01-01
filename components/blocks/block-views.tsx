import Image from "next/image";
import type { ReactNode } from "react";
import { InlineMarkdown } from "./inline-markdown";
import { CopyButton } from "./copy-button";
import { ZoomImage } from "./viewer";
import { headingId } from "@/lib/content/toc";
import { Mermaid } from "./mermaid";
import { GitHubIcon } from "@/components/ui/icons";
import { formatNumber } from "@/lib/format";
import { normalizeVideoUrl, type Block, type ImageLayout, type ImageSize } from "@/lib/content/blocks";
import { splitProse, type ListChunk, type TableChunk } from "@/lib/content/prose";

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

/*
  Nested lists. Each level is its own element, a flow root so its markers
  stay clear of an image floated beside it (a plain list's box runs under
  the float and the bullets land behind the picture). Deeper levels change
  marker, as a reader expects: disc, circle, square; 1, a, i.
*/
const BULLETS = ["list-disc", "list-[circle]", "list-[square]"];
const NUMBERS = ["list-decimal", "list-[lower-alpha]", "list-[lower-roman]"];

const ALIGN = { left: "text-left", center: "text-center", right: "text-right" } as const;

/** A markdown table. Scrolls sideways inside its own box rather than pushing the page wider. */
export function TableView({ table }: { table: TableChunk }) {
  const cls = (i: number) => (table.align[i] ? ALIGN[table.align[i]!] : "text-left");
  return (
    <div className="clear-both overflow-x-auto rounded-[var(--radius)] border border-hairline">
      <table className="w-full border-collapse text-[0.9375rem] leading-snug">
        <thead className="bg-surface">
          <tr>
            {table.header.map((h, i) => (
              <th key={i} scope="col" className={`border-b border-hairline px-3 py-2 font-medium text-text ${cls(i)}`}>
                <InlineMarkdown text={h} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, r) => (
            <tr key={r} className="border-b border-hairline last:border-b-0">
              {row.map((cell, i) => (
                <td key={i} className={`px-3 py-2 align-top text-muted ${cls(i)}`}>
                  <InlineMarkdown text={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ListView({ list, depth = { ul: 0, ol: 0 } }: { list: ListChunk; depth?: { ul: number; ol: number } }) {
  const Tag = list.ordered ? "ol" : "ul";
  // Counted per kind, as the editor's CSS does (ol ol, ul ul): a numbered
  // list inside two levels of bullets is still the first numbered level.
  const marker = list.ordered ? NUMBERS[depth.ol % 3] : BULLETS[depth.ul % 3];
  const next = list.ordered ? { ...depth, ol: depth.ol + 1 } : { ...depth, ul: depth.ul + 1 };
  const nested = depth.ul + depth.ol > 0;
  return (
    <Tag className={`${PROSE} ${nested ? "mt-1.5" : "flow-root"} ml-5 space-y-1.5 ${marker} marker:text-accent`}>
      {list.items.map((item, j) => (
        <li key={j} className="pl-1">
          <InlineMarkdown text={item.text} />
          {item.children && <ListView list={item.children} depth={next} />}
        </li>
      ))}
    </Tag>
  );
}

/*
  Where an image sits. Full width is what an image without a layout has
  always done. Centred narrows it in the column; left and right float it,
  and the paragraphs and lists after it wrap round. Everything else
  (headings, code, embeds, another full-width image) clears the float and
  starts below it, because a code sample squeezed beside a picture is
  unreadable.

  Floats only once the column is 32rem wide, a container query rather than
  a screen one, so the preview's phone frame behaves like a phone. Below
  that a third of the column is a thumbnail, so every image runs full
  width. The body's wrapper is the @container (BlockRenderer, PostPreview).
*/
const FLOAT_WIDTH: Record<ImageSize, string> = {
  small: "@lg:w-1/3",
  medium: "@lg:w-[45%]",
  large: "@lg:w-[58%]",
};
const CENTER_WIDTH: Record<ImageSize, string> = {
  small: "@lg:w-2/5",
  medium: "@lg:w-2/3",
  large: "@lg:w-[85%]",
};
const FLOAT_SIZES: Record<ImageSize, string> = { small: "14rem", medium: "19rem", large: "25rem" };

export function imageLayout(block: { layout?: ImageLayout; size?: ImageSize }) {
  const size = block.size ?? "medium";
  switch (block.layout) {
    case "left":
      return {
        figure: `${FLOAT_WIDTH[size]} @lg:float-left @lg:mb-3 @lg:mr-6`,
        sizes: `(max-width: 640px) 100vw, ${FLOAT_SIZES[size]}`,
      };
    case "right":
      return {
        figure: `${FLOAT_WIDTH[size]} @lg:float-right @lg:mb-3 @lg:ml-6`,
        sizes: `(max-width: 640px) 100vw, ${FLOAT_SIZES[size]}`,
      };
    case "center":
      return {
        figure: `clear-both mx-auto ${CENTER_WIDTH[size]}`,
        sizes: "(max-width: 768px) 100vw, 36rem",
      };
    default:
      return { figure: "clear-both", sizes: "(max-width: 768px) 100vw, 42rem" };
  }
}

/*
  A heading with an address. The id is what the table of contents and a shared
  link point at; scroll-margin keeps it clear of the sticky header on arrival.
  The # appears on hover and is the way to copy a link to this section.
*/
function Heading({ level, text, className }: { level: 2 | 3; text: string; className: string }) {
  const Tag = level === 2 ? "h2" : "h3";
  const id = headingId(text);
  return (
    <Tag id={id} className={`group/heading scroll-mt-24 ${className}`}>
      <InlineMarkdown text={text} />
      <a
        href={`#${id}`}
        aria-label="Link to this section"
        className="ml-2 align-middle font-mono text-[0.6em] text-accent opacity-0 transition-opacity hover:underline focus-visible:opacity-100 group-hover/heading:opacity-100"
      >
        #
      </a>
    </Tag>
  );
}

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
                <Heading key={i} level={3} text={chunk.text} className="clear-both pt-2 font-display text-xl text-text" />
              );
            }

            if (chunk.kind === "quote") {
              return (
                <blockquote
                  key={i}
                  className="flow-root border-l-2 border-accent/40 pl-4 text-[1.0625rem] italic leading-relaxed text-muted"
                >
                  <InlineMarkdown text={chunk.text} />
                </blockquote>
              );
            }

            if (chunk.kind === "mermaid") {
              return (
                <div key={i} className="clear-both">
                  <Mermaid code={chunk.code} />
                </div>
              );
            }

            if (chunk.kind === "code") {
              return (
                <figure
                  key={i}
                  className="clear-both overflow-hidden rounded-[var(--radius)] border border-hairline bg-surface"
                >
                  <figcaption className="flex items-center justify-between border-b border-hairline px-3 py-1.5 font-mono text-[11px] uppercase tracking-widest text-muted">
                    <span>{chunk.language}</span>
                    <CopyButton text={chunk.code} />
                  </figcaption>
                  <pre className="overflow-x-auto p-4 font-mono text-[0.8125rem] leading-relaxed">
                    <code>{chunk.code}</code>
                  </pre>
                </figure>
              );
            }

            if (chunk.kind === "list") {
              return <ListView key={i} list={chunk} />;
            }

            if (chunk.kind === "table") {
              return <TableView key={i} table={chunk} />;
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
        <Heading level={2} text={block.text} className="clear-both pt-6 font-display text-2xl text-text md:text-3xl" />
      ) : (
        <Heading level={3} text={block.text} className="clear-both pt-4 font-display text-xl text-text" />
      );

    case "code":
      // A diagram stored as a code block (an AI draft, say) still draws.
      if (block.language === "mermaid") {
        return (
          <div className="clear-both">
            <Mermaid code={block.code} />
          </div>
        );
      }
      return (
        <figure className="clear-both overflow-hidden rounded-[var(--radius)] border border-hairline bg-surface">
          <figcaption className="flex items-center justify-between border-b border-hairline px-3 py-1.5 font-mono text-[11px] uppercase tracking-widest text-muted">
            <span>{block.filename ?? block.language}</span>
            <span className="flex items-center gap-3">
              {block.filename && <span>{block.language}</span>}
              <CopyButton text={block.code} />
            </span>
          </figcaption>
          <pre className="overflow-x-auto p-4 font-mono text-[0.8125rem] leading-relaxed">
            <code>{block.code}</code>
          </pre>
        </figure>
      );

    case "image": {
      const layout = imageLayout(block);
      return (
        <figure className={`space-y-2 ${layout.figure}`}>
          <div className="relative overflow-hidden rounded-[var(--radius)] border border-hairline bg-elevated">
            <ZoomImage src={block.url} alt={block.alt}>
              <Image
                src={block.url}
                alt={block.alt}
                width={1200}
                height={675}
                sizes={layout.sizes}
                className="h-auto w-full object-contain"
              />
            </ZoomImage>
          </div>
          {block.caption && <figcaption className="text-sm text-muted">{block.caption}</figcaption>}
        </figure>
      );
    }

    case "video":
      return (
        <div className="clear-both">
          <VideoBlock url={block.url} caption={block.caption} />
        </div>
      );

    case "github":
      return (
        <div className="clear-both">
          {github ? github(block) : <GitHubCardView repo={block.repo} note={block.note} />}
        </div>
      );

    case "link":
      return (
        <a
          href={block.url}
          target="_blank"
          rel="noopener noreferrer"
          className="group clear-both block rounded-[var(--radius)] border border-hairline bg-surface p-4 transition-colors hover:border-accent"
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
        <aside className={`clear-both rounded-[var(--radius)] border ${style.border} ${style.bg} p-4`}>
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
        <ol className="clear-both space-y-4">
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
        <div className="clear-both overflow-hidden rounded-[var(--radius)] border border-hairline bg-elevated">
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
