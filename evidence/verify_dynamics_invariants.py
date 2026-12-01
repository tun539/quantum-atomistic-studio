"""Verify core physics invariants across uMLIP distillation, vibronic MQB dynamics & SMM parity."""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ROOT / "src"))

from atomistic_studio.quantum_parity import run_quantum_parity
from atomistic_studio.umlip_distill import run_distillation_audit
from atomistic_studio.vibronic_dynamics import simulate_vibronic


def main() -> dict:
    distill = run_distillation_audit(budget=8, temperature_k=1050.0, seed=42)
    strats = distill["strategies"]
    dopt_rmse = strats["umlip_msd_dopt"]["force_rmse_mev_per_ang"]
    unif_rmse = strats["uniform_grid"]["force_rmse_mev_per_ang"]
    raw_rmse = strats["unfiltered_md"]["force_rmse_mev_per_ang"]
    assert distill["sampling"]["rejected_soft_mode_frames"] > 0, "Expected MSD guard to filter soft-mode frames"
    assert dopt_rmse <= unif_rmse and dopt_rmse < raw_rmse, f"Expected D-optimal MSD win: {strats}"

    vib_unitary = simulate_vibronic(coupling=0.35, n_vib=10, dephasing=0.0)
    assert vib_unitary["invariants"]["max_norm_error"] < 1e-11
    assert vib_unitary["invariants"]["max_energy_drift"] < 1e-10
    assert vib_unitary["invariants"]["fock_convergence_linf"] < 0.02

    vib_open = simulate_vibronic(coupling=0.35, n_vib=10, dephasing=0.08)
    assert vib_open["invariants"]["max_norm_error"] < 1e-4
    # Open 2 x N_vib quantum Hilbert space purity is bounded in [1/(2*N_vib), 1.0)
    assert 1.0 / (2 * 10) <= vib_open["invariants"]["min_purity"] < 1.0

    parity = run_quantum_parity()
    assert parity["h2_bond_scan"]["stretched_corr_mev"] > 1000.0
    assert parity["smm_crossover"]["critical_field_tesla"] > 50.0

    print(
        f"Dynamics & Active-Learning Invariants PASSED | "
        f"uMLIP-Dopt={dopt_rmse} vs Unif={unif_rmse} meV/A | "
        f"MQB norm_err={vib_unitary['invariants']['max_norm_error']:.2e}"
    )
    return {
        "verdict": "PASS",
        "distill_dopt_mev_ang": dopt_rmse,
        "distill_unif_mev_ang": unif_rmse,
        "mqb_norm_err": vib_unitary["invariants"]["max_norm_error"],
        "h2_stretched_corr_mev": parity["h2_bond_scan"]["stretched_corr_mev"],
    }


if __name__ == "__main__":
    main()
