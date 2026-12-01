"""Central low-token registry for sources, 8 scientific simulations, and GSoC/drylab map."""

from __future__ import annotations

REPO_SLUG = "tun539/quantum-atomistic-studio"
REPO_URL = f"https://github.com/{REPO_SLUG}"
LIVE_URL = "https://tun539.github.io/quantum-atomistic-studio/"
UPSTREAM_URL = "https://github.com/Eipgen/Atomistic-Machine-Learning-for-Computational-Chemistry"

SOURCES = (
    {"id": "atlas", "pillar": "Atomistic ML Atlas", "url": UPSTREAM_URL},
    {"id": "umlip-2026", "pillar": "Data-Efficient uMLIP Distillation", "url": "https://www.nature.com/articles/s41524-026-02023-y", "doi": "10.1038/s41524-026-02023-y"},
    {"id": "vibronic-2025", "pillar": "Light-Driven Vibronic Dynamics", "url": "https://phys.org/news/2025-05-quantum-simulation-captures-driven-chemical.html", "doi": "10.1021/jacs.5c03336"},
    {"id": "utokyo-q25", "pillar": "Quantum Chemistry for Quantum Computers", "url": "https://www.u-tokyo.ac.jp/adm/uci/en/projects/quantum/project_00025.html"},
)

SIM_META = (
    ("umlip_distill", "uMLIP Distillation", "uMLIP HT-MD + MSD stability guard + D-optimal active DFT"),
    ("vibronic_mqb", "Vibronic MQB Dynamics", "Photoexcited non-adiabatic Schrödinger/Lindblad + gate count"),
    ("h2_fci", "H2 RHF vs FCI Scan", "Contracted STO-3G static correlation breakdown vs PySCF"),
    ("smm_spin", "SMM Spin Crossover", "Single-molecule magnet Zeeman crossover & entanglement entropy"),
    ("langevin_md", "Langevin BAOAB MD", "Double-well Boltzmann sampling parity & symplectic drift"),
    ("vqe_ansatz", "2-Qubit VQE Circuit", "Hardware-efficient variational quantum eigensolver -> FCI"),
    ("battery_dfn", "Battery SPM vs DFN", "Electrochemical C-rate electrolyte polarization vs PyBaMM"),
    ("adsorption_kinetics", "Sabatier Catalysis", "DFT/uMLIP descriptor BEP volcano turnover frequency"),
)


def repo_map() -> dict:
    """Compact <140-token architectural index for LLM agents and lightweight models."""
    return {
        "schema": "qas-repo-map/2",
        "repo": REPO_SLUG,
        "live": LIVE_URL,
        "sims": [s[0] for s in SIM_META],
        "cmds": {
            "cli": "qas sim <id> --agent | qas search <q> --agent | qas recommend --agent",
            "mcp": "qas-mcp",
            "test": "ruff check . && pytest -q && node tests/test_web.cjs",
            "science": "python evidence/verify_science.py",
        },
        "files": {
            "sims": "src/atomistic_studio/sims.py",
            "catalog": "src/atomistic_studio/catalog.py",
            "copilot_mcp": "src/atomistic_studio/mcp_server.py",
            "studio": "studio/app.js",
            "verifiers": "evidence/verify_science.py",
        },
    }
