# Quantum Atomistic Studio

**Zero-backend computational chemistry, uMLIP distillation, and non-adiabatic quantum dynamics studio — engineered for researchers, industry drylabs, GSoC 2027 contributors, and AI agents.**

[![Open Live Studio](https://img.shields.io/badge/OPEN-LIVE%20STUDIO-145348?style=for-the-badge)](https://tun539.github.io/quantum-atomistic-studio/)
[![Download Offline App](https://img.shields.io/badge/DOWNLOAD-OFFLINE%20ZIP-0f766e?style=for-the-badge)](https://tun539.github.io/quantum-atomistic-studio/quantum-atomistic-studio-offline.zip)
[![AI Search llms.txt](https://img.shields.io/badge/AI%20INDEX-llms.txt-6d28d9?style=for-the-badge)](https://tun539.github.io/quantum-atomistic-studio/llms.txt)
[![CI & Physics Audit](https://github.com/tun539/quantum-atomistic-studio/actions/workflows/ci-deploy.yml/badge.svg)](https://github.com/tun539/quantum-atomistic-studio/actions/workflows/ci-deploy.yml)

---

## Why This Exists (4 Scientific Pillars in One Lean Workbench)

| Pillar | Scientific Foundation | What You Can Run Immediately | Independent Verification |
|---|---|---|---|
| **1. Atomistic ML Atlas** | [Eipgen / tun539 Catalogue](https://github.com/Eipgen/Atomistic-Machine-Learning-for-Computational-Chemistry) | Inverted-index sub-ms offline search over 190+ models, capability tags, BibTeX/CSV/JSON exports & auto-sync | `tests/test_core.py`, `tests/test_sync.sh` |
| **2. Data-Efficient uMLIP Distillation** | [Zhang et al., *npj Comput. Mater.* 2026](https://www.nature.com/articles/s41524-026-02023-y) (`10.1038/s41524-026-02023-y`) | High-T uMLIP exploration → **MSD soft-mode stability filter** → **D-optimal active selection** → minimal-DFT distillation | `evidence/verify_forces_ase.py`, `evidence/verify_dynamics_invariants.py` |
| **3. Light-Driven Vibronic Quantum Dynamics** | [Navickas, Kassal & Tan, *JACS* 2025](https://phys.org/news/2025-05-quantum-simulation-captures-driven-chemical.html) (`10.1021/jacs.5c03336`) | Real-time Mixed-Qudit-Boson (MQB) photoexcitation dynamics, Fock truncation check & Lindblad open-system dephasing | `evidence/verify_dynamics_invariants.py` (norm `< 1e-11`) |
| **4. Quantum Materials & 1st-Principles Parity** | [UTokyo Quantum Initiative Project 00025](https://www.u-tokyo.ac.jp/adm/uci/en/projects/quantum/project_00025.html) | $\text{H}_2$ RHF breakdown vs exact FCI, single-molecule magnet spin-crossover & crystal/molecule parity | `evidence/verify_electronic_pyscf.py`, `verify_crystal_pymatgen.py`, `verify_molecules_rdkit.py` |

---

## 30-Second Quickstart (Zero Dead Time)

1. **In Browser (0 install):** Open the **[Live Studio](https://tun539.github.io/quantum-atomistic-studio/)**, click **`30s Guided Demo`**, switch roles (`Newcomer`, `Comp-Chem`, `ML & Quantum`, `GSoC 2027 / PI`), toggle **`EN / VI`** or **`Okabe–Ito`**, press **`Ctrl+K`**, and export a **SHA-256 Evidence Packet**.
2. **In Python / CLI:**
   ```sh
   pip install -e ".[dev]"
   qas search "equivariant" --agent
   qas recommend --system crystal --budget minimal --agent
   qas distill --budget 8 --temp 1050 --out distill.json
   qas vibronic --coupling 0.35 --nvib 10 --out vibronic.json
   ```
3. **In AI Agents (100× Fewer Tokens via Built-In MCP Server):**
   ```sh
   qas-mcp   # or: python -m atomistic_studio.mcp_server
   ```
   See [docs/COPILOT_MCP.md](docs/COPILOT_MCP.md) and [AGENTS.md](AGENTS.md).

---

## Built-In Scientific Verification Suite (`evidence/`)

Every pull request and `main` push verifies core math against independent community packages on GitHub Actions:

```sh
pip install -e ".[science,dev]"
python evidence/run_all.py
```

- **ASE (`EMT` & `LennardJones`):** Signed force vs central finite-difference residual `< 1e-5 eV/Å` (32-atom periodic Cu + 25-point $\text{Ar}_2$ scan).
- **PySCF (`RHF` & `FCI`):** Cross-checks STO-3G electronic ground states across `[0.50, 0.74, 1.50, 2.50] Å` to `< 2e-7 Eh`.
- **pymatgen:** Verifies `Fm-3m` Cu (`#225`, `CN=12`) and `Pm-3m` $\text{SrTiO}_3$ (`TiO6` octahedral symmetry).
- **RDKit:** Validates SMILES sanitization, 3D ETKDGv3 conformers (Pyrazine, Benzene, Aspirin), and hypervalent negative controls.

---

## Architecture, GSoC 2027 & Documentation

- [Architecture & Token/Speed Design](docs/ARCHITECTURE.md)
- [MCP Server & Agent Integration (`--agent`)](docs/COPILOT_MCP.md)
- [Scientific Ecosystem Landscape](docs/LANDSCAPE.md)
- [GSoC 2027 Roadmap & 5-Minute Contributor Guide](CONTRIBUTING.md)
- [Citation Metadata](CITATION.cff) · [CodeMeta](codemeta.json) · [MIT License](LICENSE)
