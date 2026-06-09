"""Vendored from spike-a/spike_a/reconstruct.py — the proven, accuracy-bar-passing
reconstruction logic. The worker owns its own copy so the spike can be retired.

Cluster signals into candidate projects, then reconstruct each.

    signals ──▶ cluster() ──▶ clusters ──┬─▶ mock_reconstruct()  (offline)
                                          └─▶ llm_reconstruct()   (--llm)

A cluster = (repo, top-level folder). Commits are attached to their repo so
every cluster of that repo inherits the activity dates + author signal.
Reconstruction = turn a cluster into {name, description, skills, dates, evidence}.
"""

from __future__ import annotations

import json
import os
import re
import time
import urllib.error
import urllib.request
from collections import defaultdict
from datetime import datetime

# Extension -> skill/technology label, for the mock reconstructor.
EXT_SKILL = {
    ".py": "Python", ".sql": "SQL", ".pls": "PL/SQL", ".pkb": "PL/SQL",
    ".pks": "PL/SQL", ".js": "JavaScript", ".ts": "TypeScript",
    ".tsx": "React/TypeScript", ".jsx": "React", ".java": "Java",
    ".rb": "Ruby", ".go": "Go", ".rs": "Rust", ".cs": "C#", ".php": "PHP",
    ".sh": "Shell", ".ps1": "PowerShell", ".tf": "Terraform",
    ".yaml": "YAML/Config", ".yml": "YAML/Config", ".md": "Docs",
    ".html": "HTML", ".css": "CSS", ".r": "R", ".ipynb": "Jupyter",
}


def cluster(signals: list[dict]) -> list[dict]:
    files = [s for s in signals if s["kind"] == "file"]
    commits = [s for s in signals if s["kind"] == "commit"]

    # Attach each commit only to the (repo, folder) clusters it actually touched.
    commits_by_cluster: dict[tuple[str, str], list[dict]] = defaultdict(list)
    for c in commits:
        for folder in c.get("folders", []):
            commits_by_cluster[(c["repo"], folder)].append(c)

    buckets: dict[tuple[str, str], list[dict]] = defaultdict(list)
    for f in files:
        buckets[(f["repo"], f["cluster"])].append(f)

    clusters: list[dict] = []
    for (repo, name), items in buckets.items():
        if len(items) < 2:  # ignore one-off files; not a "project"
            continue
        clusters.append({
            "repo": repo,
            "name": name,
            "category": items[0].get("category", "Company"),
            "files": items,
            "commits": commits_by_cluster.get((repo, name), []),
        })
    clusters.sort(key=lambda c: len(c["files"]), reverse=True)
    return clusters


def _norm_name(s: str) -> str:
    """Strip version/copy noise so 'dukkani_v2 (2)' and 'DUKKANI' collapse."""
    s = s.lower()
    s = re.sub(r"\s*\(\d+\)", "", s)                    # (1) (2)
    s = re.sub(r"[ _\-]v?\d+(\.\d+)*$", "", s)          # _v2, v2, -2, _2
    s = re.sub(r"[ _\-]+(final|new|copy|backup|old|latest)$", "", s)
    return re.sub(r"[ _\-]+$", "", s).strip()


def detect_merge_groups(clusters: list[dict]) -> list[tuple]:
    """Return [(key, (cat, base), members)] for groups with >1 member."""
    groups: dict[tuple[str, str], list[dict]] = defaultdict(list)
    for c in clusters:
        groups[(c.get("category", "Company"), _norm_name(c["name"]))].append(c)
    return [(key, key, members) for key, members in groups.items() if len(members) > 1]


def merge_version_clusters(clusters: list[dict],
                           approved: set | None = None) -> list[dict]:
    """Collapse duplicate/version folders (same category + normalized name) into
    one project. `approved` = set of (cat, base) keys to merge; None = merge all
    detected groups. Unapproved groups stay as separate projects.
    """
    groups: dict[tuple[str, str], list[dict]] = defaultdict(list)
    for c in clusters:
        groups[(c.get("category", "Company"), _norm_name(c["name"]))].append(c)

    out: list[dict] = []
    for (cat, base), members in groups.items():
        if len(members) == 1 or (approved is not None and (cat, base) not in approved):
            out.extend(members)
            continue
        members.sort(key=lambda c: c["name"])
        files: list[dict] = []
        commits: list[dict] = []
        for m in members:
            files += m["files"]
            commits += m["commits"]
        out.append({
            "repo": members[0]["repo"],
            "name": base.replace("_", " ").replace("-", " ").title() or members[0]["name"],
            "category": cat,
            "files": files,
            "commits": commits,
            "versions": [m["name"] for m in members],
        })
    out.sort(key=lambda c: len(c["files"]), reverse=True)
    return out


