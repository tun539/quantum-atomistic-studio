"""Quantum materials & first-principles parity benchmarks (UTokyo Quantum Initiative Project 00025)."""

from __future__ import annotations

from itertools import product
from math import pi, sqrt
from time import perf_counter

import numpy as np
from scipy.constants import physical_constants
from scipy.special import hyp1f1

BOHR_ANGSTROM = physical_constants["Bohr radius"][0] * 1e10
EXPONENTS = np.array([3.42525091, 0.62391373, 0.16885540])
COEFFICIENTS = np.array([0.15432897, 0.53532814, 0.44463454])
HARTREE_TO_EV = 27.211386245988


def _pair(a: float, b: float):
    alpha, beta = EXPONENTS[:, None], EXPONENTS[None, :]
    power = alpha + beta
    reduced = alpha * beta / power
    center = (alpha * a + beta * b) / power
    weights = COEFFICIENTS * (2.0 * EXPONENTS / pi) ** 0.75
    weight = np.outer(weights, weights) * np.exp(-reduced * (a - b) ** 2)
    overlap = (pi / power) ** 1.5
    return power.ravel(), center.ravel(), weight.ravel(), overlap, reduced


def h2_sto3g_energies(distance: float) -> tuple[float, float]:
    """Exact STO-3G RHF and Full-CI ground-state energies [Hartree] for H2 at bond distance [A]."""
    if not np.isfinite(distance) or not 0.2 <= distance <= 10.0:
        raise ValueError("H2 distance must be within [0.2, 10.0] Angstrom")
    centers = [0.0, distance / BOHR_ANGSTROM]
    pairs = {}
    overlap = np.empty((2, 2))
    core = np.empty_like(overlap)
    eri = np.empty((2, 2, 2, 2))

    for i, j in product(range(2), repeat=2):
        a, b = centers[i], centers[j]
        p, x, w, s, mu = _pair(a, b)
        pairs[i, j] = p, x, w
        overlap[i, j] = w @ s.ravel()
        kinetic = (mu * (3.0 - 2.0 * mu * (a - b) ** 2) * s).ravel()
        attraction = sum(2.0 * pi / p * hyp1f1(0.5, 1.5, -p * (x - c) ** 2) for c in centers)
        core[i, j] = w @ (kinetic - attraction)

    for (i, j), (p, x, w) in pairs.items():
        for (k, l_idx), (q, y, v) in pairs.items():
            pq = p[:, None] * q
            total = p[:, None] + q
            t = pq / total * (x[:, None] - y) ** 2
            kernel = 2.0 * (pi ** 2.5) * hyp1f1(0.5, 1.5, -t) / (pq * np.sqrt(total))
            eri[i, j, k, l_idx] = w @ kernel @ v

    g = np.array([1.0, 1.0]) / sqrt(2.0 * (overlap[0, 0] + overlap[0, 1]))
    u = np.array([1.0, -1.0]) / sqrt(2.0 * (overlap[0, 0] - overlap[0, 1]))

    def rep(a_orb: np.ndarray, b_orb: np.ndarray) -> float:
        return float(np.einsum("i,j,k,l,ijkl", a_orb, b_orb, a_orb, b_orb, eri))

    diag = [2.0 * float(orb @ core @ orb) + rep(orb, orb) for orb in (g, u)]
    coup = rep(g, u)
    matrix = np.array([[diag[0], coup], [coup, diag[1]]])
    nuclear = 1.0 / centers[1]
    return float(diag[0] + nuclear), float(np.linalg.eigvalsh(matrix)[0] + nuclear)


