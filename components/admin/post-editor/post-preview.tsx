"use client";

import Image from "next/image";
import { Component, useDeferredValue, useState, type ReactNode } from "react";
import { BlockView } from "@/components/blocks/block-views";
import { readingMinutes, type Block } from "@/lib/content/blocks";
import { formatPostDate } from "@/lib/format";

export { formatPostDate };

/*
  The live preview beside the editor.

  Uses the live page's own block components (components/blocks/block-views)
  inside the same .reading surface, so what's shown is what will be
  published: not a lookalike that drifts from the page. The one difference
  is the GitHub card, which shows without live stars because those are
  fetched on the server at render.

  Each block sits in its own error boundary. Half-typed input is normal here,
  an image URL mid-paste for instance, and one block failing to render must
  not blank the whole preview.
*/

class BlockBoundary extends Component<{ children: ReactNode; resetKey: string }, { failed: boolean; key: string }> {
  state = { failed: false, key: this.props.resetKey };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  static getDerivedStateFromProps(props: { resetKey: string }, state: { failed: boolean; key: string }) {
    // A new value for the block gets a fresh attempt.
    return props.resetKey !== state.key ? { failed: false, key: props.resetKey } : null;
  }
  render() {
    return this.state.failed ? (
      <p className="rounded-[var(--radius)] border border-dashed border-hairline p-3 font-mono text-[11px] uppercase tracking-widest text-muted">
        This block can&apos;t be shown yet. Check its link or image.
      </p>
    ) : (
      this.props.children
    );
  }
}

export interface PreviewPost {
  title: string;
  summary: string;
  cover: string;
  date: string;
  elsewhere: boolean;
  externalUrl: string;
  siteName: string;
  blocks: Block[];
}

const isHttp = (u: string) => /^https?:\/\/\S+\.\S+/.test(u);

/** The post's card as /blog shows it. */
export function BlogCard({ post }: { post: PreviewPost }) {
  const minutes = readingMinutes(post.blocks);
  return (
    <div className="max-w-sm overflow-hidden rounded-[var(--radius)] border border-hairline bg-surface">
      {isHttp(post.cover) && (
        <div className="relative aspect-[2/1] w-full overflow-hidden bg-elevated">
          <Image src={post.cover} alt="" fill sizes="24rem" className="object-cover" />
        </div>
      )}
      <div className="p-5">
        <div className="flex flex-wrap items-center gap-x-3 font-mono text-[11px] uppercase tracking-widest text-muted">
          {post.elsewhere && post.siteName && <span className="text-accent">{post.siteName}</span>}
          {post.date && <span>{post.date}</span>}
          {!post.elsewhere && <span>{minutes} min</span>}
        </div>
        <p className="mt-2 font-display text-xl">
          {post.title || "Untitled post"}
          {post.elsewhere && <span aria-hidden="true"> ↗</span>}
        </p>
        {post.summary ? (
          <p className="mt-2 text-sm leading-relaxed text-muted">{post.summary}</p>
        ) : (
          <p className="mt-2 text-sm italic text-muted">No summary yet. /blog will show just the title.</p>
        )}
      </div>
    </div>
  );
}

export function PostPreview({ post: live, url }: { post: PreviewPost; url: string }) {
  // Typing stays responsive on a long post: the preview catches up a beat later.
  const post = useDeferredValue(live);
  const [device, setDevice] = useState<"desktop" | "phone">("desktop");
  const [serif, setSerif] = useState(false);
  const minutes = readingMinutes(post.blocks);
  const hasBody = post.blocks.length > 0;

  const seg = (on: boolean) =>
    `px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest transition-colors ${
      on ? "bg-accent/10 text-accent" : "text-muted hover:text-text"
    }`;

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-surface px-4 py-2">
        <span className="min-w-0 truncate font-mono text-[10px] uppercase tracking-widest text-muted">
          Preview · {url}
        </span>
        <span className="flex gap-2">
          <span className="flex overflow-hidden rounded-[var(--radius)] border border-hairline">
            <button type="button" className={seg(device === "desktop")} aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")}>
              Desktop
            </button>
            <button type="button" className={`${seg(device === "phone")} border-l border-hairline`} aria-pressed={device === "phone"} onClick={() => setDevice("phone")}>
              Phone
            </button>
          </span>
          <span className="flex overflow-hidden rounded-[var(--radius)] border border-hairline">
            <button type="button" className={seg(!serif)} aria-pressed={!serif} onClick={() => setSerif(false)}>
              Sans
            </button>
            <button type="button" className={`${seg(serif)} border-l border-hairline`} aria-pressed={serif} onClick={() => setSerif(true)}>
              Serif
            </button>
          </span>
        </span>
      </div>

      <div className="flex-1 overflow-y-auto bg-bg">
        <article
          className={`mx-auto px-6 py-10 ${
            device === "phone" ? "max-w-[390px] border-x border-hairline" : "max-w-3xl"
          }`}
        >
          {post.elsewhere && !hasBody ? (
            <div className="space-y-4">
              <p className="text-sm text-muted">
                This post has no page on your site. On /blog its card links straight to{" "}
                {isHttp(post.externalUrl) ? (
                  <a href={post.externalUrl} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">
                    {post.externalUrl}
                  </a>
                ) : (
                  "the link you give in Details"
                )}
                .
              </p>
              <BlogCard post={{ ...post, date: formatPostDate(post.date) }} />
            </div>
          ) : (
            <>
              {post.elsewhere && post.siteName && (
                <p className="font-mono text-xs uppercase tracking-[0.2em] text-accent">{post.siteName}</p>
              )}
              <h1 className={`mt-2 font-display leading-[1.1] ${device === "phone" ? "text-3xl" : "text-4xl md:text-5xl"}`}>
                {post.title || <span className="text-muted">Untitled post</span>}
              </h1>
              {post.summary && <p className="mt-6 text-lg leading-relaxed text-muted">{post.summary}</p>}

              <dl className="mt-6 flex flex-wrap gap-x-6 gap-y-2 border-y border-hairline py-3 font-mono text-xs">
                <div className="flex gap-2">
                  <dt className="uppercase tracking-widest text-muted">published</dt>
                  <dd>{post.date ? formatPostDate(post.date) : "on publish"}</dd>
                </div>
                {post.elsewhere && isHttp(post.externalUrl) && (
                  <div className="flex gap-2">
                    <dt className="uppercase tracking-widest text-muted">original</dt>
                    <dd className="text-accent">{post.siteName || "Read there"}</dd>
                  </div>
                )}
                {hasBody && (
                  <div className="flex gap-2">
                    <dt className="uppercase tracking-widest text-muted">read</dt>
                    <dd>{minutes} min</dd>
                  </div>
                )}
              </dl>

              {isHttp(post.cover) && (
                <div className="relative mt-8 aspect-[2/1] overflow-hidden rounded-[var(--radius)] border border-hairline bg-elevated">
                  <Image src={post.cover} alt="" fill sizes="48rem" className="object-cover" />
                </div>
              )}

              {hasBody ? (
                <div
                  className="reading mt-10"
                  style={serif ? ({ "--reading-font": "var(--font-reading)" } as React.CSSProperties) : undefined}
                >
                  <div className="@container flow-root space-y-6">
                    {post.blocks.map((block, i) => (
                      <BlockBoundary key={i} resetKey={JSON.stringify(block)}>
                        <BlockView block={block} />
                      </BlockBoundary>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="mt-10 rounded-[var(--radius)] border border-dashed border-hairline p-6 text-center text-sm text-muted">
                  The body shows here as you write it.
                </p>
              )}
            </>
          )}
        </article>
      </div>
    </div>
  );
}
