# Phase 1 — Evidence-Based CV (build plan)

_The bet from `STRATEGY.md`: a CV/claim generator where **every claim shows its
evidence** ("Led EAM migration — 37 documents · 212 commits"), drawn only from
approved projects/skills/events. This is the differentiator and it leverages the
provenance Vitae already stores. This doc is the implementation plan — no code
written yet._

## The one principle that makes this defensible

**No claim ships without at least one backing evidence reference.** Enforced in
code, not just the prompt: after generation, any bullet we can't map to ≥1
approved project is dropped. This is the line between "evidence-based CV" and
"ChatGPT wrote me a CV." It mirrors the chat grounding rule (empty retrieval →
"I don't know", never hallucinate).

## What already exists (reuse, don't rebuild)

- `lib/llm.ts` `llmComplete` — provider adapter (Groq→Anthropic→OpenAI), backoff.
  Reuse as-is with a new system prompt + larger `maxTokens`.
- `lib/retrieval.ts` — Postgres FTS over projects/skills. Reuse for JD-targeted
  ranking (feed the target role / pasted JD through `buildSearchTerms`/`toTsQuery`).
- `lib/chat.ts` — grounding + citation-parsing patterns to mirror.
- Schema already has everything the CV reads: `project` (name/desc/dates/role/
  category/tags), `skill`, `project_skill`, `event`, `achievement` (unused today —
  perfect for impact bullets), `document`, `person`, `project_person`.
- `resolveLlmConfig()` returns null with no key → extractive fallback pattern.

## The crux finding & the fix

`suggestion.evidence` jsonb already = `{ files, commits, signal_ids[], sample_paths[] }`.
But `approveSuggestion` → `insertProject` **discards it**, so an approved project
has no evidence trail. Fix = persist it.

**Decision (recommended): denormalize `project.evidence jsonb` (nullable).**
Populate it from `sugg.evidence` at approval. Cheapest path, and the shape already
matches what the Review screen renders. A normalized `project_evidence(project_id,
signal_id)` join table can come later *if* we want drill-down to individual
signals / "open the file"; not needed for V1.1.

_Alternative considered:_ join table now. Rejected for MVP — more migration +
write code for a drill-down we don't yet surface. The signal_ids are still inside
the jsonb if we want them.

## Sequencing — four sub-phases, first two need NO LLM key

This deliberately decouples the bet from the still-pending key rotation: **1a + 1b
ship real value with zero LLM dependency.** 1c is the polish upgrade once the key
is wired.

### 1a — Persist + surface evidence (foundation; ships value alone)
- **Migration 0004:** add `project.evidence jsonb` (nullable).
- **`lib/project.ts`:** `insertProject` accepts an optional `evidence` and writes it.
- **`lib/approve.ts`:** pass `sugg.evidence` through to `insertProject`.
- **Backfill script** `scripts/backfill-evidence.ts`: for approved suggestions,
  copy `evidence` onto the matching project. (Only ~2 projects exist now, but make
  it idempotent + re-runnable.) Matching: by `userId` + project name from
  `proposed` (approved suggestions don't store the created projectId — note this
  gap; if ambiguous, skip and log).
- **`lib/evidence.ts`** (pure, unit-tested): `evidenceSummary(e)` → `{ files,
  commits, signals }`; `formatEvidence(e)` → `"37 documents · 212 commits"`.
- **Surface it:** evidence chip on `/projects/[id]` and on timeline project rows.
  _Even with no CV yet, provenance becomes visible — a standalone win._

### 1b — Extractive CV (no LLM key required)
- **`lib/cv.ts`** (pure, unit-tested): types (`CvInput`, `CvClaim`, `CvSection`,
  `EvidenceRef`), `extractiveCv(bundles)` → deterministic bullets from facts
  ("EAM Data Migration (2024) — PL/SQL, Oracle EAM · 212 commits, 37 documents"),
  `buildCvPrompt(bundles, target)` (numbered evidence, for 1c), citation mapping,
  `toMarkdown(cv)`. Mirrors `chat.ts`.
