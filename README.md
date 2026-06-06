# Vitae

A private, capture-first **career-memory** platform: point it at your folders and
git repos, and it reconstructs 1–2 years of work into an approvable timeline you
can search and ask questions about. Not a CV builder / LinkedIn clone.

The beachhead user is the **job-hopping technical/ERP consultant** who must
repeatedly reconstruct and prove past work that lives in local files + git.

## Status

- **Spike A** (`spike-a/`) — reconstruction proof, **built + validated** on real
  client data. Python stdlib only. The core product bet is proven. See
  `spike-a/README.md`.
- **V1** (`apps/`) — the durable build, in progress. Starting with **C1**
  (scaffold + schema + auth). See `V1_C1_PLAN.md` and `Vitae_V1_Spec.md`.

## Repo layout

```
apps/
  web/      Next.js (App Router, TS, Tailwind) — UI + API routes + Drizzle/Postgres
  agent/    Python desktop agent (files + git → derived signals)   [C2]
  worker/   Python understanding worker (signals → LLM → suggestions) [C3]
spike-a/    Proven reconstruction logic (reference; ports into agent + worker)
```

## Architecture (eng-review-locked)

One Next.js web service (UI + API + ORM) · Postgres (Drizzle) · Clerk accounts ·
a Python desktop agent and a Python understanding worker · cloud LLM with
**snippets-only egress** (raw files never leave the device; metadata + capped,
secret-scrubbed snippets do).

## Run

- Spike: `cd spike-a && python3 -m spike_a run --root "<path>" --llm` (see its README).
- V1 web: `cd apps/web && npm run dev` (needs `.env.local` — see `apps/web/.env.example`).

## Resume a session

`/vitae-resume` loads `NEXT_SESSION.md` for a fast brief. The consultant
validation demo is in `DEMO_KIT.md`.

## Key docs

- `Vitae_V1_Spec.md` — approved epic spec (C1–C6).
- `V1_C1_PLAN.md` — current C1 build plan (env-adapted).
- `DEMO_KIT.md` — consultant validation demo.
- `Vitae_OfficeHours_Design_2026-06-06.md`, `Vitae_Master_Build_Plan_v2.md` — rationale.
