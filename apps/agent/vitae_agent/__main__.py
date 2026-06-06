"""Vitae desktop agent CLI.

    python -m vitae_agent backfill --root "C:\\work::Company" --root "C:\\side::Personal" \
        --api http://localhost:3000 --key vitae_dk_xxx

Use --dry-run to print exactly what WOULD be sent (and the redaction count)
without uploading — the privacy-inspection path for NDA-bound users.
"""

from __future__ import annotations

import argparse
import json
import os
import sys

from .scanner import scan
from .uploader import upload


def _parse_roots(raw: list[str], default_category: str) -> list[tuple[str, str]]:
    roots: list[tuple[str, str]] = []
    for item in raw:
        if "::" in item:
            path, category = item.rsplit("::", 1)
        else:
            path, category = item, default_category
        roots.append((path.strip(), category.strip() or default_category))
    return roots


def _cmd_backfill(args: argparse.Namespace) -> int:
    roots = _parse_roots(args.root, args.category)
    if not roots:
        print("error: pass at least one --root", file=sys.stderr)
        return 2

    print(f"Scanning {len(roots)} root(s)...")
    signals, redactions = scan(roots, depth=args.depth)
    print(f"Total: {len(signals)} signals, {redactions} secrets/PII redacted before egress.")

    if not signals:
        print("Nothing to upload.")
        return 0

    if args.dry_run:
        print("\n--dry-run: NOT uploading. Sample of what would be sent:")
        print(json.dumps(signals[:2], indent=2)[:2000])
        return 0

    key = args.key or os.environ.get("VITAE_DEVICE_KEY", "")
    if not key:
        print("error: pass --key or set VITAE_DEVICE_KEY (generate one in the dashboard)",
              file=sys.stderr)
        return 2

    print(f"\nUploading to {args.api} ...")
    try:
        result = upload(args.api, key, signals, batch_size=args.batch)
    except RuntimeError as e:
        print(f"error: {e}", file=sys.stderr)
        return 1
    print(f"Done. {result['inserted']} new, {result['skipped']} already uploaded.")
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="vitae_agent", description="Vitae desktop agent")
    sub = p.add_subparsers(dest="cmd", required=True)

    b = sub.add_parser("backfill", help="one-time historical scan + upload")
    b.add_argument("--root", action="append", default=[], metavar="PATH[::Category]",
                   help="folder/repo to scan (repeatable); optional ::Category suffix")
    b.add_argument("--category", default="Company", help="default category (Company)")
    b.add_argument("--api", default="http://localhost:3000", help="web API base URL")
    b.add_argument("--key", default="", help="device key (or env VITAE_DEVICE_KEY)")
    b.add_argument("--depth", type=int, default=1, help="path levels that define a project")
    b.add_argument("--batch", type=int, default=200, help="signals per upload batch")
    b.add_argument("--dry-run", action="store_true", help="print, do not upload")
    b.set_defaults(func=_cmd_backfill)
    return p


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
