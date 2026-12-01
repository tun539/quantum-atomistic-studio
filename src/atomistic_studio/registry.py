"""Central low-token registry."""

from __future__ import annotations

REPO_SLUG = "tun539/quantum-atomistic-studio"
REPO_URL = f"https://github.com/{REPO_SLUG}"
LIVE_URL = "https://tun539.github.io/quantum-atomistic-studio/"

SOURCES = (
    {"id": "atlas", "pillar": "Atomistic ML Atlas", "url": "https://github.com/Eipgen/Atomistic-Machine-Learning-for-Computational-Chemistry"},
    {"id": "umlip-2026", "pillar": "uMLIP Distillation", "url": "https://www.nature.com/articles/s41524-026-02023-y"},
    {"id": "vibronic-2025", "pillar": "Vibronic MQB", "url": "https://phys.org/news/2025-05-quantum-simulation-captures-driven-chemical.html"},
    {"id": "utokyo-q25", "pillar": "Quantum Chem QC", "url": "https://www.u-tokyo.ac.jp/adm/uci/en/projects/quantum/project_00025.html"},
)

SIM_META = (
    ("umlip_distill", "uMLIP Distillation", "HT-MD + MSD guard + D-opt DFT"),
    ("vibronic_mqb", "Vibronic MQB", "Photoexcited Schrödinger/Lindblad + gates"),
    ("h2_fci", "H2 RHF vs FCI", "Contracted STO-3G vs PySCF"),
    ("smm_spin", "SMM Spin Crossover", "Zeeman crossover & entanglement"),
    ("langevin_md", "Langevin BAOAB MD", "Double-well Boltzmann parity"),
    ("vqe_ansatz", "2-Qubit VQE", "Variational quantum eigensolver -> FCI"),
    ("battery_dfn", "Battery SPM vs DFN", "C-rate polarization vs PyBaMM"),
    ("adsorption_kinetics", "Sabatier Catalysis", "BEP volcano turnover frequency"),
)


def repo_map() -> dict:
    return {
        "schema": "qas-repo-map/2", "repo": REPO_SLUG, "live": LIVE_URL, "sims": [s[0] for s in SIM_META],
        "cmds": {"cli": "qas sim <id> --agent | qas search <q> --agent", "mcp": "qas-mcp", "test": "ruff check . && pytest -q && node tests/test_web.cjs", "science": "python evidence/verify_science.py"},
        "files": {"sims": "src/atomistic_studio/sims.py", "catalog": "src/atomistic_studio/catalog.py", "mcp": "src/atomistic_studio/mcp_server.py", "studio": "studio/app.js", "verifiers": "evidence/verify_science.py"},
    }
