# Quantum Atomistic Studio — Agent Guide (`AGENTS.md`)

- **Default branch**: `main` · **CI/Pages**: `.github/workflows/ci-deploy.yml`
- **100x Token Rule**: Never read `data/catalog_sources.md` (~46 KB) or `_site/` into context. Use `python -m atomistic_studio map --agent` or `qas-mcp` (`src/atomistic_studio/mcp_server.py`) for compact `<150`-token queries.
- **Core Modules (`src/atomistic_studio/`)**:
  - `registry.py` (plugin/source registry), `catalog.py` (inverted index & BibTeX/CSV/JSON),
  - `umlip_distill.py` (HT-MD + MSD guard + D-optimal active DFT distillation),
  - `vibronic_dynamics.py` (MQB non-adiabatic Schrödinger/Lindblad dynamics),
  - `quantum_parity.py` (H2 RHF/FCI & SMM spin crossover), `copilot.py`, `mcp_server.py`, `cli.py`.
- **Unified Studio (`studio/`)**: 1 shell (`index.html`), 1 CSS (`studio.css`), 4 JS modules (`core.js`, `charts.js`, `mol3d.js`, `labs.js`), declarative PRD (`studio/prds/benchmarks.prd.json`).
- **Verification commands**:
  1. `ruff check . && pytest -q`
  2. `python evidence/run_all.py` (ASE, PySCF, pymatgen, RDKit, physics invariants)
  3. `python scripts/build_site.py --out _site && node tests/test_web.cjs`
  4. `bash tests/test_sync.sh`
  5. `node scripts/verify_live_chrome.cjs --studio-dir _site`
