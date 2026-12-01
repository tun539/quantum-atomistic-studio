"""Verify pymatgen crystal symmetry, coordination, and nearest-neighbor lattice parity."""

from __future__ import annotations

import importlib.metadata
import math

from pymatgen.core import Lattice, Structure
from pymatgen.symmetry.analyzer import SpacegroupAnalyzer


def main() -> dict:
    a_cu = 3.6149
    fcc_cu = Structure.from_spacegroup("Fm-3m", Lattice.cubic(a_cu), ["Cu"], [[0.0, 0.0, 0.0]])
    sga = SpacegroupAnalyzer(fcc_cu, symprec=1e-4)
    sg_sym = sga.get_space_group_symbol()
    sg_num = sga.get_space_group_number()
    assert sg_sym == "Fm-3m" and sg_num == 225, f"Unexpected spacegroup: {sg_sym} (#{sg_num})"
    nn_dists = sorted(n.nn_distance for n in fcc_cu.get_neighbors(fcc_cu[0], r=3.0))
    assert len(nn_dists) == 12, f"Expected CN=12, got {len(nn_dists)}"
    nn_theory = a_cu / math.sqrt(2.0)
    nn_err = abs(nn_dists[0] - nn_theory)
    assert nn_err < 1e-10, f"NN error too large: {nn_err}"

    # Perovskite Pm-3m SrTiO3 reference (quantum-material oxide template)
    a_sto = 3.905
    perovskite = Structure.from_spacegroup(
        "Pm-3m",
        Lattice.cubic(a_sto),
        ["Sr", "Ti", "O"],
        [[0.0, 0.0, 0.0], [0.5, 0.5, 0.5], [0.5, 0.5, 0.0]],
    )
    assert len(perovskite) == 5, f"Expected 5 sites in Pm-3m SrTiO3, got {len(perovskite)}"
    ti_o = sorted(n.nn_distance for n in perovskite.get_neighbors(perovskite[1], r=2.2))
    assert len(ti_o) == 6, f"Expected octahedral TiO6 coordination, got {len(ti_o)}"

    ver = importlib.metadata.version("pymatgen")
    print(f"pymatgen {ver} Crystal Parity PASSED | Cu Fm-3m CN=12 err={nn_err:.2e} A | SrTiO3 Pm-3m TiO6=6")
    return {
        "verdict": "PASS",
        "pymatgen_version": ver,
        "cu_nn_err_ang": nn_err,
        "cu_cn": len(nn_dists),
        "sto_ti_octa_cn": len(ti_o),
    }


if __name__ == "__main__":
    main()
