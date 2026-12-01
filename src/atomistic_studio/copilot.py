"""Low-token AI Copilot workflow, model, and simulation recommender."""

from __future__ import annotations

from .catalog import agent_compact, select_records

RULES = {
    "molecule": ("forces", ["equivariant", "orb", "mace"], "umlip_distill", "python evidence/verify_science.py"),
    "crystal": ("periodic", ["mace", "sevennet", "mattersim"], "umlip_distill", "python evidence/verify_science.py"),
    "excited_state": ("quantum-hardware", ["vibronic", "wavefunction"], "vibronic_mqb", "python evidence/verify_science.py"),
    "spin_magnet": ("quantum-hardware", ["ferminet", "paulinet", "hamiltonian"], "smm_spin", "python evidence/verify_science.py"),
    "battery": ("dynamics", ["mace", "sevennet"], "battery_dfn", "python evidence/verify_science.py"),
    "catalysis": ("forces", ["equivariant", "mace"], "adsorption_kinetics", "python evidence/verify_science.py"),
}


def recommend_workflow(records: list[dict], index: dict[str, list[int]] | None, system_type: str = "crystal", query: str = "", dft_budget: str = "minimal", limit: int = 5) -> dict:
    tag, keywords, sim_id, verifier = RULES.get(system_type, RULES["crystal"])
    hits = select_records(records, query=query.strip(), inverted_index=index) if query.strip() else []
    if len(hits) < limit:
        ranked = sorted(
            records,
            key=lambda r: (
                -(
                    (3 if tag in r["tags"] else 0)
                    + (4 if dft_budget == "minimal" and "uMLIP" in r["tags"] else 0)
                    + sum(2 for kw in keywords if kw in (r["name"] + " " + r["description"]).casefold())
                ),
                r["name"].casefold(),
            ),
        )
        seen = {r["id"] for r in hits}
        for r in ranked:
            if r["id"] not in seen:
                hits.append(r)
                seen.add(r["id"])
            if len(hits) >= limit:
                break
    return {
        "schema": "qas-copilot/2",
        "system_type": system_type,
        "recommended_sim": sim_id,
        "cmd": f"qas sim {sim_id} --agent",
        "verifier": verifier,
        "models": agent_compact(hits, limit=limit)["items"],
    }