def smm_dimer_crossover(j_mev: float = -4.5, b_max_tesla: float = 120.0, n_pts: int = 41) -> dict:
    """Exact diagonalization of a 2-spin quantum magnet dimer vs classical product mean-field."""
    # Spin-1/2 operators S_z, S_+, S_-
    sz = 0.5 * np.array([[1.0, 0.0], [0.0, -1.0]])
    sx = 0.5 * np.array([[0.0, 1.0], [1.0, 0.0]])
    sy = 0.5 * np.array([[0.0, -1.0j], [1.0j, 0.0]])
    eye2 = np.eye(2)
    s1_dot_s2 = (
        np.kron(sx, sx) + np.kron(sy, sy) + np.kron(sz, sz)
    ).real
    sz_tot = np.kron(sz, eye2) + np.kron(eye2, sz)
    mu_b_mev_per_t = 0.0578838  # Bohr magneton in meV/T
    g_factor = 2.0

    fields = np.linspace(0.0, b_max_tesla, n_pts)
    e_exact = []
    e_classical = []
    mag_exact = []
    gap_st = []
    entanglement_bits = []

    for b in fields:
        zeeman = -g_factor * mu_b_mev_per_t * b * sz_tot
        ham = -2.0 * j_mev * s1_dot_s2 + zeeman
        evals, evecs = np.linalg.eigh(ham)
        psi0 = evecs[:, 0]
        e_exact.append(round(float(evals[0]), 5))
        gap_st.append(round(float(evals[1] - evals[0]), 5))
        mag_exact.append(round(float(psi0 @ sz_tot @ psi0), 4))

        # Classical Néel / Polarized product baseline: min(-2J*s1*s2 - g*muB*B*(s1+s2)), s_i in {+0.5,-0.5}
        e_neel = 0.5 * j_mev  # antiparallel (+1/2, -1/2) => -2J*(-1/4) = +J/2 (Wait: j_mev<0 => +0.5*j_mev < 0)
        e_pol = -0.5 * j_mev - g_factor * mu_b_mev_per_t * b
        e_classical.append(round(float(min(e_neel, e_pol)), 5))

        # Reduced single-site density matrix von Neumann entanglement entropy (bits)
        psi_mat = psi0.reshape(2, 2)
        rho1 = psi_mat @ psi_mat.T
        eig1 = np.clip(np.linalg.eigvalsh(rho1), 1e-15, 1.0)
        ent = -float(np.sum(eig1 * np.log2(eig1)))
        entanglement_bits.append(round(ent, 5))

    return {
        "j_exchange_mev": j_mev,
        "critical_field_tesla": round(abs(2.0 * j_mev) / (g_factor * mu_b_mev_per_t), 2),
        "fields_tesla": [round(float(x), 2) for x in fields],
        "ground_energy_exact_mev": e_exact,
        "ground_energy_classical_mev": e_classical,
        "magnetization_exact": mag_exact,
        "gap_mev": gap_st,
        "entanglement_bits": entanglement_bits,
    }


def run_quantum_parity(j_mev: float = -4.5, b_max_tesla: float = 120.0) -> dict:
    """Run unified bond-dissociation correlation + quantum magnet crossover parity suite."""
    t0 = perf_counter()
    distances = np.linspace(0.50, 2.80, 24)
    rhf_vals = []
    fci_vals = []
    corr_mev = []
    for d in distances:
        e_rhf, e_fci = h2_sto3g_energies(float(d))
        rhf_vals.append(round(e_rhf, 6))
        fci_vals.append(round(e_fci, 6))
        corr_mev.append(round((e_rhf - e_fci) * HARTREE_TO_EV * 1000.0, 2))

    smm = smm_dimer_crossover(j_mev=j_mev, b_max_tesla=b_max_tesla)
    return {
        "schema": "qas-quantum-parity/1",
        "source_url": "https://www.u-tokyo.ac.jp/adm/uci/en/projects/quantum/project_00025.html",
        "h2_bond_scan": {
            "distances_angstrom": [round(float(d), 3) for d in distances],
            "rhf_eh": rhf_vals,
            "fci_eh": fci_vals,
            "static_correlation_mev": corr_mev,
            "eq_fci_eh": min(fci_vals),
            "stretched_corr_mev": corr_mev[-1],
        },
        "smm_crossover": smm,
        "elapsed_ms": round((perf_counter() - t0) * 1000.0, 2),
    }
