# Vitae Understanding Worker (C3 — not yet built)

Python background worker that pulls **unprocessed** signals off the Postgres queue
(`signal.processed = false`), clusters them (repo/folder/time), sends derived,
secret-scrubbed data to a cloud LLM, and writes `suggestion` rows (proposed
project/events/skills + confidence + evidence). Marks signals processed.

Runs as a loop/worker, **not** a synchronous HTTP endpoint (a large backfill would
time out — eng-review D1).

**Reuses the proven spike logic** in `../../spike-a/spike_a/`:
- `reconstruct.py` — clustering, version-merge, LLM adapters (Groq/Anthropic/
  OpenAI) with retry/backoff, `build_llm_payload` (the egress contract).
- `redact.py` — egress guard (no full bodies; secrets scrubbed; snippet cap).

C3 depends on C1 (schema + DB) and C2 (signals to chew on). Placeholder until then.
