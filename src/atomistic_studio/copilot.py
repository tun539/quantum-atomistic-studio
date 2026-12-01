"""Low-token AI Copilot recommender."""

from __future__ import annotations

from .catalog import agent_compact, select_records

RULES = {
    "molecule": ("forces", ["equivariant", "orb", "mace"], "umlip_distill"),
    "crystal": ("periodic", ["mace", "sevennet", "mattersim"], "umlip_distill"),
    "excited_state": ("quantum-hardware", ["vibronic", "wavefunction"], "vibronic_mqb"),
    "spin_magnet": ("quantum-hardware", ["ferminet", "paulinet", "hamiltonian"], "smm_spin"),
    "battery": ("dynamics", ["mace", "sevennet"], "battery_dfn"),
    "catalysis": ("forces", ["equivariant", "mace"], "adsorption_kinetics"),
}


def recommend_workflow(records: list[dict], index: dict[str, list[int]] | None, system_type: str = "crystal", query: str = "", dft_budget: str = "minimal", limit: int = 5) -> dict:
    tag, kws, sid = RULES.get(system_type, RULES["crystal"])
    hits = select_records(records, query.strip(), inverted_index=index) if query.strip() else []
    if len(hits) < limit:
        seen = {r["id"] for r in hits}
        hits += [r for r in sorted(records, key=lambda r: (-((3 if tag in r["tags"] else 0) + (4 if dft_budget == "minimal" and "uMLIP" in r["tags"] else 0) + sum(2 for kw in kws if kw in (r["name"] + " " + r["description"]).casefold())), r["name"].casefold())) if r["id"] not in seen][: limit - len(hits)]
    return {"schema": "qas-copilot/2", "system_type": system_type, "recommended_sim": sid, "cmd": f"qas sim {sid} --agent", "verifier": "python evidence/verify_science.py", "models": agent_compact(hits, limit)["items"]}
