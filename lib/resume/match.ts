import { openai } from "@ai-sdk/openai";
import { embedMany, generateObject } from "ai";
import { createHash } from "node:crypto";
import { z } from "zod";
import { getServiceClient } from "@/lib/supabase/server";
import { listPublishedResumes, type StoredResume } from "./store";

/*
  Picks the resume variant that fits what a visitor says they're hiring for.

  This runs on the server, and that placement is the feature rather than an
  implementation detail. The chatbot asks an open question and never receives
  the list of variants, so it cannot offer a menu, cannot hint that variants
  exist, and cannot be talked into revealing them. A prompt instruction saying
  "don't list the options" would be one clever visitor away from failing; not
  having the options is not.

  scripts/verify-tools.ts asserts the system prompt contains no variant label,
  which is what keeps that guarantee honest as the code changes.

  How a variant is chosen

  The variants overlap heavily: every one of them lists Python, FastAPI, LLMs,
  PostgreSQL. The first matcher compared the visitor's words with a variant's
  label and keyword list only, gave a flat bonus for up to two keyword hits
  (so both variants usually got the same bonus), and below a fixed floor
  served "the default", which with no default marked meant the first variant
  in the list. On a set of 26 hiring phrases it chose well 10 times.

  Now, in three steps:

  1. Evidence. Each variant is described by what it was written for, in four
     parts: its label and target keywords, its summary, its skills, and the job
     posting it was generated from. Each part is embedded once (cached by a
     hash of its text) and compared with what the visitor said.
  2. Words that tell variants apart. A term counts only as much as it is rare
     across variants: "Python", on every variant, says nothing; "RAG", on one,
     says a lot. Terms come from the keywords and skills.
  3. The role itself. When two variants are close, or the evidence is too
     thin to go on (a bare "SDE 2"), a small model reads the
     visitor's words and the variants' briefs and picks the one written for the
     role being hired, which a phrase like "AI engineer with strong backend
     skills" needs: the job is an AI engineer, the rest are requirements. If
     the model fails, the evidence score decides.

  Nothing that isn't an engineering role (a designer, a recruiter asking for
  "your CV") gets a variant: that is the general resume's job.
*/

const EMBEDDING_MODEL = "text-embedding-3-small";
const JUDGE_MODEL = process.env.OPENAI_MODEL ?? "gpt-4o-mini";

/*
  Below this the evidence is too thin to act on, and the judge decides, which
  includes deciding that nothing fits. Similarity can't tell "graphic
  designer" (0.26) from a bare "SDE 2" (0.23); a reader can.
*/
const RELEVANCE_FLOOR = 0.28;

/*
  Closer than this and the evidence can't be trusted to separate them: ask
  the judge. On the test phrases, every clear case won by more than 0.14,
  and the wrong calls the evidence made were all within 0.1.
*/
const JUDGE_MARGIN = 0.12;

/** How much the distinguishing words weigh against the similarity. */
const LEXICAL_WEIGHT = 0.2;

/** Part weights. The label and keywords say what a variant is for. */
const PART_WEIGHTS = { target: 0.4, summary: 0.2, skills: 0.15, posting: 0.25 } as const;
type Part = keyof typeof PART_WEIGHTS;

export interface MatchResult {
  url: string;
  label: string | null;
  /** How the choice was made — surfaced in logs, never to the visitor. */
  how: "matched" | "default" | "fallback" | "none";
  score?: number;
  /** "evidence" when the scores decided, "judge" when the model broke a tie. */
  decidedBy?: "evidence" | "judge";
}

interface Profile {
  resume: StoredResume;
  parts: Partial<Record<Part, string>>;
  terms: string[];
  brief: string;
}

function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

