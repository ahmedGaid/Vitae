▶ Resume with `/vitae-resume`

# Vitae — Next Session

## Run
```bat
:: Production server. Currently RUNNING (relaunched detached this session, PID may
:: change). Open http://localhost:3000 and sign in.
D:\Personal\Projects\Vitae\run-vitae.cmd      :: only when nothing is running

:: Dev (hot reload) instead:
cd D:\Personal\Projects\Vitae\apps\web && npm run dev   :: http://localhost:3000

:: Gate (all green): typecheck · lint · 113 web tests · prod build
cd D:\Personal\Projects\Vitae\apps\web
npm run typecheck && npm run lint && npm test && npm run build
```
RUNNING NOTES: a server started by the assistant in a shell dies at turn end; the
durable launch is WMI `Win32_Process.Create` (used this session) or the user's
`run-vitae.cmd`. "ERR_CONNECTION_REFUSED" = no server. **If `run-vitae.cmd` fails to
open, a zombie node is holding :3000** — kill it (`Get-NetTCPConnection -LocalPort
3000`), then relaunch. `next build` fetches Google fonts → needs network (sandbox-off).

## Current status
**Canonical product vision LOCKED** (user-supplied 2026-06-09 → rewritten into
`PRODUCT.md`: Vitae = Career Operating System / Professional Memory Platform;
**evidence is the primary object**; dual desktop(local)+web architecture; full feature
map). V1 (C1–C6) + Phase 0 (Ask) + Phase 1 (CV) + local-first curation loop + **all 4
north-star pillars** shipped & green. Loop: capture/import → understand → review →
timeline → evidence → graph → ask → CV. **113 web tests**, prod build clean.

## Completed this session
- **Canonical vision → `PRODUCT.md`** (Feature map + Architecture; "Opportunity Radar
  out of scope" SUPERSEDED — now on roadmap as Opportunity Matching).
- **Pillar 1 — Evidence Engine + skill confidence:** `lib/confidence.ts` (pure
  `skillConfidence`→high/med/low + traceable reason), `lib/evidence-engine.ts`
  (`computeEvidenceOverview`/`assembleEvidenceOverview`), `/evidence` + `/skills` pages,
  `GET /api/evidence`+`/api/skills`, `components/bw/ConfidenceBar`. NO migration.
- **Pillar 2 — Timeline filters:** Type/Project/Company/Skill/From/To on `/timeline`;
  `lib/timeline.ts` + `/api/timeline` (company/skill match via linked project) +
  new `/api/timeline/facets`.
- **Pillar 3 — Project Evidence Graph:** `lib/graph.ts` (pure radial layout),
  `/projects/[id]/graph` + `EvidenceGraphView.tsx` (SVG, no graph lib), "Graph" header link.
- **Pillar 4 — Connectors:** new `connection` table (migration `0005` GENERATED, **NOT
  applied**), `lib/connectors.ts` (PROVIDERS + GitHub signal normalizers),
  `lib/github.ts` (PAT verify + repo/commit fetch), `/api/connections` (GET/POST),
  `[id]` DELETE, `[id]/sync` POST, `/connections` page. GitHub live (PAT); others stubbed.
- Nav gained **Evidence** + **Connections**; dashboard explore gained Connect/Evidence.
- **VERIFIED** (live server + real DB, Clerk wrapper bypassed): all new routes serve +
  gate (401) + pages redirect (307); real evidence overview/skills/graph/facets compute
  correctly on live data. **Server fix:** killed a zombie node squatting :3000, relaunched.

## Next action
1. **`cd apps/web && npm run db:migrate`** — applies migration `0005`, creates the
   `connection` table. Until then `/connections` data 500s (page loads, fetch fails).
   (Gated command — assistant held back; user runs it.)
2. Then try the **GitHub connector** end-to-end: `/connections` → paste a read-only PAT
   → Connect → Sync → run worker → `/review`. (Live GitHub I/O NOT yet driven by anyone.)
3. Optionally wire a **free `GROQ_API_KEY`** into `apps/web/.env.local` → lights up CV
   prose + chat written answers (both degrade gracefully without it).

## Open items / known issues
- **Migration 0005 not applied** → Connections blank/500 until `db:migrate`.
- **No LLM key wired** — CV prose + chat answers sleep until `GROQ_API_KEY` lands.
- **Confidence barely discriminates when one project dominates** — both real projects
  feed the same skills and one has 994 signals, so nearly every skill scores ~0.84–0.89
  "high". Consider log-scaling or capping a single project's weight contribution.
- **Skill-count mismatch across pages** — `/skills` (link-based) shows 8, timeline skill
  filter (table-based) shows 9 (one skill has no project_skill link). Consistent per page.
- **ROTATE** burned Groq + chat-pasted Clerk secrets (hygiene; long outstanding).
- GitHub PAT stored plaintext in `connection.accessToken` (local-first, flagged in UI).
- Authed rendered UI not browser-verified (Clerk wall headless) — user can now.

## Backlog / standing fork
- One-click **GitHub → worker → review** (sync currently only inserts signals).
- Real **OAuth** for Drive/OneDrive/Dropbox/Notion/Gmail/Outlook (registry stubs today).
- Phase 1d: CV PDF export, saved CVs per role, achievement capture (`achievement` unused),
  JD-targeted FTS ranking. Phase 2: real aggregate/temporal queries (still FTS).
- Validate core on real data + consultant demo (`DEMO_KIT.md`, needs name+date).
- Agent `--watch`; people/document extraction at approve; CID-font PDF text.

## Key file / architecture map
- Vision/strategy: `PRODUCT.md` (canonical), `STRATEGY.md`, `PHASE1_CV_PLAN.md`. Specs:
  `Vitae_V1_Spec.md`. Demo: `DEMO_KIT.md`. Memory: `~/.claude/projects/d--Python/memory/vitae-product.md`.
- Web (apps/web): `db/schema.ts` (**17 tables**: +connection), `drizzle/0000..0005_*.sql`
  (**0005 pending apply**), `proxy.ts` (Clerk gate). Libs: user, devicekey, egress,
  workerauth, suggestion, approve, project, timeline, chat, retrieval, llm, evidence,
  cv, cv-build, **confidence**, **evidence-engine**, **graph**, **connectors**, **github**,
  files, filetree, scan, vocabulary. APIs `app/api/`: health, me, devices, signals,
  internal/*, suggestions, timeline(+/facets), projects(+/[id] +/from-folder +/[id]/{git,
  reorg,unlink}), fs/browse, file, chat, cv, settings(+/vocabulary), **evidence**,
  **skills**, **connections**(+/[id] +/[id]/sync). UI: /dashboard, /review, /timeline,
  /projects/[id](+/edit +/graph), /projects/import, /chat, /cv, /settings, **/evidence**,
  **/skills**, **/connections**. Tests: `test/*.test.ts` (113) + verify-c{4,5,6}.ts + verify-cv.ts.
- Agent (apps/agent): redact, extract, scanner, uploader. Worker (apps/worker): reconstruct
  (LLM + rollup_to_toplevel), client, worker. Spike: `spike-a/`.
