▶ Resume with `/vitae-resume`

# Vitae — Next Session

## Run
```bash
# --- V1 web app (apps/web) ---
cd D:\Personal\Projects\Vitae\apps\web
copy .env.example .env.local      # then fill DATABASE_URL + Clerk keys
npm run db:migrate                # creates the 13 tables in the `vitae` DB
npm run dev                       # http://localhost:3000
npm run typecheck && npm run lint && npm test && npm run build   # all green

# --- Spike A (proven reconstruction, still the demo artifact) ---
cd D:\Personal\Projects\Vitae\spike-a
python3 -m spike_a run --root "D:\Catalyst::Company" --depth 2 --llm --outdir out
python3 -m spike_a serve --projects out/projects.json    # http://127.0.0.1:8765
```

## Current status
Two tracks live in parallel (per user's "do both"):
1. **Validation** — `DEMO_KIT.md` is ready to put the spike in front of one real
   consultant (the office-hours gate). Needs a named person + date.
2. **Durable V1** — **C1–C5 COMPLETE and verified end-to-end** on a real DB +
   real Clerk auth.
   - C1: sign-in auto-creates app_user.
   - C2: Python agent scans folders/git → derived signals → `POST /api/signals`
     (device-key Bearer) → Postgres; idempotent; egress guard blocks raw bodies (422).
   - C3: Python worker pulls unprocessed signals from `/api/internal/*`
     (WORKER_SECRET) → clusters → reconstruct (mock or LLM, reuses spike
     `reconstruct.py`) → writes `suggestion` rows + marks processed in one txn.
   - C4: review/approval queue. `/review` page; `GET /api/suggestions?status=`,
     `POST /api/suggestions/[id]/approve|reject`. Approve creates real project+
     event+skills via `lib/approve.ts`. Dashboard shows pending count.
   - C5: timeline + entity pages. `lib/project.ts` `insertProject` (shared by
     approve + manual create: project+skills+started_project event in a txn).
     `GET /api/timeline` (events desc, type/date filter, paginated),
     `GET /api/projects/[id]` (+ skills/people/docs), `GET|POST /api/projects`
     (manual create). UI: `/timeline` (Timeline.tsx — filter, vertical timeline,
     +Add project form, empty state), `/projects/[id]` (detail, skills/people/docs).
     Header nav (Timeline/Review/Dashboard) + dashboard cards. Verified via
     `npm run verify:c5`: newest-first ordering, date filter, skill joins.
   Repo is git (branch `master`). 34 tests pass (23 web + 5 agent + 8 worker)
   + C4/C5 DB integration scripts (`npm run verify:c4`, `verify:c5`).

## How to run it again (it's set up now)
- DB: dedicated `vitae` role + db already created (password `vitae_dev_2026`,
  `DATABASE_URL` in `apps/web/.env.local`, gitignored). Created via
  `scripts/reset-pg.ps1` (temp-trust → create role/db → restore auth).
- Clerk: real dev keys in `.env.local` (claimed instance, persists).
- `cd apps/web && npm run dev` → http://localhost:3000 → sign in → /dashboard.
- Stop a stray dev server: kill the `node.exe` whose CommandLine has `next dev`.

## Completed this session
- Built `/vitae-resume` command + state file.
- `DEMO_KIT.md` — full consultant demo (flow, 3 validation questions, feedback
  template, decision rule, the spec-required named gate).
- **V1 C1**: `git init` monorepo; `apps/web` (Next.js 16 + TS + Tailwind, one
  service = UI+API+ORM); Drizzle schema = spec DDL (13 tables + 3 indexes),
  migration generated; Clerk auth (middleware-gated `/api/*` + `/dashboard`,
  public `/api/health`, `/api/me` find-or-creates app_user race-safely);
  landing + dashboard + sign-in/up pages; egress-honest privacy copy.
- Verified: typecheck, lint, production build (7 routes), 3 unit tests — all pass.

## Next action
C1-C5 done. **Start C6** — career Q&A chat (the last child spec):
- API: `POST /api/chat` — take a question, retrieve relevant entities/events via
  **Postgres full-text search** (NO embeddings in V1 — eng-review locked C6 to FTS),
  pass context to the cloud LLM, return an answer + citations (entity/event ids).
- UI: a chat page with citation chips linking to /projects/[id].
- Reuse the LLM adapter pattern from the worker (Groq/Anthropic/OpenAI + retry).
- Acceptance: "What projects used PL/SQL?" cites the right projects; an answer with
  no supporting data says so (no hallucination); citations link to entity pages.

THE PRODUCT IS NOW DEMOABLE END-TO-END: sign in → Dashboard → Generate device key →
`cd apps/agent && python -m vitae_agent backfill --root "D:\Catalyst::Company" --api http://localhost:3000 --key <key>`
→ `cd apps/worker && python -m vitae_worker run --secret <WORKER_SECRET>` (add --llm
+ GROQ_API_KEY for real reconstruction) → `/review` approve → **`/timeline` shows it**.

## Open items / known issues
- **ROTATE the Groq API key** pasted in chat (`gsk_...26dPr`). Security.
- **C1 not 100% run-verified end-to-end**: needs the local Postgres password
  (`DATABASE_URL`) + Clerk dev keys — only the user has these. Code/build/tests
  are green; the live migration + sign-in round-trip are the last mile.
- **No Docker on this machine** — using the local Postgres 18 server directly
  (running on :5432, password auth). Spec's "docker compose up" is replaced by
  `npm run db:migrate`.
- Spec says "14 tables"; the actual DDL defines **13** (spec typo). Schema = 13.
- Next 16 warns `middleware.ts` is deprecated in favor of `proxy.ts`; Clerk still
  uses `middleware.ts` and it works — revisit if Clerk updates guidance.
- PDF extraction misses CID-font PDFs (~34/114) in the spike.

## Backlog / standing fork
- **C2** agent → **C3** worker (Python lane): port spike logic; device-key auth;
  egress guard test (no full body, snippet ≤ cap). C3 reuses `reconstruct.py`.
- **C4** review queue → **C5** timeline → **C6** Q&A (web lane).
- Continued spike polish: incremental re-scan/persistence; more extractors.

## Key file / architecture map
- V1 plan: `V1_C1_PLAN.md` (env-adapted). Epic spec: `Vitae_V1_Spec.md` (C1–C6).
- Demo: `DEMO_KIT.md`.
- Web app: `apps/web/` — `db/schema.ts` (13 tables), `db/migrate.ts`,
  `drizzle/0000_init.sql`, `middleware.ts` (Clerk gate), `lib/user.ts`
  (resolveAppUser), `app/api/{health,me}/route.ts`, `app/dashboard/page.tsx`,
  `test/user.test.ts`. `.env.example` documents all vars.
- Agent/worker placeholders: `apps/agent/`, `apps/worker/` (README only; C2/C3).
- Spike (proven logic, ports into agent+worker): `spike-a/spike_a/`.
- Durable memory: `~/.claude/projects/d--Python/memory/vitae-product.md`.
