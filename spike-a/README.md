# Vitae — Spike A (Reconstruction Proof)

Prove the core bet before building the full product: *can scanning local files +
git, then clustering + an LLM, reconstruct a career accurately enough to wow a
domain expert?* Python stdlib only. Offline by default — nothing leaves the
machine unless you pass `--llm`.

## Run

```bash
# Offline mock reconstruction (no network, no key):
python3 -m spike_a run --root "D:\path\to\a\repo" --outdir out
# open out/timeline.html

# See EXACTLY what would be sent to a cloud LLM, without sending:
python3 -m spike_a run --root "D:\path\to\a\repo" --dry-run

# Real LLM reconstruction (needs a key):
set GROQ_API_KEY=...           # or ANTHROPIC_API_KEY / OPENAI_API_KEY
python3 -m spike_a run --root "D:\path" --root "D:\another" --llm --outdir out

# Multiple categories (Company / Freelance / Personal) in one timeline:
python3 -m spike_a run --root "D:\Work::Company" --root "D:\Side::Personal" --llm

# Collapse duplicate/version folders (e.g. proj, proj_v2, proj (1)):
python3 -m spike_a run --root "D:\path" --merge-versions          # auto-merge all
python3 -m spike_a run --root "D:\path" --review-merges           # approve each (prompts)

# Point at a messy CONTAINER and split it into real projects:
python3 -m spike_a run --root "D:\Catalyst" --depth 2             # 2 levels = a project

# Interactive review server: edit names/descriptions, Confirm/Hide,
# re-categorize, ADD manual projects (freelance/personal), search/filter.
# Edits persist to curation.json and survive re-scans.
python3 -m spike_a serve --projects out/projects.json             # http://127.0.0.1:8765
```

Optional model override: `set VITAE_LLM_MODEL=...`
(Groq default `llama-3.3-70b-versatile`; Anthropic default `claude-sonnet-4-6`).
Note: Groq sits behind Cloudflare — the client sends a User-Agent header to avoid
a 1010 block; rate limits are handled with retry/backoff.

## Tests

Stdlib `unittest`, no deps, no network, synthetic fixtures (never touches your
real files):

```bash
cd spike-a
PYTHONPATH=. python3 -m unittest discover -s tests
```

30 tests across redaction, Office/PDF extraction, scan+depth, clustering +
version-merge, curation (overrides/manual/persistence), and rendering.

## What it does

```
roots ─▶ scan (files + git history) ─▶ redact secrets/PII ─▶ signals.json
      ─▶ cluster (repo, top-folder)  ─▶ reconstruct (mock | llm) ─▶ projects.json
      ─▶ render ─▶ timeline.html
```

- **redact.py** — secret/PII scan runs on every snippet BEFORE it is stored or
  sent (AWS/GitHub/OpenAI keys, private keys, connection strings, JWTs, emails,
  long tokens; sensitive files like `.env`/`.pem` are never snippeted).
- **scan.py** — ignores dot/tooling/build dirs; uses real git commit dates per
  file; attaches each commit only to the folders it touched.
- **reconstruct.py** — mock = heuristic (offline, confidence 0.4); llm = sends
  derived, redacted signals to Anthropic/OpenAI for a structured project.
- **render.py** — minimal HTML timeline (low-confidence items flagged).

## Spike findings so far (against data_cleansing_tool)

1. Secret scan works: ~225 redactions before storage.
2. Tooling/dot folders pollute clustering — must be ignored (done).
3. File mtime is a bad date source; git commit dates are real (done).
4. **Folder ≠ project.** Heuristic folder clustering over-splits one project
   into its sub-folders (Services/App/Core/...). Accurate project boundaries
   need LLM semantic understanding — that's the next test and needs an API key.

## The accuracy bar (the actual test)

Define your real projects up front, then require: ≥70% of suggested projects map
cleanly to a real project, and NO suggestion merges two distinct real projects.
If the LLM mode can't hit that on your own data, the product doesn't work yet.
