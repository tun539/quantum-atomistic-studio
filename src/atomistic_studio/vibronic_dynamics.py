"""Light-driven non-adiabatic vibronic quantum dynamics (Navickas, Kassal & Tan, JACS 2025)."""

from __future__ import annotations

import math
from time import perf_counter

import numpy as np
from scipy.linalg import expm


def _operators(n_vib: int) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Construct tensor-product operators on C^2 (electronic) x C^{n_vib} (bosonic vibration)."""
    if n_vib < 2 or n_vib > 32:
        raise ValueError("n_vib must be between 2 and 32")
    n_idx = np.arange(1, n_vib, dtype=float)
    a = np.diag(np.sqrt(n_idx), k=1)
    adag = a.T
    num = adag @ a
    pos = a + adag
    eye_e = np.eye(2, dtype=complex)
    eye_v = np.eye(n_vib, dtype=complex)
    sig_z = np.array([[1.0, 0.0], [0.0, -1.0]], dtype=complex)
    sig_x = np.array([[0.0, 1.0], [1.0, 0.0]], dtype=complex)

    sz = np.kron(sig_z, eye_v)
    sx = np.kron(sig_x, eye_v)
    n_op = np.kron(eye_e, num)
    x_op = np.kron(eye_e, pos)
    p_s2 = np.kron(np.array([[1.0, 0.0], [0.0, 0.0]], dtype=complex), eye_v)
    return sz, sx, n_op, x_op, p_s2


def _propagate(
    delta: float,
    omega: float,
    kappa: float,
    coupling: float,
    n_vib: int,
    t_max: float,
    n_steps: int,
    dephasing: float,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray, float, float]:
    sz, sx, n_op, x_op, p_s2 = _operators(n_vib)
    ham = 0.5 * delta * sz + omega * n_op + 0.5 * kappa * (sz @ x_op) + coupling * (sx @ x_op)

    times = np.linspace(0.0, t_max, n_steps)
    dt = float(times[1] - times[0])
    pop_s2 = np.empty(n_steps, dtype=float)
    mean_n = np.empty(n_steps, dtype=float)
    mean_x = np.empty(n_steps, dtype=float)
    purity = np.empty(n_steps, dtype=float)

    dim = 2 * n_vib
    if dephasing == 0.0:
        psi = np.zeros(dim, dtype=complex)
        psi[0] = 1.0  # |S2, n=0> vertical photoexcitation
        step_u = expm(-1j * ham * dt)
        e0 = float(np.real(np.vdot(psi, ham @ psi)))
        max_norm_err = 0.0
        max_energy_err = 0.0
        for idx in range(n_steps):
            norm = float(np.real(np.vdot(psi, psi)))
            max_norm_err = max(max_norm_err, abs(norm - 1.0))
            e_now = float(np.real(np.vdot(psi, ham @ psi)))
            max_energy_err = max(max_energy_err, abs(e_now - e0))
            pop_s2[idx] = float(np.real(np.vdot(psi, p_s2 @ psi)))
            mean_n[idx] = float(np.real(np.vdot(psi, n_op @ psi)))
            mean_x[idx] = float(np.real(np.vdot(psi, x_op @ psi)))
            purity[idx] = 1.0
            psi = step_u @ psi
        return times, pop_s2, mean_n, mean_x, purity, max_norm_err, max_energy_err

    # Open-system condensed-phase Lindblad master equation via RK4
    rho = np.zeros((dim, dim), dtype=complex)
    rho[0, 0] = 1.0

    def lindblad_rhs(state: np.ndarray) -> np.ndarray:
        comm = -1j * (ham @ state - state @ ham)
        diss = dephasing * (sz @ state @ sz - state)
        return comm + diss

    substeps = 4
    h_sub = dt / substeps
    max_norm_err = 0.0
    for idx in range(n_steps):
        tr = float(np.real(np.trace(rho)))
        max_norm_err = max(max_norm_err, abs(tr - 1.0))
        pop_s2[idx] = float(np.real(np.trace(rho @ p_s2)))
        mean_n[idx] = float(np.real(np.trace(rho @ n_op)))
        mean_x[idx] = float(np.real(np.trace(rho @ x_op)))
        purity[idx] = float(np.real(np.trace(rho @ rho)))
        for _ in range(substeps):
            k1 = lindblad_rhs(rho)
            k2 = lindblad_rhs(rho + 0.5 * h_sub * k1)
            k3 = lindblad_rhs(rho + 0.5 * h_sub * k2)
            k4 = lindblad_rhs(rho + h_sub * k3)
            rho = rho + (h_sub / 6.0) * (k1 + 2.0 * k2 + 2.0 * k3 + k4)
    return times, pop_s2, mean_n, mean_x, purity, max_norm_err, 0.0


def simulate_vibronic(
    delta: float = 0.65,
    omega: float = 0.55,
    kappa: float = 0.48,
    coupling: float = 0.35,
    n_vib: int = 10,
    t_max: float = 16.0,
    n_steps: int = 121,
    dephasing: float = 0.0,
) -> dict:
    """Simulate real-time vibronic dynamics, Fock truncation error, and MQB vs qubit resources."""
    if t_max <= 0.0 or n_steps < 10:
        raise ValueError("t_max must be > 0 and n_steps >= 10")
    if dephasing < 0.0:
        raise ValueError("dephasing must be >= 0")

    t0 = perf_counter()
    times, pop_s2, mean_n, mean_x, purity, norm_err, energy_err = _propagate(
        delta, omega, kappa, coupling, n_vib, t_max, n_steps, dephasing
    )
    n_ref = min(24, n_vib + 4)
    _, pop_ref, _, _, _, _, _ = _propagate(
        delta, omega, kappa, coupling, n_ref, t_max, n_steps, dephasing
    )
    fock_err = float(np.max(np.abs(pop_s2 - pop_ref)))

    # MQB analog trapped-ion resource vs digital qubit-only binary encoding
    boson_qubits = max(1, math.ceil(math.log2(n_vib)))
    digital_qubits = 1 + boson_qubits
    mqb_registers = 2  # 1 electronic qubit + 1 bosonic vibrational mode
    est_trotter_gates_digital = int(n_steps * (n_vib * (boson_qubits ** 2) * 6))
    est_analog_blocks_mqb = int(n_steps * 2)

    return {
        "schema": "qas-vibronic-mqb/1",
        "reference_doi": "10.1021/jacs.5c03336",
        "parameters": {
            "delta": delta,
            "omega": omega,
            "kappa": kappa,
            "coupling_lambda": coupling,
            "n_vib": n_vib,
            "n_vib_ref": n_ref,
            "t_max": t_max,
            "dephasing_gamma": dephasing,
        },
        "invariants": {
            "max_norm_error": norm_err,
            "max_energy_drift": energy_err,
            "fock_convergence_linf": fock_err,
            "min_purity": round(float(np.min(purity)), 5),
            "final_s2_population": round(float(pop_s2[-1]), 5),
            "max_vibrational_quanta": round(float(np.max(mean_n)), 4),
        },
        "resources": {
            "mqb_elements": mqb_registers,
            "digital_qubits": digital_qubits,
            "mqb_analog_blocks": est_analog_blocks_mqb,
            "digital_trotter_gates": est_trotter_gates_digital,
            "gate_reduction_factor": round(est_trotter_gates_digital / max(1, est_analog_blocks_mqb), 1),
        },
        "series": {
            "t": [round(float(x), 4) for x in times],
            "pop_s2": [round(float(x), 5) for x in pop_s2],
            "pop_s1": [round(float(1.0 - x), 5) for x in pop_s2],
            "mean_n": [round(float(x), 4) for x in mean_n],
            "mean_x": [round(float(x), 4) for x in mean_x],
            "purity": [round(float(x), 5) for x in purity],
        },
        "elapsed_ms": round((perf_counter() - t0) * 1000.0, 2),
    }
