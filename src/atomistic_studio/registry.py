"""Central plugin, scientific source, and lab registry for the 1% extensible core."""

from __future__ import annotations

REPO_SLUG = "tun539/quantum-atomistic-studio"
REPO_URL = f"https://github.com/{REPO_SLUG}"
LIVE_URL = "https://tun539.github.io/quantum-atomistic-studio/"
UPSTREAM_CATALOG_REPO = "Eipgen/Atomistic-Machine-Learning-for-Computational-Chemistry"

SOURCES = (
    {
        "id": "atlas",
        "title": "Atomistic Machine Learning for Computational Chemistry",
        "url": f"https://github.com/{UPSTREAM_CATALOG_REPO}",
        "pillar": "Model Discovery & Provenance",
    },
    {
        "id": "umlip-2026",
        "title": "Constructing machine learning interatomic potentials with minimum amount of ab initio data",
        "url": "https://www.nature.com/articles/s41524-026-02023-y",
        "doi": "10.1038/s41524-026-02023-y",
        "pillar": "Data-Efficient uMLIP Distillation",
    },
    {
        "id": "vibronic-2025",
        "title": "Experimental Quantum Simulation of Chemical Dynamics",
        "url": "https://phys.org/news/2025-05-quantum-simulation-captures-driven-chemical.html",
        "doi": "10.1021/jacs.5c03336",
        "pillar": "Light-Driven Non-Adiabatic Vibronic Dynamics",
    },
    {
        "id": "utokyo-q25",
        "title": "Quantum chemistry for quantum computers (UTokyo Compass Initiative Project 00025)",
        "url": "https://www.u-tokyo.ac.jp/adm/uci/en/projects/quantum/project_00025.html",
        "pillar": "Quantum Materials & First-Principles Parity",
    },
)

LABS = (
    {
        "id": "atlas",
        "title": "Atomistic ML Atlas",
        "subtitle": "Inverted-index offline discovery, BibTeX & SHA-256 shortlists across 190+ models",
        "comparisonKey": "atlas-shortlist/1",
        "sourceRef": "atlas",
    },
    {
        "id": "umlip",
        "title": "Data-Efficient uMLIP Distillation",
        "subtitle": "High-T uMLIP MD sampling, MSD stability guard & minimal-DFT active selection",
        "comparisonKey": "umlip-distill/1",
        "sourceRef": "umlip-2026",
    },
    {
        "id": "vibronic",
        "title": "Light-Driven Vibronic Dynamics",
        "subtitle": "Non-adiabatic MQB vs qubit dynamics, open-system dephasing & Fock convergence",
        "comparisonKey": "vibronic-mqb/1",
        "sourceRef": "vibronic-2025",
    },
    {
        "id": "parity",
        "title": "Quantum Materials & 1st-Principles Parity",
        "subtitle": "Bond correlation (RHF vs FCI), spin-crossover gap & ASE/PySCF/pymatgen/RDKit audit",
        "comparisonKey": "quantum-parity/1",
        "sourceRef": "utokyo-q25",
    },
)


def repo_map() -> dict:
    """Return a compact, low-token architectural map for AI agents and MCP clients."""
    return {
        "schema": "qas-repo-map/1",
        "repo": REPO_SLUG,
        "live": LIVE_URL,
        "entrypoints": {
            "cli": "python -m atomistic_studio",
            "mcp": "python -m atomistic_studio.mcp_server",
            "build": "python scripts/build_site.py --out _site",
            "tests": "pytest -q && node tests/test_web.cjs",
            "verifiers": "python evidence/run_all.py",
        },
        "modules": {
            "registry": "src/atomistic_studio/registry.py",
            "catalog": "src/atomistic_studio/catalog.py",
            "umlip_distill": "src/atomistic_studio/umlip_distill.py",
            "vibronic_dynamics": "src/atomistic_studio/vibronic_dynamics.py",
            "quantum_parity": "src/atomistic_studio/quantum_parity.py",
            "copilot": "src/atomistic_studio/copilot.py",
            "mcp_server": "src/atomistic_studio/mcp_server.py",
            "studio_shell": "studio/index.html",
        },
        "labs": [lab["id"] for lab in LABS],
        "sources": SOURCES,
    }
