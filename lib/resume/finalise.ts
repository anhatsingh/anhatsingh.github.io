import { openai } from "@ai-sdk/openai";
import { embedMany, cosineSimilarity } from "ai";
import { entityPath, type Portfolio } from "@/lib/content/types";
import { absoluteUrl } from "@/lib/seo";
import { getPublicClient } from "@/lib/supabase/server";
import type { Resume } from "@/lib/resume/schema";
import { getCourses } from "@/lib/content/courses";

/*
  The parts of a resume that come from the record, not from the model.

  Run on every draft before it is rendered, and again after a revision: a
  revision regenerates the whole object and would otherwise lose them. None of
  this needs judgement, so none of it is left to the model:

  - The header comes from the profile: the model was never given the links.
  - Education comes from the education rows: degree and major, institution,
    CGPA, years. The model dropped the major and kept the minor.
  - A skill stays only if the record names it: in the skills table or in a
    role's or project's tech list. The model writes its own skill names, and a
    resume should not list a skill the record never mentions.
  - Each role and project links to the site's write-up that fits this posting
    best, picked from the posts linked to that row.
*/

const EMBEDDING_MODEL = "text-embedding-3-small";

function cgpa(note?: string): string | null {
  const m = /(\d+(?:\.\d+)?)\s*\/\s*10/.exec(note ?? "");
  return m ? `CGPA ${m[1]}/10` : null;
}

/** Degrees only: school rows have no field of study. */
export function educationFromRecord(portfolio: Portfolio): Resume["education"] {
  return portfolio.education
    .filter((e) => e.field?.trim())
    .map((e) => ({
      degree: `${e.degree.replace(/\s*-\s*[A-Za-z.]+$/, "")} in ${e.field!.trim()}`,
      institution: e.institution,
      score: cgpa(e.note),
      years: [e.startYear, e.endYear].filter(Boolean).join(" - "),
    }))
    .filter((e) => e.years);
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/\(programming language\)/g, "")
    .replace(/[^a-z0-9+#]+/g, " ")
    .trim();

/** Every name the record uses for a skill, with parenthesised forms split out. */
function skillVocabulary(portfolio: Portfolio): Set<string> {
  const names = [
    ...portfolio.skills.map((s) => s.name),
    ...portfolio.experience.flatMap((e) => e.tech),
    ...portfolio.projects.flatMap((p) => p.tech),
  ];
  const vocab = new Set<string>();
  for (const n of names) {
    vocab.add(norm(n));
    const m = /^(.*?)\s*\((.*)\)\s*$/.exec(n);
    if (m) {
      vocab.add(norm(m[1]));
      vocab.add(norm(m[2]));
    }
  }
  vocab.delete("");
  return vocab;
}

const MAX_SKILLS = 40;

export function skillsFromRecord(
  skills: Resume["skills"],
  portfolio: Portfolio,
): { skills: Resume["skills"]; dropped: string[] } {
  const vocab = skillVocabulary(portfolio);
  const categories = new Set(portfolio.skills.map((s) => norm(s.category)));
  // "Prompt Engineering (Machine Learning)": a category copied onto the name.
  const bare = (i: string) => {
    const m = /^(.*?)\s*\(([^)]*)\)$/.exec(i);
    return m && categories.has(norm(m[2])) ? m[1] : i;
  };
  const dropped: string[] = [];
  // Each skill once on the page, in the first group that names it.
  const seen = new Set<string>();
  const kept = skills
    .map((g) => {
      const items = g.items
        .split(",")
        .map((i) => bare(i.trim()))
        .filter(Boolean)
        .filter((i) => {
          const ok = vocab.has(norm(i)) || vocab.has(norm(i.replace(/\s*\(.*\)\s*$/, "")));
          if (!ok) dropped.push(i);
          return ok;
        })
        .filter((i) => {
          const k = norm(i);
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });
      return { label: g.label, items: items };
    })
    .filter((g) => g.items.length);
  /*
    A shortlist, not an inventory: at most MAX_SKILLS items, trimmed from the
    end of the longest group, so every group keeps its most relevant items.
    The "Practices" line holds ATS terms and is capped on its own.
  */
  for (const g of kept) if (/practice/i.test(g.label) && g.items.length > 8) dropped.push(...g.items.splice(8));
  const total = () => kept.reduce((n, g) => n + g.items.length, 0);
  while (total() > MAX_SKILLS) {
    const longest = kept.filter((g) => !/practice/i.test(g.label)).sort((a, b) => b.items.length - a.items.length)[0];
    if (!longest || longest.items.length <= 2) break;
    dropped.push(longest.items.pop()!);
  }
  return { skills: kept.map((g) => ({ label: g.label, items: g.items.join(", ") })), dropped };
}

/** The row an entry's bullets cite, e.g. "experience:my-slug". */
function sourceOf(entry: { bullets: { sourceId: string }[] }): { type: string; slug: string } | null {
  const id = entry.bullets[0]?.sourceId;
  const m = id ? /^(experience|projects):(.+)$/.exec(id) : null;
  return m ? { type: m[1], slug: m[2] } : null;
}

/*
  Only the rows for the entries on this resume, a page at a time: Supabase
  returns at most 1,000 rows per request, and the whole table is past that, so
  an unpaged read silently lost most of one role's posts.
*/
async function linkedPosts(targets: { type: string; slug: string }[]): Promise<Map<string, string[]>> {
  const db = getPublicClient();
  const byTarget = new Map<string, string[]>();
  if (!db || !targets.length) return byTarget;
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from("content_links")
      .select("post_slug, target_type, target_slug")
      .in("target_type", [...new Set(targets.map((t) => t.type))])
      .in("target_slug", [...new Set(targets.map((t) => t.slug))])
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`content_links: ${error.message}`);
    for (const r of data ?? []) {
      const key = `${r.target_type}:${r.target_slug}`;
      byTarget.set(key, [...(byTarget.get(key) ?? []), r.post_slug as string]);
    }
    if (!data || data.length < PAGE) break;
  }
  return byTarget;
}