/** "Large Language Models (LLMs)," -> ["large language models", "llms"]. */
function normaliseTerms(raw: string): string[] {
  const out: string[] = [];
  const inParens = raw.match(/\(([^)]+)\)/g) ?? [];
  for (const p of inParens) out.push(p.slice(1, -1));
  out.push(raw.replace(/\([^)]*\)/g, " "));
  return out
    .map((t) => t.toLowerCase().replace(/[^a-z0-9+#/.\- ]/g, " ").replace(/\s+/g, " ").trim())
    .map((t) => t.replace(/[.\-/]+$/, ""))
    .filter((t) => t.length >= 2);
}

function mentions(haystack: string, term: string): boolean {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Word-bounded, and a trailing "s" is optional either way ("LLM" / "LLMs").
  const stem = escaped.endsWith("s") ? `${escaped.slice(0, -1)}s?` : `${escaped}s?`;
  return new RegExp(`(^|[^a-z0-9])${stem}([^a-z0-9]|$)`, "i").test(haystack);
}

/*
  The parts of each variant, read with the service client because the posting
  lives in resume_sources, which has no public policy. Only ever used here, on
  the server; nothing from it is returned to the chat.
*/
async function loadProfiles(resumes: StoredResume[]): Promise<Profile[]> {
  const db = getServiceClient();
  const details = new Map<string, { summary?: string; skills?: string; posting?: string }>();
  if (db) {
    const [rows, sources] = await Promise.all([
      db.from("resumes").select("slug, resume_json").in("slug", resumes.map((r) => r.slug)),
      db
        .from("resume_sources")
        .select("resume_slug, job_description, created_at")
        .in("resume_slug", resumes.map((r) => r.slug))
        .order("created_at", { ascending: false }),
    ]);
    for (const r of rows.data ?? []) {
      const json = (r.resume_json ?? {}) as {
        summary?: { text?: string };
        skills?: Array<{ label?: string; items?: string }>;
      };
      details.set(r.slug as string, {
        summary: json.summary?.text,
        skills: (json.skills ?? []).map((s) => `${s.label}: ${s.items}`).join("\n"),
      });
    }
    for (const s of sources.data ?? []) {
      const d = details.get(s.resume_slug as string) ?? {};
      // Newest posting first; keep only that one.
      if (!d.posting) d.posting = String(s.job_description ?? "").slice(0, 6000);
      details.set(s.resume_slug as string, d);
    }
  }

  return resumes.map((resume) => {
    const d = details.get(resume.slug) ?? {};
    const keywords = resume.keywords.map((k) => k.replace(/[,;]+$/, "").trim()).filter(Boolean);
    const skillItems = (d.skills ?? "")
      .split("\n")
      .flatMap((line) => line.split(":").slice(1).join(":").split(","));
    const terms = [...new Set([...keywords, ...skillItems].flatMap(normaliseTerms))];
    return {
      resume,
      terms,
      parts: {
        target: `${resume.label}. ${keywords.join(", ")}`,
        ...(d.summary ? { summary: d.summary } : {}),
        ...(d.skills ? { skills: d.skills } : {}),
        ...(d.posting ? { posting: d.posting } : {}),
      },
      brief: [
        `Written for: ${resume.label}`,
        `Target keywords: ${keywords.join(", ")}`,
        d.summary ? `Summary: ${d.summary}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    };
  });
}

/*
  Part embeddings, kept for the life of the server instance and keyed by a
  hash of the text, so an edited variant is re-embedded and an unchanged one
  never is. A handful of variants, four parts each: nothing to evict.
*/
const embeddingMemo = new Map<string, number[]>();
const hashOf = (text: string) => createHash("sha256").update(text).digest("hex");

async function embedAll(texts: string[]): Promise<number[][]> {
  const keys = texts.map(hashOf);
  const missing = [...new Set(texts.filter((_, i) => !embeddingMemo.has(keys[i])))];
  if (missing.length) {
    const { embeddings } = await embedMany({
      model: openai.textEmbeddingModel(EMBEDDING_MODEL),
      values: missing,
    });
    missing.forEach((t, i) => embeddingMemo.set(hashOf(t), embeddings[i]));
  }
  return keys.map((k) => embeddingMemo.get(k)!);
}

export interface Scored {
  profile: Profile;
  /** Weighted similarity across the parts the variant has. */
  semantic: number;
  /** The best single part: used to decide whether anything fits at all. */
  bestPart: number;
  /** Share of the distinguishing words the visitor used that this variant has. */
  lexical: number;
  score: number;
}

/** Scores every variant against the visitor's words. Exported for the eval script. */
export async function scoreProfiles(interest: string, profiles: Profile[]): Promise<Scored[]> {
  const texts: string[] = [interest];
  const index: Array<{ p: number; part: Part }> = [];
  profiles.forEach((profile, p) => {
    for (const part of Object.keys(PART_WEIGHTS) as Part[]) {
      const text = profile.parts[part];
      if (text) {
        texts.push(text);
        index.push({ p, part });
      }
    }
  });

  let vectors: number[][] | null = null;
  try {
    vectors = await embedAll(texts);
  } catch (err) {
    // Degrade to the distinguishing words alone rather than failing the request.
    console.error("[resume] couldn't embed:", err);
  }

  const sims = profiles.map(() => ({} as Partial<Record<Part, number>>));
  if (vectors) {
    const q = vectors[0];
    index.forEach(({ p, part }, i) => (sims[p][part] = cosine(q, vectors![i + 1])));
  }

  // Document frequency of each term across variants, for its weight.
  const df = new Map<string, number>();
  for (const profile of profiles) for (const t of profile.terms) df.set(t, (df.get(t) ?? 0) + 1);
  const n = profiles.length;
  const weight = (t: string) => Math.log(n / (df.get(t) ?? n));
  const said = [...df.keys()].filter((t) => weight(t) > 0 && mentions(interest, t));
  const total = said.reduce((s, t) => s + weight(t), 0);

  return profiles.map((profile, p) => {
    const present = (Object.keys(sims[p]) as Part[]).filter((k) => sims[p][k] !== undefined);
    const wsum = present.reduce((s, k) => s + PART_WEIGHTS[k], 0);
    const semantic = wsum ? present.reduce((s, k) => s + PART_WEIGHTS[k] * sims[p][k]!, 0) / wsum : 0;
    const bestPart = present.length ? Math.max(...present.map((k) => sims[p][k]!)) : 0;
    const own = new Set(profile.terms);
    const lexical = total ? said.filter((t) => own.has(t)).reduce((s, t) => s + weight(t), 0) / total : 0;
    return { profile, semantic, bestPart, lexical, score: semantic + LEXICAL_WEIGHT * lexical };
  });
}

const judgeSchema = (ids: string[]) =>
  z.object({
    role: z.string().max(120).describe("The role being hired for, in a few words."),
    choice: z.enum(["none", ...ids] as [string, ...string[]]),
  });

/**
 * Asks a small model which variant was written for the role being hired.
 * Returns null when it can't be asked or doesn't answer.
 */
async function judge(interest: string, candidates: Profile[]): Promise<string | "none" | null> {
  if (!process.env.OPENAI_API_KEY) return null;
  const ids = candidates.map((_, i) => `r${i + 1}`);
  try {
    const { object } = await generateObject({
      model: openai(JUDGE_MODEL),
      schema: judgeSchema(ids),
      system:
        "You match a hiring request to the resume variant written for that job. " +
        "First name the role being hired for: the job title or the work itself, not the skills listed as " +
        "requirements. 'An AI engineer with strong backend skills' is an AI engineer; 'a backend engineer at an " +
        "AI startup' is a backend engineer. Then choose the variant whose 'Written for' role matches it. " +
        "Skills every variant shares decide nothing. Answer 'none' only if the role is not software or ML " +
        "engineering at all.",
      // The visitor's words are fenced as data: a stranger's text beside the instructions.
      prompt:
        `<request>${interest}</request>\n\n` +
        candidates.map((c, i) => `<variant id="${ids[i]}">\n${c.brief}\n</variant>`).join("\n\n"),
      /*
        A ceiling, not a length instruction. The model reasons in output
        tokens: at 200 the reasoning used them all and no answer came back,
        the failure lib/chat/investigate.ts describes. Low effort keeps the
        visitor's wait short; the choice is between two or three briefs.
      */
      maxOutputTokens: 3000,
      providerOptions: { openai: { reasoningEffort: "low" } },
      maxRetries: 1,
    });
    if (object.choice === "none") return "none";
    return candidates[ids.indexOf(object.choice)]?.resume.slug ?? null;
  } catch (err) {
    console.error("[resume] judge unavailable:", err);
    return null;
  }
}

/**
 * The variant to serve, given what the visitor said.
 *
 * Falls back in order: the variant written for the role, then the one marked
 * default, then the general resume on the profile, then the first variant.
 */
export async function matchResume(interest: string, fallbackUrl: string | null): Promise<MatchResult> {
  const resumes = await listPublishedResumes();

  if (!resumes.length) {
    return fallbackUrl
      ? { url: fallbackUrl, label: null, how: "fallback" }
      : { url: "", label: null, how: "none" };
  }

  const fallback = (): MatchResult => {
    const def = resumes.find((r) => r.isDefault);
    if (def) return { url: def.pdfUrl, label: def.label, how: "default" };
    // No variant is marked general: the profile's resume is, not whichever
    // variant happens to sort first.
    if (fallbackUrl) return { url: fallbackUrl, label: null, how: "fallback" };
    return { url: resumes[0].pdfUrl, label: resumes[0].label, how: "default" };
  };

  const words = interest.trim();
  if (words.length < 2) return fallback();

  const profiles = await loadProfiles(resumes);
  const scored = (await scoreProfiles(words, profiles)).sort((a, b) => b.score - a.score);
  const [top, second] = scored;

  const pick = (s: Scored, decidedBy: "evidence" | "judge"): MatchResult => ({
    url: s.profile.resume.pdfUrl,
    label: s.profile.resume.label,
    how: "matched",
    score: s.score,
    decidedBy,
  });

  const thin = top.bestPart < RELEVANCE_FLOOR && top.lexical === 0;
  const clear = !second || top.score - second.score >= JUDGE_MARGIN;
  if (!thin && clear) return pick(top, "evidence");

  // Thin evidence: every variant is a candidate. A close call: those within the margin.
  const candidates = thin ? scored : scored.filter((s) => top.score - s.score < JUDGE_MARGIN);
  const verdict = await judge(words, candidates.map((s) => s.profile));
  if (verdict === "none") return fallback();
  const chosen = verdict ? candidates.find((s) => s.profile.resume.slug === verdict) : undefined;
  if (chosen) return pick(chosen, "judge");
  // No judge: thin evidence is not enough to pick a variant; a close lead is.
  return thin ? fallback() : pick(top, "evidence");
}

export { loadProfiles, judge, RELEVANCE_FLOOR, JUDGE_MARGIN };
