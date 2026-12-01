"""Zero-dependency stdio JSON-RPC 2.0 MCP server."""

from __future__ import annotations

import json
import sys

from .catalog import (
    ROOT,
    agent_compact,
    build_inverted_index,
    compact_json,
    parse_catalog,
    select_records,
)
from .copilot import recommend_workflow
from .registry import SIM_META, repo_map

_CACHE: dict | None = None


def _cat():
    global _CACHE
    if _CACHE is None:
        p = ROOT / "data" / "catalog_sources.md"
        recs = parse_catalog(p.read_text(encoding="utf-8")) if p.is_file() else []
        _CACHE = {"r": recs, "i": build_inverted_index(recs) if recs else {}}
    return _CACHE["r"], _CACHE["i"]


TOOLS = [
    {"name": "qas_repo_map", "description": "Compact repo map.", "inputSchema": {"type": "object", "properties": {}}},
    {"name": "qas_list_sims", "description": "List 8 simulations.", "inputSchema": {"type": "object", "properties": {}}},
    {"name": "qas_run_sim", "description": "Run simulation.", "inputSchema": {"type": "object", "required": ["sim_id"], "properties": {"sim_id": {"type": "string", "enum": [s[0] for s in SIM_META]}, "params": {"type": "object"}}}},
    {"name": "qas_search_catalog", "description": "Search 180+ ML models.", "inputSchema": {"type": "object", "properties": {"query": {"type": "string", "default": ""}, "limit": {"type": "integer", "default": 5}}}},
    {"name": "qas_recommend_workflow", "description": "Recommend models & sim.", "inputSchema": {"type": "object", "properties": {"system_type": {"type": "string", "default": "crystal"}, "query": {"type": "string", "default": ""}, "limit": {"type": "integer", "default": 5}}}},
]


def call_tool(name: str, args: dict | None = None) -> dict:
    a = args or {}
    if name == "qas_repo_map":
        return repo_map()
    if name == "qas_list_sims":
        return {"sims": [{"id": s[0], "title": s[1], "summary": s[2]} for s in SIM_META]}
    if name == "qas_run_sim":
        from .sims import run_sim

        r = run_sim(str(a.get("sim_id", "umlip_distill")), **(a.get("params") or {}))
        return {"id": r["id"], "kpis": r["kpis"], "metrics": r["metrics"], "elapsed_ms": r["elapsed_ms"]}
    recs, idx = _cat()
    if name == "qas_search_catalog":
        return agent_compact(select_records(recs, str(a.get("query", "")), inverted_index=idx), int(a.get("limit", 5)))
    if name == "qas_recommend_workflow":
        return recommend_workflow(recs, idx, str(a.get("system_type", "crystal")), str(a.get("query", "")), limit=int(a.get("limit", 5)))
    raise KeyError(f"Unknown tool: {name}")


def handle_request(req: dict) -> dict | None:
    rid, m, p = req.get("id"), req.get("method", ""), req.get("params") or {}
    if m == "notifications/initialized":
        return None
    if m == "initialize":
        return {"jsonrpc": "2.0", "id": rid, "result": {"protocolVersion": "2024-11-05", "capabilities": {"tools": {}}, "serverInfo": {"name": "quantum-atomistic-studio", "version": "0.2.0"}}}
    if m == "tools/list":
        return {"jsonrpc": "2.0", "id": rid, "result": {"tools": TOOLS}}
    if m == "tools/call":
        try:
            return {"jsonrpc": "2.0", "id": rid, "result": {"content": [{"type": "text", "text": compact_json(call_tool(p["name"], p.get("arguments")))}]}}
        except (KeyError, TypeError, ValueError, OSError) as exc:
            return {"jsonrpc": "2.0", "id": rid, "error": {"code": -32602, "message": str(exc)}}
    return {"jsonrpc": "2.0", "id": rid, "error": {"code": -32601, "message": f"Method not found: {m}"}}


def main() -> int:
    for line in sys.stdin:
        if not (s := line.strip()):
            continue
        try:
            resp = handle_request(json.loads(s))
        except json.JSONDecodeError as exc:
            resp = {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": str(exc)}}
        if resp is not None:
            sys.stdout.write(compact_json(resp) + "\n")
            sys.stdout.flush()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
