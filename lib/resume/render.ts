import { readFileSync } from "node:fs";
import { join } from "node:path";
import { taggedUrl } from "@/lib/analytics/source";
import { SITE_URL } from "@/lib/seo";
import type { Resume, RichText } from "./schema";

/*
  Every link to this site is tagged, so a visit from a resume is attributed to
  it: utm_source=resume and utm_medium=pdf, the admin link builder's "Résumé
  PDF" preset, and utm_campaign set to the variant's slug so the visit log
  shows which resume was opened. Tagging happens here, at render time, because
  the slug is only final at save; the stored resume keeps plain links.
  Links elsewhere (LinkedIn, GitHub) are left alone: this site can't see them.
*/
export interface RenderOptions {
  /** The variant's slug. Absent for a preview, which is never sent out. */
  campaign?: string;
}

const SITE_HOST = new URL(SITE_URL).host.replace(/^www\./, "");

export function trackedUrl(url: string, options: RenderOptions = {}): string {
  let host: string;
  try {
    host = new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
  if (host !== SITE_HOST) return url;
  return taggedUrl(url, { source: "resume", medium: "pdf", campaign: options.campaign });
}

/** The characters a tagged site URL uses; anything else is not rendered. */
const SAFE_URL = /^https:\/\/[A-Za-z0-9./_?=&-]+$/;

/*
  A URL as \href's first argument. "&" has to be "\&": these links sit inside
  macro arguments and tables, where a bare "&" stops the compile. hyperref
  writes "\&" into the PDF as a plain "&", which scripts/verify-resume-pdf.ts
  and the link check in the pipeline notes confirm.
*/
function hrefUrl(url: string): string {
  return url.replace(/&/g, "\\&");
}

/*
  Resume object -> LaTeX.

  This file owns every backslash in the output. The model produces data; the
  markup is written here, where it can be tested. That split is the safety
  model — see lib/resume/schema.ts.
*/

/*
  The ten characters TeX treats specially.

  Escaped in a single pass over the string, deliberately. The obvious
  implementation — a chain of .replace() calls — double-escapes: replace "\"
  with "\textbackslash{}" and the next rule escapes the braces you just
  inserted. A single pass emits each replacement directly and never revisits it.
*/
const ESCAPES: Record<string, string> = {
  "\\": "\\textbackslash{}",
  "{": "\\{",
  "}": "\\}",
  $: "\\$",
  "&": "\\&",
  "#": "\\#",
  "^": "\\textasciicircum{}",
  _: "\\_",
  "~": "\\textasciitilde{}",
  "%": "\\%",
};

/*
  Characters a model reaches for that pdfTeX cannot typeset directly.

  Smart quotes, dashes and ellipses arrive constantly — they are what any model
  writes when it writes English prose. With T1 encoding some pass and some
  don't, so they are mapped to the LaTeX forms rather than gambled on.
*/
const PUNCTUATION: Record<string, string> = {
  "\u2014": "---",
  "\u2013": "--",
  "\u2012": "--",
  "\u2010": "-",
  "\u2011": "-",
  "\u2018": "`",
  "\u2019": "'",
  "\u201c": "``",
  "\u201d": "''",
  "\u2026": "\\ldots{}",
  "\u2022": "-",
  "\u00a0": " ",
  "\u2009": " ",
  "\u202f": " ",
  "\u200b": "",
  "\u2212": "-",
  "\u00d7": "x",
  "\u2192": "->",
  "\u2190": "<-",
  "\u2713": "",
};

/*
  Anything above this is dropped.

  pdflatex with T1 fonts covers Latin and its accents. A CJK character, an
  emoji or a Devanagari glyph is not merely wrong there — it aborts the
  compile with "Unicode character not set up for use with LaTeX", taking the
  whole document with it. That has happened: a draft came back with a stray
  Korean syllable in it and nothing rendered at all.

  Dropping is the right call over failing. The alternative is a resume that
  cannot be produced because one character in two thousand was noise, and
  auditForUnsupported reports what went so it is never silent.
*/
const MAX_SUPPORTED_CODEPOINT = 0x02ff;

/** Characters this renderer would silently remove, for the audit to report. */
export function unsupportedCharacters(value: string): string[] {
  const found = new Set<string>();
  for (const char of value) {
    if (PUNCTUATION[char] !== undefined) continue;
    if ((char.codePointAt(0) ?? 0) > MAX_SUPPORTED_CODEPOINT) found.add(char);
  }
  return [...found];
}

export function escapeLatex(value: string): string {
  let out = "";
  for (const char of value) {
    const mapped = PUNCTUATION[char];
    if (mapped !== undefined) {
      out += mapped;
      continue;
    }
    if ((char.codePointAt(0) ?? 0) > MAX_SUPPORTED_CODEPOINT) continue;
    out += ESCAPES[char] ?? char;
  }
  return out;
}

/**
 * Escapes text, then bolds the named phrases within it.
 *
 * Order matters and is the whole point: escaping first means the phrases are
 * matched against escaped text, so a phrase containing `&` or `%` still lines
 * up. Emphasising first would mean escaping the `\textbf{}` we just inserted.
 *
 * A phrase that doesn't appear verbatim is dropped rather than approximated —
 * the model proposed it, and a near-miss is not worth guessing at.
 */
export function renderRich(rich: RichText): string {
  const text = escapeLatex(rich.text);

  // Collect match ranges up front rather than replacing as we go: replacing in
  // place would let a later phrase match inside markup an earlier one added.
  const ranges: Array<[number, number]> = [];
  for (const phrase of rich.emphasise ?? []) {
    const needle = escapeLatex(phrase);
    if (!needle) continue;
    const at = text.indexOf(needle);
    if (at === -1) continue;
    ranges.push([at, at + needle.length]);
  }

  ranges.sort((a, b) => a[0] - b[0]);

  // Overlapping phrases would produce nested \textbf, which is legal but means
  // one phrase silently swallows another. Merge instead.
  const merged: Array<[number, number]> = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push([range[0], range[1]]);
  }

  let out = "";
  let cursor = 0;
  for (const [from, to] of merged) {
    out += text.slice(cursor, from) + `\\textbf{${text.slice(from, to)}}`;
    cursor = to;
  }
  return out + text.slice(cursor);
}

