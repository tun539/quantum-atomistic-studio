"""Unified 7-oracle scientific verification suite (ASE, PySCF, QuTiP, pymatgen, RDKit, Biopython, PyBaMM)."""

from __future__ import annotations

import argparse
import io
import json
import math
import os
import sys
import warnings
from pathlib import Path

os.environ.setdefault("PYBAMM_DISABLE_TELEMETRY", "true")

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ROOT / "src"))

from atomistic_studio.sims import h2_sto3g_energies, run_all_sims, sim_vibronic_mqb


def verify_internal_8_sims() -> dict:
    sims = run_all_sims()
    assert len(sims) == 8
    d = sims["umlip_distill"]["metrics"]
    assert d["rejected_soft_mode_frames"] > 0
    assert d["force_rmse"]["uMLIP + MSD + D-opt"] <= d["force_rmse"]["Naive Uniform Grid"]
    v = sims["vibronic_mqb"]["metrics"]
    assert v["max_norm_error"] < 1e-11 and v["max_energy_drift"] < 1e-10
    assert sims["vqe_ansatz"]["metrics"]["vqe_error_mha"] < 1e-4
    assert sims["langevin_md"]["metrics"]["boltzmann_l1_err"] < 0.25
    assert sims["battery_dfn"]["metrics"]["rmse_mv"] > sims["battery_dfn"]["metrics"]["low_rate_rmse_mv"]
    return {"sims": len(sims), "vqe_err_mha": sims["vqe_ansatz"]["metrics"]["vqe_error_mha"], "norm_err": v["max_norm_error"]}


def verify_ase() -> dict:
    from ase import Atoms
    from ase.build import bulk
    from ase.calculators.emt import EMT
    from ase.calculators.lj import LennardJones

    cu = bulk("Cu", "fcc", a=3.6, cubic=True).repeat((2, 2, 2))
    cu.positions[0, 0] += 0.08
    cu.calc = EMT()
    fa, c0, h = float(cu.get_forces()[0, 0]), float(cu.positions[0, 0]), 1e-4
    cu.positions[0, 0] = c0 + h
    ep = float(cu.get_potential_energy())
    cu.positions[0, 0] = c0 - h
    em = float(cu.get_potential_energy())
    err_cu = abs(fa - (-(ep - em) / (2.0 * h)))
    assert err_cu < 1e-5

    ar = Atoms("Ar2", positions=[[0, 0, 0], [3.8, 0, 0]], pbc=False)
    ar.calc = LennardJones(sigma=3.40, epsilon=0.0103, rc=10.2, smooth=False)
    f_ar = float(ar.get_forces()[1, 0])
    ar.positions[1, 0] = 3.8 + h
    ep_a = float(ar.get_potential_energy())
    ar.positions[1, 0] = 3.8 - h
    em_a = float(ar.get_potential_energy())
    err_ar = abs(f_ar - (-(ep_a - em_a) / (2.0 * h)))
    assert err_ar < 1e-6
    return {"cu_err": err_cu, "ar_err": err_ar}


def verify_pyscf() -> dict:
    from ase import Atoms
    from pyscf import fci, gto, lib, scf

    lib.num_threads(1)
    max_err = 0.0
    for d in (0.50, 0.74, 1.50, 2.50):
        at = Atoms("H2", positions=[(0, 0, 0), (0, 0, d)])
        mol = gto.M(atom=list(zip(at.get_chemical_symbols(), at.positions)), unit="Angstrom", basis="sto-3g", verbose=0)
        mf = scf.RHF(mol).run()
        assert mf.converged
        ci_e = float(fci.FCI(mf).kernel()[0])
        b_rhf, b_fci = h2_sto3g_energies(d)
        max_err = max(max_err, abs(b_rhf - float(mf.e_tot)), abs(b_fci - ci_e))
    assert max_err < 2e-7
    return {"max_err_eh": max_err}


def verify_qutip() -> dict:
    import qutip as qt

    n_vib, gamma = 8, 0.08
    sim = sim_vibronic_mqb(coupling=0.35, n_vib=n_vib, dephasing=gamma)
    tlist = np.array(sim["chart"]["x"])
    sz = qt.tensor(qt.sigmaz(), qt.qeye(n_vib))
    sx = qt.tensor(qt.sigmax(), qt.qeye(n_vib))
    a = qt.tensor(qt.qeye(2), qt.destroy(n_vib))
    ham = 0.5 * 0.65 * sz + 0.55 * (a.dag() * a) + 0.5 * 0.48 * sz * (a + a.dag()) + 0.35 * sx * (a + a.dag())
    psi0 = qt.tensor(qt.basis(2, 0), qt.basis(n_vib, 0))
    p_s2 = qt.tensor(qt.basis(2, 0) * qt.basis(2, 0).dag(), qt.qeye(n_vib))
    res = qt.mesolve(ham, psi0, tlist, c_ops=[math.sqrt(gamma) * sz], e_ops=[p_s2])
    max_diff = float(np.max(np.abs(np.array(sim["chart"]["lines"][0]["y"]) - np.array(res.expect[0]))))
    assert max_diff < 2e-3, f"QuTiP parity diff {max_diff}"
    return {"qutip_linf_diff": max_diff}


