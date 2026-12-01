"""Unified CLI (`qas`) supporting human output and 100x-compact `--agent` JSON."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from .catalog import ROOT, agent_compact, bibtex_text, build_inverted_index, compact_json, csv_text, parse_catalog, select_records
from .copilot import recommend_workflow
from .registry import SIM_META, repo_map

DEFAULT_SRC = ROOT / "data" / "catalog_sources.md"


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="qas", description="Quantum Atomistic Studio CLI")
    sub = p.add_subparsers(dest="cmd", required=True)

    for name in ("map", "check"):
        c = sub.add_parser(name)
        c.add_argument("--source", type=Path, default=DEFAULT_SRC)
        c.add_argument("--agent", action="store_true")

    s = sub.add_parser("search")
    s.add_argument("query", nargs="?", default="")
    s.add_argument("--category")
    s.add_argument("--tag")
    s.add_argument("--kind")
    s.add_argument("--limit", type=int, default=12)
    s.add_argument("--format", choices=["text", "json", "csv", "bibtex"], default="text")
    s.add_argument("--source", type=Path, default=DEFAULT_SRC)
    s.add_argument("--agent", action="store_true")

    r = sub.add_parser("recommend")
    r.add_argument("--system", default="crystal")
    r.add_argument("--query", default="")
    r.add_argument("--budget", choices=["minimal", "standard"], default="minimal")
    r.add_argument("--limit", type=int, default=5)
    r.add_argument("--source", type=Path, default=DEFAULT_SRC)
    r.add_argument("--agent", action="store_true")

    sim = sub.add_parser("sim", help="Run any of the 8 scientific simulations")
    sim.add_argument("sim_id", choices=[x[0] for x in SIM_META])
    sim.add_argument("--params", default="{}", help="Optional JSON dict of overrides")
    sim.add_argument("--out", type=Path)
    sim.add_argument("--agent", action="store_true")
    return p


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    try:
        if args.cmd == "map":
            print(compact_json(repo_map()) if args.agent else json.dumps(repo_map(), indent=2))
            return 0
        if args.cmd == "sim":
            from .sims import run_sim

            res = run_sim(args.sim_id, **json.loads(args.params))
            payload = {"id": res["id"], "kpis": res["kpis"], "metrics": res["metrics"], "elapsed_ms": res["elapsed_ms"]} if args.agent else res
            txt = compact_json(payload) if args.agent else json.dumps(payload, indent=2)
            if args.out:
                args.out.parent.mkdir(parents=True, exist_ok=True)
                args.out.write_text(txt + "\n", encoding="utf-8")
            print(txt)
            return 0

        recs = parse_catalog(args.source.read_text(encoding="utf-8"))
        if args.cmd == "check":
            out = {"records": len(recs), "mentions": sum(len(x["mentions"]) for x in recs), "ok": True}
            print(compact_json(out) if args.agent else f"OK: {out['records']} unique records ({out['mentions']} listings)")
            return 0
        idx = build_inverted_index(recs)
        if args.cmd == "search":
            hits = select_records(recs, args.query, args.category, args.tag, args.kind, idx)
            if args.agent:
                print(compact_json(agent_compact(hits, args.limit)))
            elif args.format == "json":
                print(json.dumps(hits[: args.limit], indent=2, ensure_ascii=False))
            elif args.format == "csv":
                print(csv_text(hits[: args.limit]), end="")
            elif args.format == "bibtex":
                print(bibtex_text(hits[: args.limit]), end="")
            else:
                for it in hits[: args.limit]:
                    print(f"{it['name']} · {', '.join(it['categories'])}\n  {it['url']}")
                print(f"{len(hits)} matches")
            return 0
        rec = recommend_workflow(recs, idx, args.system, args.query, args.budget, args.limit)
        print(compact_json(rec) if args.agent else json.dumps(rec, indent=2))
        return 0
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        print(f"qas: {exc}", flush=True)
        return 2
