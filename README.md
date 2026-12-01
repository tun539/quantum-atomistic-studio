# Quantum Atomistic Studio (v0.2)

**Zero-backend computational chemistry, quantum dynamics, and atomistic ML studio — 8 verified simulations, 180+ indexed models, 7 scientific CI oracles, and 100× token savings for AI agents.**

[![Open Live Studio](https://img.shields.io/badge/OPEN-LIVE%20STUDIO-145348?style=for-the-badge)](https://tun539.github.io/quantum-atomistic-studio/)
[![Download Offline ZIP](https://img.shields.io/badge/DOWNLOAD-OFFLINE%20ZIP-0f766e?style=for-the-badge)](https://tun539.github.io/quantum-atomistic-studio/quantum-atomistic-studio-offline.zip)
[![AI Index llms.txt](https://img.shields.io/badge/AI%20INDEX-llms.txt-6d28d9?style=for-the-badge)](https://tun539.github.io/quantum-atomistic-studio/llms.txt)
[![CI & 7-Oracle Audits](https://github.com/tun539/quantum-atomistic-studio/actions/workflows/ci-deploy.yml/badge.svg)](https://github.com/tun539/quantum-atomistic-studio/actions/workflows/ci-deploy.yml)

---

## 8 Interactive Simulations & 7 External Scientific Oracles

| # | Simulation (`qas sim <id>`) | Scientific Domain & Reference | Verified Against |
|---|---|---|---|
| 1 | `umlip_distill` | High-T uMLIP MD + MSD soft-mode filter + D-optimal active DFT ([*npj Comput. Mater.* 2026](https://www.nature.com/articles/s41524-026-02023-y)) | `ASE`, active-learning invariants |
| 2 | `vibronic_mqb` | Non-adiabatic Mixed-Qudit-Boson dynamics & Lindblad decoherence ([*JACS* 2025](https://phys.org/news/2025-05-quantum-simulation-captures-driven-chemical.html)) | **`QuTiP` `mesolve`**, `SciPy expm` |
| 3 | `h2_fci` | Contracted STO-3G RHF breakdown vs exact Full-CI ([UTokyo Q25](https://www.u-tokyo.ac.jp/adm/uci/en/projects/quantum/project_00025.html)) | **`PySCF`** `scf.RHF` & `fci.FCI` |
| 4 | `smm_spin` | Single-molecule magnet Zeeman spin-crossover & entanglement ([UTokyo Q25](https://www.u-tokyo.ac.jp/adm/uci/en/projects/quantum/project_00025.html)) | Exact diagonalization + `pymatgen` |
| 5 | `langevin_md` | BAOAB Langevin double-well Boltzmann sampling & barrier crossings | Analytical Boltzmann parity |
| 6 | `vqe_ansatz` | 2-qubit variational quantum eigensolver converging to exact FCI (`< 1.6 mHa`) | **`PySCF`** exact ground truth |
| 7 | `battery_dfn` | Electrochemical reduced-order SPM vs full DFN high-C polarization | **`PyBaMM`** `Chen2020` `CasadiSolver` |
| 8 | `adsorption_kinetics` | Industrial Sabatier catalysis volcano via BEP scaling relations | **`ASE`** & **`RDKit`** geometries |

---

## 30-Second Quickstart (90% Faster Onboarding)

1. **Browser (0 install):** Open **[Live Studio](https://tun539.github.io/quantum-atomistic-studio/)**, explore all **8 Simulations**, search **180+ models** ([Eipgen/tun539 Catalogue](https://github.com/Eipgen/Atomistic-Machine-Learning-for-Computational-Chemistry)), toggle **`EN/VI`** or **`Okabe–Ito`**, press **`Ctrl+K`**, and click **`30s Guided Demo`**.
2. **CLI & Python:**
   ```sh
   pip install -e ".[dev]"
   qas sim vqe_ansatz --agent
   qas search "equivariant" --agent
   qas recommend --system battery --agent
   ```
3. **AI Agents via Built-In MCP Server (`100×` fewer tokens):** `qas-mcp` (`python -m atomistic_studio.mcp_server`) — see [docs/COPILOT_MCP.md](docs/COPILOT_MCP.md) & [AGENTS.md](AGENTS.md).
4. **Full 7-Oracle Science Suite (`ASE`, `PySCF`, `QuTiP`, `pymatgen`, `RDKit`, `Biopython`, `PyBaMM`):**
   ```sh
   pip install -e ".[science]"
   python evidence/verify_science.py
   ```

[Architecture](docs/ARCHITECTURE.md) · [GSoC 2027 & Contributing](CONTRIBUTING.md) · [Ecosystem Landscape](docs/LANDSCAPE.md) · [CITATION.cff](CITATION.cff)
