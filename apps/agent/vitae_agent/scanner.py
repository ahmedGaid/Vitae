"""Scan files + git history into DERIVED signal dicts ready for POST /api/signals.

A signal is metadata about activity, never a raw file. Text/Office files
contribute a capped, redacted snippet; everything else is metadata only. Each
signal carries a stable dedupe_key so re-running a backfill is idempotent.

    roots ─▶ walk files ──────────┐
          └▶ git log parse ───────▶ derived signals (snippet ≤ SNIPPET_CAP,
                                     secrets redacted, dedupe_key per item)
"""

from __future__ import annotations

import hashlib
import os
import subprocess
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

from .extract import OFFICE_EXTS, extract_text
from .redact import is_sensitive_file, redact

# MUST match the server egress guard (apps/web/lib/egress.ts SNIPPET_CAP).
SNIPPET_CAP = 500
SNIPPET_HEAD_LINES = 40
MAX_COMMITS = 4000

IGNORE_DIRS = {
    "node_modules", "venv", "__pycache__", "dist", "build", "target",
    "vendor", "coverage", "bin", "obj", "site-packages", ".next",
}
IGNORE_NAMES_LOWER = {"agents", "gstack", "impeccable", "claude", "cursor", "logs"}
TEXT_EXTS = {
    ".py", ".sql", ".js", ".ts", ".tsx", ".jsx", ".java", ".rb", ".go",
    ".rs", ".c", ".cpp", ".cs", ".php", ".sh", ".ps1", ".pls", ".pkb", ".pks",
    ".md", ".txt", ".yaml", ".yml", ".json", ".xml", ".html", ".css", ".r",
    ".ipynb", ".tf", ".toml", ".ini", ".cfg",
}


def _iso(ts: float) -> str:
    return datetime.fromtimestamp(ts, tz=timezone.utc).isoformat()


def _ignored_dir(name: str) -> bool:
    return (name.startswith(".") or name in IGNORE_DIRS
            or name.lower() in IGNORE_NAMES_LOWER)


def _cluster_for(rel: Path, depth: int) -> str:
    parts = rel.parts
    if len(parts) <= 1:
        return "(root)"
    return "/".join(parts[: min(depth, len(parts) - 1)])


def _dedupe(*parts: str) -> str:
    return hashlib.sha256("\x1f".join(parts).encode("utf-8")).hexdigest()[:40]


def _mostly_unreadable(text: str) -> bool:
    """True if the text is mostly non-printable — e.g. CID-font PDF extraction
    yields glyph-index garbage. We must not snippet (or egress) binary noise."""
    if not text:
        return False
    readable = sum(ch.isprintable() or ch in "\n\r\t " for ch in text)
    return readable / len(text) < 0.85


def read_snippet(path: Path, ext: str, name: str) -> tuple[str, int]:
    """Capped, redacted snippet. Returns (snippet, redaction_count).

    Sensitive files are never read. The cap is enforced HERE so a raw body can
    never enter a payload."""
    if is_sensitive_file(name, ext):
        return "[SENSITIVE FILE — content withheld]", 0
    raw = ""
    if ext.lower() in OFFICE_EXTS:
        raw = extract_text(path, ext) or ""
    elif ext.lower() in TEXT_EXTS:
        try:
            with path.open("r", encoding="utf-8", errors="ignore") as fh:
                raw = "".join(fh.readline() for _ in range(SNIPPET_HEAD_LINES))
        except (OSError, ValueError):
            return "", 0
    else:
        return "", 0
    if _mostly_unreadable(raw):
        return "[UNREADABLE — snippet withheld]", 0
    result = redact(raw[: SNIPPET_CAP * 2])
    return result.text[:SNIPPET_CAP], result.total


def _git_history(root: Path) -> tuple[dict[str, list[str]], list[dict]]:
    if not (root / ".git").exists():
        return {}, []
    sep, rec = "\x1f", "\x1e"
    fmt = f"{rec}%H{sep}%aI{sep}%an{sep}%s"
    try:
        out = subprocess.run(
            ["git", "-C", str(root), "log", "--no-merges", "--name-only",
             f"--pretty=format:{fmt}", "-n", str(MAX_COMMITS)],
            capture_output=True, text=True, encoding="utf-8", errors="ignore",
            timeout=120,
        )
    except (OSError, subprocess.TimeoutExpired):
        return {}, []
    if out.returncode != 0:
        return {}, []

    file_dates: dict[str, list[str]] = defaultdict(list)
    commits: list[dict] = []
    for block in out.stdout.split(rec):
        block = block.strip("\n")
        if not block:
            continue
        lines = block.split("\n")
        header = lines[0].split(sep)
        if len(header) != 4:
            continue
        h, when, author, subject = header
        folders = set()
        for p in (ln for ln in lines[1:] if ln.strip()):
            top = p.split("/")[0] if "/" in p else "(root)"
            if not _ignored_dir(top):
                folders.add(top)
            file_dates[p].append(when)
        commits.append({
            "hash": h, "when": when, "author": author,
            "message": redact(subject).text, "folders": sorted(folders),
        })
    return file_dates, commits


def scan_root(path: str, category: str, depth: int = 1) -> tuple[list[dict], int]:
    """Scan one root into signal dicts. Returns (signals, total_redactions)."""
    root = Path(path).expanduser().resolve()
    if not root.exists():
        return [], 0
    repo = root.name
    file_dates, commits = _git_history(root)
    signals: list[dict] = []
    redactions = 0

    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if not _ignored_dir(d)]
        d = Path(dirpath)
        for fn in filenames:
            fp = d / fn
            try:
                st = fp.stat()
            except OSError:
                continue
            rel = fp.relative_to(root)
            ext = fp.suffix
            snippet, red = read_snippet(fp, ext, fn)
            redactions += red
            dates = file_dates.get(rel.as_posix())
            when = max(dates) if dates else _iso(st.st_mtime)
            abspath = str(fp)
            signals.append({
                "kind": "file_touch",
                "source_path": abspath,
                "captured_at": when,
                # changes to size/when produce a new signal; identical re-scan dedupes.
                "dedupe_key": _dedupe("file", abspath, str(st.st_size), when),
                "payload": {
                    "name": fn,
                    "ext": ext,
                    "size": st.st_size,
                    "repo": repo,
                    "category": category,
                    "cluster": _cluster_for(rel, depth),
                    "rel_path": rel.as_posix(),
                    "when": when,
                    "snippet": snippet,
                    "redactions": red,
                },
            })

    for c in commits:
        if not c["folders"]:
            continue
        signals.append({
            "kind": "git_commit",
            "source_path": str(root),
            "captured_at": c["when"],
            "dedupe_key": _dedupe("commit", str(root), c["hash"]),
            "payload": {
                "repo": repo,
                "category": category,
                "commit_hash": c["hash"],
                "author": c["author"],
                "message": c["message"],
                "folders": c["folders"],
                "when": c["when"],
            },
        })
    return signals, redactions


def scan(roots: list[tuple[str, str]], depth: int = 1) -> tuple[list[dict], int]:
    """roots = [(path, category)]. Returns (all_signals, total_redactions)."""
    all_signals: list[dict] = []
    total_red = 0
    for path, category in roots:
        sigs, red = scan_root(path, category, depth)
        print(f"  [{category}] {Path(path).name}: {len(sigs)} signals, {red} redacted")
        all_signals.extend(sigs)
        total_red += red
    return all_signals, total_red
