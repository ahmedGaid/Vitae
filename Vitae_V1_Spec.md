# EPIC: Vitae — Capture-First V1

Spec authored by /spec on 2026-06-06
Source design: Vitae_OfficeHours_Design_2026-06-06.md (Approach B)
Status: APPROVED (greenfield — no repo, no gh; archived locally)

---

## Context

Vitae automatically captures, understands, and connects a professional's work
history into a searchable career graph. The beachhead user is the job-hopping
technical/ERP consultant whose work lives in local files + git and who must
repeatedly reconstruct and prove past work. The founder is user #1.

V1 must deliver the wow: point Vitae at folders + git repos, watch 1-2 years of
work reconstruct into an approvable timeline, then ask it questions. This epic
specifies that V1 as a web app with cloud accounts, a cloud-LLM understanding
engine (derived-signals-only egress), a polished Next.js frontend, and a Python
desktop agent.

## Current State

Greenfield. No code, no git repo, no `gh`. Existing artifacts:
`Vitae_AI_Agent_Master_Build_Plan.md`, `Vitae_Master_Build_Plan_v2.md`,
`Vitae_OfficeHours_Design_2026-06-06.md`, and a landing mockup PNG.

## BUILD ORDER — Spike A First (revised 2026-06-06, post outside-voice)

The full V1 below (C1-C6) is DEFERRED. Build Spike A first to prove the one
unproven bet — that auto-reconstruction of messy real files is accurate enough
to wow a domain expert — before investing in auth, a TypeScript frontend, or a
queue. Spike A is the first slice of the full build (C2 + C3 + a read-only C5),
so nothing is wasted.

### Spike A — Reconstruction Proof (days, Python-only)

- A local Python script/CLI. No web app, no Clerk, no Next.js, no queue, no
  multi-tenant `user_id`. Storage = SQLite or flat JSON.
- Scans the founder's own folders + git repos → derived signals (metadata +
  capped snippet) → clusters → cloud LLM → proposed projects/events.
- Renders a read-only timeline (server-rendered HTML, or even a Python/Streamlit
  view — whatever is fastest; polish is NOT the point yet).
- Runs on the founder's OWN data, where the correct answer is known.

### Spike A success criteria (this IS the validation, make it measurable)

1. **Ground-truth bar (CRITICAL — from outside voice):** define the founder's
   real projects up front (you know them). Then: ≥70% of suggested projects map
   cleanly to a real project, AND no suggestion merges two distinct real
   projects. A plausible-but-WRONG reconstruction is worse than none — a domain
   expert spots it instantly and trust collapses. If you can't hit the bar on
   your OWN data, the product does not work and B is moot.
2. **Snippet-size tension test (from outside voice):** confirm the snippet cap
   that is privacy-acceptable is ALSO large enough for good clustering. These
   requirements are in tension; verify they're compatible before B.
3. **Secret/PII pre-egress scan (CRITICAL — from outside voice):** before any
   snippet leaves the device, scan it for secrets/credentials/PII (connection
   strings, `.env` values, API keys, named individuals). For NDA-bound
   consultants, leaking a client connection string to a cloud LLM is a
   dealbreaker the egress guard (length-only) does NOT catch. Redact or skip.
4. **The gate (from office-hours assignment, now enforced):** do NOT start B
   (C1-C6) until the Spike A reconstruction has been shown to one real
   job-hopping consultant and produced a credible "I'd use/pay" — or a clear
   reason why not. Name the person and a date before writing Spike A.

### After Spike A

If the bar is hit AND the consultant validates → build full V1 (C1-C6 below) on
proven ground. If not → fix clustering, or pivot, before spending weeks on infra.

## Hardening folded in from outside voice (applies to B when built)

- **Suggestion idempotency:** re-running understanding on a repo with new commits
  must UPDATE the existing project suggestion, not spawn a duplicate. (C3 specced
  signal idempotency but not suggestion idempotency.) Add a stable cluster key.
- **C6 embeddings contradiction RESOLVED:** C6 chat is **Postgres FTS-only** in
  V1. No embedding pipeline (that stays out-of-scope, as stated). Revise C6.
