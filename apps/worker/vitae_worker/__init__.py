"""Vitae understanding worker (C3).

Pulls unprocessed signals from the web API, clusters them, reconstructs each
cluster into a proposed project (mock or cloud LLM), writes suggestion rows, and
marks the signals processed. Runs as a loop/worker, not an HTTP endpoint
(eng-review D1: a large backfill would time out over HTTP).

Stdlib-only; reuses the proven reconstruct.py vendored from the spike.
"""

__version__ = "0.1.0"
