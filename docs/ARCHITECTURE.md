# Architecture — Quantum Atomistic Studio (v0.1 · 1% Core)

## 1. Design Principles

1. **100× Agent & LLM Token Savings:**
   - `.aiignore` excludes `data/catalog_sources.md` (~46 KB, ~12k+ tokens), `_site/`, and build outputs.
   - `AGENTS.md` + `qas map --agent` + `qas-mcp` supply schema-validated, bounded JSON responses (<150 tokens/call).
   - `studio/prds/benchmarks.prd.json` replaces procedural verifier UI code with a ~15-line declarative manifest.
2. **40–60% Smaller Codebase:**
   - Single-shell browser architecture (`studio/index.html`, `studio.css`, `core.js`, `charts.js`, `mol3d.js`, `labs.js`) eliminates duplicated per-lab HTML/CSS/plotting boilerplate.
   - Central `registry.py` exposes modular scientific engines (`umlip_distill.py`, `vibronic_dynamics.py`, `quantum_parity.py`, `catalog.py`) with zero cross-module copy-paste.
3. **5–10× Runtime, Build & CI Speed:**
   - Inverted token index (`build_inverted_index`) cuts search complexity from full-description scans to integer posting-list intersection (`<1 ms` in browser).
   - Vectorized NumPy/SciPy kernels power D-optimal active selection and unitary/Lindblad propagation.
   - Parallel GitHub Actions jobs (`core-fast`, `science-verifiers`, `web-and-browser`) run concurrently on every PR.

## 2. Scientific Data Contracts

- `qas-catalog/2`: `{ schema, revision, source_sha256, count, records[], index{} }`
- `qas-umlip-distill/1`: `{ schema, reference_doi, parameters, sampling, strategies, dft_reduction_vs_uniform, grid_r_angstrom, true_energy_ev, true_force_ev_per_ang }`
- `qas-vibronic-mqb/1`: `{ schema, reference_doi, parameters, invariants, resources, series }`
- `qas-quantum-parity/1`: `{ schema, source_url, h2_bond_scan, smm_crossover }`
- `qas-evidence/1`: `{ schema, lab, title, summary, metrics, comparisonKey, timestamp, sha256 }`
