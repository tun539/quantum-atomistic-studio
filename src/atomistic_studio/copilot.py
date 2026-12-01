"""Deterministic AI Copilot recommender returning low-token scientific workflows."""

from __future__ import annotations

from .catalog import agent_compact, select_records

SYSTEM_RULES = {
    "molecule": {
        "tags": ["energy", "forces"],
        "keywords": ["equivariant", "orb", "mace", "molecular"],
        "pillar": "umlip",
        "verifier": "python evidence/verify_molecules_rdkit.py && python evidence/verify_electronic_pyscf.py",
    },
    "crystal": {
        "tags": ["periodic", "forces"],
        "keywords": ["mace", "sevennet", "mattersim", "crystal"],
        "pillar": "umlip",
        "verifier": "python evidence/verify_crystal_pymatgen.py && python evidence/verify_forces_ase.py",
    },
    "excited_state": {
        "tags": ["quantum-hardware", "dynamics"],
        "keywords": ["vibronic", "wavefunction", "fock", "schrodinger"],
        "pillar": "vibronic",
        "verifier": "python evidence/verify_dynamics_invariants.py",
    },
    "spin_magnet": {
        "tags": ["quantum-hardware"],
        "keywords": ["ferminet", "paulinet", "hamiltonian", "quantum"],
        "pillar": "parity",
        "verifier": "python evidence/verify_electronic_pyscf.py && python evidence/verify_crystal_pymatgen.py",
    },
}


def recommend_workflow(
    records: list[dict],
    inverted_index: dict[str, list[int]] | None,
    system_type: str = "crystal",
    query: str = "",
    dft_budget: str = "minimal",
    limit: int = 5,
) -> dict:
    """Recommend models, distillation/dynamics pillar, and verification commands in <200 tokens."""
    rule = SYSTEM_RULES.get(system_type, SYSTEM_RULES["crystal"])
    search_query = query.strip()
    matched = select_records(records, query=search_query, inverted_index=inverted_index) if search_query else []

    if len(matched) < limit:
        # Rank candidates by capability tag overlap + keyword matches
        scored: list[tuple[int, dict]] = []
        for rec in records:
            score = sum(3 for t in rule["tags"] if t in rec["tags"])
            text = (rec["name"] + " " + rec["description"]).casefold()
            score += sum(2 for kw in rule["keywords"] if kw in text)
            if "uMLIP" in rec["tags"] and dft_budget == "minimal":
                score += 4
            if rec["kind"] == "Code repository":
                score += 1
            if score > 0:
                scored.append((score, rec))
        scored.sort(key=lambda item: (-item[0], item[1]["name"].casefold()))
        seen = {r["id"] for r in matched}
        for _, rec in scored:
            if rec["id"] not in seen:
                matched.append(rec)
                seen.add(rec["id"])
            if len(matched) >= limit:
                break

    strategy = (
        "Pretrained uMLIP HT-MD + MSD stability filter + D-optimal active selection (npj Comput. Mater. 2026)"
        if dft_budget == "minimal" and system_type in {"molecule", "crystal"}
        else "Exact MQB vibronic propagation & Fock convergence audit (JACS 2025)"
        if system_type == "excited_state"
        else "Exact spin/FCI diagonalization vs classical mean-field baseline (UTokyo Q25)"
    )

    return {
        "schema": "qas-copilot/1",
        "system_type": system_type,
        "dft_budget": dft_budget,
        "recommended_pillar": rule["pillar"],
        "strategy": strategy,
        "verification_command": rule["verifier"],
        "models": agent_compact(matched, limit=limit)["items"],
    }