/** The static preamble, read from disk so the .tex stays editable as LaTeX. */
export function preamble(): string {
  return readFileSync(join(process.cwd(), "lib/resume/template.tex"), "utf8");
}

function section(title: string, body: string): string {
  if (!body.trim()) return "";
  return `\n\\section{${escapeLatex(title)}}\n${body}\n`;
}

function header(resume: Resume, options: RenderOptions): string {
  const h = resume.header;

  /*
    Contact details as one centred line of plain text. Everything here is a
    real character in the text layer — no icons, no header/footer region, both
    of which ATS routinely drop or mangle.
  */
  const parts: string[] = [];
  if (h.location) parts.push(escapeLatex(h.location));
  if (h.phone) parts.push(escapeLatex(h.phone));
  parts.push(`\\href{mailto:${escapeLatex(h.email)}}{${escapeLatex(h.email)}}`);
  if (h.linkedin) parts.push(`\\href{https://${escapeLatex(h.linkedin)}}{${escapeLatex(h.linkedin)}}`);
  if (h.github) parts.push(`\\href{https://${escapeLatex(h.github)}}{${escapeLatex(h.github)}}`);
  if (h.website) {
    const url = trackedUrl(h.website, options);
    if (SAFE_URL.test(url)) {
      parts.push(`\\href{${hrefUrl(url)}}{${escapeLatex(h.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))}}`);
    }
  }

  return [
    "\\begin{center}",
    `    {\\huge \\textbf{${escapeLatex(h.name)}}}\\\\[1pt]`,
    `    \\small ${parts.join(" \\quad | \\quad ")}`,
    "\\end{center}",
    "\\vspace{-8pt}",
  ].join("\n");
}

