"""Vitae Spike A CLI.

    python3 -m spike_a run --root <path> [--root <path> ...] [--llm] [--dry-run]
    python3 -m spike_a scan --root <path> --out signals.json
    python3 -m spike_a reconstruct --signals signals.json --out projects.json [--llm] [--dry-run]
    python3 -m spike_a render --projects projects.json --out timeline.html

Default is OFFLINE mock mode: nothing leaves your machine. --llm sends derived,
secret-redacted signals to a cloud LLM (needs GROQ_API_KEY, ANTHROPIC_API_KEY, or
OPENAI_API_KEY — checked in that order). --dry-run prints exactly what WOULD be
sent, without sending.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from . import __version__
from . import reconstruct as rec
from . import render as rnd
from . import scan as scn
from . import serve as srv


def _parse_roots(raw: list[str], default_cat: str) -> list[tuple[str, str]]:
    """Each --root is PATH or PATH::Category. Category groups projects
    (Company / Freelance / Personal / ...) in the timeline."""
    roots = []
    for item in raw:
        if "::" in item:
            path, cat = item.rsplit("::", 1)
            roots.append((path.strip(), cat.strip() or default_cat))
        else:
            roots.append((item, default_cat))
    return roots


def _cmd_scan(args: argparse.Namespace) -> int:
    print("scan:")
    signals = scn.scan(_parse_roots(args.root, args.category), depth=args.depth)
    scn.write_signals(signals, args.out)
    return 0


def _review_merges(clusters: list[dict]) -> set:
    """Interactive approval: AI proposes version/duplicate merges, user decides."""
    groups = rec.detect_merge_groups(clusters)
    if not groups:
        print("No duplicate/version groups detected — nothing to merge.")
        return set()
    print(f"\n{len(groups)} possible version/duplicate group(s) detected:")
    approved = set()
    for key, (cat, base), members in groups:
        names = [m["name"] for m in members]
        try:
            ans = input(f"  Merge [{cat}] '{base}' <- {names}? [Y/n] ").strip().lower()
        except EOFError:
            ans = "y"
        if ans in ("", "y", "yes"):
            approved.add(key)
            print("    -> will merge")
        else:
            print("    -> kept separate")
    return approved


def _apply_merges(clusters: list[dict], args: argparse.Namespace) -> list[dict]:
    if args.dry_run:
        return clusters
    if getattr(args, "merge_versions", False):       # auto-approve all
        return rec.merge_version_clusters(clusters)
    if getattr(args, "review_merges", False):         # interactive approval
        return rec.merge_version_clusters(clusters, _review_merges(clusters))
    return clusters


def _cmd_reconstruct(args: argparse.Namespace) -> int:
    signals = json.loads(Path(args.signals).read_text(encoding="utf-8"))
    clusters = _apply_merges(rec.cluster(signals), args)
    print(f"reconstruct: {len(clusters)} projects "
          f"({'LLM' if args.llm else 'mock'} mode"
          f"{', DRY RUN' if args.dry_run else ''})")
    projects = rec.reconstruct(clusters, use_llm=args.llm, dry_run=args.dry_run)
    if args.dry_run:
        return 0
    Path(args.out).write_text(json.dumps(projects, indent=2), encoding="utf-8")
    print(f"  wrote {len(projects)} projects -> {args.out}")
    return 0


def _cmd_render(args: argparse.Namespace) -> int:
    projects = rnd.load(args.projects)
    rnd.write_html(projects, args.out)
    return 0


def _cmd_serve(args: argparse.Namespace) -> int:
    curation_path = args.curation or str(Path(args.projects).with_name("curation.json"))
    print(f"serve: {args.projects}")
    srv.serve(args.projects, curation_path, port=args.port)
    return 0


def _cmd_run(args: argparse.Namespace) -> int:
    outdir = Path(args.outdir)
    outdir.mkdir(parents=True, exist_ok=True)
    sig_path = outdir / "signals.json"
    proj_path = outdir / "projects.json"
    html_path = outdir / "timeline.html"

    print("scan:")
    signals = scn.scan(_parse_roots(args.root, args.category), depth=args.depth)
    scn.write_signals(signals, str(sig_path))

    clusters = _apply_merges(rec.cluster(signals), args)
    print(f"reconstruct: {len(clusters)} projects "
          f"({'LLM' if args.llm else 'mock'} mode"
          f"{', DRY RUN' if args.dry_run else ''})")
    projects = rec.reconstruct(clusters, use_llm=args.llm, dry_run=args.dry_run)
    if args.dry_run:
        print("\nDry run complete — nothing was sent. Re-run with --llm to send.")
        return 0
    proj_path.write_text(json.dumps(projects, indent=2), encoding="utf-8")
    print(f"  wrote {len(projects)} projects -> {proj_path}")
    rnd.write_html(projects, str(html_path))
    print(f"\nDone. Open: {html_path}")
    return 0


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="spike_a", description=__doc__)
    p.add_argument("--version", action="version", version=f"spike_a {__version__}")
    sub = p.add_subparsers(dest="cmd", required=True)

    sp = sub.add_parser("scan", help="scan roots into signals.json")
    sp.add_argument("--root", action="append", required=True,
                    help="PATH or PATH::Category (Company/Freelance/Personal)")
    sp.add_argument("--category", default="Company", help="default category")
    sp.add_argument("--depth", type=int, default=1,
                    help="path levels that define a project (2 = split a container)")
    sp.add_argument("--out", default="signals.json")
    sp.set_defaults(func=_cmd_scan)

    rp = sub.add_parser("reconstruct", help="signals.json -> projects.json")
    rp.add_argument("--signals", default="signals.json")
    rp.add_argument("--out", default="projects.json")
    rp.add_argument("--llm", action="store_true", help="send to cloud LLM")
    rp.add_argument("--dry-run", action="store_true", help="print payloads, send nothing")
    rp.add_argument("--merge-versions", action="store_true",
                    help="auto-merge all duplicate/version folders")
    rp.add_argument("--review-merges", action="store_true",
                    help="interactively approve each version/duplicate merge")
    rp.set_defaults(func=_cmd_reconstruct)

    dp = sub.add_parser("render", help="projects.json -> timeline.html")
    dp.add_argument("--projects", default="projects.json")
    dp.add_argument("--out", default="timeline.html")
    dp.set_defaults(func=_cmd_render)

    up = sub.add_parser("run", help="scan + reconstruct + render in one step")
    up.add_argument("--root", action="append", required=True,
                    help="PATH or PATH::Category (Company/Freelance/Personal)")
    up.add_argument("--category", default="Company", help="default category")
    up.add_argument("--depth", type=int, default=1,
                    help="path levels that define a project (2 = split a container)")
    up.add_argument("--outdir", default="out")
    up.add_argument("--llm", action="store_true", help="send to cloud LLM")
    up.add_argument("--dry-run", action="store_true", help="print payloads, send nothing")
    up.add_argument("--merge-versions", action="store_true",
                    help="auto-merge all duplicate/version folders")
    up.add_argument("--review-merges", action="store_true",
                    help="interactively approve each version/duplicate merge")
    up.set_defaults(func=_cmd_run)

    ss = sub.add_parser("serve", help="interactive review server (edit + persist)")
    ss.add_argument("--projects", default="out/projects.json")
    ss.add_argument("--curation", default="", help="overrides file (default beside projects)")
    ss.add_argument("--port", type=int, default=8765)
    ss.set_defaults(func=_cmd_serve)

    args = p.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
