# Vitae Desktop Agent (C2 — not yet built)

Python CLI/daemon that scans configured folders + git repos, builds **derived**
signal records (metadata + capped, secret-scrubbed snippet — never raw bodies),
and uploads them to the web API with a hashed device API key (Bearer).

Modes: `--backfill` (one-time historical scan) and `--watch` (ongoing).

**Reuses the proven spike logic** in `../../spike-a/spike_a/`:
- `scan.py` — file + git walk, ignore globs, git commit dates.
- `redact.py` — secret/PII scrub before egress (the NDA-critical guard).
- `extract.py` — Office/PDF text extraction for snippets.

C2 builds on the C1 API contract (`POST /api/signals`, device-key auth). Until
C1's API exists, this is a placeholder.