def rollup_to_toplevel(clusters: list[dict]) -> list[dict]:
    """Collapse sub-folder clusters into their top-level project folder.

    A deeper scan depth (e.g. --depth 2) splits one project into a parent plus a
    cluster per sub-folder ("App", "App/Docs", "App/Services", ...). Group by the
    FIRST path component of the cluster name and merge each multi-member group
    into one project named by that component. Single-member groups (genuinely
    separate top-level folders) are left untouched. The sub-folder structure is
    not lost: build_breakdown() turns it into the workstream tree under the
    rolled-up project.
    """
    groups: dict[tuple[str, str], list[dict]] = defaultdict(list)
    for c in clusters:
        top = next((s for s in re.split(r"[\\/]", c["name"]) if s), c["name"])
        groups[(c.get("category", "Company"), top)].append(c)

    out: list[dict] = []
    for (cat, top), members in groups.items():
        if len(members) == 1:
            out.append(members[0])
            continue
        members.sort(key=lambda c: c["name"])
        files: list[dict] = []
        commits: list[dict] = []
        for m in members:
            files += m["files"]
            commits += m["commits"]
        out.append({
            "repo": members[0]["repo"],
            "name": top,
            "category": cat,
            "files": files,
            "commits": commits,
            "versions": [m["name"] for m in members],
        })
    out.sort(key=lambda c: len(c["files"]), reverse=True)
    return out


def _dates(cluster_obj: dict) -> tuple[str, str]:
    whens = [f["when"] for f in cluster_obj["files"]]
    whens += [c["when"] for c in cluster_obj["commits"]]
    whens = [w for w in whens if w]
    if not whens:
        return "", ""
    return min(whens)[:10], max(whens)[:10]


def _skills(cluster_obj: dict) -> list[str]:
    counts: dict[str, int] = defaultdict(int)
    for f in cluster_obj["files"]:
        skill = EXT_SKILL.get(f["ext"].lower())
        if skill:
            counts[skill] += 1
    return [s for s, _ in sorted(counts.items(), key=lambda kv: -kv[1])][:6]


def mock_reconstruct(cluster_obj: dict) -> dict:
    """Heuristic reconstruction — no network, nothing leaves the machine."""
    start, end = _dates(cluster_obj)
    skills = _skills(cluster_obj)
    nf = len(cluster_obj["files"])
    nc = len(cluster_obj["commits"])
    title = cluster_obj["name"].replace("_", " ").replace("-", " ").strip()
    if title == "(root)":
        title = cluster_obj["repo"]
    desc = (f"Work in {cluster_obj['repo']}/{cluster_obj['name']} — "
            f"{nf} files, {nc} commits"
            + (f", using {', '.join(skills)}." if skills else "."))
    return {
        "name": title.title(),
        "description": desc,
        "skills": skills,
        "date_start": start,
        "date_end": end,
        "confidence": 0.4,  # heuristic: deliberately low
        "method": "mock",
        "evidence": {"files": nf, "commits": nc,
                     "sample_paths": [f["path"] for f in cluster_obj["files"][:5]]},
    }


# ---- LLM path (only used with --llm AND a key present) -------------------

def build_llm_payload(cluster_obj: dict) -> dict:
    """The EXACT derived payload that would be sent. Inspect via --dry-run."""
    return {
        "repo": cluster_obj["repo"],
        "folder": cluster_obj["name"],
        "file_count": len(cluster_obj["files"]),
        "commit_count": len(cluster_obj["commits"]),
        "sample_files": [
            {"path": f["path"], "ext": f["ext"], "snippet": f["snippet"]}
            for f in cluster_obj["files"][:15]
        ],
        "commit_messages": [c["message"] for c in cluster_obj["commits"][:25]],
    }


