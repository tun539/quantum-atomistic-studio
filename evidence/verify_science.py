"""7-oracle scientific verifier (ASE, PySCF, QuTiP, pymatgen, RDKit, Biopython, PyBaMM)."""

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


def verify_internal() -> dict:
    s = run_all_sims()
    d, v = s["umlip_distill"]["metrics"], s["vibronic_mqb"]["metrics"]
    assert len(s) == 8 and d["rejected_soft_mode_frames"] > 0 and d["force_rmse"]["uMLIP + MSD + D-opt"] <= d["force_rmse"]["Naive Uniform Grid"]
    assert v["max_norm_error"] < 1e-11 and v["max_energy_drift"] < 1e-10 and s["vqe_ansatz"]["metrics"]["vqe_error_mha"] < 1e-4 and s["langevin_md"]["metrics"]["boltzmann_l1_err"] < 0.25 and s["battery_dfn"]["metrics"]["rmse_mv"] > s["battery_dfn"]["metrics"]["low_rate_rmse_mv"]
    return {"sims": 8, "vqe_err_mha": s["vqe_ansatz"]["metrics"]["vqe_error_mha"], "norm_err": v["max_norm_error"]}


def verify_ase() -> dict:
    from ase import Atoms
    from ase.build import bulk
    from ase.calculators.emt import EMT
    from ase.calculators.lj import LennardJones

    def fd(at, i: int, h: float = 1e-4) -> float:
        f, x = float(at.get_forces()[i, 0]), float(at.positions[i, 0])
        at.positions[i, 0] = x + h
        ep = float(at.get_potential_energy())
        at.positions[i, 0] = x - h
        return abs(f + (ep - float(at.get_potential_energy())) / (2 * h))

    cu, ar = bulk("Cu", "fcc", a=3.6, cubic=True).repeat((2, 2, 2)), Atoms("Ar2", [[0, 0, 0], [3.8, 0, 0]], pbc=False)
    cu.positions[0, 0] += 0.08
    cu.calc, ar.calc = EMT(), LennardJones(sigma=3.4, epsilon=0.0103, rc=10.2, smooth=False)
    ec, ea = fd(cu, 0), fd(ar, 1)
    assert ec < 1e-5 and ea < 1e-6
    return {"cu_err": ec, "ar_err": ea}


def verify_pyscf() -> dict:
    from ase import Atoms
    from pyscf import fci, gto, lib, scf

    lib.num_threads(1)
    me = 0.0
    for d in (0.5, 0.74, 1.5, 2.5):
        at = Atoms("H2", [(0, 0, 0), (0, 0, d)])
        mf = scf.RHF(gto.M(atom=list(zip(at.get_chemical_symbols(), at.positions)), unit="Angstrom", basis="sto-3g", verbose=0)).run()
        br, bf = h2_sto3g_energies(d)
        assert mf.converged
        me = max(me, abs(br - float(mf.e_tot)), abs(bf - float(fci.FCI(mf).kernel()[0])))
    assert me < 2e-7
    return {"max_err_eh": me}


def verify_qutip() -> dict:
    import qutip as qt

    nv, g = 8, 0.08
    sim = sim_vibronic_mqb(0.35, nv, g)
    sz, sx, a = qt.tensor(qt.sigmaz(), qt.qeye(nv)), qt.tensor(qt.sigmax(), qt.qeye(nv)), qt.tensor(qt.qeye(2), qt.destroy(nv))
    ham = 0.325 * sz + 0.55 * a.dag() * a + 0.24 * sz * (a + a.dag()) + 0.35 * sx * (a + a.dag())
    res = qt.mesolve(ham, qt.tensor(qt.basis(2, 0), qt.basis(nv, 0)), np.array(sim["chart"]["x"]), c_ops=[math.sqrt(g) * sz], e_ops=[qt.tensor(qt.basis(2, 0) * qt.basis(2, 0).dag(), qt.qeye(nv))])
    diff = float(np.max(np.abs(np.array(sim["chart"]["lines"][0]["y"]) - np.array(res.expect[0]))))
    assert diff < 2e-3
    return {"qutip_linf_diff": diff}


