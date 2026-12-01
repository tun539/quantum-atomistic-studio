# Quantum Atomistic Studio v0.2 — Agent Map (<200 tokens)

- **100x Token Rule**: Never scan `data/` or `_site/`. Run `qas map --agent` or `qas-mcp` (`src/atomistic_studio/mcp_server.py`).
- **8 Simulations (`src/atomistic_studio/sims.py`)**: `umlip_distill`, `vibronic_mqb`, `h2_fci`, `smm_spin`, `langevin_md`, `vqe_ansatz`, `battery_dfn`, `adsorption_kinetics` (all emit unified `qas-sim/2` schema).
- **Single-Bundle UI (`studio/`)**: `index.html`, `studio.css`, `app.js`, `prds/benchmarks.prd.json`.
- **Checks**:
  - Fast: `ruff check . && pytest -q && bash tests/test_sync.sh`
  - Web: `python scripts/build_site.py --out _site && node tests/test_web.cjs && node scripts/verify_live_chrome.cjs --studio-dir _site`
  - 7-Oracle Science: `python evidence/verify_science.py` (`ASE`, `PySCF`, `QuTiP`, `pymatgen`, `RDKit`, `Biopython`, `PyBaMM`)
