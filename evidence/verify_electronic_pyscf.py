"""Verify builtin H2 RHF and FCI electronic energies against independent ASE + PySCF."""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from ase import Atoms
from pyscf import fci, gto, lib, scf

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ROOT / "src"))

from atomistic_studio.quantum_parity import h2_sto3g_energies  # noqa: E402


def main() -> dict:
    lib.num_threads(1)
    max_rhf_err = 0.0
    max_fci_err = 0.0
    rows = []
    for distance in (0.50, 0.74, 1.50, 2.50):
        atoms = Atoms("H2", positions=[(0.0, 0.0, 0.0), (0.0, 0.0, distance)])
        mol = gto.M(
            atom=list(zip(atoms.get_chemical_symbols(), atoms.positions)),
            unit="Angstrom",
            basis="sto-3g",
            spin=0,
            charge=0,
            verbose=0,
        )
        mf = scf.RHF(mol).run()
        if not mf.converged:
            raise RuntimeError(f"PySCF RHF failed to converge at {distance} A")
        ci_e = float(fci.FCI(mf).kernel()[0])
        builtin_rhf, builtin_fci = h2_sto3g_energies(distance)
        err_rhf = abs(builtin_rhf - float(mf.e_tot))
        err_fci = abs(builtin_fci - ci_e)
        max_rhf_err = max(max_rhf_err, err_rhf)
        max_fci_err = max(max_fci_err, err_fci)
        np.testing.assert_allclose([err_rhf, err_fci], 0.0, atol=2e-7, rtol=0.0)
        rows.append({"r": distance, "err_rhf": err_rhf, "err_fci": err_fci})

    print(f"PySCF RHF/FCI Parity PASSED | max_rhf_err={max_rhf_err:.2e} Eh | max_fci_err={max_fci_err:.2e} Eh")
    return {"verdict": "PASS", "max_rhf_err_eh": max_rhf_err, "max_fci_err_eh": max_fci_err, "rows": rows}


if __name__ == "__main__":
    main()
