/*
  Does the resume matcher hand out the right variant?

  Runs the real matcher (embeddings, and the judge for close calls) against the
  published variants, so it needs .env.local and spends a few cents at most.
  Each case names the variant that should win by its slug, or null for "the
  general resume". Add a case whenever a visitor gets the wrong one.

    npm run eval:resume
*/
import { matchResume } from "../lib/resume/match";
import { listPublishedResumes } from "../lib/resume/store";

const AI = "ai-ml-generative-ai-engineering";
const BE = "backend-distributed-systems";

const CASES: Array<[string, string | null]> = [
  ["ML engineer", AI],
  ["We're hiring an LLM engineer to build RAG pipelines in Python", AI],
  ["GenAI engineer, FastAPI and Postgres experience a plus", AI],
  ["someone to build AI agents for our support team", AI],
  ["NLP engineer", AI],
  // Overlap: backend skills, but the job is an AI engineer.
  ["AI engineer with strong backend skills: FastAPI, Postgres, Redis", AI],
  ["computer vision engineer", AI],
  ["applied AI engineer at a startup shipping LLM features", AI],
  ["prompt engineer", AI],
  ["Machine learning engineer, PyTorch, deploying models on AWS", AI],
  ["an engineer to build our retrieval and evaluation pipeline for a chatbot", AI],
  ["backend engineer", BE],
  ["Python backend developer with FastAPI and PostgreSQL", BE],
  ["distributed systems engineer", BE],
  ["platform engineer, Docker, CI/CD, observability", BE],
  ["full stack developer", BE],
  // Overlap: AI words, but the job is a backend engineer.
  ["backend engineer at an AI startup", BE],
  ["software engineer to build the APIs that serve our ML models", BE],
  ["backend developer who has worked with LLM APIs", BE],
  ["Senior software engineer, microservices, event-driven architecture", BE],
  ["API developer, REST, Celery, Redis", BE],
  ["engineer to build marketplace integrations and data pipelines", BE],
  // A bare title: too thin for similarity, decided by the judge.
  ["SDE 2", BE],
  ["graphic designer", null],
  ["", null],
];

const GENERAL = "https://general.invalid/resume.pdf";

async function main() {
  const resumes = await listPublishedResumes();
  const bySlugUrl = new Map(resumes.map((r) => [r.pdfUrl, r.slug]));
  const known = new Set(resumes.map((r) => r.slug));
  for (const [, want] of CASES) {
    if (want && !known.has(want)) throw new Error(`No published variant "${want}". Update the cases.`);
  }

  let ok = 0;
  for (const [interest, want] of CASES) {
    const t = Date.now();
    const m = await matchResume(interest, GENERAL);
    const got = m.how === "matched" ? (bySlugUrl.get(m.url) ?? "?") : null;
    const pass = got === want;
    if (pass) ok++;
    console.log(
      `${pass ? "ok  " : "FAIL"} ${String(Date.now() - t).padStart(5)}ms ${(m.decidedBy ?? m.how).padEnd(8)} ` +
        `${(got ?? "general").padEnd(34)} ${JSON.stringify(interest)}`,
    );
  }
  console.log(`\n${ok}/${CASES.length} chose the expected resume`);
  if (ok < CASES.length) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
