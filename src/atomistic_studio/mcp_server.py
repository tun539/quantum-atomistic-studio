"""Zero-dependency stdio JSON-RPC 2.0 MCP Server exposing token-compact scientific tools."""

from __future__ import annotations

import json
import sys

from .catalog import ROOT, agent_compact, build_inverted_index, parse_catalog, select_records
from .copilot import recommend_workflow
from .registry import repo_map

CATALOG_PATH = ROOT / "data" / "catalog_sources.md"
_CACHE: dict | None = None


def _load_catalog() -> tuple[list[dict], dict[str, list[int]]]:
    global _CACHE
    if _CACHE is None:
        if CATALOG_PATH.is_file():
            records = parse_catalog(CATALOG_PATH.read_text(encoding="utf-8"))
            index = build_inverted_index(records)
        else:
            records, index = [], {}
        _CACHE = {"records": records, "index": index}
    return _CACHE["records"], _CACHE["index"]


TOOLS = [
    {
        "name": "qas_repo_map",
        "description": "Return a <150-token architectural map, entrypoints, and test commands.",
        "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "name": "qas_search_catalog",
        "description": "Search the atomistic ML catalogue using an inverted index (low-token output).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "default": ""},
                "category": {"type": "string"},
                "tag": {"type": "string"},
                "limit": {"type": "integer", "default": 5, "minimum": 1, "maximum": 25},
            },
        },
    },
    {
        "name": "qas_recommend_workflow",
        "description": "Recommend atomistic ML models, uMLIP/quantum workflow, and verifier command.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "system_type": {
                    "type": "string",
                    "enum": ["molecule", "crystal", "excited_state", "spin_magnet"],
                    "default": "crystal",
                },
                "query": {"type": "string", "default": ""},
                "dft_budget": {"type": "string", "enum": ["minimal", "standard"], "default": "minimal"},
                "limit": {"type": "integer", "default": 5},
            },
        },
    },
    {
        "name": "qas_run_umlip_distill",
        "description": "Run uMLIP HT-MD sampling, MSD stability guard, and minimal-DFT distillation audit.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "budget": {"type": "integer", "default": 8, "minimum": 2, "maximum": 24},
                "temperature_k": {"type": "number", "default": 1050.0},
            },
        },
    },
    {
        "name": "qas_simulate_vibronic",
        "description": "Simulate photoinduced non-adiabatic vibronic quantum dynamics and MQB resources.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "coupling": {"type": "number", "default": 0.35},
                "n_vib": {"type": "integer", "default": 10, "minimum": 2, "maximum": 24},
                "dephasing": {"type": "number", "default": 0.0, "minimum": 0.0},
            },
        },
    },
    {
        "name": "qas_quantum_material_parity",
        "description": "Run H2 RHF/FCI correlation and single-molecule magnet crossover parity.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "j_mev": {"type": "number", "default": -4.5},
                "b_max_tesla": {"type": "number", "default": 120.0},
            },
        },
    },
]


def call_tool(name: str, args: dict | None = None) -> dict:
    """Dispatch an MCP tool call cleanly with bounded, low-token JSON output."""
    args = args or {}
    if name == "qas_repo_map":
        return repo_map()
    if name == "qas_search_catalog":
        records, index = _load_catalog()
        hits = select_records(
            records,
            query=str(args.get("query", "")),
            category=args.get("category"),
            tag=args.get("tag"),
            inverted_index=index,
        )
        return agent_compact(hits, limit=int(args.get("limit", 5)))
    if name == "qas_recommend_workflow":
        records, index = _load_catalog()
        return recommend_workflow(
            records,
            index,
            system_type=str(args.get("system_type", "crystal")),
            query=str(args.get("query", "")),
            dft_budget=str(args.get("dft_budget", "minimal")),
            limit=int(args.get("limit", 5)),
        )
    if name == "qas_run_umlip_distill":
        from .umlip_distill import run_distillation_audit

        res = run_distillation_audit(
            budget=int(args.get("budget", 8)),
            temperature_k=float(args.get("temperature_k", 1050.0)),
        )
        return {
            "schema": res["schema"],
            "sampling": res["sampling"],
            "dft_reduction_vs_uniform": res["dft_reduction_vs_uniform"],
            "summary_metrics": {
                k: {
                    "dft_calls": v["dft_calls"],
                    "energy_mae_mev": v["energy_mae_mev"],
                    "force_rmse_mev_per_ang": v["force_rmse_mev_per_ang"],
                }
                for k, v in res["strategies"].items()
            },
        }
    if name == "qas_simulate_vibronic":
        from .vibronic_dynamics import simulate_vibronic

        res = simulate_vibronic(
            coupling=float(args.get("coupling", 0.35)),
            n_vib=int(args.get("n_vib", 10)),
            dephasing=float(args.get("dephasing", 0.0)),
        )
        return {"schema": res["schema"], "invariants": res["invariants"], "resources": res["resources"]}
    if name == "qas_quantum_material_parity":
        from .quantum_parity import run_quantum_parity

        res = run_quantum_parity(
            j_mev=float(args.get("j_mev", -4.5)),
            b_max_tesla=float(args.get("b_max_tesla", 120.0)),
        )
        return {
            "schema": res["schema"],
            "eq_fci_eh": res["h2_bond_scan"]["eq_fci_eh"],
            "stretched_corr_mev": res["h2_bond_scan"]["stretched_corr_mev"],
            "critical_field_tesla": res["smm_crossover"]["critical_field_tesla"],
        }
    raise KeyError(f"Unknown MCP tool: {name}")


def handle_request(req: dict) -> dict | None:
    """Process one JSON-RPC 2.0 request line."""
    req_id = req.get("id")
    method = req.get("method", "")
    params = req.get("params") or {}
    if method == "notifications/initialized":
        return None
    if method == "initialize":
        result = {
            "protocolVersion": "2024-11-05",
            "capabilities": {"tools": {}},
            "serverInfo": {"name": "quantum-atomistic-studio", "version": "0.1.0"},
        }
        return {"jsonrpc": "2.0", "id": req_id, "result": result}
    if method == "tools/list":
        return {"jsonrpc": "2.0", "id": req_id, "result": {"tools": TOOLS}}
    if method == "tools/call":
        try:
            payload = call_tool(params["name"], params.get("arguments"))
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {"content": [{"type": "text", "text": json.dumps(payload, separators=(",", ":"))}]},
            }
        except (KeyError, TypeError, ValueError, OSError) as exc:
            return {"jsonrpc": "2.0", "id": req_id, "error": {"code": -32602, "message": str(exc)}}
    return {"jsonrpc": "2.0", "id": req_id, "error": {"code": -32601, "message": f"Method not found: {method}"}}


def main() -> int:
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except json.JSONDecodeError as exc:
            resp = {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": str(exc)}}
        else:
            resp = handle_request(req)
        if resp is not None:
            sys.stdout.write(json.dumps(resp, separators=(",", ":")) + "\n")
            sys.stdout.flush()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
