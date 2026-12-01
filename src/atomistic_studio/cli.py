"""Unified CLI (`qas`) supporting human output and 100x-token-compact `--agent` JSON mode."""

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
from .copilot import recommend_workflow
from .registry import repo_map

DEFAULT_SOURCE = ROOT / "data" / "catalog_sources.md"


def _add_agent_flag(p: argparse.ArgumentParser) -> None:
    p.add_argument("--agent", action="store_true", help="Emit ultra-compact JSON for LLM/agent callers")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="qas", description="Quantum Atomistic Studio CLI")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_map = sub.add_parser("map", help="Print low-token architectural repo map")
    _add_agent_flag(p_map)

    p_chk = sub.add_parser("check", help="Validate catalogue Markdown syntax & URLs")
    p_chk.add_argument("--source", type=Path, default=DEFAULT_SOURCE)
    _add_agent_flag(p_chk)

    p_src = sub.add_parser("search", help="Search atomistic ML models via inverted index")
    p_src.add_argument("query", nargs="?", default="")
    p_src.add_argument("--category")
    p_src.add_argument("--tag")
    p_src.add_argument("--kind")
    p_src.add_argument("--limit", type=int, default=12)
    p_src.add_argument("--format", choices=["text", "json", "csv", "bibtex"], default="text")
    p_src.add_argument("--source", type=Path, default=DEFAULT_SOURCE)
    _add_agent_flag(p_src)

    p_rec = sub.add_parser("recommend", help="AI Copilot workflow & model recommender")
    p_rec.add_argument("--system", choices=["molecule", "crystal", "excited_state", "spin_magnet"], default="crystal")
    p_rec.add_argument("--query", default="")
    p_rec.add_argument("--budget", choices=["minimal", "standard"], default="minimal")
    p_rec.add_argument("--limit", type=int, default=5)
    p_rec.add_argument("--source", type=Path, default=DEFAULT_SOURCE)
    _add_agent_flag(p_rec)

    p_dis = sub.add_parser("distill", help="Run uMLIP HT-MD + MSD filter + active DFT distillation")
    p_dis.add_argument("--budget", type=int, default=8)
    p_dis.add_argument("--temp", type=float, default=950.0)
    p_dis.add_argument("--out", type=Path)
    _add_agent_flag(p_dis)

    p_vib = sub.add_parser("vibronic", help="Simulate non-adiabatic photoinduced vibronic quantum dynamics")
    p_vib.add_argument("--coupling", type=float, default=0.35)
    p_vib.add_argument("--nvib", type=int, default=10)
    p_vib.add_argument("--dephasing", type=float, default=0.0)
    p_vib.add_argument("--out", type=Path)
    _add_agent_flag(p_vib)

    p_par = sub.add_parser("parity", help="Run H2 RHF/FCI + SMM quantum crossover parity")
    p_par.add_argument("--j", type=float, default=-4.5)
    p_par.add_argument("--bmax", type=float, default=120.0)
    p_par.add_argument("--out", type=Path)
    _add_agent_flag(p_par)

    return parser


def _emit(payload: dict, agent: bool, out_path: Path | None = None) -> None:
    text = compact_json(payload) if agent else json.dumps(payload, indent=2, ensure_ascii=False)
    if out_path:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(text + "\n", encoding="utf-8")
    print(text)


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        if args.cmd == "map":
            _emit(repo_map(), args.agent)
            return 0
        if args.cmd in {"check", "search", "recommend"}:
            records = parse_catalog(args.source.read_text(encoding="utf-8"))
            if args.cmd == "check":
                mentions = sum(len(r["mentions"]) for r in records)
                if args.agent:
                    print(compact_json({"records": len(records), "mentions": mentions, "ok": True}))
                else:
                    print(f"OK: {len(records)} unique records across {mentions} source listings.")
                return 0
            index = build_inverted_index(records)
            if args.cmd == "search":
                hits = select_records(records, args.query, args.category, args.tag, args.kind, index)
                if args.agent:
                    print(compact_json(agent_compact(hits, limit=args.limit)))
                elif args.format == "json":
                    print(json.dumps(hits[: args.limit], indent=2, ensure_ascii=False))
                elif args.format == "csv":
                    print(csv_text(hits[: args.limit]), end="")
                elif args.format == "bibtex":
                    print(bibtex_text(hits[: args.limit]), end="")
                else:
                    for item in hits[: args.limit]:
                        print(f"{item['name']} · {', '.join(item['categories'])}\n  {item['url']}")
                    print(f"{len(hits)} matches (showing {min(len(hits), args.limit)})")
                return 0
            rec = recommend_workflow(records, index, args.system, args.query, args.budget, args.limit)
            _emit(rec, args.agent)
            return 0

        if args.cmd == "distill":
            from .umlip_distill import run_distillation_audit

            res = run_distillation_audit(budget=args.budget, temperature_k=args.temp)
            if args.agent:
                summary = {
                    "schema": res["schema"],
                    "dft_reduction_vs_uniform": res["dft_reduction_vs_uniform"],
                    "sampling": res["sampling"],
                    "force_rmse_mev_per_ang": {
                        k: v["force_rmse_mev_per_ang"] for k, v in res["strategies"].items()
                    },
                }
                _emit(summary, True, args.out)
            else:
                _emit(res, False, args.out)
            return 0

        if args.cmd == "vibronic":
            from .vibronic_dynamics import simulate_vibronic

            res = simulate_vibronic(coupling=args.coupling, n_vib=args.nvib, dephasing=args.dephasing)
            if args.agent:
                _emit({"schema": res["schema"], "invariants": res["invariants"], "resources": res["resources"]}, True, args.out)
            else:
                _emit(res, False, args.out)
            return 0

        if args.cmd == "parity":
            from .quantum_parity import run_quantum_parity

            res = run_quantum_parity(j_mev=args.j, b_max_tesla=args.bmax)
            if args.agent:
                _emit(
                    {
                        "schema": res["schema"],
                        "eq_fci_eh": res["h2_bond_scan"]["eq_fci_eh"],
                        "stretched_corr_mev": res["h2_bond_scan"]["stretched_corr_mev"],
                        "critical_field_tesla": res["smm_crossover"]["critical_field_tesla"],
                    },
                    True,
                    args.out,
                )
            else:
                _emit(res, False, args.out)
            return 0
    except (OSError, ValueError) as exc:
        parser.exit(2, f"qas: {exc}\n")
    return 0
