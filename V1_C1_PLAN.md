# Vitae V1 — C1 Implementation Plan (Scaffold + Schema + Auth)

Re-opened from `Vitae_V1_Spec.md` C1, adapted to the **actual** build environment
on this machine (checked 2026-06-06) and the eng-review-revised architecture
(one web service, not FastAPI).

## Environment reality (changes two spec assumptions)

| Spec assumed | Reality here | Adaptation |
|--------------|--------------|------------|
| Docker Compose for Postgres | **No Docker**; Postgres **18.3 server running on :5432** | Use the local Postgres directly. Create a `vitae` DB. No compose file. |
| FastAPI + SQLAlchemy + Alembic | (superseded by eng-review) | **One Next.js service** owns UI+API+ORM. **Drizzle** ORM + drizzle-kit migrations (SQL-first, mirrors the spec DDL). No Python web backend. |
| Prisma or Drizzle | — | **Drizzle** chosen: SQL-first, lightweight, types match the DDL 1:1, easy raw-SQL migration. |
| Clerk | needs a Clerk app (user-provided keys) | Wire the code; keys go in `.env.local` (documented in `.env.example`). |

Tooling present: node 24.15, npm 11.12, python3 3.14, psql 18.3, git 2.54.

## Target repo layout (monorepo at Vitae root)

```
Vitae/
  apps/
    web/            # Next.js (App Router, TS, Tailwind) — UI + API routes + Drizzle  ← C1
      app/
        api/health/route.ts     # public liveness
        api/me/route.ts         # authed; auto-creates app_user
        dashboard/page.tsx      # Clerk-protected shell
        layout.tsx, page.tsx
      db/
        schema.ts               # Drizzle schema = the 14 tables
        index.ts                # db client (postgres-js)
        migrate.ts              # apply migrations
      middleware.ts             # Clerk route protection
      drizzle.config.ts
      .env.example
    agent/          # Python CLI — C2 (placeholder in C1)
    worker/         # Python understanding worker — C3 (placeholder in C1)
  spike-a/          # proven reconstruction logic (reference / to be ported into worker)
  *.md, image       # specs, plans, demo kit
```

## C1 steps

1. `git init` at Vitae root; `.gitignore` (node_modules, .next, .env*, __pycache__, out/, *.json build artifacts); root README describing the monorepo.
2. `apps/web` via create-next-app (TS, Tailwind, App Router, no src dir, import alias `@/*`).
3. Drizzle: `db/schema.ts` for all 14 tables (app_user, company, role, project, skill, person, achievement, document, project_skill, project_person, event, signal, suggestion + indexes). `drizzle.config.ts`, `db/index.ts` (postgres-js client), npm scripts `db:generate` / `db:migrate`.
4. Clerk: `@clerk/nextjs`, `<ClerkProvider>` in layout, `middleware.ts` protecting `/dashboard` + `/api/*` (except `/api/health`), `.env.example`.
5. `/api/health` → `{ok:true}` (public). `/api/me` → resolves Clerk userId, upserts `app_user`, returns the row (401 if unauthed). `/dashboard` protected shell.
6. Verify (see below).

## Acceptance criteria (from spec C1, adapted)

1. ~~`docker compose up`~~ → **local Postgres**: `npm run db:migrate` creates all 14 tables in the `vitae` DB. *(verifiable once DATABASE_URL password is set)*
2. Signed-in user `GET /api/me` → their `app_user` row (auto-created first call). *(needs Clerk keys)*
3. Unauthenticated `GET /api/*` (except health) → 401. *(verifiable via middleware test)*
4. Next.js renders a protected dashboard behind Clerk sign-in. *(needs Clerk keys)*
5. Tests: unit (user-resolve upsert logic), integration (migration creates schema, /me round-trip).

## What needs the user (can't be faked offline)

- **DATABASE_URL** — local Postgres password for the `postgres` role (or a dedicated `vitae` role). Needed to actually run the migration.
- **Clerk keys** — create a Clerk app (free dev): `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` + `CLERK_SECRET_KEY`. Needed to sign in and exercise `/api/me` live.

Everything else (scaffold, schema, code, build/typecheck) is built and verified
without those. The two secrets are the last-mile to run it end-to-end.

## Out of C1 (later children)

- C2 = the Python agent (real file/git scan → signal upload). The proven scan/
  redact/extract logic in `spike-a/` ports here.
- C3 = the worker (signals → LLM → suggestions). The proven reconstruct logic in
  `spike-a/` ports here.
