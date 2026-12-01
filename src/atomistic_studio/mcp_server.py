"""Zero-dependency stdio JSON-RPC 2.0 MCP server (100x fewer tokens for LLM agents)."""

from __future__ import annotations

import json
import sys

from .catalog import ROOT, agent_compact, build_inverted_index, parse_catalog, select_records
from .copilot import recommend_workflow
from .registry import SIM_META, repo_map

CATALOG_PATH = ROOT / "data" / "catalog_sources.md"
_CACHE: dict | None = None


def _cat() -> tuple[list[dict], dict[str, list[int]]]:
    global _CACHE
    if _CACHE is None:
        recs = parse_catalog(CATALOG_PATH.read_text(encoding="utf-8")) if CATALOG_PATH.is_file() else []
        _CACHE = {"r": recs, "i": build_inverted_index(recs) if recs else {}}
    return _CACHE["r"], _CACHE["i"]


TOOLS = [
    {"name": "qas_repo_map", "description": "Return <140-token repo architecture and entrypoints.", "inputSchema": {"type": "object", "properties": {}}},
    {"name": "qas_list_sims", "description": "List all 8 physics/quantum/ML simulations.", "inputSchema": {"type": "object", "properties": {}}},
    {
        "name": "qas_run_sim",
        "description": "Execute any of the 8 scientific simulations with compact metrics output.",
        "inputSchema": {"type": "object", "required": ["sim_id"], "properties": {"sim_id": {"type": "string", "enum": [s[0] for s in SIM_META]}, "params": {"type": "object"}}},
    },
    {
        "name": "qas_search_catalog",
        "description": "Search 180+ atomistic ML models via inverted index (compact JSON).",
        "inputSchema": {"type": "object", "properties": {"query": {"type": "string", "default": ""}, "limit": {"type": "integer", "default": 5}}},
    },
    {
        "name": "qas_recommend_workflow",
        "description": "Recommend models, simulation pillar, and scientific verifier command.",
        "inputSchema": {"type": "object", "properties": {"system_type": {"type": "string", "default": "crystal"}, "query": {"type": "string", "default": ""}, "limit": {"type": "integer", "default": 5}}},
    },
]


def call_tool(name: str, args: dict | None = None) -> dict:
    args = args or {}
    if name == "qas_repo_map":
        return repo_map()
    if name == "qas_list_sims":
        return {"sims": [{"id": s[0], "title": s[1], "summary": s[2]} for s in SIM_META]}
    if name == "qas_run_sim":
        from .sims import run_sim

        res = run_sim(str(args.get("sim_id", "umlip_distill")), **(args.get("params") or {}))
        return {"id": res["id"], "kpis": res["kpis"], "metrics": res["metrics"], "elapsed_ms": res["elapsed_ms"]}
    recs, idx = _cat()
    if name == "qas_search_catalog":
        return agent_compact(select_records(recs, query=str(args.get("query", "")), inverted_index=idx), limit=int(args.get("limit", 5)))
    if name == "qas_recommend_workflow":
        return recommend_workflow(recs, idx, system_type=str(args.get("system_type", "crystal")), query=str(args.get("query", "")), limit=int(args.get("limit", 5)))
    raise KeyError(f"Unknown tool: {name}")


def handle_request(req: dict) -> dict | None:
    rid, method, params = req.get("id"), req.get("method", ""), req.get("params") or {}
    if method == "notifications/initialized":
        return None
    if method == "initialize":
        return {"jsonrpc": "2.0", "id": rid, "result": {"protocolVersion": "2024-11-05", "capabilities": {"tools": {}}, "serverInfo": {"name": "quantum-atomistic-studio", "version": "0.2.0"}}}
    if method == "tools/list":
        return {"jsonrpc": "2.0", "id": rid, "result": {"tools": TOOLS}}
    if method == "tools/call":
        try:
            out = call_tool(params["name"], params.get("arguments"))
            return {"jsonrpc": "2.0", "id": rid, "result": {"content": [{"type": "text", "text": json.dumps(out, separators=(",", ":"))}]}}
        except (KeyError, TypeError, ValueError, OSError) as exc:
            return {"jsonrpc": "2.0", "id": rid, "error": {"code": -32602, "message": str(exc)}}
    return {"jsonrpc": "2.0", "id": rid, "error": {"code": -32601, "message": f"Method not found: {method}"}}


def main() -> int:
    for line in sys.stdin:
        if not (s := line.strip()):
            continue
        try:
            resp = handle_request(json.loads(s))
        except json.JSONDecodeError as exc:
            resp = {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": str(exc)}}
        if resp is not None:
            sys.stdout.write(json.dumps(resp, separators=(",", ":")) + "\n")
            sys.stdout.flush()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
