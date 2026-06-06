▶ Resume with `/vitae-resume`

# Vitae — Next Session

## Run
```bash
cd D:\Personal\Projects\Vitae\spike-a

# Reconstruct projects from real folders (real LLM):
set GROQ_API_KEY=...          # ROTATE the old key — it was pasted in chat
python3 -m spike_a run --root "D:\Catalyst::Company" --root "D:\Personal\Projects::Personal" --depth 2 --llm --outdir out

# Interactive review UI (edit / confirm / hide / add / search), persists to curation.json:
python3 -m spike_a serve --projects out/projects.json    # http://127.0.0.1:8765

# Tests:
PYTHONPATH=. python3 -m unittest discover -s tests       # 30 tests, all pass
```

## Current status
Spike A is a tested, demo-ready miniature of the full V1 core (capture → understand
→ redact → curate → navigate → persist). Core product bet VALIDATED on real client
data. Full durable V1 (C1-C6: Postgres/agent/accounts) is DEFERRED behind a real
consultant demo.

## Completed this session
- Built `/vitae-resume` command + this state file (cheap session resume, mirrors `/dct-resume`).
- (Prior) 30-test stdlib unittest suite, all passing; manual-add + search/filter + `--depth` clustering.

## Next action
Decide the fork (see below). Recommended: **demo the spike to one real consultant**
before investing in durable V1. The spike is polished enough to show.

## Open items / known issues
- **ROTATE the Groq API key** that was pasted in chat (`gsk_...26dPr`). Security.
- PDF extraction misses CID-font PDFs (~34/114); filenames-only still reconstructs.
- No git repo in `D:\Personal\Projects\Vitae` yet (no version control on the spec/spike).

## Backlog / standing fork
1. **Demo to one consultant** (office-hours validation assignment) ← recommended next.
2. **Graduate to durable V1** — re-open `Vitae_V1_Spec.md` C1 (scaffold+schema+auth),
   reuse proven spike logic. Multi-session effort; plan it properly first.
3. Continued polish: incremental re-scan/persistence, embeddings for Q&A, more extractors.

## Key file / architecture map
- Specs/plan: `Vitae_V1_Spec.md` (APPROVED C1-C6), `Vitae_OfficeHours_Design_2026-06-06.md`,
  `Vitae_Master_Build_Plan_v2.md`.
- Spike package: `spike-a/spike_a/` — scan.py, redact.py, extract.py, reconstruct.py,
  curation.py, render.py, serve.py, __main__.py (argparse: scan/reconstruct/run/serve).
- Tests: `spike-a/tests/` (fixtures.py + 6 test_*.py).
- Durable memory: `~/.claude/projects/d--Python/memory/vitae-product.md` (auto-loaded).
