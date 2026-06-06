# Vitae Understanding Worker (C3)

Turns captured signals into **project suggestions**. Pulls unprocessed signals
from the web API, clusters them (repo/folder), reconstructs each cluster into a
proposed project (offline mock or cloud LLM), writes `suggestion` rows, and marks
the signals processed — all idempotently. Runs as a loop/worker, **not** an HTTP
endpoint (a large backfill would time out — eng-review D1).

Stdlib-only; reuses the proven `reconstruct.py` vendored from the spike
(clustering, version-merge, LLM adapters with retry, the accuracy-bar-passing prompt).

## Setup

The worker authenticates to the web app with a shared secret. Set the same
`WORKER_SECRET` in `apps/web/.env.local` and pass it to the worker.

## Run

```bash
cd apps/worker

# offline mock (no LLM key needed — proves the pipeline):
python3 -m vitae_worker run --api http://localhost:3000 --secret <WORKER_SECRET>

# with the cloud LLM (needs GROQ_API_KEY / ANTHROPIC_API_KEY / OPENAI_API_KEY):
GROQ_API_KEY=... python3 -m vitae_worker run --llm --secret <WORKER_SECRET>

# keep polling:
python3 -m vitae_worker loop --interval 30 --secret <WORKER_SECRET>

# inspect the EXACT payloads that would go to the LLM, send/write nothing:
python3 -m vitae_worker run --dry-run --secret <WORKER_SECRET>
```

## Egress

Before any cluster goes to the LLM, `assert_payload_safe()` rejects oversized
snippets (> 500 chars) or raw-body fields — defense-in-depth on top of the
agent's redaction and the server's ingest guard. Dates are taken from
filesystem/git, never trusted from the LLM.

## Pipeline

```
GET /api/internal/signals (unprocessed)
  ─▶ group by user ─▶ map to cluster shape ─▶ reconstruct.cluster()
  ─▶ per cluster: mock|llm reconstruct + breakdown + evidence(signal_ids)
  ─▶ POST /api/internal/suggestions  (insert suggestions + mark processed, one txn)
```

## Modules

- `reconstruct.py` — vendored proven logic (cluster/merge/reconstruct/LLM adapters).
- `client.py` — urllib client for the internal worker endpoints (x-worker-secret).
- `worker.py` — mapping + orchestration + egress assertion.
- `__main__.py` — CLI (`run`, `loop`).

## Tests

```bash
cd apps/worker
python3 -m unittest discover -s tests
```

Covers signal→cluster mapping, the egress assertion, and cluster→suggestion
build (with evidence signal-id linkage). Next: suggestion idempotency by `pid`
(currently the processed-flag prevents reprocessing).