_PROMPT = (
    "You reconstruct a professional's project from derived signals about their "
    "files and git commits. Return STRICT JSON only with keys: name (short "
    "project title), description (1-2 sentences), skills (array of "
    "technologies), date_start (YYYY-MM-DD), date_end (YYYY-MM-DD), confidence "
    "(0-1). Base it ONLY on the evidence. Do not invent client names.\n\nEVIDENCE:\n"
)


def llm_reconstruct(cluster_obj: dict) -> dict:
    payload = build_llm_payload(cluster_obj)
    start, end = _dates(cluster_obj)
    prompt = _PROMPT + json.dumps(payload, indent=2)

    groq = os.environ.get("GROQ_API_KEY")
    anthropic = os.environ.get("ANTHROPIC_API_KEY")
    openai = os.environ.get("OPENAI_API_KEY")
    override = os.environ.get("VITAE_LLM_MODEL")
    try:
        if groq:
            model = override or "llama-3.3-70b-versatile"
            text = _call_groq(prompt, model, groq)
        elif anthropic:
            model = override or "claude-sonnet-4-6"
            text = _call_anthropic(prompt, model, anthropic)
        elif openai:
            model = override or "gpt-4o-mini"
            text = _call_openai(prompt, model, openai)
        else:
            raise RuntimeError("no API key set")
        data = _extract_json(text)
    except Exception as exc:  # noqa: BLE001 — spike: degrade to mock on any error
        result = mock_reconstruct(cluster_obj)
        result["method"] = f"mock (llm failed: {exc})"
        return result

    # Trust the filesystem/git for dates, never the LLM (it punts to "Unknown").
    data["date_start"] = start or data.get("date_start", "")
    data["date_end"] = end or data.get("date_end", "")
    data["method"] = f"llm:{model}"
    data["evidence"] = {"files": len(cluster_obj["files"]),
                        "commits": len(cluster_obj["commits"]),
                        "sample_paths": [f["path"] for f in cluster_obj["files"][:5]]}
    return data


def _call_anthropic(prompt: str, model: str, key: str) -> str:
    body = json.dumps({
        "model": model, "max_tokens": 600,
        "messages": [{"role": "user", "content": prompt}],
    }).encode()
    req = urllib.request.Request(
        "https://api.anthropic.com/v1/messages", data=body,
        headers={"x-api-key": key, "anthropic-version": "2023-06-01",
                 "content-type": "application/json",
                 "user-agent": "vitae-spike/0.1"})
    with _urlopen_retry(req) as resp:
        data = json.loads(resp.read())
    return data["content"][0]["text"]


def _urlopen_retry(req: urllib.request.Request, timeout: int = 60,
                   retries: int = 4):
    """Open with exponential backoff on rate-limit / transient errors.

    Groq's free tier 429s on bursts; honoring Retry-After (or doubling the
    delay) lets every cluster get a real LLM read instead of the mock fallback.
    """
    delay = 2.0
    for attempt in range(retries + 1):
        try:
            return urllib.request.urlopen(req, timeout=timeout)
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503) and attempt < retries:
                ra = e.headers.get("Retry-After")
                wait = float(ra) if (ra and ra.replace(".", "", 1).isdigit()) else delay
                time.sleep(min(wait, 30))
                delay *= 2
                continue
            raise


def _call_groq(prompt: str, model: str, key: str) -> str:
    body = json.dumps({
        "model": model,
        "messages": [{"role": "user", "content": prompt}],
        "response_format": {"type": "json_object"},
        "temperature": 0.2,
    }).encode()
    req = urllib.request.Request(
        "https://api.groq.com/openai/v1/chat/completions", data=body,
        headers={"authorization": f"Bearer {key}",
                 "content-type": "application/json",
                 "user-agent": "vitae-spike/0.1"})  # Cloudflare bans default UA
    with _urlopen_retry(req) as resp:
        data = json.loads(resp.read())
    return data["choices"][0]["message"]["content"]


