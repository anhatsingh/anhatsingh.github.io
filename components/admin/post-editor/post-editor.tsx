"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { deleteRow, requestPostSummary, saveRow } from "@/app/admin/actions";
import { AiDraftPanel } from "../ai-draft-panel";
import { ImageField } from "../image-field";
import { InfoTip } from "../info-tip";
import { RichEditor } from "./rich-editor";
import { BlogCard, PostPreview } from "./post-preview";
import { formatPostDate } from "@/lib/format";
import { getTableSpec } from "@/lib/admin/schema";
import { blocksToPlainText, parseBlocks, type Block } from "@/lib/content/blocks";

/*
  THE BLOG POST EDITOR
  ====================
  Three steps, with a live preview beside them:

    1. Write:   title (the URL follows it) and the body, in a rich text editor.
    2. Details: summary (with Generate), cover image, and where the post lives.
    3. Publish: date, whether /blog lists it, how its card will look, status.

  The steps are tabs, not a wizard: any of them can be opened at any time,
  and Save works from all three. They exist to put one decision in front of
  you at a time, not to gate anything.

  It saves through the same saveRow action and field schema as every other
  admin form (lib/admin/schema.ts), so validation, revalidation and
  reindexing are shared. It only builds the FormData itself.
*/

type Row = Record<string, unknown>;
type Step = 1 | 2 | 3;

const SPEC = getTableSpec("writing")!;

export function slugify(title: string): string {
  return (
    title
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80)
      .replace(/-+$/, "") || ""
  );
}