/**
 * For each role and project, the hosted post that best explains it for this
 * posting: the linked post whose title and summary sit closest to the
 * entry's bullets as drafted for it. With no linked post, the row's own page
 * on the site.
 */
export async function linksFromRecord(
  resume: Resume,
  portfolio: Portfolio,
): Promise<Resume> {
  const posts = new Map(
    portfolio.writing.filter((w) => w.hasBody && !w.externalUrl).map((w) => [w.slug, w]),
  );

  const entries = [...resume.experience, ...resume.projects];
  const links = await linkedPosts(entries.map(sourceOf).filter((s): s is { type: string; slug: string } => !!s));
  const plans = entries.map((entry) => {
    const src = sourceOf(entry);
    const candidates = src ? (links.get(`${src.type}:${src.slug}`) ?? []).filter((s) => posts.has(s)) : [];
    return { entry, src, candidates };
  });

  const texts: string[] = [];
  for (const p of plans) {
    if (p.candidates.length < 2) continue;
    // Two queries: the entry's lead bullet, its strongest claim for this
    // posting, and all its bullets together. The bullets were already chosen
    // for the posting, so they say more about which write-up fits than the
    // posting itself does.
    texts.push(p.entry.bullets[0].text);
    texts.push(p.entry.bullets.map((b) => b.text).join(" "));
    for (const s of p.candidates) texts.push(`${posts.get(s)!.title}\n${posts.get(s)!.summary}`);
  }
  const vectors = texts.length
    ? (await embedMany({ model: openai.textEmbeddingModel(EMBEDDING_MODEL), values: texts })).embeddings
    : [];

  let at = 0;
  const linkFor = new Map<object, string | null>();
  for (const p of plans) {
    if (!p.src) {
      linkFor.set(p.entry, null);
      continue;
    }
    if (p.candidates.length === 0) {
      linkFor.set(p.entry, absoluteUrl(entityPath(p.src.type as "experience" | "projects", p.src.slug)));
      continue;
    }
    if (p.candidates.length === 1) {
      linkFor.set(p.entry, absoluteUrl(entityPath("posts", p.candidates[0])));
      continue;
    }
    const lead = vectors[at++];
    const all = vectors[at++];
    let best = p.candidates[0];
    let bestScore = -Infinity;
    for (const s of p.candidates) {
      const v = vectors[at++];
      const score = 0.5 * cosineSimilarity(lead, v) + 0.5 * cosineSimilarity(all, v);
      if (score > bestScore) {
        bestScore = score;
        best = s;
      }
    }
    linkFor.set(p.entry, absoluteUrl(entityPath("posts", best)));
  }

  return {
    ...resume,
    experience: resume.experience.map((e) => ({ ...e, link: linkFor.get(e) ?? null })),
    projects: resume.projects.map((p) => ({ ...p, link: linkFor.get(p) ?? null })),
  };
}

