-- =====================================================================
-- Portfolio schema for Supabase
-- Run in the Supabase SQL editor. Idempotent: safe to re-run.
-- =====================================================================
--
-- Design notes:
--   * `slug` is the stable address the chatbot uses in tool calls
--     ("experience:ml-engineer-acme"). It is UNIQUE and should be treated as
--     write-once — renaming one breaks the link between an answer and the
--     highlighted element on screen.
--   * RLS lets the anon role read ONLY published rows. Writes are closed to
--     anon entirely; admin mutations go through the service-role key on the
--     server, which bypasses RLS.
--   * contact_messages is insert-nobody / read-nobody for anon: inserts happen
--     server-side via service role after the human confirms in the UI.

-- ---------------------------------------------------------------------
-- Extensions
-- ---------------------------------------------------------------------
-- Hoisted above the tables because `resumes` declares a vector column, and on
-- a fresh database the type has to exist before the table that uses it.
create extension if not exists vector;
-- Hashes the MCP tokens. bcrypt via crypt()/gen_salt(), so neither the hashing
-- nor the constant-time comparison is anything this repo wrote.
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------

create table if not exists profile (
  id              int primary key default 1,
  name            text not null,
  headline        text not null,
  tagline         text not null default '',
  bio             text not null default '',
  location        text,
  email           text not null,
  avatar_url      text,
  resume_url      text,
  open_to_work    boolean not null default true,
  github_username text,
  leetcode_username text,
  linkedin_url      text,
  x_url             text,
  kaggle_url        text,
  huggingface_url   text,
  hashnode_url      text,
  peerlist_url      text,
  medium_url        text,
  stackoverflow_url text,
  devto_url         text,
  -- Platform keys hidden from the site. One array beats a boolean per platform.
  hidden_socials    text[] not null default '{}',
  -- Repos hand-picked in /admin/repos to feed the language chart. Empty means
  -- "use the recency default".
  selected_repos    text[] not null default '{}',
  socials         jsonb not null default '{}'::jsonb,
  updated_at      timestamptz not null default now(),
  -- Enforces the singleton: only one row can ever exist.
  constraint profile_singleton check (id = 1)
);

create table if not exists experience (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique,
  role        text not null,
  company     text not null,
  company_url text,
  logo_url    text,
  start_date  text not null,
  end_date    text,
  location    text,
  summary     text not null default '',
  short_summary text not null default '',
  highlights  text[] not null default '{}',
  tech        text[] not null default '{}',
  body        jsonb not null default '[]'::jsonb,
  show_in_blog_list boolean not null default false,
  hero_image_url text,
  sort_order  int not null default 0,
  is_published boolean not null default true,
  updated_at  timestamptz not null default now()
);

create table if not exists projects (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique,
  name        text not null,
  summary     text not null default '',
  description text not null default '',
  tech        text[] not null default '{}',
  repo_url    text,
  live_url    text,
  image_url   text,
  featured    boolean not null default false,
  started     text,
  ended       text,
  body        jsonb not null default '[]'::jsonb,
  show_in_blog_list boolean not null default false,
  hero_image_url text,
  sort_order  int not null default 0,
  is_published boolean not null default true,
  updated_at  timestamptz not null default now()
);

create table if not exists skills (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique,
  name        text not null,
  category    text not null default 'Other',
  body        jsonb not null default '[]'::jsonb,
  show_in_blog_list boolean not null default false,
  hero_image_url text,
  sort_order  int not null default 0,
  is_published boolean not null default true,
  updated_at  timestamptz not null default now()
);

