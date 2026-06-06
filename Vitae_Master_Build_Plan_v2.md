# Vitae — Master Build Plan v2 (Capture-First)

> Revision of `Vitae_AI_Agent_Master_Build_Plan.md`. Same vision, different
> build order. The core change: **the auto-capture + reconstruct demo is the
> MVP, not a later version.** Manual CRUD and integrations become layers on top
> of a graph that is already full of real data.

---

## Vision (unchanged)

**Vitae is the operating system for a person's professional life.** It captures,
organizes, understands, and preserves a user's entire professional journey.

It is not a CV builder, a PM tool, an HR system, or a LinkedIn clone. It is a
private, lifelong, intelligent memory of what you actually did at work.

---

## What changed from v1, and why

| v1 plan | v2 plan | Why |
|---|---|---|
| MVP = manual CRUD for Companies/Roles/Projects/Skills/People/Docs | MVP = local file + git capture → understand → timeline | Nobody maintains a career database by hand. The value is in auto-capture; put it first. |
| Desktop Agent in V2 | Desktop Agent in V1 (files + git only) | The agent IS the product. Without it, day one is an empty form. |
| Postgres + Neo4j + Algolia from day one | Postgres only (graph in SQL, FTS in SQL) | Cut infra that doesn't earn its place yet. Add Neo4j when a query forces it. |
| "Local first" + OpenAI for understanding (unresolved tension) | Explicit data-egress contract (summaries/metadata out, raw stays local; local-model option) | It's a promise on the landing page. Decide it before shipping. |
| Timeline-first navigation | Capture-first onboarding, timeline-first navigation | Navigation stays timeline-first; the *front door* is capture. |

**One-line thesis:** build the moment that makes someone gasp first — *"point
it at a folder, watch two years of my work reconstruct itself in 30 seconds"* —
then layer the scaffolding on the data that demo produced.

---

## Product Principles

1. **User-Centric** — the user owns the data. Companies are temporary, the career is permanent.
2. **Capture First** — the front door is automatic capture, not a blank form. Manual entry is for correction, not creation.
3. **Timeline First (navigation)** — once data exists, the primary view is the Career Timeline. Everything connects to time.
4. **Everything Is Connected** — every object is linkable (Project ↔ Skills ↔ People ↔ Docs ↔ Company ↔ Achievements).
5. **AI-Assisted, Never Silent** — AI observes, understands, and *suggests*. It never commits an important record without user approval.
6. **Local First, Explicit Egress** — sensitive raw content stays on device. Only what the user permits (summaries/metadata) leaves. Cloud sync is optional. A local-model path exists for users who want zero egress.

---

## Target User (narrowed for V1)

**V1 is built for exactly one person: a software / ERP / data engineer on Windows
who works in files and git.** That's you. Self-dogfood it.

- Primary now: Software Engineers, ERP/Oracle professionals, Consultants, Technical Architects, Analysts.
- Later: any knowledge worker.

Narrowing the V1 user lets the capture engine make strong assumptions (code
files, SQL, git repos, dev tools) instead of trying to understand everyone's
work at once.

---

## The Data-Egress Contract (decide before building)

This is a positioning promise. Pin it down now.

- **Stays on device always:** raw file contents, file paths, full git diffs, document bodies.
- **May leave the device (only with consent, configurable):** AI-generated summaries, extracted entity names (project/skill/company), event titles, embeddings of summaries (not raw text).
- **Local-model option:** users can route the Understanding Engine to a local LLM (e.g. Ollama) so nothing leaves at all. Cloud LLM is the default for quality; local is the privacy escape hatch.
- **Sync (optional, off by default):** encrypted, user holds the key.

Implementation note: the Understanding Engine never sends a raw file. It sends a
*derived signal* (filename, type, git metadata, a short extracted snippet the
user can preview). The user sees exactly what would be sent before it's sent.

---

## Architecture (v2)

```
┌─────────────────────────────────────────────┐
│  Desktop Agent (V1)                           │
│   • File watcher (new/modified, categorized)  │
│   • Git watcher (repos, commits, branches)    │
│   • Produces raw "signals" (local-only)       │
└───────────────┬───────────────────────────────┘
                │ signals (local)
                ▼
┌─────────────────────────────────────────────┐
│  Understanding Engine                         │
│   • Batches signals → career events           │
│   • LLM turns "opened migration.sql" into     │
│     "Worked on Oracle EAM Migration"          │
│   • Outputs *suggestions*, never auto-commits  │
└───────────────┬───────────────────────────────┘
                │ suggested events (user approves)
                ▼
┌─────────────────────────────────────────────┐
│  Core Store (Postgres)                         │
│   • Entities: User, Company, Role, Project,   │
│     Skill, Person, Achievement, Document      │
│   • Relationships in SQL (FKs + join tables)  │
│   • Full-text search (Postgres FTS)           │
│   • Timeline = events ordered by time         │
└───────────────┬───────────────────────────────┘
                │
                ▼
┌─────────────────────────────────────────────┐
│  Web App (Next.js)                             │
│   • Onboarding = "point at folder, reconstruct"│
│   • Review queue (approve/reject suggestions) │
│   • Timeline view, entity pages               │
│   • Career Q&A chat                           │
└─────────────────────────────────────────────┘
```

**No Neo4j in V1.** "Everything is connected" is modeled with foreign keys and
join tables in Postgres. Recursive CTEs cover graph traversal until you hit a
real multi-hop query that's painful in SQL. Migrate to Neo4j *then*, with real
data and a real query to justify it.

**No Algolia in V1.** Postgres full-text search is free and good enough until
you have thousands of users.

---

## Core Data Model (unchanged entities, SQL-modeled)

