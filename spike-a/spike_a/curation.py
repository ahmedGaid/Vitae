"""User curation, persisted to curation.json.

The reconstruction is the AI's proposal; curation is the human's layer on top:
  - overrides[pid] = {name?, description?, category?, status?}  (edits to AI projects)
  - manual[]       = full project dicts the user added by hand (no folder),
                     e.g. a freelance gig that never lived on this machine.

Keyed by stable pid, so re-scanning never loses edits.
status: "confirmed" | "hidden" | None
"""

from __future__ import annotations

import json
import re
from pathlib import Path

_FIELDS = {"name", "description", "category", "status"}


def _empty() -> dict:
    return {"overrides": {}, "manual": []}


def load(path: str) -> dict:
    p = Path(path)
    if not p.exists():
        return _empty()
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
    except (ValueError, OSError):
        return _empty()
    if "overrides" in data or "manual" in data:        # current format
        data.setdefault("overrides", {})
        data.setdefault("manual", [])
        return data
    return {"overrides": data, "manual": []}            # legacy flat dict


def save(path: str, state: dict) -> None:
    Path(path).write_text(json.dumps(state, indent=2), encoding="utf-8")


def patch(state: dict, pid: str, changes: dict) -> dict:
    """Merge a partial edit for one project; empty value clears the field."""
    entry = state["overrides"].setdefault(pid, {})
    for k, v in changes.items():
        if k not in _FIELDS:
            continue
        if v in ("", None):
            entry.pop(k, None)
        else:
            entry[k] = v
    if not entry:
        state["overrides"].pop(pid, None)
    return state


def _slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "project"


def add_manual(state: dict, data: dict) -> str:
    name = (data.get("name") or "Untitled project").strip()
    cat = data.get("category") or "Freelance"
    base = f"manual::{_slug(name)}"
    pid = base
    n = 2
    existing = {m["pid"] for m in state["manual"]}
    while pid in existing:
        pid = f"{base}-{n}"
        n += 1
    skills = data.get("skills") or []
    if isinstance(skills, str):
        skills = [s.strip() for s in skills.split(",") if s.strip()]
    state["manual"].append({
        "pid": pid, "manual": True, "name": name,
        "description": data.get("description", ""), "category": cat,
        "date_start": data.get("date_start", ""), "date_end": data.get("date_end", ""),
        "skills": skills, "confidence": 1.0, "method": "manual",
        "evidence": {"files": 0, "commits": 0}, "versions": [], "breakdown": [],
    })
    return pid


def remove(state: dict, pid: str) -> None:
    state["manual"] = [m for m in state["manual"] if m["pid"] != pid]
    state["overrides"].pop(pid, None)


def apply(projects: list[dict], state: dict) -> tuple[list[dict], list[dict]]:
    """Return (visible, hidden) with user overrides applied."""
    overrides = state["overrides"]
    visible, hidden = [], []
    for p in projects:
        o = overrides.get(p.get("pid", ""), {})
        if o.get("name"):
            p["name"] = o["name"]
        if o.get("description"):
            p["description"] = o["description"]
        if o.get("category"):
            p["category"] = o["category"]
        p["status"] = o.get("status")
        (hidden if p["status"] == "hidden" else visible).append(p)
    return visible, hidden
