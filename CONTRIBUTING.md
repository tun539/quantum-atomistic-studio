# Contributing & GSoC 2027 Starter Tracks

Welcome! This codebase is designed so newcomers reach their first verified contribution in **under 10 minutes** (90% faster onboarding).

## 5-Minute Local or Cloud Verification

1. **Test Python core + MCP server + CLI:**
   ```sh
   pip install -e ".[dev]"
   ruff check . && pytest -q
   ```
2. **Build the offline Studio & verify JS/DOM/SEO artifacts:**
   ```sh
   python scripts/build_site.py --out _site
   node tests/test_web.cjs
   ```
3. **Run full third-party physics parity (`ASE`, `PySCF`, `pymatgen`, `RDKit`):**
   ```sh
   pip install -e ".[science]"
   python evidence/run_all.py
   ```

## GSoC 2027 & Research Fellowship Project Ideas

Because this v0.1 release is the **1% extensible core**, new capabilities drop into `src/atomistic_studio/` + `studio/prds/` without modifying core infrastructure:

1. **Track A — Real uMLIP Teacher Adapters (MACE-MP0 / Orb-V3 / SevenNet):** Implement an ASE Calculator adapter in `src/atomistic_studio/umlip_distill.py` streaming live phonon/MSD instability curves into the Studio JSON bridge.
2. **Track B — Multi-Mode Vibronic & Circuit Compilation (PennyLane / QuTiP):** Extend `vibronic_dynamics.py` from 1 vibrational mode to $M$-mode Franck–Condon chains and emit OpenQASM / trapped-ion MQB gate schedules.
3. **Track C — Quantum Material Spin-Crossover Benchmarks (UTokyo Q25):** Add Hubbard-Kanamori & crystal-field spin-crossover Hamiltonians to `quantum_parity.py` with `pymatgen` CIF imports.
4. **Track D — Semantic Model Graph & Agentic Discovery:** Upgrade `copilot.py` with citation-graph ranking and automated benchmark extraction.