/** "Medium" from a medium.com link, and so on. Only a suggestion: it stays editable. */
export function siteNameFor(url: string): string {
  let host: string;
  try {
    host = new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
  const known: Record<string, string> = {
    "medium.com": "Medium",
    "substack.com": "Substack",
    "hashnode.dev": "Hashnode",
    "hashnode.com": "Hashnode",
    "dev.to": "dev.to",
    "linkedin.com": "LinkedIn",
    "github.com": "GitHub",
    "github.io": "GitHub Pages",
    "huggingface.co": "Hugging Face",
    "kaggle.com": "Kaggle",
    "towardsdatascience.com": "Towards Data Science",
  };
  const match = Object.keys(known).find((k) => host === k || host.endsWith(`.${k}`));
  if (match) return known[match];
  const base = host.split(".").slice(-2, -1)[0] ?? host;
  return base.charAt(0).toUpperCase() + base.slice(1);
}

/** Existing rows may hold "2024-05" or "May 2024"; the date picker needs YYYY-MM-DD. */
function toIsoDate(raw: unknown): { iso: string; legacy: string } {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (!s) return { iso: "", legacy: "" };
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return { iso: s, legacy: "" };
  if (/^\d{4}-\d{2}$/.test(s)) return { iso: `${s}-01`, legacy: s };
  const t = Date.parse(s);
  if (!Number.isNaN(t)) {
    const d = new Date(t);
    const pad = (n: number) => String(n).padStart(2, "0");
    return { iso: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, legacy: s };
  }
  return { iso: "", legacy: s };
}

const today = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const label = "font-mono text-[11px] uppercase tracking-widest text-muted";
const input =
  "w-full rounded-[var(--radius)] border border-hairline bg-surface px-3 py-2 text-sm outline-none focus:border-accent";

function Field({ label: text, htmlFor, aside, help, children }: { label: string; htmlFor?: string; aside?: ReactNode; help?: ReactNode; children: ReactNode }) {
  return (
    <div className="mb-6">
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <label htmlFor={htmlFor} className={label}>
          {text}
        </label>
        {aside}
      </div>
      {children}
      {help && <p className="mt-1.5 text-xs text-muted">{help}</p>}
    </div>
  );
}

export function PostEditor({
  row,
  extras = false,
  seriesNames = [],
}: {
  row: Row | null;
  /** The featured/series columns exist (their migration has run). Until then the fields stay hidden and unsent. */
  extras?: boolean;
  /** Series already in use, offered as suggestions. */
  seriesNames?: string[];
}) {
  const router = useRouter();
  const [id, setId] = useState<string | null>((row?.id as string) ?? null);
  const [step, setStep] = useState<Step>(1);
  const [showPreview, setShowPreview] = useState(true);
  const [pending, startTransition] = useTransition();
  const [problem, setProblem] = useState("");
  const [savedAt, setSavedAt] = useState<Date | null>(null);

  // ---- the post ----
  const initialDate = toIsoDate(row?.published_at);
  const [title, setTitle] = useState(String(row?.title ?? ""));
  const [slug, setSlug] = useState(String(row?.slug ?? ""));
  // A saved slug that isn't what the title would give was chosen by hand.
  const [slugTouched, setSlugTouched] = useState(Boolean(row?.slug) && row?.slug !== slugify(String(row?.title ?? "")));
  const [editingSlug, setEditingSlug] = useState(false);
  const [summary, setSummary] = useState(String(row?.summary ?? ""));
  const [cover, setCover] = useState(String(row?.hero_image_url || row?.image_url || ""));
  const [elsewhere, setElsewhere] = useState(Boolean(row?.external_url));
  const [externalUrl, setExternalUrl] = useState(String(row?.external_url ?? ""));
  const [siteName, setSiteName] = useState(String(row?.source ?? ""));
  const [siteNameTouched, setSiteNameTouched] = useState(Boolean(row?.source));
  const [date, setDate] = useState(initialDate.iso);
  const [listed, setListed] = useState(row ? row.show_in_blog_list !== false : true);
  const [published, setPublished] = useState(row ? row.is_published !== false : false);
  const [featured, setFeatured] = useState(row?.featured === true);
  const [series, setSeries] = useState(String(row?.series ?? ""));
  const [seriesOrder, setSeriesOrder] = useState(row?.series_order ? String(row.series_order) : "");
  const [blocks, setBlocks] = useState<Block[]>(() => parseBlocks(row?.body));
  const initialBlocks = useMemo(() => parseBlocks(row?.body), [row]);

  // The URL is locked while the post is live, the same rule saveRow enforces.
  const slugLocked = Boolean(id) && published;

  // ---- summary generation ----
  const [generating, setGenerating] = useState(false);
  const [summaryProblem, setSummaryProblem] = useState("");
  const [previousSummary, setPreviousSummary] = useState<string | null>(null);

  // ---- dirty tracking ----
  const snapshot = useCallback(
    () =>
      JSON.stringify([title, slug, summary, cover, elsewhere, externalUrl, siteName, date, listed, published, blocks, featured, series, seriesOrder]),
    [title, slug, summary, cover, elsewhere, externalUrl, siteName, date, listed, published, blocks, featured, series, seriesOrder],
  );
  const savedSnapshot = useRef<string | null>(null);
  if (savedSnapshot.current === null) savedSnapshot.current = snapshot();
  const dirty = snapshot() !== savedSnapshot.current;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Grows with the title. field-sizing would do this in CSS, but not everywhere yet.
  const titleRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = titleRef.current;
    if (!el || step !== 1) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [title, step]);

  function changeTitle(next: string) {
    setTitle(next);
    if (!slugTouched && !slugLocked) setSlug(slugify(next));
  }

  function changeExternal(next: string) {
    setExternalUrl(next);
    if (!siteNameTouched) setSiteName(siteNameFor(next));
  }

  async function generateSummary() {
    setSummaryProblem("");
    setGenerating(true);
    const result = await requestPostSummary({ title, text: blocksToPlainText(blocks) });
    setGenerating(false);
    if (!result.ok) {
      setSummaryProblem(result.error);
      return;
    }
    setPreviousSummary(summary);
    setSummary(result.text);
  }

  /** Returns a reason the post can't go live yet, or null. */
  function publishBlocker(): { step: Step; reason: string } | null {
    if (!title.trim()) return { step: 1, reason: "Give the post a title first." };
    if (!slug) return { step: 1, reason: "The post needs a URL." };
    if (elsewhere) {
      if (!/^https?:\/\/\S+\.\S+/.test(externalUrl.trim())) return { step: 2, reason: "Add the link to where the post lives." };
    } else if (!blocks.length) {
      return { step: 1, reason: "Write the post before publishing it." };
    }
    return null;
  }

  function save(nextPublished = published, nextDate = date) {
    setProblem("");
    if (!title.trim()) {
      setStep(1);
      setProblem("Give the post a title first.");
      return;
    }
    if (!slug) {
      setStep(1);
      setProblem("The post needs a URL. Edit it under the title.");
      return;
    }

    const form = new FormData();
    form.set("slug", slug);
    form.set("title", title.trim());
    form.set("summary", summary.trim());
    // One cover image now: /blog cards and the top of the post both use it.
    form.set("image_url", cover);
    form.set("hero_image_url", cover);
    form.set("external_url", elsewhere ? externalUrl.trim() : "");
    form.set("source", elsewhere ? siteName.trim() : "");
    form.set("published_at", nextDate || initialDate.legacy);
    form.set("body", JSON.stringify(blocks));
    if (listed) form.set("show_in_blog_list", "on");
    form.set("sort_order", String(row?.sort_order ?? 0));
    if (nextPublished) form.set("is_published", "on");
    if (extras) {
      for (const f of ["featured", "series", "series_order"]) form.set(`${f}__sent`, "1");
      if (featured) form.set("featured", "on");
      form.set("series", series.trim());
      form.set("series_order", series.trim() && seriesOrder ? seriesOrder : "0");
    }
    // Fields saveRow knows about but this screen doesn't show are posted
    // unchanged, so saving here never clears them.
    for (const f of SPEC.fields) {
      if (!form.has(f.name) && f.type !== "boolean" && row?.[f.name] != null) form.set(f.name, String(row[f.name]));
    }

    startTransition(async () => {
      const result = await saveRow("writing", id, form);
      if (!result.ok) {
        setProblem(result.error);
        if (/url|slug/i.test(result.error)) setStep(1);
        return;
      }
      setPublished(nextPublished);
      setDate(nextDate);
      savedSnapshot.current = JSON.stringify([title, slug, summary, cover, elsewhere, externalUrl, siteName, nextDate, listed, nextPublished, blocks, featured, series, seriesOrder]);
      setSavedAt(new Date());
      if (!id && result.id) {
        setId(result.id);
        // Keep editing in place: swapping the URL without a navigation keeps
        // the editor, its undo history and the current step.
        window.history.replaceState(null, "", `/admin/writing/${result.id}`);
      }
    });
  }

  function publish() {
    const blocker = publishBlocker();
    if (blocker) {
      setStep(blocker.step);
      setProblem(blocker.reason);
      return;
    }
    save(true, date || today());
  }

  function remove() {
    if (!id) return;
    if (!confirm(`Delete “${title || "this post"}” permanently?`)) return;
    startTransition(async () => {
      const result = await deleteRow("writing", id);
      if (!result.ok) setProblem(result.error);
      else {
        savedSnapshot.current = snapshot();
        router.push("/admin/writing");
      }
    });
  }

  // ⌘S saves from anywhere on the page.
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveRef.current();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const words = useMemo(() => blocksToPlainText(blocks).split(/\s+/).filter(Boolean).length, [blocks]);
  const previewPost = { title, summary, cover, date, elsewhere, externalUrl, siteName, blocks };
  const url = `/blog/${slug || "…"}`;

  const status = published ? (listed ? "Published" : "Published · unlisted") : "Draft";
  const savedLabel = pending
    ? "Saving…"
    : dirty
      ? "Unsaved changes"
      : savedAt
        ? `Saved ${savedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
        : id
          ? "All changes saved"
          : "Not saved yet";

  const steps: Array<{ n: Step; name: string; hint: string }> = [
    { n: 1, name: "Write", hint: words ? `${words} words` : "title & body" },
    { n: 2, name: "Details", hint: summary ? "summary set" : "summary, cover" },
    { n: 3, name: "Publish", hint: published ? "live" : "date, listing" },
  ];

  return (
    // Breaks out of the admin's 56rem column: an editor and a preview side
    // by side need the width.
    <div className="relative left-1/2 w-[min(calc(100vw-2rem),90rem)] -translate-x-1/2">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/admin/writing" className="font-mono text-xs uppercase tracking-widest text-muted hover:text-accent">
          ← All blog posts
        </Link>
        <span className="flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-widest ${
              published ? "border-success/40 text-success" : "border-hairline text-muted"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${published ? "bg-success" : "bg-[var(--warn)]"}`} aria-hidden="true" />
            {status}
          </span>
          {published && slug && (
            <a href={url} target="_blank" rel="noopener noreferrer" className="font-mono text-xs uppercase tracking-widest text-accent hover:underline">
              view live ↗
            </a>
          )}
        </span>
      </div>

      <div className="overflow-hidden rounded-xl border border-hairline bg-bg">
        {/* Steps */}
        <div className="flex flex-wrap items-stretch border-b border-hairline bg-surface px-3" role="tablist" aria-label="Editor steps">
          {steps.map((s) => (
            <button
              key={s.n}
              type="button"
              role="tab"
              aria-selected={step === s.n}
              onClick={() => setStep(s.n)}
              className={`-mb-px flex items-center gap-2.5 border-b-2 px-4 py-3 text-left transition-colors ${
                step === s.n ? "border-accent text-accent" : "border-transparent text-text hover:text-accent"
              }`}
            >
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full border font-mono text-[11px] ${
                  step === s.n ? "border-accent bg-accent/10" : "border-hairline"
                }`}
              >
                {s.n}
              </span>
              <span>
                <span className="block text-sm font-medium">{s.name}</span>
                <span className="block font-mono text-[10px] uppercase tracking-widest text-muted">{s.hint}</span>
              </span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="ml-auto self-center font-mono text-[11px] uppercase tracking-widest text-accent hover:underline"
          >
            {showPreview ? "Hide preview" : "Show preview"}
          </button>
        </div>

        <div className={`grid ${showPreview ? "lg:grid-cols-2" : ""}`}>
          {/* Left: the current step */}
          <div className={`min-w-0 px-6 py-6 ${showPreview ? "lg:border-r lg:border-hairline" : "mx-auto w-full max-w-4xl"}`}>
            {/* Steps stay mounted, so the editor keeps its undo history across tabs. */}
            <div hidden={step !== 1}>
              <textarea
                ref={titleRef}
                value={title}
                onChange={(e) => changeTitle(e.target.value.replace(/\n/g, " "))}
                placeholder="Post title"
                aria-label="Title"
                rows={1}
                className="w-full resize-none overflow-hidden bg-transparent font-display text-4xl leading-[1.15] outline-none placeholder:text-muted/50"
              />
              <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-xs text-muted">
                <span>anhatsingh.com/blog/</span>
                {editingSlug ? (
                  <input
                    autoFocus
                    value={slug}
                    aria-label="URL slug"
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-{2,}/g, "-"));
                    }}
                    onBlur={() => {
                      setEditingSlug(false);
                      setSlug((s) => s.replace(/^-+|-+$/g, ""));
                    }}
                    onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
                    className="w-72 rounded-[var(--radius)] border border-accent bg-surface px-1.5 py-0.5 text-text outline-none"
                  />
                ) : (
                  <span className="text-text">{slug || "…"}</span>
                )}
                {slugLocked ? (
                  <span className="text-[10px] uppercase tracking-widest" title="The chatbot and links elsewhere point at this address">
                    · locked once published
                  </span>
                ) : (
                  <>
                    {!editingSlug && (
                      <button type="button" onClick={() => setEditingSlug(true)} className="text-[11px] uppercase tracking-widest text-accent hover:underline">
                        edit
                      </button>
                    )}
                    <span className="text-[10px] uppercase tracking-widest">
                      {slugTouched ? "· set by hand" : "· follows the title"}
                    </span>
                    {slugTouched && (
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setSlugTouched(false);
                          setEditingSlug(false);
                          setSlug(slugify(title));
                        }}
                        className="text-[11px] uppercase tracking-widest text-muted hover:text-accent"
                      >
                        reset
                      </button>
                    )}
                  </>
                )}
              </div>

              <div className="mt-6">
                <RichEditor initial={initialBlocks} onChange={setBlocks} />
                <p className="mt-2 flex justify-between font-mono text-[10px] uppercase tracking-widest text-muted">
                  <span>{words} words · {Math.max(1, Math.round(words / 200))} min read</span>
                  <span>type / for blocks · ⌘B ⌘I ⌘K · ⌘S saves</span>
                </p>
              </div>

              {elsewhere && (
                <p className="mt-4 text-sm text-muted">
                  This post lives elsewhere, so the body is optional. Leave it empty and /blog links straight out.
                </p>
              )}

              {/* The AI draft panel writes to the saved row, so it's offered
                  only when there's nothing unsaved it would overwrite. */}
              {id && (
                <div className="mt-6">
                  {dirty ? (
                    <p className="text-xs text-muted">Save your changes to draft this post with AI.</p>
                  ) : (
                    <AiDraftPanel
                      entityType="posts"
                      tableKey="writing"
                      rowId={id}
                      title={title}
                      currentSummary={summary}
                      onApplied={() => window.location.reload()}
                    />
                  )}
                </div>
              )}
            </div>

            <div hidden={step !== 2}>
              <Field
                label="Summary"
                htmlFor="post-summary"
                aside={
                  <span className="flex items-center gap-3">
                    {previousSummary !== null && (
                      <button
                        type="button"
                        onClick={() => {
                          setSummary(previousSummary);
                          setPreviousSummary(null);
                        }}
                        className="font-mono text-[11px] uppercase tracking-widest text-muted hover:text-text hover:underline"
                      >
                        undo
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={generateSummary}
                      disabled={generating}
                      className="font-mono text-[11px] uppercase tracking-widest text-accent hover:underline disabled:opacity-50"
                    >
                      {generating ? "Writing…" : summary ? "✦ Regenerate with AI" : "✦ Generate with AI"}
                    </button>
                  </span>
                }
                help={
                  summaryProblem ? (
                    <span className="text-danger">{summaryProblem}</span>
                  ) : (
                    <>
                      Shown under the title on /blog, in search results and when the link is shared. Generate reads the
                      title and body; nothing is saved until you save. <span className="tabular-nums">{summary.length}/280</span>
                    </>
                  )
                }
              >
                <textarea
                  id="post-summary"
                  rows={3}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="One or two sentences on what the post is about."
                  className={`${input} resize-y`}
                />
              </Field>

              <Field label="Cover image" help="Optional. A wide 2:1 image works best. Shown on the post's /blog card and at the top of the post.">
                <ImageField id="post-cover" name="__cover" defaultValue={cover} onValueChange={setCover} />
              </Field>

              <Field label="Where does it live?">
                <div className="inline-flex overflow-hidden rounded-[var(--radius)] border border-hairline bg-surface" role="radiogroup">
                  {[
                    { v: false, t: "On this site" },
                    { v: true, t: "Elsewhere" },
                  ].map((o) => (
                    <button
                      key={o.t}
                      type="button"
                      role="radio"
                      aria-checked={elsewhere === o.v}
                      onClick={() => setElsewhere(o.v)}
                      className={`px-3.5 py-1.5 text-sm transition-colors [&+&]:border-l [&+&]:border-hairline ${
                        elsewhere === o.v ? "bg-accent/10 text-accent" : "hover:bg-elevated"
                      }`}
                    >
                      {o.t}
                    </button>
                  ))}
                </div>
                {!elsewhere ? (
                  <p className="mt-1.5 text-xs text-muted">Written in the editor and published at {url}.</p>
                ) : (
                  <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_12rem]">
                    <div>
                      <label htmlFor="post-external" className={`${label} mb-1 block`}>
                        Link to the post
                      </label>
                      <input
                        id="post-external"
                        value={externalUrl}
                        onChange={(e) => changeExternal(e.target.value)}
                        placeholder="https://medium.com/@you/your-post"
                        className={`${input} font-mono`}
                      />
                    </div>
                    <div>
                      <label htmlFor="post-site" className={`${label} mb-1 block`}>
                        Site name
                      </label>
                      <input
                        id="post-site"
                        value={siteName}
                        onChange={(e) => {
                          setSiteNameTouched(true);
                          setSiteName(e.target.value);
                        }}
                        placeholder="Medium"
                        className={input}
                      />
                    </div>
                    <p className="text-xs text-muted sm:col-span-2">
                      /blog links straight there, and the card is labelled with the site name (filled in from the link).
                    </p>
                  </div>
                )}
              </Field>
            </div>

            <div hidden={step !== 3}>
              <Field
                label="Publish date"
                htmlFor="post-date"
                help={
                  initialDate.legacy && date === initialDate.iso
                    ? `Was saved as “${initialDate.legacy}”. It's stored as a full date from the next save.`
                    : "Shown on the post and used to sort /blog, newest first. Left empty, it's set to today when you publish."
                }
              >
                <div className="flex items-center gap-3">
                  <input id="post-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${input} w-48`} />
                  {date !== today() && (
                    <button type="button" onClick={() => setDate(today())} className="font-mono text-[11px] uppercase tracking-widest text-accent hover:underline">
                      today
                    </button>
                  )}
                </div>
              </Field>

              <div className="mb-6">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2">
                    <label htmlFor="post-listed" className={label}>
                      List on /blog
                    </label>
                    <InfoTip
                      label="List on /blog"
                      on="The post appears in the /blog index and in the Writing section of the homepage."
                      off="Unlisted: it isn't in /blog or on the homepage, but its page still works for anyone with the link. Good for a post you want to share without announcing it."
                      note="This doesn't hide the post. To take it off the site completely, revert it to a draft."
                    />
                  </span>
                  <span className="relative inline-flex h-5 w-9 shrink-0">
                    <input
                      id="post-listed"
                      type="checkbox"
                      role="switch"
                      checked={listed}
                      onChange={(e) => setListed(e.target.checked)}
                      className="peer absolute inset-0 z-10 m-0 cursor-pointer opacity-0"
                    />
                    <span className="pointer-events-none absolute inset-0 rounded-full bg-hairline transition-colors peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2" />
                    <span className="pointer-events-none absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-4" />
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-muted">
                  {listed ? "Listed: on /blog and the homepage." : "Unlisted: only people with the link will find it."}
                </p>
              </div>

              {extras && (
                <div className="mb-6 space-y-4 rounded-[var(--radius)] border border-hairline bg-surface p-4">
                  <label className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={featured}
                      onChange={(e) => setFeatured(e.target.checked)}
                      className="mt-1 accent-[var(--accent)]"
                    />
                    <span>
                      <span className={label}>Featured</span>
                      <span className="mt-0.5 block text-xs text-muted">
                        Pinned above the rest on /blog and first in the homepage&apos;s writing section.
                      </span>
                    </span>
                  </label>
                  <div className="grid gap-3 sm:grid-cols-[1fr_6rem]">
                    <div>
                      <label htmlFor="post-series" className={`${label} mb-1 block`}>
                        Series
                      </label>
                      <input
                        id="post-series"
                        list="post-series-names"
                        value={series}
                        onChange={(e) => setSeries(e.target.value)}
                        placeholder="e.g. Building VentaWiz"
                        className={input}
                      />
                      <datalist id="post-series-names">
                        {seriesNames.map((n) => (
                          <option key={n} value={n} />
                        ))}
                      </datalist>
                    </div>
                    <div>
                      <label htmlFor="post-part" className={`${label} mb-1 block`}>
                        Part
                      </label>
                      <input
                        id="post-part"
                        type="number"
                        min={1}
                        value={seriesOrder}
                        disabled={!series.trim()}
                        onChange={(e) => setSeriesOrder(e.target.value)}
                        className={input}
                      />
                    </div>
                    <p className="text-xs text-muted sm:col-span-2">
                      Posts with the same series name are linked as parts, with previous/next and a page at
                      /blog/series/…. Left empty, the part number follows the publish date.
                    </p>
                  </div>
                </div>
              )}

              <div className="mb-6">
                <p className={`${label} mb-2`}>Its card on /blog</p>
                <BlogCard post={{ ...previewPost, date: date ? formatPostDate(date) : "" }} />
                {!listed && <p className="mt-2 text-xs text-muted">Not shown while the post is unlisted.</p>}
              </div>

              <div className="rounded-[var(--radius)] border border-hairline bg-surface p-4 text-sm">
                <p className={label}>Status</p>
                {published ? (
                  <p className="mt-1.5">
                    Live at{" "}
                    <a href={url} target="_blank" rel="noopener noreferrer" className="font-mono text-accent hover:underline">
                      {url}
                    </a>
                    . Saving updates it straight away.
                  </p>
                ) : (
                  <p className="mt-1.5">Draft. Only you can see it, here. Publish puts it on the site{listed ? " and on /blog" : ""}.</p>
                )}
                <div className="mt-3 flex flex-wrap gap-4">
                  {published && (
                    <button
                      type="button"
                      onClick={() => save(false)}
                      disabled={pending}
                      className="font-mono text-[11px] uppercase tracking-widest text-muted hover:text-text"
                    >
                      Revert to draft
                    </button>
                  )}
                  {id && (
                    <button type="button" onClick={remove} disabled={pending} className="font-mono text-[11px] uppercase tracking-widest text-muted hover:text-danger">
                      Delete post
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right: live preview */}
          {showPreview && (
            <div className="hidden min-w-0 lg:block">
              <div className="sticky top-0 h-[calc(100vh-2rem)] max-h-[60rem]">
                <PostPreview post={previewPost} url={url} />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="sticky bottom-0 z-30 flex flex-wrap items-center justify-between gap-3 border-t border-hairline bg-surface/95 px-5 py-3 backdrop-blur">
          <span className="min-w-0">
            <span className={`font-mono text-[10px] uppercase tracking-widest ${dirty ? "text-[var(--warn)]" : "text-muted"}`}>{savedLabel}</span>
            {problem && <span className="ml-3 text-sm text-danger">{problem}</span>}
          </span>
          <span className="flex items-center gap-2">
            {step > 1 && (
              <button type="button" onClick={() => setStep((s) => (s - 1) as Step)} className="px-3 py-2 font-mono text-xs uppercase tracking-widest text-muted hover:text-accent">
                ← Back
              </button>
            )}
            <button
              type="button"
              onClick={() => save()}
              disabled={pending}
              className="rounded-[var(--radius)] px-3 py-2 font-mono text-xs uppercase tracking-widest text-muted hover:text-accent disabled:opacity-50"
            >
              {published ? "Save" : "Save draft"}
            </button>
            {step < 3 && (
              <button
                type="button"
                onClick={() => setStep((s) => (s + 1) as Step)}
                className="rounded-[var(--radius)] border border-accent px-4 py-2 font-mono text-xs uppercase tracking-widest text-accent transition-colors hover:bg-accent hover:text-accent-ink"
              >
                Next →
              </button>
            )}
            {!published && (
              <button
                type="button"
                onClick={publish}
                disabled={pending}
                className="rounded-[var(--radius)] bg-accent px-4 py-2 font-mono text-xs uppercase tracking-widest text-accent-ink disabled:opacity-50"
              >
                {pending ? "Saving…" : "Publish"}
              </button>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}
