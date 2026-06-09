# Vitae — Strategy & Roadmap

_Last updated: 2026-06-08. Owner: founder (first user). This is the product-bet
document; `PRODUCT.md` is the design/brand context, `Vitae_V1_Spec.md` is the
shipped V1 spec, `NEXT_SESSION.md` is the live working-state file._

## The thesis, in one line

**Vitae is your career's memory — it reconstructs what you actually did from your
own files and git, you approve it, and then you can ask it anything and stand
behind the answer because every claim shows its evidence.**

## Where this came from

A strategic analysis (2026-06) re-derived five product directions — Career Memory,
AI Career Twin, Evidence-Based CV, Career Time Machine, Opportunity Radar — and
bet on a single front door: **"Ask My Career"** (one input box, grounded answers).

The important finding: **this is not a new direction. It is Vitae, articulated
more sharply.** Most of it is already built. The document's value is focus, not
novelty — and it sharpens what to build *next* and, just as importantly, what to
*not* build.

## What already exists vs. what's new

| Idea | Status today |
|---|---|
| **Career Memory** (files/git → connected, queryable store) | **Mostly built.** Agent captures derived signals → worker reconstructs → `project`/`skill`/`event`/`person`/`document` tables, linked. |
| **"Ask My Career"** (one box, grounded answers + citations) | **Built.** `/chat` answers only from approved data, cites the projects it used, has an "I don't know" path (no hallucination). |
| **Evidence-Based CV** (claims only when evidence exists) | **Half-built.** Evidence is already stored (`signal_ids`, the Review evidence disclosure). Not yet surfaced as CV claims. |
| **Career Time Machine** (visual timeline, temporal queries) | **Built (basic).** `/timeline` exists; temporal/aggregate queries are the upgrade. |
| **AI Career Twin** | **Positioning, not a build.** The brand umbrella over Memory + Ask. |
| **Opportunity Radar** (job matching, recruiter feeds) | **Not built. A different product.** Deliberately deferred. |

## POV — the decisions

1. **The wedge is "Ask My Career" + Evidence-Based CV, shipped together.** A chat
   box alone is dismissible as "another wrapper." What makes it uncopyable is the
   thing already engineered: **provenance.** Evidence-Based CV is the moat made
   visible — a claim where every line is backed by "37 documents · 212 commits · 14
   notes." It's the natural payoff of the approve/review system and it's ~half-built.

2. **"Career Twin" is the pitch, not a backlog item.** It describes Memory + Ask
   once they're strong. Useful in a deck, dangerous as a feature to "go build."

3. **Cut Opportunity Radar from the near term — hard.** It pulls into job-board
   territory (external feeds, recruiter integrations, matching infra) that competes
   with LinkedIn/Indeed on their turf and has nothing to do with the actual
   advantage (your own work history). It only makes sense *after* the memory +
   evidence core is undeniable. Building it now is the failure mode (death by
   diffusion). Status: **parked, phase 4 maybe.**

4. **The real moat is compounding data + the privacy stance. The real risk is
   cold-start.** "More data = more value" is true, but a new user with no data gets
   weak answers and churns. **The agent backfill is the answer** — point it at
   folders, get years of reconstructed history in minutes. Lean on it hard in
   onboarding. And local-first / derived-signals-only is a genuine category
   differentiator for *career* data specifically (people won't paste their whole
   work life into a general chatbot).

5. **Focus is the strength.** Memory, Ask, Evidence-Based CV and Time Machine are
   the *same product*. Ship that as one coherent thing; park Opportunity Radar.

## The plan — phased, mapped to existing code

Most of this is **additive** on `retrieval.ts`, `chat.ts`, `llm.ts`, the schema,
and the `/chat` + `/review` screens.

### Phase 0 — Reframe "Ask My Career" (days, mostly UI + prompts)
- Make `/chat` the product's front door. Add career-intent chips: *"Build a CV for
  this role," "Which projects prove leadership?," "What should I put on LinkedIn
  from 2023?," "Prepare me for this interview."*
- Route each intent to a tailored retrieval + prompt in `chat.ts` / `retrieval.ts`.
  No schema change.
- **Blocker:** needs the LLM key wired (still-outstanding Groq/Clerk rotation).
  Without it, answers stay extractive.

### Phase 1 — Evidence-Based CV / claims (THE BET)
- A claim → evidence generator: for a target role, pull matching `project` /
  `skill` / `event` rows + their evidence counts, render claims *with* the receipts
  ("Led EAM migration — 37 docs · 212 commits · 3 plans"). Reuses retrieval + the
  evidence already stored.
- New surface: a CV/claims view + export (Markdown/PDF). Possibly one new table
  (`saved_cv` / `claim`) later; not required to prototype.
- This is where "trustworthy AI" becomes a visible, demoable wow.

### Phase 2 — Career graph + smarter queries (enhancement)
- Entities already exist (`project↔skill↔event↔person↔document`). Add temporal /
  aggregate queries ("technologies I've used most," "evidence I managed a team,"
  "my 2024") and optionally a graph/timeline visualization. Extends `retrieval.ts`.

### Phase 3 — More connectors (the moat scaler)
- Email, calendar, Jira, LinkedIn export as new capture sources feeding the same
  `signal` pipeline, under the existing derived-signals / egress discipline. This is
  what makes the data compound — real eng + privacy surface, so it comes after the
  core proves out.

### Phase 4 — (Parked) Opportunity Radar
- Only if/when the above is undeniable. Different product; do not start early.

## One-line recommendation

**Wire the LLM key, then ship Phase 0 + Phase 1 ("Ask My Career" framing +
Evidence-Based CV) as the V1.1 story. Park Opportunity Radar entirely. Treat
"Career Twin" as the pitch, not the build.**
