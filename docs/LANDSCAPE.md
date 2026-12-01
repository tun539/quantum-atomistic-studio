# Scientific Ecosystem Landscape & Positioning

| Project / Standard | Primary Focus | How Quantum Atomistic Studio Complements It |
|---|---|---|
| **Atomistic ML Catalogue (`Eipgen/tun539`)** | Curated Markdown index of 190+ MLIP & QC methods | Preserves full provenance & automated upstream sync while adding inverted-index search, BibTeX export & live active-learning/quantum labs |
| **ASE (`ase`)** | Python atomistic simulation interface & calculators | Acts as independent reference oracle (`EMT`, `LennardJones`, geometries) in CI (`evidence/verify_forces_ase.py`) |
| **PySCF (`pyscf`)** | Ab initio Hartree-Fock, DFT, MP2, CCSD, FCI | Validates built-in STO-3G RHF & Full-CI curves to `< 2e-7 Eh` in CI (`evidence/verify_electronic_pyscf.py`) |
| **pymatgen** | Crystal structures, spacegroups, materials screening | Validates `Fm-3m` & `Pm-3m` lattice symmetry & coordination parity (`evidence/verify_crystal_pymatgen.py`) |
| **RDKit** | Cheminformatics, SMILES sanitization & ETKDGv3 | Validates photoactive molecule geometries & valence guards (`evidence/verify_molecules_rdkit.py`) |
| **MACE / Orb / SevenNet / MatterSim / UMA** | Universal pretrained atomistic foundation models | Studio Pillar 2 models the uMLIP HT-sampling + MSD stability filter + minimal-DFT distillation workflow (*npj Comput. Mater.* 2026) |
| **Trapped-Ion MQB / QuTiP / PennyLane** | Quantum simulation & open quantum dynamics | Studio Pillar 3 benchmarks Mixed-Qudit-Boson non-adiabatic vibronic dynamics & Fock convergence (*JACS* 2025) |