/** Contact details from the profile; the model was only ever guessing them. */
export function headerFromRecord(portfolio: Portfolio, drafted: Resume["header"]): Resume["header"] {
  const p = portfolio.profile;
  const bare = (url?: string) => url?.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "") || null;
  return {
    name: p.name,
    location: p.location ?? drafted.location,
    phone: drafted.phone,
    email: p.email,
    linkedin: bare(p.linkedinUrl),
    github: p.githubUsername ? `github.com/${p.githubUsername}` : drafted.github,
    website: absoluteUrl("/"),
  };
}

/** Everything above, in one call. `dropped` lists skills the record doesn't name. */
export async function finaliseResume(
  resume: Resume,
  jobDescription: string,
  portfolio: Portfolio,
): Promise<{ resume: Resume; dropped: string[] }> {
  const education = educationFromRecord(portfolio);
  const { skills, dropped } = skillsFromRecord(resume.skills, portfolio);
  // Coursework: only titles the record holds, spelled as it spells them.
  const titles = new Map((await getCourses()).map((c) => [norm(c.title), c.title]));
  const coursework = [...new Set((resume.coursework ?? []).map((t) => titles.get(norm(t))).filter((t): t is string => !!t))];
  for (const t of resume.coursework ?? []) if (!titles.has(norm(t))) dropped.push(`course: ${t}`);
  // One bold phrase per bullet, whatever the model sent: bold is for scanning.
  const oneBold = <T extends { bullets: Array<{ emphasise?: string[] }> }>(e: T): T => ({
    ...e,
    bullets: e.bullets.map((b) => ({ ...b, emphasise: (b.emphasise ?? []).slice(0, 1) })),
  });
  // A summary that stops mid-sentence is cut back to its last whole sentence.
  const summaryText = resume.summary.text.trim();
  // Near a length cap it was stopped, so the tail is cut; otherwise it only
  // lacks the full stop.
  const clipped = summaryText.length >= 390;
  const whole = /[.!?]$/.test(summaryText)
    ? summaryText
    : clipped
      ? summaryText.slice(0, summaryText.search(/[.!?][^.!?]*$/) + 1) || summaryText
      : `${summaryText.replace(/[,;:\s]+$/, "")}.`;
  const summary = { ...resume.summary, text: whole, emphasise: (resume.summary.emphasise ?? []).filter((p) => whole.includes(p)) };
  let out: Resume = {
    ...resume,
    summary,
    experience: resume.experience.map(oneBold),
    projects: resume.projects.map(oneBold),
    coursework,
    header: headerFromRecord(portfolio, resume.header),
    education: education.length ? education : resume.education,
    skills,
  };
  try {
    out = await linksFromRecord(out, portfolio);
  } catch (err) {
    // A resume without links is still a resume; say so rather than fail.
    console.error("[resume] links unavailable:", err);
  }
  return { resume: out, dropped };
}
