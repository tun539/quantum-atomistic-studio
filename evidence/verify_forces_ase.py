"""Verify ASE EMT (fcc Cu) and LennardJones (Ar2) analytical forces against central differences."""

from __future__ import annotations

import json
import platform
from pathlib import Path
from time import perf_counter

import ase
import numpy as np
from ase import Atoms
from ase.build import bulk
from ase.calculators.emt import EMT
from ase.calculators.lj import LennardJones


def audit_fcc_copper() -> dict:
    started = perf_counter()
    atoms = bulk("Cu", "fcc", a=3.6, cubic=True).repeat((2, 2, 2))
    atoms.positions[0, 0] += 0.08
    atoms.calc = EMT()
    energy = float(atoms.get_potential_energy())
    analytic = float(atoms.get_forces()[0, 0])
    coord = float(atoms.positions[0, 0])
    estimates = []
    for step in (0.01, 0.001, 0.0001):
        atoms.positions[0, 0] = coord + step
        plus = float(atoms.get_potential_energy())
        atoms.positions[0, 0] = coord - step
        minus = float(atoms.get_potential_energy())
        atoms.positions[0, 0] = coord
        fd = -(plus - minus) / (2.0 * step)
        estimates.append(
            {
                "step_angstrom": step,
                "force_ev_per_angstrom": fd,
                "absolute_error_ev_per_angstrom": abs(analytic - fd),
            }
        )
    tol = 1e-5
    passed = estimates[-1]["absolute_error_ev_per_angstrom"] < tol
    assert passed, f"ASE EMT force mismatch: {estimates[-1]}"
    return {
        "calculator": "ASE EMT",
        "system": "periodic fcc Cu (32 atoms)",
        "energy_ev": energy,
        "analytic_force_x": analytic,
        "abs_err_h1e4": estimates[-1]["absolute_error_ev_per_angstrom"],
        "tolerance": tol,
        "passed": passed,
        "elapsed_s": round(perf_counter() - started, 4),
    }


def audit_argon_lj() -> dict:
    sigma, epsilon, h = 3.40, 0.0103, 1e-4
    cutoff = 3.0 * sigma
    r_eq = (2.0 ** (1.0 / 6.0)) * sigma
    max_err = 0.0
    for r in np.linspace(3.15, 6.40, 25):
        calc = LennardJones(sigma=sigma, epsilon=epsilon, rc=cutoff, smooth=False)
        atoms = Atoms("Ar2", positions=[[0.0, 0.0, 0.0], [float(r), 0.0, 0.0]], pbc=False)
        atoms.calc = calc
        forces = atoms.get_forces()
        assert np.allclose(forces[0] + forces[1], 0.0, atol=1e-12)
        assert np.allclose(forces[:, 1:], 0.0, atol=1e-12)
        ap = Atoms("Ar2", positions=[[0.0, 0.0, 0.0], [float(r + h), 0.0, 0.0]], pbc=False)
        ap.calc = LennardJones(sigma=sigma, epsilon=epsilon, rc=cutoff, smooth=False)
        am = Atoms("Ar2", positions=[[0.0, 0.0, 0.0], [float(r - h), 0.0, 0.0]], pbc=False)
        am.calc = LennardJones(sigma=sigma, epsilon=epsilon, rc=cutoff, smooth=False)
        f_fd = -(float(ap.get_potential_energy()) - float(am.get_potential_energy())) / (2.0 * h)
        max_err = max(max_err, abs(float(forces[1, 0]) - f_fd))
    tol = 1e-6
    assert max_err < tol, f"ASE LJ force mismatch: {max_err}"
    return {
        "calculator": "ASE LennardJones",
        "system": "Ar2 dimer (25 separations)",
        "r_eq_angstrom": round(r_eq, 6),
        "max_abs_err_ev_per_ang": max_err,
        "tolerance": tol,
        "passed": True,
    }


def main(out_path: Path | None = None) -> dict:
    cu = audit_fcc_copper()
    ar = audit_argon_lj()
    report = {
        "schema": "qas-ase-audit/1",
        "ase_version": ase.__version__,
        "python": platform.python_version(),
        "copper_emt": cu,
        "argon_lj": ar,
        "verdict": "PASS",
    }
    if out_path:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(f"ASE {ase.__version__} PASSED | Cu err={cu['abs_err_h1e4']:.2e} eV/A | Ar2 err={ar['max_abs_err_ev_per_ang']:.2e} eV/A")
    return report


if __name__ == "__main__":
    main()
