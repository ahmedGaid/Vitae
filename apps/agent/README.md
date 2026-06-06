# Vitae Desktop Agent (C2)

Python CLI that scans configured folders + git repos into **derived** signals
(metadata + a capped, secret-scrubbed snippet — never a raw file body) and uploads
them to the Vitae web API, authenticated with a device key (Bearer). Stdlib-only.

## Setup

1. In the web app, sign in → **Dashboard → Generate device key**. Copy the token
   (`vitae_dk_...`) — it's shown once.
2. Make sure the web app is running (`cd ../web && npm run dev` → http://localhost:3000).

## Run a backfill

```bash
cd apps/agent

# scan one or more roots; ::Category is optional (default Company)
python3 -m vitae_agent backfill \
  --root "D:\Catalyst::Company" \
  --root "D:\Personal\Projects::Personal" \
  --api http://localhost:3000 \
  --key vitae_dk_xxxxx          # or set VITAE_DEVICE_KEY

# inspect EXACTLY what would leave the device, without uploading:
python3 -m vitae_agent backfill --root "D:\Catalyst" --dry-run
```

Re-running is **idempotent** — unchanged files are skipped (deduped per user); a
changed file (new size/date) produces a fresh signal.

## What it sends (egress contract)

Each signal is derived metadata only:

- `file_touch`: name, ext, size, repo, category, cluster, rel_path, when, and a
  **≤500-char, secret-redacted snippet**. Sensitive files (`.env`, `.pem`, …) are
  never read.
- `git_commit`: repo, commit hash, author, redacted subject, touched folders, when.

Raw file bodies, full diffs, and document bodies **never leave the machine**. The
server enforces this too: `apps/web/lib/egress.ts` rejects any oversized snippet
or raw-body field with HTTP 422.

## Modules

- `redact.py` / `extract.py` — vendored from `spike-a` (secret scrub; Office/PDF text).
- `scanner.py` — file + git walk → API-ready signal dicts (snippet cap, dedupe key).
- `uploader.py` — batched urllib POST with Bearer auth + retry/backoff.
- `__main__.py` — CLI (`backfill`).

## Tests

```bash
cd apps/agent
python3 -m unittest discover -s tests
```

Covers snippet capping, secret redaction, sensitive-file withholding, and dedupe
stability. (`--watch` mode for live file changes is the next increment.)