- **User** — profile, timeline, graph.
- **Company** — name, industry, location, start/end.
- **Role** — title, department, manager, salary, responsibilities.
- **Project** — name, description, company, team, timeline, documents, skills used.
- **Skill** — name, category, first/last use, usage frequency.
- **Person** — colleague, manager, client, mentor.
- **Achievement** — description, impact, related project, date.
- **Document** — file ref, URL, notes, tags.
- **Event** (new, central) — typed timeline entry (joined company, started project, learned skill, promotion, salary change, certification, achievement). Every entity change emits an event. The timeline is just `Events ORDER BY occurred_at`.
- **Signal** (new, local-only) — raw captured activity from the agent, before it becomes an Event. Lives on device; only derived data is promoted.

---

## Build Order

### V1 — The "Reconstruct My Career" MVP (the only version that matters first)

The goal: a software/ERP engineer installs Vitae, points it at their work
folders + git repos, and within minutes sees their last 1-2 years reconstructed
as an approvable timeline. Then asks it questions.

**1. Desktop Agent (Windows-first)**
- File monitoring: detect new/modified files, classify by type (code, SQL, docs, config), detect project patterns (folder clustering).
- Git monitoring: discover repos, read commits/branches, infer technologies from file extensions and commit content.
- Output: local `Signal` records. Nothing leaves the device yet.

**2. Understanding Engine**
- Batch signals (e.g. "27 files + 40 commits in `/Catalyst-DCT`") into a proposed career event/project.
- LLM converts raw activity → meaningful event with a title, inferred skills, date range, and a confidence score.
- Produces *suggestions* in a review queue. Shows the user exactly what data backs each suggestion and what (if anything) would be sent to the cloud.

**3. Core Store + Timeline**
- Postgres schema for entities + Events.
- Timeline view: chronological, filterable, the primary navigation surface.
- Entity pages (Project page shows linked skills/people/docs/commits).

**4. Review Queue (the approval loop)**
- AI suggestions land here. User approves → becomes a real Event/Project. Rejects → discarded. Edits → corrected.
- This is the trust mechanism. AI never silently writes.

**5. Career Q&A Chat**
- "What projects used PL/SQL?" "Which repos did I touch most last quarter?" "Reconstruct the EAM migration project."
- Runs over the Postgres data. Cites the events/files behind each answer.

**6. Auth + minimal manual editing**
- Clerk (or Auth.js) for register/login/profile.
- Manual add/edit exists but is secondary — it's for correcting capture, not the primary input method.

**V1 explicitly excludes:** Neo4j, Algolia, cloud integrations (Jira/Slack/etc.), CV generation, multi-OS agent, team features.

**V1 success test:** *You* use it on your own machine for two weeks and it
correctly reconstructs the Catalyst-DCT / EAM work without you typing it in.

---

### V2 — Make capture broader and the agent always-on

- App monitoring (VS Code, SQL Developer, TOAD, IntelliJ, SAP GUI, Oracle Forms — time-in-tool signals).
- macOS support for the agent.
- Smarter clustering and project detection.
- Better confidence calibration on suggestions.

### V3 — Cloud integrations (now the graph has a spine to attach to)

- GitHub, Jira, Teams, Slack, Outlook, Google Calendar.
- Each integration enriches existing entities rather than starting from zero.

### V4 — Career Intelligence (the payoff)

- Generate CVs (role-targeted), portfolios, achievement reports, promotion reports.
- Skill-gap analysis, career insights, salary-vs-skill correlations.
- This is where "which skills increased my salary?" becomes answerable — and it's only possible because V1-V3 filled the graph automatically.

---

## Technology Stack (v2 — trimmed)

**V1 (ship this):**
- Frontend: Next.js, TypeScript, TailwindCSS, shadcn/ui.
- Backend: FastAPI (Python — also natural for the agent + LLM glue).
- Database: PostgreSQL (entities, relationships, full-text search, timeline).
- AI: OpenAI APIs (cloud default) + optional local model (Ollama) for zero-egress mode.
- Auth: Clerk or Auth.js.
- Desktop Agent: Python (Windows first) — `watchdog` for files, `GitPython`/`pygit2` for repos.

**Add later, only when justified:**
- Neo4j — when a real multi-hop graph query is painful in SQL.
- Algolia — when Postgres FTS stops scaling.

---

## UI/UX (unchanged direction)

- Premium, minimal, calm, modern, spacious. Inspired by Linear, Notion, Arc.
- Large whitespace, excellent typography, very limited color.
- **Onboarding = capture, not a blank form.** First screen after login: "Point Vitae at your work folders and repos." Then watch it fill in.
- Timeline-first navigation once data exists. AI-first interactions. No enterprise dashboard clutter.

---

## Open Questions to Resolve Before Building

1. **Egress contract** — confirm exactly what leaves the device by default (see contract above). This shapes the Understanding Engine's interface.
2. **Local vs cloud LLM default** — cloud for quality, local for privacy. Which is the default, and how prominent is the toggle?
3. **Business model** — career-memory usage is low-frequency. What makes it sticky / worth paying for? (Likely: the always-on agent + the CV/intelligence payoff at job-switch moments.) Worth pressure-testing in `/office-hours` before committing.
4. **Single-user desktop app vs web app + agent** — V1 leans toward a local agent + local web UI. Decide if cloud accounts exist in V1 at all, or if V1 is fully local with optional sync later.

---

## Final Product Statement (unchanged)

Vitae is a personal career memory platform that automatically captures,
organizes, understands, and preserves a person's professional life,
transforming years of work into a searchable, intelligent, lifelong knowledge
graph.

**The only change in v2: we build the "automatically captures" part first,
because that's the part that makes the rest worth anything.**