- **`lib/cv-build.ts`** (DB): `assembleBundles(db, userId, {targetRole?, jd?})` —
  retrieve candidate projects (targeted via FTS, or all by date), and for each
  gather: project facts + `evidence` + linked skills + events + achievements.
  Skills section computes usage from **`project_skill` counts + min/max project
  dates** (NOT `skill.usageCount`, which is dead).
- **API** `POST /api/cv` (Clerk-authed): body `{ targetRole?, jobDescription?,
  mode: "extractive"|"auto" }` → `{ summary, sections, claims[], method }`.
  `mode:"auto"` uses LLM if a key is configured (1c), else extractive.
- **UI** `/cv` + `CvBuilder.tsx` (Base Web): target-role input + JD paste +
  Generate; rendered CV with an **evidence chip under every claim** linking to
  `/projects/[id]`; **Export Markdown** button (copy/download). Nav "CV" link +
  dashboard card. Empty state (mirror chat's NO_DATA): "<2 approved projects —
  approve more in Review" — evidence-based means thin data → short CV, honestly.

### 1c — LLM polish (needs the key — the Phase 0 gate)
- New system prompt in `lib/cv.ts`: rewrite the numbered evidence bundles into
  polished summary + per-role bullets, SAME grounding rules as chat (use only
  provided evidence; cite project numbers inline).
- **Grounding filter:** parse cited indices (reuse `parseCitedIndices`), and
  **drop any bullet with zero valid citations** before returning. Re-attach
  `EvidenceRef`s from the cited projects.
- Falls back to 1b's `extractiveCv` on any LLM error (same degrade-gracefully
  discipline as `/api/chat`).

### 1d — Optional (defer unless asked)
- Saved CVs (`saved_cv` table) + versions per target role.
- PDF export (print CSS, or the `make-pdf` skill on the Markdown).
- Achievement capture UI → richer impact bullets (the `achievement` table is ready).
- "Build a CV for this role" chip in `/chat` that deep-links to `/cv` (the Phase 0
  single-front-door tie-in).

## Files

- **Migration:** `drizzle/0004_project_evidence.sql` (+ generated meta).
- **New:** `lib/evidence.ts`, `lib/cv.ts`, `lib/cv-build.ts`,
  `app/api/cv/route.ts`, `app/cv/page.tsx`, `app/cv/CvBuilder.tsx`,
  `scripts/backfill-evidence.ts`, `scripts/verify-cv.ts`,
  `test/evidence.test.ts`, `test/cv.test.ts`.
- **Modify:** `db/schema.ts`, `lib/project.ts`, `lib/approve.ts`,
  `app/projects/[id]/*` (evidence chip), `app/components/NavBar.tsx` (+CV link),
  dashboard card, `package.json` (`verify:cv` script).

## Tests & verification

- `test/evidence.test.ts`: summary tallies + format string from the jsonb shape.
- `test/cv.test.ts`: `extractiveCv` output; **grounding** — a fabricated bullet
  with no citation is dropped; prompt assembly numbers bundles; citation→ref map.
- `scripts/verify-cv.ts` (+ `verify:cv`, mirroring `verify:c6`): seed a user with
  2 projects (one with evidence), generate extractive CV → assert **every claim
  has ≥1 evidence ref**, no claim without backing, skills usage computed from
  links, empty-data user → empty-state response (no hallucination).
- Gate: `npm run typecheck && lint && test && build`, then `verify:cv`.
- Manual E2E (dev server): `/review` approve a suggestion → `/projects/[id]` shows
  the evidence chip → `/cv` generate (extractive) → every bullet has receipts →
  export Markdown.

## Open decisions to confirm before building

1. **Evidence storage:** denormalized `project.evidence jsonb` (recommended, in
   this plan) vs normalized `project_evidence` join table (drill-down-ready, more
   work). Affects migration 0004 + 1a.
2. **Build order vs the LLM key:** ship 1a+1b first (no key, real provenance +
   extractive CV), then 1c after the key is rotated — recommended. Alternative:
   wait, wire the key, build 1a→1c in one pass.
3. **JD-targeted ranking in the MVP** (paste a job description → rank/filter
   projects) vs "all projects + a target-role string in the prompt" for 1b, adding
   JD ranking in 1c. The simpler option keeps 1b small.