/*
  A link to the site's write-up for a role or project, as a small visible
  label: a hidden link on the heading is lost the moment the PDF is printed,
  and a visible bare URL eats a line. Only plain site URLs get through; every
  one comes from lib/resume/finalise.ts, never from the model, but the check
  keeps a stray % or # from reaching \href.
*/
function writeUp(link: string | null | undefined, options: RenderOptions): string {
  const url = link ? trackedUrl(link, options) : "";
  if (!url || !SAFE_URL.test(url)) return "";
  // \textnormal: the role heading around it is bold.
  return ` \\enspace\\textnormal{\\footnotesize\\href{${hrefUrl(url)}}{\\underline{Write-up}}}`;
}

function bulletList(bullets: RichText[]): string {
  if (!bullets.length) return "";
  return [
    "      \\resumeItemListStart",
    ...bullets.map((b) => `        \\resumeItem{${renderRich(b)}}`),
    "      \\resumeItemListEnd",
  ].join("\n");
}

export function renderResume(resume: Resume, options: RenderOptions = {}): string {
  const education = resume.education.length
    ? [
        "  \\resumeSubHeadingListStart",
        ...resume.education.map(
          (e) =>
            `    \\resumeSubheadingSingleLineItalicStyle\n      {${escapeLatex(e.degree)}}{${escapeLatex(
              e.institution,
            )}}{${escapeLatex(e.score ?? "")}}{${escapeLatex(e.years)}}`,
        ),
        ...(resume.coursework?.length
          ? [`    \\item\\small{\\textbf{Relevant coursework}: ${resume.coursework.map(escapeLatex).join(", ")}}`]
          : []),
        "  \\resumeSubHeadingListEnd",
      ].join("\n")
    : "";

  const experience = resume.experience.length
    ? [
        "  \\resumeSubHeadingListStart",
        ...resume.experience.map((role) =>
          [
            `    \\resumeSubheadingSingleLine\n      {${escapeLatex(role.title)}}{${escapeLatex(
              role.company,
            )}${writeUp(role.link, options)}}{${escapeLatex(role.dates)}}`,
            bulletList(role.bullets),
          ]
            .filter(Boolean)
            .join("\n"),
        ),
        "  \\resumeSubHeadingListEnd",
      ].join("\n")
    : "";

  const projects = resume.projects.length
    ? [
        "  \\resumeSubHeadingListStart",
        ...resume.projects.map((p) => {
          const name = `\\textbf{${escapeLatex(p.name)}}${p.context ? ` | ${escapeLatex(p.context)}` : ""}${writeUp(p.link, options)}`;
          return [
            `    \\resumeProjectHeading\n      {${name}}{${escapeLatex(p.dates ?? "")}}`,
            bulletList(p.bullets),
          ]
            .filter(Boolean)
            .join("\n");
        }),
        "  \\resumeSubHeadingListEnd",
      ].join("\n")
    : "";

  const skills = resume.skills.length
    ? [
        "  \\begin{itemize}[leftmargin=0.15in, label={}]",
        "    \\small\\item{",
        resume.skills
          .map((g) => `      \\textbf{${escapeLatex(g.label)}}{: ${escapeLatex(g.items)}}`)
          .join(" \\\\\n"),
        "    }",
        "  \\end{itemize}",
      ].join("\n")
    : "";

  const achievements = resume.achievements.length
    ? [
        "\\begin{itemize}[leftmargin=0.18in, itemsep=0.5pt, topsep=1pt, parsep=0pt, partopsep=0pt]",
        ...resume.achievements.map((a) => `  \\item\\small{${renderRich(a)}}`),
        "\\end{itemize}",
      ].join("\n")
    : "";

  return [
    preamble(),
    header(resume, options),
    // Canonical headings. ATS look for these exact words; "Selected
    // Achievements" and the like reduce the odds of a section being recognised.
    section("Summary", `\\noindent\n${renderRich(resume.summary)}`),
    section("Education", education),
    section("Experience", experience),
    section("Projects", projects),
    section("Technical Skills", skills),
    section("Achievements", achievements),
    "\n\\end{document}\n",
  ].join("\n");
}
