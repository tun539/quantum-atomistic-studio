"""Unified CLI (`qas`) with human output and 100x-compact `--agent` JSON."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from .catalog import (
    ROOT,
    agent_compact,
    bibtex_text,
    build_inverted_index,
    compact_json,
    csv_text,
    parse_catalog,
    select_records,
)
from .mcp_server import call_tool
from .registry import SIM_META

DEFAULT_SRC = ROOT / "data" / "catalog_sources.md"


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="qas")
    sub = p.add_subparsers(dest="cmd", required=True)
    for nm in ("map", "check", "search", "recommend"):
        c = sub.add_parser(nm)
        c.add_argument("--source", type=Path, default=DEFAULT_SRC)
        c.add_argument("--agent", action="store_true")
        if nm == "search":
            c.add_argument("query", nargs="?", default="")
            for opt in ("--category", "--tag", "--kind"):
                c.add_argument(opt)
            c.add_argument("--limit", type=int, default=12)
            c.add_argument("--format", choices=["text", "json", "csv", "bibtex"], default="text")
        elif nm == "recommend":
            c.add_argument("--system", default="crystal")
            c.add_argument("--query", default="")
            c.add_argument("--budget", choices=["minimal", "standard"], default="minimal")
            c.add_argument("--limit", type=int, default=5)
    sim = sub.add_parser("sim")
    sim.add_argument("sim_id", choices=[x[0] for x in SIM_META])
    sim.add_argument("--params", default="{}")
    sim.add_argument("--out", type=Path)
    sim.add_argument("--agent", action="store_true")
    return p


def main(argv: list[str] | None = None) -> int:
    a = build_parser().parse_args(argv)
    try:
        if a.cmd == "map":
            out = call_tool("qas_repo_map")
            print(compact_json(out) if a.agent else json.dumps(out, indent=2))
        elif a.cmd == "sim":
            from .sims import run_sim

            pr = json.loads(a.params)
            res = call_tool("qas_run_sim", {"sim_id": a.sim_id, "params": pr}) if a.agent else run_sim(a.sim_id, **pr)
            txt = compact_json(res) if a.agent else json.dumps(res, indent=2)
            if a.out:
                a.out.parent.mkdir(parents=True, exist_ok=True)
                a.out.write_text(txt + "\n", encoding="utf-8")
            print(txt)
        else:
            recs = parse_catalog(a.source.read_text(encoding="utf-8"))
            if a.cmd == "check":
                out = {"records": len(recs), "mentions": sum(len(x["mentions"]) for x in recs), "ok": True}
                print(compact_json(out) if a.agent else f"OK: {out['records']} ({out['mentions']} listings)")
            elif a.cmd == "search":
                hits = select_records(recs, a.query, a.category, a.tag, a.kind, build_inverted_index(recs))
                if a.agent:
                    print(compact_json(agent_compact(hits, a.limit)))
                elif a.format in ("csv", "bibtex"):
                    print((csv_text if a.format == "csv" else bibtex_text)(hits[: a.limit]), end="")
                elif a.format == "json":
                    print(json.dumps(hits[: a.limit], indent=2, ensure_ascii=False))
                else:
                    print("\n".join(f"{x['name']} · {', '.join(x['categories'])}\n  {x['url']}" for x in hits[: a.limit]) + f"\n{len(hits)} matches")
            else:
                from .copilot import recommend_workflow

                res = recommend_workflow(recs, build_inverted_index(recs), a.system, a.query, a.budget, a.limit)
                print(compact_json(res) if a.agent else json.dumps(res, indent=2))
        return 0
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        print(f"qas: {exc}", flush=True)
        return 2