def _call_openai(prompt: str, model: str, key: str) -> str:
    body = json.dumps({
        "model": model,
        "messages": [{"role": "user", "content": prompt}],
    }).encode()
    req = urllib.request.Request(
        "https://api.openai.com/v1/chat/completions", data=body,
        headers={"authorization": f"Bearer {key}",
                 "content-type": "application/json",
                 "user-agent": "vitae-spike/0.1"})
    with _urlopen_retry(req) as resp:
        data = json.loads(resp.read())
    return data["choices"][0]["message"]["content"]


def _extract_json(text: str) -> dict:
    text = text.strip()
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1:
        raise ValueError("no JSON object in LLM response")
    return json.loads(text[start:end + 1])


_FILES_PER_NODE = 50  # cap rendered file links per workstream/sub-area


def _date_range(whens: list[str]) -> tuple[str, str]:
    ws = [w for w in whens if w]
    return (min(ws)[:10], max(ws)[:10]) if ws else ("", "")


def build_breakdown(cluster_obj: dict) -> list[dict]:
    """Deterministic Project -> workstream -> deliverables tree from folders.

    No LLM. Each node carries a file count, its own date range, and real file
    entries (name + absolute path) so the UI can open the original document.
    """
    proj_segs = [s for s in re.split(r"[\\/]", cluster_obj["name"]) if s]
    lvl1: dict[str, dict] = {}
    for f in cluster_obj["files"]:
        segs = [s for s in re.split(r"[\\/]", f["path"]) if s]
        i = 0  # drop the matching project-path prefix (depth-aware)
        while i < len(proj_segs) and i < len(segs) and segs[i] == proj_segs[i]:
            i += 1
        sub = segs[i:]
        entry = {"name": sub[-1] if sub else f["path"],
                 "abspath": f.get("abspath", ""), "when": f.get("when", "")}
        if len(sub) <= 1:
            node = lvl1.setdefault("(top level)", {"files": [], "children": {}})
            node["files"].append(entry)
            continue
        node = lvl1.setdefault(sub[0], {"files": [], "children": {}})
        if len(sub) >= 3:
            child = node["children"].setdefault(sub[1], {"files": []})
            child["files"].append(entry)
        else:
            node["files"].append(entry)

    def total(node: dict) -> int:
        return len(node["files"]) + sum(len(c["files"]) for c in node["children"].values())

    out = []
    for name, d in sorted(lvl1.items(), key=lambda kv: -total(kv[1])):
        all_when = [e["when"] for e in d["files"]]
        children = []
        for cn, cd in sorted(d["children"].items(), key=lambda kv: -len(kv[1]["files"])):
            cw = [e["when"] for e in cd["files"]]
            all_when += cw
            cs, ce = _date_range(cw)
            children.append({"name": cn, "count": len(cd["files"]),
                             "date_start": cs, "date_end": ce,
                             "files": cd["files"][:_FILES_PER_NODE]})
        ds, de = _date_range(all_when)
        out.append({"name": name, "count": total(d),
                    "date_start": ds, "date_end": de,
                    "files": d["files"][:_FILES_PER_NODE],
                    "children": children[:30]})
    return out


def reconstruct(clusters: list[dict], use_llm: bool, dry_run: bool,
                merge: bool = False) -> list[dict]:
    if merge:
        before = len(clusters)
        clusters = merge_version_clusters(clusters)
        print(f"  merged version/duplicate folders: {before} -> {len(clusters)} projects")
    projects: list[dict] = []
    for c in clusters:
        if dry_run:
            print(f"\n--- WOULD SEND for {c['repo']}/{c['name']} ---")
            print(json.dumps(build_llm_payload(c), indent=2)[:2000])
            continue
        if use_llm:
            time.sleep(0.6)  # gentle throttle to avoid rate-limit bursts
        p = llm_reconstruct(c) if use_llm else mock_reconstruct(c)
        p["category"] = c.get("category", "Company")
        p["versions"] = c.get("versions", [])
        # Stable id from category + folder/base name (NOT the LLM name, which
        # varies run to run) so user curation survives re-runs.
        p["pid"] = f"{p['category']}::{_norm_name(c['name'])}"
        p["breakdown"] = build_breakdown(c)
        projects.append(p)
    projects.sort(key=lambda p: p.get("date_start") or "", reverse=True)
    return projects
