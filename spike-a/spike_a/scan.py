"""Scan files + git history into derived signals.

A *signal* is derived metadata about activity — never a raw file. Text files
contribute a capped, redacted snippet; everything else is metadata only.

    roots ──▶ walk files ─────────┐
          └─▶ git history parse ──▶ per-file commit dates + commit→folders
                                    │
                                    ▼
                              signals.json (real dates, scoped commits)

v0.2: ignore dot/tooling dirs; use real git commit dates per file (not mtime);
attach each commit only to the top-level folders it touched.
"""

from __future__ import annotations

import json
import os
import subprocess
from collections import defaultdict
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path

from .extract import OFFICE_EXTS, extract_text
from .redact import is_sensitive_file, redact

IGNORE_DIRS = {
    "node_modules", "venv", "__pycache__", "dist", "build", "target",
    "vendor", "coverage", "bin", "obj", "site-packages",
}
# Tooling/scaffolding folders that are not "work projects".
IGNORE_NAMES_LOWER = {
    "agents", "gstack", "impeccable", "claude", "cursor", "logs",
}
TEXT_EXTS = {
    ".py", ".sql", ".js", ".ts", ".tsx", ".jsx", ".java", ".rb", ".go",
    ".rs", ".c", ".cpp", ".cs", ".php", ".sh", ".ps1", ".pls", ".pkb", ".pks",
    ".md", ".txt", ".yaml", ".yml", ".json", ".xml", ".html", ".css", ".r",
    ".ipynb", ".tf", ".toml", ".ini", ".cfg",
}
SNIPPET_CAP = 500
SNIPPET_HEAD_LINES = 40
MAX_COMMITS = 4000


@dataclass
class Signal:
    kind: str
    root: str
    repo: str
    path: str
    abspath: str         # absolute path so the UI can open the original file
    category: str        # Company | Freelance | Personal | ...
    cluster: str
    ext: str
    size: int
    when: str
    snippet: str
    redactions: int
    commit_hash: str
    author: str
    message: str
    folders: list[str]   # for commits: top-level folders touched


def _iso(ts: float) -> str:
    return datetime.fromtimestamp(ts, tz=timezone.utc).isoformat()


def _ignored_dir(name: str) -> bool:
    return (name.startswith(".") or name in IGNORE_DIRS
            or name.lower() in IGNORE_NAMES_LOWER)


def _cluster_for(rel: Path, depth: int = 1) -> str:
    parts = rel.parts
    if len(parts) <= 1:
        return "(root)"
    return "/".join(parts[:min(depth, len(parts) - 1)])


def _mostly_unreadable(text: str) -> bool:
    """True if the text is mostly non-printable — e.g. CID-font PDF extraction
    yields glyph-index garbage. We must not snippet (or egress) binary noise."""
    if not text:
        return False
    readable = sum(ch.isprintable() or ch in "\n\r\t " for ch in text)
    return readable / len(text) < 0.85


def _read_snippet(path: Path, ext: str, name: str) -> tuple[str, int]:
    if is_sensitive_file(name, ext):
        return "[SENSITIVE FILE — content withheld]", 0
    raw = ""
    if ext.lower() in OFFICE_EXTS:          # .docx / .xlsx / .pdf -> extraction
        raw = extract_text(path, ext) or ""
    elif ext.lower() in TEXT_EXTS:          # plain text / code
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


def git_history(root: Path) -> tuple[dict[str, list[str]], list[dict]]:
    """Return (path -> [commit ISO dates], commits[]).

    commits[] = {hash, when, author, message(redacted), folders:set-of-top-dirs}.
    One `git log --name-only` pass; cheap and gives real dates + co-change info.
    """
    if not (root / ".git").exists():
        return {}, []
    sep = "\x1f"
    rec = "\x1e"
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
        paths = [ln for ln in lines[1:] if ln.strip()]
        folders = set()
        for p in paths:
            top = p.split("/")[0] if "/" in p else "(root)"
            if not _ignored_dir(top):
                folders.add(top)
            file_dates[p].append(when)
        commits.append({
            "hash": h, "when": when, "author": author,
            "message": redact(subject).text, "folders": sorted(folders),
        })
    return file_dates, commits


def iter_file_signals(root: Path, label: str, category: str,
                      file_dates: dict[str, list[str]], depth: int = 1) -> list[Signal]:
    signals: list[Signal] = []
    repo = root.name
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
            rel_posix = rel.as_posix()
            ext = fp.suffix
            snippet, red = _read_snippet(fp, ext, fn)
            dates = file_dates.get(rel_posix)
            when = max(dates) if dates else _iso(st.st_mtime)
            signals.append(Signal(
                kind="file", root=label, repo=repo, path=str(rel),
                abspath=str(fp), category=category,
                cluster=_cluster_for(rel, depth), ext=ext, size=st.st_size,
                when=when, snippet=snippet, redactions=red,
                commit_hash="", author="", message="", folders=[],
            ))
    return signals


def commit_signals(root: Path, label: str, category: str,
                   commits: list[dict]) -> list[Signal]:
    out: list[Signal] = []
    for c in commits:
        if not c["folders"]:
            continue
        out.append(Signal(
            kind="commit", root=label, repo=root.name, path="",
            abspath="", category=category,
            cluster="(git)", ext="", size=0, when=c["when"], snippet="",
            redactions=0, commit_hash=c["hash"], author=c["author"],
            message=c["message"], folders=c["folders"],
        ))
    return out


def scan(roots: list[tuple[str, str]], depth: int = 1) -> list[dict]:
    """roots = list of (path, category). depth = how many path levels define a
    project (1 = top folder; 2 = split a container into its subfolders)."""
    all_signals: list[Signal] = []
    for r, category in roots:
        root = Path(r).expanduser().resolve()
        if not root.exists():
            print(f"  ! skip (not found): {root}")
            continue
        label = root.name
        file_dates, commits = git_history(root)
        files = iter_file_signals(root, label, category, file_dates, depth)
        cs = commit_signals(root, label, category, commits)
        print(f"  [{category}] {label}: {len(files)} files, {len(cs)} commits")
        all_signals.extend(files)
        all_signals.extend(cs)
    return [asdict(s) for s in all_signals]


def write_signals(signals: list[dict], out_path: str) -> None:
    Path(out_path).write_text(json.dumps(signals, indent=2), encoding="utf-8")
    total_red = sum(s["redactions"] for s in signals)
    print(f"  wrote {len(signals)} signals -> {out_path} "
          f"({total_red} secrets/PII redacted before storage)")
