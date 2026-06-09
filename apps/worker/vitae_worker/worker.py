"""Understanding orchestration: signals -> clusters -> suggestions.

    fetch unprocessed ─▶ group by user ─▶ map to cluster shape ─▶ cluster()
        ─▶ per cluster: reconstruct (mock|llm) + breakdown + evidence
        ─▶ POST suggestions + mark those signals processed
"""

from __future__ import annotations

from collections import defaultdict

from . import reconstruct as rec
from .client import WorkerClient

# Must match the agent + server egress cap (apps/web/lib/egress.ts).
SNIPPET_CAP = 500
FORBIDDEN_KEYS = {"content", "body", "raw", "full", "filebytes", "bytes"}


def to_cluster_signal(db_sig: dict) -> dict | None:
    """Map a stored DB signal back into the shape reconstruct.cluster expects."""
    payload = db_sig.get("payload") or {}
    sid = db_sig.get("id")
    when = payload.get("when") or db_sig.get("capturedAt") or ""
    if db_sig.get("kind") == "file_touch":
        return {
            "id": sid, "kind": "file",
            "repo": payload.get("repo", "?"),
            "cluster": payload.get("cluster", "(root)"),
            "category": payload.get("category", "Company"),
            "path": payload.get("rel_path", ""),
            "abspath": db_sig.get("sourcePath") or "",
            "ext": payload.get("ext", ""),
            "when": when, "snippet": payload.get("snippet", ""), "folders": [],
        }
    if db_sig.get("kind") == "git_commit":
        return {
            "id": sid, "kind": "commit",
            "repo": payload.get("repo", "?"),
            "cluster": "(git)",
            "category": payload.get("category", "Company"),
            "when": when, "commit_hash": payload.get("commit_hash", ""),
            "author": payload.get("author", ""), "message": payload.get("message", ""),
            "folders": payload.get("folders", []),
            "path": "", "abspath": "", "ext": "", "snippet": "",
        }
    return None


def assert_payload_safe(payload: dict) -> None:
    """Defense-in-depth egress guard on the OUTBOUND LLM payload: no oversized
    snippet, no raw-body field. Raises if a payload would leak."""
    for key in payload:
        if key.lower() in FORBIDDEN_KEYS:
            raise ValueError(f"egress: forbidden field {key} in LLM payload")
    for f in payload.get("sample_files", []):
        snip = f.get("snippet", "") or ""
        if len(snip) > SNIPPET_CAP:
            raise ValueError(f"egress: snippet {len(snip)} > cap {SNIPPET_CAP}")


def cluster_signal_ids(cluster_obj: dict) -> list[str]:
    ids = [f["id"] for f in cluster_obj["files"] if f.get("id")]
    ids += [c["id"] for c in cluster_obj["commits"] if c.get("id")]
    return ids


def _project_to_suggestion(project: dict, signal_ids: list[str]) -> dict:
    evidence = dict(project.get("evidence") or {})
    evidence["signal_ids"] = signal_ids
    proposed = {
        "name": project.get("name", ""),
        "description": project.get("description", ""),
        "category": project.get("category", "Company"),
        "skills": project.get("skills", []),
        "date_start": project.get("date_start", ""),
        "date_end": project.get("date_end", ""),
        "pid": project.get("pid", ""),
        "versions": project.get("versions", []),
        "breakdown": project.get("breakdown", []),
        "method": project.get("method", ""),
    }
    return {
        "kind": "project",
        "proposed": proposed,
        "evidence": evidence,
        "confidence": float(project.get("confidence", 0.0) or 0.0),
    }


def build_suggestions_for_user(db_signals: list[dict], use_llm: bool,
                               dry_run: bool, merge: bool,
                               rollup: bool = True) -> list[dict]:
    """Cluster + reconstruct one user's signals into suggestion dicts."""
    mapped = [m for m in (to_cluster_signal(s) for s in db_signals) if m]
    clusters = rec.cluster(mapped)
    if merge:
        clusters = rec.merge_version_clusters(clusters)
    if rollup:
        clusters = rec.rollup_to_toplevel(clusters)

    suggestions: list[dict] = []
    for c in clusters:
        payload = rec.build_llm_payload(c)
        assert_payload_safe(payload)  # never send a raw body / oversized snippet
        if dry_run:
            continue
        project = rec.llm_reconstruct(c) if use_llm else rec.mock_reconstruct(c)
        project["category"] = c.get("category", "Company")
        project["versions"] = c.get("versions", [])
        project["pid"] = f"{project['category']}::{rec._norm_name(c['name'])}"
        project["breakdown"] = rec.build_breakdown(c)
        suggestions.append(_project_to_suggestion(project, cluster_signal_ids(c)))
    return suggestions


def run_once(client: WorkerClient, use_llm: bool = False, dry_run: bool = False,
             merge: bool = True, rollup: bool = True, limit: int = 1000) -> dict:
    """One pass: fetch unprocessed signals, produce suggestions per user, post back."""
    signals = client.fetch_unprocessed(limit=limit)
    by_user: dict[str, list[dict]] = defaultdict(list)
    for s in signals:
        by_user[s["userId"]].append(s)

    print(f"Fetched {len(signals)} unprocessed signals across {len(by_user)} user(s).")
    totals = {"users": 0, "suggestions": 0, "processed": 0}
    for user_id, user_sigs in by_user.items():
        suggestions = build_suggestions_for_user(user_sigs, use_llm, dry_run, merge, rollup)
        print(f"  {user_id}: {len(user_sigs)} signals -> {len(suggestions)} suggestion(s)"
              + (" [dry-run]" if dry_run else ""))
        if dry_run:
            continue
        processed_ids = [s["id"] for s in user_sigs]
        res = client.post_suggestions(user_id, suggestions, processed_ids)
        totals["users"] += 1
        totals["suggestions"] += res.get("suggestionsInserted", 0)
        totals["processed"] += res.get("signalsProcessed", 0)
    return totals
