"""Vitae understanding worker CLI.

    # one pass (offline mock — no LLM key needed):
    python -m vitae_worker run --api http://localhost:3000 --secret <WORKER_SECRET>

    # with the cloud LLM (needs GROQ_API_KEY / ANTHROPIC_API_KEY / OPENAI_API_KEY):
    python -m vitae_worker run --llm --secret <WORKER_SECRET>

    # keep polling every 30s:
    python -m vitae_worker loop --interval 30 --secret <WORKER_SECRET>

    # show what WOULD be sent to the LLM, send nothing, write nothing:
    python -m vitae_worker run --dry-run --secret <WORKER_SECRET>
"""

from __future__ import annotations

import argparse
import os
import sys
import time

from .client import WorkerClient
from .worker import run_once


def _secret(args: argparse.Namespace) -> str:
    return args.secret or os.environ.get("WORKER_SECRET", "")


def _cmd_run(args: argparse.Namespace) -> int:
    secret = _secret(args)
    if not secret:
        print("error: pass --secret or set WORKER_SECRET", file=sys.stderr)
        return 2
    client = WorkerClient(args.api, secret)
    try:
        totals = run_once(client, use_llm=args.llm, dry_run=args.dry_run,
                          merge=not args.no_merge, rollup=not args.no_rollup,
                          limit=args.limit)
    except Exception as e:  # noqa: BLE001
        print(f"error: {e}", file=sys.stderr)
        return 1
    if not args.dry_run:
        print(f"Done. {totals['suggestions']} suggestions written, "
              f"{totals['processed']} signals marked processed.")
    return 0


def _cmd_loop(args: argparse.Namespace) -> int:
    print(f"Polling every {args.interval}s. Ctrl-C to stop.")
    while True:
        rc = _cmd_run(args)
        if rc not in (0,):
            print("  (will retry next interval)")
        try:
            time.sleep(args.interval)
        except KeyboardInterrupt:
            print("\nstopped.")
            return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="vitae_worker", description="Vitae understanding worker")
    sub = p.add_subparsers(dest="cmd", required=True)
    for name, func in (("run", _cmd_run), ("loop", _cmd_loop)):
        sp = sub.add_parser(name, help=f"{name} the understanding pass")
        sp.add_argument("--api", default="http://localhost:3000", help="web API base URL")
        sp.add_argument("--secret", default="", help="WORKER_SECRET (or env)")
        sp.add_argument("--llm", action="store_true", help="use the cloud LLM (needs a key)")
        sp.add_argument("--dry-run", action="store_true", help="print LLM payloads, write nothing")
        sp.add_argument("--no-merge", action="store_true", help="do not merge version/dup folders")
        sp.add_argument("--no-rollup", action="store_true",
                        help="do not roll sub-folders up into their top-level project")
        sp.add_argument("--limit", type=int, default=1000, help="max signals per pass")
        if name == "loop":
            sp.add_argument("--interval", type=int, default=30, help="seconds between passes")
        sp.set_defaults(func=func)
    return p


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
