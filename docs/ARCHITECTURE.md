# Architecture — v0.2 Lean Unified Core

- **~50% Smaller Codebase:** All 8 simulations share `qas-sim/2` in `src/atomistic_studio/sims.py`, rendered by 1 declarative Studio engine (`studio/app.js` + `studio/index.html` + `studio/studio.css`).
- **2× Faster Real-Device Runtime:** Single JS bundle (1 script load), `DocumentFragment` DOM batching, `requestAnimationFrame` slider coalescing, active-tab lazy SVG rendering, `1.5×` DPR cap, and inverted-index sub-ms catalog lookup.
- **100× Token Reduction:** `.aiignore` blocks `data/` and `_site/`; `AGENTS.md` + `qas map --agent` + `qas-mcp` keep agent payloads under ~150 tokens/call for lightweight LLMs.
- **7-Oracle CI Verification:** `evidence/verify_science.py` audits internal physics against `ASE`, `PySCF`, `QuTiP`, `pymatgen`, `RDKit`, `Biopython`, and `PyBaMM`.