def verify_pymatgen() -> dict:
    from pymatgen.core import Lattice, Structure
    from pymatgen.symmetry.analyzer import SpacegroupAnalyzer

    cu = Structure.from_spacegroup("Fm-3m", Lattice.cubic(3.6149), ["Cu"], [[0, 0, 0]])
    sto = Structure.from_spacegroup("Pm-3m", Lattice.cubic(3.905), ["Sr", "Ti", "O"], [[0, 0, 0], [0.5, 0.5, 0.5], [0.5, 0.5, 0]])
    assert SpacegroupAnalyzer(cu, 1e-4).get_space_group_number() == 225 and len(cu.get_neighbors(cu[0], 3.0)) == 12 and len(sto.get_neighbors(sto[1], 2.2)) == 6
    return {"cu_cn": 12, "sto_ti_cn": 6}


def verify_rdkit() -> dict:
    from rdkit import Chem
    from rdkit.Chem import AllChem, Descriptors

    for s in ("c1cnccn1", "c1ccccc1", "CC(=O)Oc1ccccc1C(=O)O", "Cn1cnc2c1c(=O)n(C)c(=O)n2C"):
        m = Chem.AddHs(Chem.MolFromSmiles(s))
        assert AllChem.EmbedMolecule(m, AllChem.ETKDGv3()) == 0 and Descriptors.MolWt(m) > 70
    assert Chem.MolFromSmiles("C(C)(C)(C)(C)C") is None
    return {"embedded": 4, "bad_valence_rejected": True}


def verify_biopython() -> dict:
    from Bio.PDB import PDBParser
    from Bio.SeqUtils.ProtParam import ProteinAnalysis

    mw = ProteinAnalysis("MQIFVKTLTG").molecular_weight()
    at = list(PDBParser(QUIET=True).get_structure("m", io.StringIO("ATOM      1  N   ALA A   1       0.000   0.000   0.000  1.00 20.00           N\nATOM      2  CA  ALA A   1       1.458   0.000   0.000  1.00 20.00           C\nEND\n")).get_atoms())
    d = float(at[0] - at[1])
    assert 1100 < mw < 1200 and abs(d - 1.458) < 1e-3
    return {"ubq_n_term_mw": round(mw, 2), "n_ca_dist": round(d, 3)}


def verify_pybamm() -> dict:
    import pybamm

    warnings.filterwarnings("ignore", category=UserWarning, module="pybamm")

    def gap(c: float) -> float:
        p = pybamm.ParameterValues("Chen2020")
        p["Current function [A]"] = p["Nominal cell capacity [A.h]"] * c
        t = np.linspace(0.0, 2880.0 / c, 50)
        s1, s2 = (pybamm.Simulation(m, parameter_values=p, solver=pybamm.CasadiSolver()).solve(t) for m in (pybamm.lithium_ion.SPM(), pybamm.lithium_ion.DFN()))
        g = np.linspace(0.0, min(float(s1["Time [s]"].entries[-1]), float(s2["Time [s]"].entries[-1])), 40)
        return float(np.sqrt(np.mean((np.interp(g, s1["Time [s]"].entries, s1["Terminal voltage [V]"].entries) - np.interp(g, s2["Time [s]"].entries, s2["Terminal voltage [V]"].entries)) ** 2)) * 1000.0)

    r1, r2 = gap(0.2), gap(2.0)
    assert r2 / max(1e-6, r1) > 2.5
    return {"rmse_02c_mv": round(r1, 2), "rmse_20c_mv": round(r2, 2)}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--fast", action="store_true")
    ap.add_argument("--out", type=Path, default=ROOT / "build" / "evidence-summary.json")
    a = ap.parse_args(argv)
    checks = {"internal_8_sims": verify_internal()}
    if not a.fast:
        for k, fn in (("ase", verify_ase), ("pyscf", verify_pyscf), ("qutip", verify_qutip), ("pymatgen", verify_pymatgen), ("rdkit", verify_rdkit), ("biopython", verify_biopython), ("pybamm", verify_pybamm)):
            checks[k] = fn()
            print(f"{k.upper()} PASSED -> {checks[k]}")
    a.out.parent.mkdir(parents=True, exist_ok=True)
    a.out.write_text(json.dumps({"verdict": "PASS", "checks": checks}, indent=2) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