def verify_pymatgen() -> dict:
    from pymatgen.core import Lattice, Structure
    from pymatgen.symmetry.analyzer import SpacegroupAnalyzer

    cu = Structure.from_spacegroup("Fm-3m", Lattice.cubic(3.6149), ["Cu"], [[0, 0, 0]])
    sga = SpacegroupAnalyzer(cu, symprec=1e-4)
    assert sga.get_space_group_number() == 225 and len(cu.get_neighbors(cu[0], r=3.0)) == 12
    sto = Structure.from_spacegroup("Pm-3m", Lattice.cubic(3.905), ["Sr", "Ti", "O"], [[0, 0, 0], [0.5, 0.5, 0.5], [0.5, 0.5, 0]])
    assert len(sto.get_neighbors(sto[1], r=2.2)) == 6
    return {"cu_cn": 12, "sto_ti_cn": 6}


def verify_rdkit() -> dict:
    from rdkit import Chem
    from rdkit.Chem import AllChem, Descriptors

    for smi in ("c1cnccn1", "c1ccccc1", "CC(=O)Oc1ccccc1C(=O)O", "Cn1cnc2c1c(=O)n(C)c(=O)n2C"):
        mol = Chem.AddHs(Chem.MolFromSmiles(smi))
        assert AllChem.EmbedMolecule(mol, AllChem.ETKDGv3()) == 0 and Descriptors.MolWt(mol) > 70
    assert Chem.MolFromSmiles("C(C)(C)(C)(C)C") is None
    return {"embedded": 4, "bad_valence_rejected": True}


def verify_biopython() -> dict:
    from Bio.PDB import PDBParser
    from Bio.SeqUtils.ProtParam import ProteinAnalysis

    mw = ProteinAnalysis("MQIFVKTLTG").molecular_weight()
    assert 1100.0 < mw < 1200.0
    pdb_txt = (
        "ATOM      1  N   ALA A   1       0.000   0.000   0.000  1.00 20.00           N\n"
        "ATOM      2  CA  ALA A   1       1.458   0.000   0.000  1.00 20.00           C\n"
        "END\n"
    )
    st = PDBParser(QUIET=True).get_structure("mini", io.StringIO(pdb_txt))
    atoms = list(st.get_atoms())
    dist = float(atoms[0] - atoms[1])
    assert abs(dist - 1.458) < 1e-3
    return {"ubq_n_term_mw": round(mw, 2), "n_ca_dist": round(dist, 3)}


def verify_pybamm() -> dict:
    import pybamm

    warnings.filterwarnings("ignore", category=UserWarning, module="pybamm")

    def rmse_at(c_rate: float) -> float:
        p = pybamm.ParameterValues("Chen2020")
        p["Current function [A]"] = p["Nominal cell capacity [A.h]"] * c_rate
        t = np.linspace(0.0, (3600.0 / c_rate) * 0.8, 50)
        s1 = pybamm.Simulation(pybamm.lithium_ion.SPM(), parameter_values=p, solver=pybamm.CasadiSolver()).solve(t)
        s2 = pybamm.Simulation(pybamm.lithium_ion.DFN(), parameter_values=p, solver=pybamm.CasadiSolver()).solve(t)
        grid = np.linspace(0.0, min(float(s1["Time [s]"].entries[-1]), float(s2["Time [s]"].entries[-1])), 40)
        v1 = np.interp(grid, s1["Time [s]"].entries, s1["Terminal voltage [V]"].entries)
        v2 = np.interp(grid, s2["Time [s]"].entries, s2["Terminal voltage [V]"].entries)
        return float(np.sqrt(np.mean((v1 - v2) ** 2)) * 1000.0)

    r_low, r_high = rmse_at(0.2), rmse_at(2.0)
    assert r_high / max(1e-6, r_low) > 2.5
    return {"rmse_02c_mv": round(r_low, 2), "rmse_20c_mv": round(r_high, 2)}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--fast", action="store_true")
    ap.add_argument("--out", type=Path, default=ROOT / "build" / "evidence-summary.json")
    args = ap.parse_args(argv)
    checks = {"internal_8_sims": verify_internal_8_sims()}
    if not args.fast:
        for name, fn in (
            ("ase", verify_ase),
            ("pyscf", verify_pyscf),
            ("qutip", verify_qutip),
            ("pymatgen", verify_pymatgen),
            ("rdkit", verify_rdkit),
            ("biopython", verify_biopython),
            ("pybamm", verify_pybamm),
        ):
            checks[name] = fn()
            print(f"{name.upper()} PASSED -> {checks[name]}")
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps({"verdict": "PASS", "checks": checks}, indent=2) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