- **`event.occurred_at` fuzziness:** dates are inferred ranges, not instants. Add
  `occurred_start` / `occurred_end` (or a precision flag) so the timeline doesn't
  present guesses as authoritative. Revise the Data Model when building B.
- **Backfill cost:** estimate clusters-per-year on real data during Spike A; carry
  the real number into B's cost ceiling instead of a hand-wave.

## Locked Architecture Decisions

| Decision | Choice | Source |
|----------|--------|--------|
| App shape | Web app + cloud accounts + local agent | D1=B |
| AI location | Cloud LLM, derived-signals-only egress | D2=A |
| Stack | Next.js frontend + Python agent + FastAPI/Postgres | D3=B |

> **REVISED by /plan-eng-review (2026-06-06) — these supersede conflicting text below:**
> - **One web service, not two.** Drop the separate FastAPI web backend. Next.js
>   owns UI + API routes (BFF) + Postgres via an ORM (Prisma or Drizzle). Python
>   is used ONLY for (a) the desktop agent and (b) a background understanding
>   worker. (review D1)
> - **Understanding runs in a worker, not an HTTP request.** A background Python
>   worker pulls unprocessed signals off a Postgres-backed queue (the
>   `signal.processed` flag) and calls the LLM. No synchronous
>   `POST /understanding/run` (it would time out on large backfills). (review D1)
> - **Hosting:** built hosted-ready (Next.js → managed host; Postgres → Neon/
>   Supabase) but runs fully local in dev (localhost + local Postgres + Clerk dev).
> - **Agent auth:** the web app generates a long-lived, hashed **device API key**;
>   the agent sends it as a Bearer token; the API verifies it. (Clerk sessions
>   don't fit a non-browser agent.)
> - **Egress:** capped content snippets ARE sent to the LLM alongside metadata
>   (review D2). The privacy promise must be rewritten — raw FULL files stay
>   local, but snippets + metadata leave. No "nothing leaves your machine" claim.
> - **Queue:** Postgres job rows only. No Redis/Celery in V1.

### Component map

```
┌────────────────────┐     derived signals (HTTPS, authed)
│ Desktop Agent (Py) │ ─────────────────────────────────────┐
│  watchdog + git    │                                       ▼
└────────────────────┘                          ┌────────────────────┐
                                                 │ FastAPI backend     │
┌────────────────────┐   REST/JSON (authed)      │  /signals /suggest  │
│ Next.js frontend    │ ◀────────────────────────▶│  /timeline /chat    │
│  Tailwind + shadcn  │                           │  Understanding Eng. │
└────────────────────┘                           └─────────┬──────────┘
        ▲                                                   │
        │ Clerk session                          ┌──────────▼──────────┐
   ┌────┴─────┐                                  │ Postgres            │
   │ Clerk    │  (auth, cloud accounts)          │ entities + events   │
   └──────────┘                                  │ + signals           │
                                                 └─────────────────────┘
                          ┌──────────────────────┐
                          │ Cloud LLM (Claude/    │  derived signals only
                          │ OpenAI) — Understanding│  (filenames, git meta,
                          │ Engine calls           │   short snippets)
                          └──────────────────────┘
```

### Stack (V1)

- Frontend: Next.js (App Router) + TypeScript + TailwindCSS + shadcn/ui.
- Backend: Python FastAPI (REST/JSON).
- DB: PostgreSQL + Alembic migrations. SQLAlchemy models.
- Auth: Clerk (cloud accounts). Backend verifies Clerk JWT on every request.
- Agent: Python (watchdog for files, GitPython for repos), packaged as a CLI/daemon.
- LLM: provider-agnostic adapter; default to a strong cloud model (Claude or
  OpenAI). Configurable via env.
- NOT in V1: Neo4j, Algolia, app-usage monitoring, cloud integrations
  (Jira/Slack/etc.), CV/portfolio generation, macOS agent, team features,
  local-model (Ollama) mode.

## Data Model (Postgres DDL — V1)

```sql
-- All user-owned rows carry user_id (Clerk user id, text).
create table app_user (
  id            text primary key,            -- Clerk user id
  email         text not null,
  display_name  text,
  created_at    timestamptz not null default now()
);

create table company (
  id          uuid primary key default gen_random_uuid(),
  user_id     text not null references app_user(id),
  name        text not null,
  industry    text,
  location    text,
  start_date  date,
  end_date    date,
  created_at  timestamptz not null default now()
);

create table role (
  id              uuid primary key default gen_random_uuid(),
  user_id         text not null references app_user(id),
  company_id      uuid references company(id),
  title           text not null,
  department      text,
  manager_name    text,
  start_date      date,
  end_date        date,
  created_at      timestamptz not null default now()
);

create table project (
  id           uuid primary key default gen_random_uuid(),
  user_id      text not null references app_user(id),
  company_id   uuid references company(id),
  name         text not null,
  description  text,
  start_date   date,
  end_date     date,
  confidence   real,                          -- if AI-suggested
  source       text not null default 'manual',-- manual | ai_suggested
  created_at   timestamptz not null default now()
);

create table skill (
  id              uuid primary key default gen_random_uuid(),
  user_id         text not null references app_user(id),
  name            text not null,
  category        text,
  first_use_date  date,
  last_use_date   date,
  usage_count     int not null default 0,
  unique (user_id, name)
);

create table person (
  id          uuid primary key default gen_random_uuid(),
  user_id     text not null references app_user(id),
  name        text not null,
  kind        text,                            -- colleague|manager|client|mentor
  created_at  timestamptz not null default now()
);

create table achievement (
  id          uuid primary key default gen_random_uuid(),
  user_id     text not null references app_user(id),
  project_id  uuid references project(id),
  description text not null,
  impact      text,
  occurred_on date,
  created_at  timestamptz not null default now()
);

create table document (
  id          uuid primary key default gen_random_uuid(),
  user_id     text not null references app_user(id),
  project_id  uuid references project(id),
  path        text,                            -- local path (reference only)
  url         text,
  notes       text,
  tags        text[],
  created_at  timestamptz not null default now()
);

-- Join tables for "everything is connected" (SQL, not Neo4j).
create table project_skill (
  project_id uuid references project(id),
  skill_id   uuid references skill(id),
  primary key (project_id, skill_id)
);
create table project_person (
  project_id uuid references project(id),
  person_id  uuid references person(id),
  role_on_project text,
  primary key (project_id, person_id)
);

-- The timeline is Events ordered by occurred_at.
create table event (
  id            uuid primary key default gen_random_uuid(),
  user_id       text not null references app_user(id),
  type          text not null,                 -- joined_company|started_project|
                                               -- learned_skill|promotion|
                                               -- achievement|certification
  title         text not null,
  occurred_at   timestamptz not null,
  project_id    uuid references project(id),
  company_id    uuid references company(id),
  skill_id      uuid references skill(id),
  source        text not null default 'manual',-- manual | ai_suggested
  created_at    timestamptz not null default now()
);
create index event_user_time_idx on event (user_id, occurred_at desc);

-- Raw captured activity from the agent, before promotion to events.
-- Stored server-side as DERIVED signals only (no raw file bodies).
create table signal (
  id            uuid primary key default gen_random_uuid(),
  user_id       text not null references app_user(id),
  kind          text not null,                 -- file_touch | git_commit | git_repo
  source_path   text,                          -- path/repo (reference, not content)
  payload       jsonb not null,                -- derived metadata + short snippet
  captured_at   timestamptz not null,
  processed     boolean not null default false,-- consumed by understanding engine
  created_at    timestamptz not null default now()
);
create index signal_user_unprocessed_idx on signal (user_id, processed);

-- AI suggestions awaiting user approval (the review queue).
create table suggestion (
  id            uuid primary key default gen_random_uuid(),
  user_id       text not null references app_user(id),
  kind          text not null,                 -- project | event | skill
  proposed      jsonb not null,                -- the proposed record
  evidence      jsonb not null,                -- backing signal ids + summary
  confidence    real not null,
  status        text not null default 'pending',-- pending|approved|rejected
  created_at    timestamptz not null default now()
);
create index suggestion_user_status_idx on suggestion (user_id, status);
```

## Egress Contract (cross-cutting, enforced in C3) — REVISED (review D2)

Decision: capped content snippets ARE sent (not metadata-only). Privacy promise
must be rewritten accordingly.

- **Never leaves the device:** raw FULL file contents, full git diffs, full document bodies.
- **Sent to backend + LLM:** filenames, file types, paths, git commit messages,
  commit metadata, file extensions, **capped content snippets (≤ N chars,
  enforced)**, cluster summaries.
- The agent constructs the derived `signal.payload` (metadata + capped snippet);
  it never transmits a whole file.
- The worker sends only `signal.payload` data to the LLM, never a full file.
- **Tests (CRITICAL):** (1) outbound LLM payload contains only derived fields +
  a snippet whose length ≤ cap; (2) no full-file body ever appears in a payload.
- **Required copy change:** landing page must NOT claim "nothing leaves your
  machine." Use: "Your raw files stay on your device; short snippets + metadata
  are sent to the AI to understand your work."

---

## Child Specs

| # | Title | Priority | Effort (human / CC) | Depends on |
|---|-------|----------|---------------------|------------|
| C1 | Scaffold + data model + auth + Postgres | Critical | ~3-4d / ~1-2 sessions | — |
| C2 | Desktop Agent: files + git → derived signals | Critical | ~4-5d / ~2 sessions | C1 |
| C3 | Understanding Engine: signals → suggestions | Critical | ~4-5d / ~2 sessions | C1, C2 |
| C4 | Review/Approval Queue (UI + API) | High | ~3-4d / ~1-2 sessions | C1, C3 |
| C5 | Timeline + entity pages | High | ~4-5d / ~2 sessions | C1, C4 |
| C6 | Career Q&A chat with citations | Medium | ~3-4d / ~1-2 sessions | C1, C5 |

### Dependency graph

```
C1 ─┬─> C2 ──> C3 ──> C4 ──> C5 ──> C6
    └────────────────────────^ (C5 also needs C1 schema directly)
```

### Sequencing rationale

C1 first — nothing exists without schema + auth + a user row. C2 before C3 —
the engine needs signals to chew on, and your own repos/folders become the test
fixture. C3 before C4 — the queue needs suggestions to review. C4 before C5 —
approving suggestions populates the timeline with real data, so the timeline has
something to show. C6 last — Q&A is most impressive over a full graph, and it
reuses everything below it.

---

### C1 — Scaffold + data model + auth + Postgres

Proposed change: Initialize the monorepo, stand up Postgres + the schema above,
wire Clerk auth end-to-end, and prove a logged-in user can hit an authed health
endpoint.

Implementation details:
- Repo layout: `apps/web` (Next.js), `apps/api` (FastAPI), `apps/agent` (Python CLI),
  `packages/` shared if needed. `git init`, `.gitignore`, README.
- Postgres via Docker Compose for local dev. Alembic migration creating all tables.
- SQLAlchemy models matching the DDL.
- Clerk: Next.js middleware-protected app; FastAPI dependency that verifies the
  Clerk JWT and resolves/creates the `app_user` row.
- `.env.example` documenting all required vars (DB url, Clerk keys, LLM key).

Acceptance criteria:
1. `docker compose up` brings up Postgres; `alembic upgrade head` creates all 14 tables.
2. A signed-in user calling `GET /api/me` receives their `app_user` row (auto-created on first call).
3. An unauthenticated call to any `/api/*` (except health) returns HTTP 401.
4. Next.js renders a protected dashboard shell behind Clerk sign-in.
5. Tests: unit (JWT verify resolves user), integration (migration creates schema, /me round-trip).

### C2 — Desktop Agent: files + git → derived signals

Proposed change: A Python CLI/daemon that scans configured folders + git repos,
builds **derived** signal records, and uploads them to `POST /api/signals` with
the user's auth token. Two modes: `--backfill` (one-time full historical scan)
and `--watch` (ongoing).

Implementation details:
- `watchdog` for file events; `GitPython` for repo discovery, commits, branches.
- Config file: list of watched roots + ignore globs (node_modules, .venv, etc.).
- Each signal `payload` carries derived metadata only (name, ext, size, mtime,
  repo, commit hash, commit message, ≤N-char snippet). No raw file body.
- Auth: device token or Clerk-issued token stored locally; sent as Bearer.
- Batched, idempotent upload (dedupe on content hash + path + timestamp).

Acceptance criteria:
1. `vitae-agent backfill --root D:\Catalyst-DCT` produces signals for files + git
   commits and uploads them; rows appear in `signal` for the user.
2. No `signal.payload` contains a full file body (assert snippet length cap).
3. Re-running backfill does not create duplicate signals (idempotent).
4. `--watch` emits a signal within 5s of a tracked file change.
5. Ignored globs (node_modules, .venv, .git internals) produce no signals.
6. Tests: unit (payload builder caps snippet, derives git meta), integration
   (backfill against a fixture repo yields expected signal count).

### C3 — Understanding Engine: signals → suggestions

Proposed change: A backend service that batches unprocessed signals into clusters
(by repo/folder/time), sends derived data to the cloud LLM, and writes
`suggestion` rows (proposed project/events/skills + confidence + evidence). Marks
signals processed. Enforces the egress contract.

Implementation details:
- Clustering: group signals by repo + folder + time window; threshold to form a
  candidate project.
- LLM adapter (provider-agnostic): prompt takes cluster summary → returns
  structured JSON (project name, description, inferred skills, date range,
  confidence). Use structured output / JSON mode.
- `evidence` stores the backing signal ids + a human-readable summary so the user
  can see what each suggestion is based on.
- Egress guard: a function that asserts outbound LLM payload contains only
  derived fields; unit-tested.
- Trigger: endpoint `POST /api/understanding/run` (manual for V1) processing all
  unprocessed signals for the user.

Acceptance criteria:
1. Running understanding over backfilled signals from a real repo produces ≥1
   project suggestion with a correct-looking name and inferred skills.
2. Each suggestion's `evidence` references the signal ids it was derived from.
3. The egress-guard test fails if any raw file body is placed in an LLM payload.
4. Processed signals are marked `processed=true` and not reprocessed.
5. Tests: unit (clustering, egress guard, LLM-response parsing with a mocked LLM),
   integration (signals → suggestions end-to-end with mocked LLM).

### C4 — Review/Approval Queue (UI + API)

Proposed change: The trust mechanism. UI lists pending suggestions with their
evidence; user approves (promotes to real project/event/skill records), rejects
(discards), or edits then approves. AI never writes a real record without approval.

Implementation details:
- API: `GET /api/suggestions?status=pending`, `POST /api/suggestions/{id}/approve`
  (optional edited body), `POST /api/suggestions/{id}/reject`.
- Approve creates the real rows (project/event/skill + join rows) transactionally
  and sets suggestion `status=approved`.
- Next.js review page: card per suggestion showing proposed record + evidence +
  confidence, with approve/edit/reject.

Acceptance criteria:
1. Approving a project suggestion creates a `project` row (source=ai_suggested)
   plus its `event` and `project_skill` rows in one transaction.
2. Rejecting sets status=rejected and creates no records.
3. Editing before approve persists the edited values, not the original proposal.
4. No real record exists for any suggestion still in `pending`.
5. Tests: integration (approve→records exist; reject→none; edit→edited values).

### C5 — Timeline + entity pages

Proposed change: The primary navigation surface. A chronological timeline of
Events, plus entity detail pages (Project shows linked skills/people/docs and the
signals/commits behind it).

Implementation details:
- API: `GET /api/timeline` (events desc, paginated, filterable by type/date),
  `GET /api/projects/{id}` (with linked skills/people/docs).
- Next.js: timeline view (Linear/Notion aesthetic, Tailwind + shadcn), project
  detail page. Empty/loading/error states defined.
- Manual add/edit forms for entities (secondary path, for correction).

Acceptance criteria:
1. Timeline shows approved events newest-first; filtering by type/date works.
2. A project page shows its linked skills, people, documents, and source evidence.
3. Empty state renders when the user has no events (prompts to run the agent).
4. Manual create/edit of a project updates the timeline.
5. Tests: integration (timeline ordering + filter), component (empty/loaded states).

### C6 — Career Q&A chat with citations

Proposed change: Ask the career graph questions in natural language; answers cite
the backing events/projects/files.

Implementation details:
- API: `POST /api/chat` — takes a question, retrieves relevant entities/events
  (SQL queries + optional embedding search over event/project text), passes
  context to the LLM, returns an answer + citations (entity/event ids).
- Next.js chat UI with citation chips linking to entity pages.

Acceptance criteria:
1. "What projects used PL/SQL?" returns the correct projects, citing them.
2. "Reconstruct the EAM migration" returns a summary citing the backing events/signals.
3. An answer with no supporting data says so rather than hallucinating.
4. Citations link to the corresponding entity pages.
5. Tests: integration (known fixture graph → expected entities cited, mocked LLM).

---

## Testing Plan (epic-level)

| Layer | What | Approx count |
|-------|------|--------------|
| Unit | payload builder, egress guard, clustering, JWT verify, LLM parse | +12-15 |
| Integration | migration, /me, signals upload, understanding run, approve/reject, timeline, chat | +10-12 |
| E2E | sign in → run agent backfill → run understanding → approve → see timeline → ask a question | +1-2 |

## Rollback Plan

Per child PR: revert the PR. Schema changes ship as reversible Alembic migrations
(`downgrade` defined). No production data exists in V1 (founder-only), so rollback
risk is low.

## Out of Scope (V1)

- Neo4j, Algolia, embeddings infra beyond simple Q&A retrieval.
- App-usage monitoring; cloud integrations (Jira/Slack/Teams/Outlook/Calendar).
- CV/portfolio/achievement-report generation (V4).
- macOS agent (Windows-first); local-model (Ollama) mode.
- Team/multi-tenant features beyond per-user data isolation.
- Automatic/scheduled understanding runs (manual trigger in V1).

## Validation Track (from office-hours assignment)

Parallel to the build: once C2→C3→C5 work end-to-end on the founder's own data,
put the reconstruction in front of one real job-hopping consultant and capture a
credible "I'd use/pay" or the reason why not, before investing in V2.

## Related

- Vitae_OfficeHours_Design_2026-06-06.md (source design + premises)
- Vitae_Master_Build_Plan_v2.md (capture-first rationale)

## Failure Modes (per new codepath)

| Codepath | Realistic failure | Test? | Error handling | User sees |
|----------|-------------------|-------|----------------|-----------|
| Agent backfill upload | Network drop mid-batch | yes (idempotency) | retry + resume from last hash | progress resumes, no dupes |
| Agent → API auth | Stale/revoked device key | yes | 401 → agent prints "re-auth" | clear re-auth message |
| Understanding worker | LLM timeout / 429 | yes (mocked) | retry w/ backoff; signal stays unprocessed | suggestion appears late, not lost |
| Understanding worker | LLM returns malformed JSON | yes | reject + log; signal retried | no bad suggestion created |
| Egress | Full file body slips into payload | yes (CRITICAL) | guard rejects payload | n/a (blocked before send) |
| Approve suggestion | Partial write (crash mid-transaction) | yes | single DB transaction | all-or-nothing, no orphans |
| Backfill volume | Thousands of LLM calls, cost blowup | — | per-run volume/cost ceiling + notify | "X clusters, proceed?" prompt |

Critical gap watch: the egress guard is the one failure that is silent AND
high-stakes (privacy). It MUST have a test and a hard block, not just logging.

## Worktree Parallelization

| Step | Modules | Depends on |
|------|---------|------------|
| C1 | web (Next.js+ORM+auth), db | — |
| C2 | agent (Python) | C1 (API contract) |
| C3 | worker (Python) | C1, C2 |
| C4 | web (review UI+API) | C1, C3 |
| C5 | web (timeline/entities) | C1, C4 |
| C6 | web (chat) | C1, C5 |

- Lane A (Python): C2 → C3 (sequential, shared agent/worker contract).
- Lane B (web): C4 → C5 → C6 (sequential, all touch the Next.js app).
- After C1, Lane A and Lane B can start in parallel; C4 needs C3's suggestion
  output, so the lanes rejoin at C4. Practically: build C1, then run C2/C3
  (Lane A) in parallel with C4's UI scaffolding stub, integrate at C4.
- Conflict flag: C4/C5/C6 all touch the Next.js app — keep them sequential.

## Implementation Tasks
Synthesized from this review. Run with Claude Code; checkbox as you ship.

- [ ] **T1 (P1)** — web — Scaffold one Next.js service (UI+API+ORM), drop FastAPI
  - Surfaced by: Architecture review D1 — collapse to one web backend
  - Files: `apps/web/**`, ORM schema
  - Verify: `GET /api/me` round-trips behind Clerk; no separate FastAPI service exists
- [ ] **T2 (P1)** — worker — Understanding as a Postgres-queue worker, not HTTP endpoint
  - Surfaced by: Architecture review D1 — backfill would time out over HTTP
  - Files: `apps/worker/**`
  - Verify: large backfill processes without an HTTP request; signals flip processed=true
- [ ] **T3 (P1)** — agent — Device API key auth (hashed, Bearer)
  - Surfaced by: Architecture review — Clerk sessions don't fit a non-browser agent
  - Files: web (key issue/verify), `apps/agent/**`
  - Verify: agent uploads with a key; revoked key → 401 + re-auth message
- [ ] **T4 (P1, CRITICAL)** — worker/agent — Egress guard + test (capped snippet, no full body)
  - Surfaced by: Egress review D2 — snippets leave; promise rewritten
  - Files: payload builder, egress guard
  - Verify: test fails if full file body in payload or snippet > cap
- [ ] **T5 (P2)** — web — Rewrite landing privacy copy (no "nothing leaves")
  - Surfaced by: Egress review D2
  - Files: landing page copy
  - Verify: copy matches actual egress behavior
- [ ] **T6 (P2)** — worker — Backfill cost/volume ceiling + cluster-level LLM calls
  - Surfaced by: Performance review — backfill call volume
  - Files: clustering + worker
  - Verify: one LLM call per cluster (not per file); per-run ceiling enforced

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy | 0 | — | — |
| Eng Review | `/plan-eng-review` | Architecture & tests (required) | 1 | CLEAR (PLAN) | 3 issues, scope pivoted to A-first |
| Outside Voice | Claude subagent | Independent 2nd opinion | 1 | ISSUES_FOUND | 6 findings, 5 new |
| Design Review | `/plan-design-review` | UI/UX gaps | 0 | — | — |
| DX Review | `/plan-devex-review` | Developer experience gaps | 0 | — | — |

Key decisions this review:
- D1: one web service (Next.js+ORM+Postgres) + Python agent + worker; drop FastAPI; understanding via Postgres-queue worker; hosted-ready, local dev; device-key agent auth.
- D2: capped snippets ARE sent to LLM; privacy promise rewritten (no "nothing leaves").
- D4 (post outside-voice): **SCOPE PIVOT — build Spike A first** (Python-only reconstruction proof on founder's own data) before full V1; full V1 (C1-C6) deferred behind a measurable accuracy bar + a real consultant demo.

- **OUTSIDE VOICE:** ran (Claude subagent). Surfaced 5 new findings folded into the plan: clustering needs a ground-truth accuracy bar; egress guard must scan snippets for secrets/PII not just length; suggestion idempotency missing; C6 embeddings contradicted out-of-scope (now FTS-only); `occurred_at` should be a fuzzy range.
- **CROSS-MODEL TENSION:** scope (B vs A) — user chose to shrink to A. Resolved.
- **CRITICAL GAPS (2):** (1) egress secret/PII scan before send; (2) clustering accuracy has no ground-truth bar — both now CRITICAL items in Spike A.
- **UNRESOLVED:** none.
- **VERDICT:** ENG CLEARED, scope reduced to Spike A. Next build = Spike A reconstruction proof, gated on a consultant demo before full V1.