create table if not exists education (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique,
  institution text not null,
  degree      text not null,
  field       text,
  start_year  text,
  end_year    text,
  note        text,
  logo_url    text,
  /*
    The same detail fields experience carries. A degree is a real part of the
    case for someone two years in, and there was nowhere to record what one
    actually involved — only an institution, a title and two years.

    A page appears only where `body` is filled. Two of these rows are schools,
    and an empty page for one would be a thin URL in the sitemap rather than
    anything a reader wants.
  */
  summary     text,
  highlights  text[] not null default '{}',
  tech        text[] not null default '{}',
  body        jsonb not null default '[]'::jsonb,
  hero_image_url text,
  show_in_blog_list boolean not null default false,
  sort_order  int not null default 0,
  is_published boolean not null default true,
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Courses: what each degree actually covered
-- ---------------------------------------------------------------------
--
-- One row per course on a transcript, with the syllabus as published by the
-- institution. It gives the chatbot and the resume drafter the substance of a
-- degree ("has he studied reinforcement learning?"), not just its name.
--
-- Syllabi are copied from the institution's own pages. For IIT Madras that is
-- the course page as it stands today, which may differ a little from the term
-- it was taken; source_note says so. The grades are deliberately not here:
-- they live in course_grades, which has no public policy at all.
create table if not exists courses (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique,
  education_slug text not null references education(slug) on update cascade on delete cascade,
  code           text not null,
  title          text not null,
  -- The term as the transcript prints it ("May 2021"), and a date to sort by.
  term           text not null,
  term_start     date not null,
  credits        numeric(4,1),
  -- IITM's level (Foundation, Diploma, ...) or GNDU's semester.
  category       text,
  summary        text,
  -- [{ "heading": "Week 1", "topics": "..." }], in the institution's order.
  syllabus       jsonb not null default '[]'::jsonb,
  source_url     text,
  source_note    text,
  -- Compulsory non-technical papers are kept for completeness but not shown.
  shown_on_site  boolean not null default true,
  sort_order     int not null default 0,
  updated_at     timestamptz not null default now()
);

alter table courses enable row level security;
drop policy if exists "public read courses" on courses;
create policy "public read courses" on courses
  for select to anon, authenticated using (shown_on_site);
create index if not exists courses_education_idx on courses (education_slug, term_start);

create table if not exists course_grades (
  course_slug text primary key references courses(slug) on update cascade on delete cascade,
  grade       text not null
);
-- RLS on with no policy: only the service role can read grades.
alter table course_grades enable row level security;

create table if not exists certifications (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique,
  name           text not null,
  issuer         text not null,
  issue_date     text,
  credential_url text,
  logo_url       text,
  body        jsonb not null default '[]'::jsonb,
  show_in_blog_list boolean not null default false,
  hero_image_url text,
  sort_order     int not null default 0,
  is_published   boolean not null default true,
  updated_at     timestamptz not null default now()
);

create table if not exists testimonials (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique,
  quote          text not null,
  author_name    text not null,
  author_title   text,
  author_company text,
  author_url     text,
  author_image_url text,
  author_email   text,
  received_at    text,
  sort_order     int not null default 0,
  is_published   boolean not null default true,
  updated_at     timestamptz not null default now()
);

/*
  Saved resume variants.

  Each row is one compiled PDF plus the structured object it was rendered from,
  so a variant can be re-rendered after the underlying career data changes
  without asking the model again. `keywords` and `embedding` describe the role
  the variant targets; the chatbot matches a visitor's stated interest against
  them server-side.

  The job description that produced a variant deliberately lives in a separate
  table — see resume_sources.
*/
create table if not exists resumes (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique,
  label        text not null,
  keywords     text[] not null default '{}',
  pdf_url      text not null,
  resume_json  jsonb not null default '{}'::jsonb,
  embedding    vector(1536),
  -- Served when a visitor's answer matches nothing well enough.
  is_default   boolean not null default false,
  sort_order   int not null default 0,
  is_published boolean not null default true,
  updated_at   timestamptz not null default now()
);

/*
  The job description a variant was generated from.

  Separate table, and deliberately NO anon policy, because RLS grants anon read
  of every column of a published row. Keeping the JD on `resumes` would publish
  which companies and roles Anhat is applying to — the same reasoning that keeps
  contact_messages server-side only.
*/
create table if not exists resume_sources (
  id              uuid primary key default gen_random_uuid(),
  resume_slug     text not null references resumes(slug) on delete cascade,
  job_description text not null,
  created_at      timestamptz not null default now()
);

create table if not exists writing (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique,
  title        text not null,
  summary      text not null default '',
  image_url    text,
  external_url text,
  body         jsonb not null default '[]'::jsonb,
  show_in_blog_list boolean not null default true,
  hero_image_url text,
  published_at text,
  source       text,
  sort_order   int not null default 0,
  is_published boolean not null default true,
  updated_at   timestamptz not null default now()
);

/*
  A conversation someone chose to share.

  Public read by id only: there is no listing and no way to enumerate, so a
  transcript is reachable only by the link its owner copied. Sharing is always
  an explicit act — nothing is stored unless the button is pressed — and the
  stored copy holds no identifiers, the same rule chat_questions follows.
*/
create table if not exists shared_chats (
  id         uuid primary key default gen_random_uuid(),
  messages   jsonb not null,
  created_at timestamptz not null default now()
);

/*
  Where visitors come from, and whether they did anything once here.

  Built for one question a job search actually needs answered: which channel
  produces conversations, not which produces clicks. A thousand visits from a
  link aggregator that nobody engages with is worth less than twelve from a
  cold email where four opened a resume.

  The privacy line is the same as chat_questions, with one deliberate
  exception. visit_id is a random number generated per tab session and thrown
  away when the tab closes: not derived from the person, not stored on their
  machine beyond the visit, not usable to recognise them tomorrow or anywhere
  else. It exists so five pages read by one person can be told apart from one
  page read by five people, which is the difference between "this channel
  works" and a number that means nothing. No IP, no fingerprint, no persistent
  id.

  referrer_host, not the referrer. A full referring URL can carry a search
  query or the path of a private page somebody was reading, and the host is the
  entire signal.
*/
create table if not exists visits (
  id            uuid primary key default gen_random_uuid(),
  -- Random per tab session. See above.
  visit_id      text not null,
  -- utm_source when tagged, otherwise derived from the referring host.
  source        text not null default 'direct',
  medium        text,
  campaign      text,
  referrer_host text,
  path          text not null,
  -- 'view' | 'chat_open' | 'chat_message' | 'tour' | 'resume' | 'share' | 'contact'
  event         text not null default 'view',
  created_at    timestamptz not null default now()
);

/*
  Tokens for the MCP server, so other agents can read this portfolio.

  Hashed with bcrypt inside Postgres — the plaintext is shown once when it is
  minted and stored nowhere. Verification is the function below rather than a
  query from the application, because nothing outside the database should be
  able to read this table at all: it answers "is this valid" and nothing more.

  Revoked rather than deleted. A token that shows up in a log six months later
  is only identifiable if its row still exists.
*/
create table if not exists mcp_tokens (
  id           uuid primary key default gen_random_uuid(),
  -- What it was issued for. The only way to tell two tokens apart afterwards.
  label        text not null,
  token_hash   text not null,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at   timestamptz
);

-- Inbound messages, whether from the contact form or confirmed in the chatbot.
create table if not exists contact_messages (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  email      text not null,
  message    text not null,
  -- 'form' | 'chat' — so Anhat can see which surface converts.
  source     text not null default 'form',
  user_agent text,
  created_at timestamptz not null default now()
);

/*
  Response cache for the handful of questions everybody asks.

  Only questions whose answer does not depend on the conversation are cached —
  in practice, "show me around". That one is asked constantly, is the most
  expensive reply the assistant produces, and is the same every time by
  construction, since the prompt fixes the route.

  `payload` is the raw UI message stream, stored verbatim and replayed
  byte-for-byte. Caching the prose and the tool calls separately would mean
  rebuilding a stream from parts and keeping that reconstruction in step with
  the SDK's wire format forever.

  Scoped by deploy_id so a release invalidates everything: the prompt, the tool
  schema and the route all live in the bundle, and a cached reply generated
  against the previous one is a reply to a question nobody can ask any more. The
  24-hour window is a second bound, for content edited in the admin without a
  deploy.
*/
create table if not exists chat_cache (
  id            uuid primary key default gen_random_uuid(),
  question_hash text not null,
  question      text not null,
  -- The build that produced it. Anything from an older build is dead on
  -- arrival rather than merely stale.
  deploy_id     text not null default 'dev',
  -- The UI message stream exactly as it went over the wire.
  payload       text not null default '',
  hit_count     int not null default 0,
  created_at    timestamptz not null default now(),
  unique (question_hash, deploy_id)
);

-- What visitors actually ask. No IP, no session id, no fingerprint: the useful
-- signal is which questions recur, and storing anything identifying would mean
-- a privacy policy this site doesn't otherwise need.
create table if not exists chat_questions (
  id         uuid primary key default gen_random_uuid(),
  question   text not null,
  /*
    Whether the assistant could answer from what it had.

    A question it had to refuse is worth more than one it answered: it names a
    gap in the content, and the ranked list of them is a to-do list for what to
    write next.
  */
  answered   boolean not null default true,
  /*
    'question' or 'role_interest'. What a visitor says they're hiring for is a
    different kind of signal — market data rather than a content gap — but it
    is the same shape and the same privacy rules, so it shares the table.
  */
  kind       text not null default 'question',
  /*
    What the visitor thought of the answer, when they said.

    The classifier guesses from the assistant's own wording; this is the only
    signal that comes from the person who asked. A reply that reads as
    confident and answered can still be wrong, and that gap is invisible
    without asking. null means nobody voted, which is most of them — a thumb is
    offered, never required.
  */
  rating     smallint,
  created_at timestamptz not null default now()
);

alter table chat_questions enable row level security;

create index if not exists chat_questions_created_idx on chat_questions (created_at desc);
-- Which posts belong to which experience / project / skill / certification.
-- A join table rather than an array column: the relationship is queried from
-- both ends — "posts about this job" on a detail page, and "what is this post
-- about" when building the chatbot's context.
create table if not exists content_links (
  id          uuid primary key default gen_random_uuid(),
  post_slug   text not null,
  target_type text not null,
  target_slug text not null,
  created_at  timestamptz not null default now(),
  unique (post_slug, target_type, target_slug),
  constraint content_links_target_type_check
    check (target_type in ('experience','projects','skills','certifications'))
);

alter table content_links enable row level security;

drop policy if exists "public read content_links" on content_links;
create policy "public read content_links" on content_links
  for select to anon, authenticated using (true);

create index if not exists content_links_post_idx on content_links (post_slug);
create index if not exists content_links_target_idx on content_links (target_type, target_slug);

create index if not exists chat_cache_hash_idx on chat_cache (question_hash);
create index if not exists visits_source_idx on visits (source, created_at desc);
create index if not exists visits_visit_idx on visits (visit_id);
create index if not exists contact_messages_created_idx on contact_messages (created_at desc);

-- ---------------------------------------------------------------------
-- Migrations
-- ---------------------------------------------------------------------
-- `create table if not exists` above is a no-op on a database that already
-- exists, so it will NOT add columns introduced after the first run. Anything
-- added later needs an explicit alter here. These are idempotent, so re-running
-- the whole file is always safe.

-- chat_cache predates the tour and stored prose and tool calls apart; it now
-- keeps the raw stream, scoped to the build that produced it.
alter table chat_cache     add column if not exists deploy_id text not null default 'dev';
alter table chat_cache     add column if not exists payload text not null default '';
alter table chat_cache     drop column if exists answer;
alter table chat_cache     drop column if exists actions;
alter table chat_cache     drop constraint if exists chat_cache_question_hash_key;
create unique index if not exists chat_cache_question_deploy_idx
  on chat_cache (question_hash, deploy_id);

alter table profile        add column if not exists avatar_url text;
alter table profile        add column if not exists leetcode_username text;
alter table profile        add column if not exists linkedin_url text;
alter table profile        add column if not exists x_url text;
alter table profile        add column if not exists kaggle_url text;
alter table profile        add column if not exists huggingface_url text;
alter table profile        add column if not exists hashnode_url text;
alter table profile        add column if not exists peerlist_url text;
alter table profile        add column if not exists medium_url text;
alter table profile        add column if not exists stackoverflow_url text;
alter table profile        add column if not exists devto_url text;
alter table profile        add column if not exists hidden_socials text[] not null default '{}';
alter table profile        add column if not exists selected_repos text[] not null default '{}';

-- Detail pages. Every entity that gets its own route needs a body, a flag for
-- whether that page also belongs in /blog, and an optional hero image.
alter table experience     add column if not exists body jsonb not null default '[]'::jsonb;
alter table experience     add column if not exists show_in_blog_list boolean not null default false;
alter table experience     add column if not exists hero_image_url text;
alter table projects       add column if not exists body jsonb not null default '[]'::jsonb;
alter table projects       add column if not exists show_in_blog_list boolean not null default false;
alter table projects       add column if not exists hero_image_url text;
alter table skills         add column if not exists body jsonb not null default '[]'::jsonb;
alter table skills         add column if not exists show_in_blog_list boolean not null default false;
alter table skills         add column if not exists hero_image_url text;
-- Education gained the detail fields experience already had, so a degree can
-- carry what it involved rather than only when it happened.
alter table education      add column if not exists summary text;
alter table education      add column if not exists highlights text[] not null default '{}';
alter table education      add column if not exists tech text[] not null default '{}';
alter table education      add column if not exists body jsonb not null default '[]'::jsonb;
alter table education      add column if not exists hero_image_url text;
alter table education      add column if not exists show_in_blog_list boolean not null default false;

alter table certifications add column if not exists body jsonb not null default '[]'::jsonb;
alter table certifications add column if not exists show_in_blog_list boolean not null default false;
alter table certifications add column if not exists hero_image_url text;

-- writing becomes the posts table. A post with no external_url is hosted here,
-- so that column can no longer be NOT NULL. This is the first `alter column` in
-- the file; it is idempotent (dropping a constraint that's already gone is a
-- no-op) and does not touch existing rows.
alter table writing        alter column external_url drop not null;
alter table writing        add column if not exists body jsonb not null default '[]'::jsonb;
alter table writing        add column if not exists show_in_blog_list boolean not null default true;
alter table writing        add column if not exists hero_image_url text;
-- Pinned to the top of /blog and the homepage's writing section.
alter table writing        add column if not exists featured boolean not null default false;
-- Posts sharing a series name read as parts 1..n, ordered by series_order.
alter table writing        add column if not exists series text;
alter table writing        add column if not exists series_order int;

/*
  "Was this useful?" on a post.

  Same privacy line as visits: visit_id is the random per-tab id, there only so
  one reader pressing the button twice counts once. Written and read by the
  server alone (service role), so there is no anon policy: counts show in the
  admin, never on the page.
*/
create table if not exists post_feedback (
  id         uuid primary key default gen_random_uuid(),
  post_slug  text not null,
  helpful    boolean not null,
  visit_id   text not null,
  created_at timestamptz not null default now(),
  unique (post_slug, visit_id)
);
create index if not exists post_feedback_slug_idx on post_feedback (post_slug);
alter table experience     add column if not exists logo_url text;
alter table education      add column if not exists logo_url text;
alter table certifications add column if not exists logo_url text;

-- Projects had no date of any kind, which is why they came out of the importer
-- in arbitrary order — there was nothing to sort on. Text rather than date to
-- match how experience already stores "YYYY-MM", where the day is never known.
alter table projects       add column if not exists started text;
alter table projects       add column if not exists ended text;

-- The homepage needs a line, not a paragraph. Kept separate from `summary` so
-- shortening the card can never quietly destroy the longer text the detail
-- page and the chatbot both read.
alter table experience     add column if not exists short_summary text not null default '';

-- A recommendation carries more weight when you can see who wrote it.
alter table testimonials   add column if not exists author_image_url text;
alter table testimonials   add column if not exists author_email text;

-- When the recommendation was written. LinkedIn's export carries it, and
-- without it a testimonial has no place on a dated timeline.
alter table testimonials   add column if not exists received_at text;

alter table chat_questions add column if not exists answered boolean not null default true;
alter table chat_questions add column if not exists kind text not null default 'question';
alter table chat_questions add column if not exists rating smallint;

-- ---------------------------------------------------------------------
-- Retrieval (pgvector)
-- ---------------------------------------------------------------------
-- Long-form bodies don't fit in the chat prompt alongside everything else, so
-- they're embedded and retrieved on demand. Summaries and titles stay in the
-- prompt always, which is what stops the bot from failing to know a page exists
-- just because retrieval missed it. The vector extension is created at the top
-- of this file, since `resumes` also needs it too.

create table if not exists content_chunks (
  id           uuid primary key default gen_random_uuid(),
  source_type  text not null,
  source_slug  text not null,
  chunk_index  int  not null,
  content      text not null,
  -- 1536 = text-embedding-3-small. Changing model means changing this column
  -- and re-embedding everything; the dimension is not negotiable per-row.
  embedding    vector(1536),
  updated_at   timestamptz not null default now(),
  unique (source_type, source_slug, chunk_index)
);

alter table content_chunks enable row level security;
-- No anon policy: retrieval runs server-side with the service role. Chunks are
-- derived from public content, but there's no reason to expose the whole corpus
-- for enumeration.

create index if not exists content_chunks_source_idx
  on content_chunks (source_type, source_slug);

-- HNSW, not ivfflat. ivfflat learns its lists from the rows present when the
-- index is built; this one was built on an empty table, and with the default
-- of probing 1 list in 100 a query saw about 1% of the chunks, so most
-- searches missed the passage they were asking about. HNSW needs no training
-- and keeps its recall as rows are added.
drop index if exists content_chunks_embedding_idx;
create index content_chunks_embedding_idx
  on content_chunks using hnsw (embedding vector_cosine_ops);

/*
  Checks a presented MCP token.

  security definer so the caller never needs read access to mcp_tokens — with
  RLS on and no policy, nothing outside this function can see the table, and
  this returns an id rather than a row.

  crypt() re-hashes the candidate with the stored salt and compares in constant
  time; that comparison is pgcrypto's, not ours.
*/
create or replace function verify_mcp_token(candidate text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare match_id uuid;
begin
  if candidate is null then
    return null;
  end if;

  -- No length or shape rule here on purpose. bcrypt already answers "is this
  -- the token" for any input, and a hand-written pre-filter is a second,
  -- weaker rule that can only ever disagree with it.
  select id into match_id
  from mcp_tokens
  where revoked_at is null
    and token_hash = crypt(candidate, token_hash)
  limit 1;

  if match_id is null then
    return null;
  end if;

  -- Last used, so a token nobody has touched in months is obvious on the
  -- screen where they are revoked.
  update mcp_tokens set last_used_at = now() where id = match_id;
  return match_id;
end $$;

revoke all on function verify_mcp_token(text) from public;
grant execute on function verify_mcp_token(text) to service_role;

/*
  Stores a new token, hashed. Kept in the database so the plaintext never has
  to be hashed in application code.
*/
create or replace function issue_mcp_token(new_label text, plaintext text)
returns uuid
language sql
security definer
set search_path = public, extensions
as $$
  insert into mcp_tokens (label, token_hash)
  values (new_label, crypt(plaintext, gen_salt('bf')))
  returning id;
$$;

revoke all on function issue_mcp_token(text, text) from public;
grant execute on function issue_mcp_token(text, text) to service_role;

-- Cosine distance: `<=>` is smallest-is-nearest, so similarity is 1 - distance.
create or replace function match_content_chunks(
  query_embedding vector(1536),
  match_count int default 5,
  min_similarity float default 0.15
)
returns table (
  source_type text,
  source_slug text,
  content text,
  similarity float
)
language sql stable
-- Search wider than HNSW's default of 40 candidates: near-exact at this size.
set hnsw.ef_search = 200
as $$
  select
    c.source_type,
    c.source_slug,
    c.content,
    1 - (c.embedding <=> query_embedding) as similarity
  from content_chunks c
  where c.embedding is not null
    and 1 - (c.embedding <=> query_embedding) > min_similarity
  order by c.embedding <=> query_embedding
  limit match_count;
$$;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------

alter table profile          enable row level security;
alter table experience       enable row level security;
alter table projects         enable row level security;
alter table skills           enable row level security;
alter table education        enable row level security;
alter table certifications   enable row level security;
alter table testimonials     enable row level security;
alter table writing          enable row level security;
alter table resumes          enable row level security;
alter table resume_sources   enable row level security;
alter table shared_chats     enable row level security;
-- No anon policy below: visits are written by the service role and read only
-- in the admin, exactly like chat_questions.
alter table visits           enable row level security;
alter table post_feedback    enable row level security;

/*
  Readable by anyone holding the id, which is the whole point of a share link.
  No insert policy: writes go through the service role after the visitor has
  clicked, so a link can't be forged into existence.
*/
drop policy if exists "public read shared_chats" on shared_chats;
create policy "public read shared_chats" on shared_chats
  for select to anon, authenticated using (true);
alter table contact_messages enable row level security;
alter table chat_cache       enable row level security;
-- No anon policy, like contact_messages: absence of a policy is denial, and
-- these are credentials.
alter table mcp_tokens       enable row level security;

-- Public read of published content. No insert/update/delete policy is defined
-- for anon anywhere, and with RLS on, absence of a policy means denial.
drop policy if exists "public read profile" on profile;
create policy "public read profile" on profile for select to anon, authenticated using (true);

do $$
declare t text;
begin
  foreach t in array array['experience','projects','skills','education','certifications','testimonials','writing','resumes']
  loop
    execute format('drop policy if exists "public read %1$s" on %1$I', t);
    execute format(
      'create policy "public read %1$s" on %1$I for select to anon, authenticated using (is_published = true)',
      t
    );
  end loop;
end $$;

-- post_feedback, contact_messages, chat_cache and resume_sources intentionally get NO anon
-- policy: all access is server-side via the service role key. For
-- resume_sources that is the whole point — the job descriptions there would
-- otherwise be world-readable alongside the resumes they produced.

-- ---------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------

create or replace function touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['profile','experience','projects','skills','education','certifications','testimonials','writing','resumes']
  loop
    execute format('drop trigger if exists touch_%1$s on %1$I', t);
    execute format(
      'create trigger touch_%1$s before update on %1$I for each row execute function touch_updated_at()',
      t
    );
  end loop;
end $$;
