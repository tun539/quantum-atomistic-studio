# Contributing & GSoC 2027 Tracks

Add a new simulation or verifier to this **1% extensible core** in < 10 minutes:

1. Add one function returning `_spec(...)` inside `src/atomistic_studio/sims.py` and register its 1-line tuple in `SIM_META` (`src/atomistic_studio/registry.py`) — the CLI, MCP server, Studio UI sliders, charts, and SHA-256 packets pick it up automatically.
2. Verify locally or via PR CI: `ruff check . && pytest -q && python scripts/build_site.py --out _site && node tests/test_web.cjs`.
3. Run 7-oracle physics parity: `python evidence/verify_science.py`.

## GSoC 2027 & Research Fellowship Tracks
- **uMLIP Calculators:** Plug live `MACE-MP0`, `Orb-V3`, or `SevenNet` ASE calculators into `sim_umlip_distill`.
- **Quantum Dynamics & Circuits:** Extend `sim_vibronic_mqb` & `sim_vqe_ansatz` to multi-mode vibronic chains and OpenQASM circuit emission.
- **Materials & Electrochemistry:** Add `pymatgen` CIF imports to `sim_smm_spin` and thermal electrolyte coupling to `sim_battery_dfn`.
