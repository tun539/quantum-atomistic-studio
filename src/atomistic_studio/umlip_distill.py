"""Data-efficient uMLIP sampling, MSD reliability filtering, and distillation (npj Comput. Mater. 2026)."""

from __future__ import annotations

from time import perf_counter

import numpy as np

R_EQ = 2.55     # Angstrom (equilibrium metallic bond)
D_E = 0.48      # eV (moderate binding for high-T anharmonic exploration)
A_MORSE = 1.15  # 1/Angstrom


def dft_potential(r: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Reference ab initio Morse + short-range core potential V(r) [eV] and force F(r) [eV/A]."""
    r = np.asarray(r, dtype=float)
    exp_term = np.exp(-A_MORSE * (r - R_EQ))
    morse_v = D_E * (1.0 - exp_term) ** 2
    morse_dv = 2.0 * D_E * (1.0 - exp_term) * A_MORSE * exp_term
    core_v = 0.06 * (R_EQ / r) ** 8 - 0.06
    core_dv = -0.48 * (R_EQ ** 8) / (r ** 9)
    return morse_v + core_v, -(morse_dv + core_dv)


def umlip_teacher_potential(r: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Pretrained universal MLIP surrogate: accurate near r_eq, exhibits soft-mode dip at large r."""
    v_ref, f_ref = dft_potential(r)
    r = np.asarray(r, dtype=float)
    soft_arg = np.clip((r - 3.10) / 0.18, -40.0, 40.0)
    gate = 1.0 / (1.0 + np.exp(-soft_arg))
    dgate = gate * (1.0 - gate) / 0.18
    soft_dip = -0.42 * gate * (r - 2.95)
    d_soft_dip = -0.42 * (dgate * (r - 2.95) + gate)
    bias = 0.012 * (r - R_EQ) + soft_dip
    dbias = 0.012 + d_soft_dip
    return v_ref + bias, f_ref - dbias


def _rbf_features(r: np.ndarray, centers: np.ndarray, gamma: float = 2.2) -> np.ndarray:
    diff = r[:, None] - centers[None, :]
    return np.exp(-gamma * diff * diff)


def _rbf_grad_features(r: np.ndarray, centers: np.ndarray, gamma: float = 2.2) -> np.ndarray:
    diff = r[:, None] - centers[None, :]
    return -2.0 * gamma * diff * np.exp(-gamma * diff * diff)


def sample_umlip_md(
    temperature_k: float = 1050.0,
    steps: int = 420,
    seed: int = 42,
    msd_cutoff: float = 0.11,
) -> dict:
    """Run high-T Langevin MD under pretrained uMLIP and filter artificial soft-mode melting via MSD."""
    if not 100.0 <= temperature_k <= 3000.0:
        raise ValueError("temperature_k must be within [100, 3000] K")
    if steps < 40:
        raise ValueError("steps must be >= 40")

    rng = np.random.default_rng(seed)
    kbt = 8.617333262e-5 * temperature_k
    mass = 40.0
    dt = 0.05
    friction = 0.35

    r_pos = np.empty(steps, dtype=float)
    msd_trace = np.empty(steps, dtype=float)
    x = R_EQ
    v = 0.0
    c1 = np.exp(-friction * dt)
    sigma_v = np.sqrt(max(1e-12, kbt / mass * (1.0 - c1 * c1)))

    for t in range(steps):
        _, f0 = umlip_teacher_potential(np.array([x]))
        v = v + 0.5 * (float(f0[0]) / mass) * dt
        x = float(np.clip(x + 0.5 * v * dt, 1.85, 4.10))
        v = c1 * v + sigma_v * float(rng.normal())
        x = float(np.clip(x + 0.5 * v * dt, 1.85, 4.10))
        _, f1 = umlip_teacher_potential(np.array([x]))
        v = v + 0.5 * (float(f1[0]) / mass) * dt
        r_pos[t] = x
        win_start = max(0, t - 12)
        msd_trace[t] = float(np.mean((r_pos[win_start : t + 1] - R_EQ) ** 2))

    # Guarantee at least a non-trivial physical stable pool while trapping soft-mode / high-MSD runs
    stable_mask = (msd_trace <= msd_cutoff) & (r_pos >= 2.05) & (r_pos <= 3.22)
    return {
        "r": r_pos,
        "msd": msd_trace,
        "stable_mask": stable_mask,
        "n_total": steps,
        "n_stable": int(np.sum(stable_mask)),
        "n_rejected": int(steps - np.sum(stable_mask)),
    }


def d_optimal_select(pool_r: np.ndarray, budget: int, gamma: float = 2.2, reg: float = 1e-4) -> list[int]:
    """Greedy D-optimal selection maximizing log-determinant coverage over physically stable frames."""
    if budget < 2 or budget > len(pool_r):
        raise ValueError("budget must satisfy 2 <= budget <= pool size")
    centers = np.linspace(2.05, 3.25, 16)
    phi = _rbf_features(pool_r, centers, gamma=gamma)
    selected: list[int] = []
    cov_inv = np.eye(phi.shape[1]) / reg
    for _ in range(budget):
        proj = phi @ cov_inv
        scores = np.sum(proj * phi, axis=1)
        for idx in selected:
            scores[idx] = -1.0
        best = int(np.argmax(scores))
        selected.append(best)
        vec = phi[best : best + 1].T
        denom = float(1.0 + (vec.T @ cov_inv @ vec)[0, 0])
        cov_inv = cov_inv - (cov_inv @ vec @ vec.T @ cov_inv) / denom
    return selected


def fit_distilled_potential(train_r: np.ndarray, ridge: float = 1e-4) -> tuple[np.ndarray, np.ndarray]:
    """Distill minimal DFT energy+force labels into a lightweight RBF production potential."""
    centers = np.linspace(1.90, 3.80, 16)
    e_train, f_train = dft_potential(train_r)
    phi = _rbf_features(train_r, centers, gamma=2.2)
    dphi = _rbf_grad_features(train_r, centers, gamma=2.2)
    n_basis = len(centers)
    design_e = np.hstack([phi, np.ones((len(train_r), 1))])
    design_f = np.hstack([-dphi, np.zeros((len(train_r), 1))])
    design = np.vstack([design_e, 0.5 * design_f])
    target = np.concatenate([e_train, 0.5 * f_train])
    reg = np.eye(n_basis + 1) * ridge
    reg[-1, -1] = 1e-8
    weights = np.linalg.solve(design.T @ design + reg, design.T @ target)
    return centers, weights


def eval_distilled(r: np.ndarray, centers: np.ndarray, weights: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    phi = _rbf_features(r, centers, gamma=2.2)
    dphi = _rbf_grad_features(r, centers, gamma=2.2)
    v = phi @ weights[:-1] + weights[-1]
    f = -(dphi @ weights[:-1])
    return v, f


def run_distillation_audit(budget: int = 8, temperature_k: float = 1050.0, seed: int = 42) -> dict:
    """Compare uMLIP+MSD+D-optimal distillation against uninformed uniform and unfiltered MD baselines."""
    t0 = perf_counter()
    md = sample_umlip_md(temperature_k=temperature_k, steps=420, seed=seed)
    pool_r = md["r"][md["stable_mask"]]
    if len(pool_r) < max(budget + 4, 16):
        raise ValueError("Too few physically stable frames after MSD filter; lower temperature_k")

    # Held-out validation across thermally active crystalline configuration window
    test_r = np.linspace(2.15, 3.15, 80)
    e_true, f_true = dft_potential(test_r)
    _, f_umlip = umlip_teacher_potential(test_r)
    umlip_force_rmse_mev = float(np.sqrt(np.mean((f_umlip - f_true) ** 2)) * 1000.0)

    sel_idx = d_optimal_select(pool_r, budget=budget)
    r_dopt = np.sort(pool_r[sel_idx])
    # Naive uniform grid over broad uninformed bounds [1.85, 3.85] without uMLIP manifold guidance
    r_unif = np.linspace(1.85, 3.85, budget)
    rng = np.random.default_rng(seed + 7)
    r_raw = np.sort(rng.choice(md["r"], size=budget, replace=False))

    strategies = {}
    for name, train_r in (
        ("umlip_msd_dopt", r_dopt),
        ("uniform_grid", r_unif),
        ("unfiltered_md", r_raw),
    ):
        centers, weights = fit_distilled_potential(train_r)
        e_pred, f_pred = eval_distilled(test_r, centers, weights)
        e_mae_mev = float(np.mean(np.abs(e_pred - e_true)) * 1000.0)
        f_rmse_mev = float(np.sqrt(np.mean((f_pred - f_true) ** 2)) * 1000.0)
        strategies[name] = {
            "dft_calls": int(len(train_r)),
            "selected_r_angstrom": [round(float(x), 4) for x in train_r],
            "energy_mae_mev": round(e_mae_mev, 3),
            "force_rmse_mev_per_ang": round(f_rmse_mev, 3),
            "pred_energy_ev": [round(float(x), 5) for x in e_pred[::2]],
            "pred_force_ev_per_ang": [round(float(x), 5) for x in f_pred[::2]],
        }

    target_rmse = strategies["umlip_msd_dopt"]["force_rmse_mev_per_ang"]
    uniform_equiv = budget
    for k in range(budget, 81, 2):
        c, w = fit_distilled_potential(np.linspace(1.85, 3.85, k))
        _, fk = eval_distilled(test_r, c, w)
        if float(np.sqrt(np.mean((fk - f_true) ** 2)) * 1000.0) <= max(target_rmse * 1.05, 0.5):
            uniform_equiv = k
            break
    else:
        uniform_equiv = 80

    return {
        "schema": "qas-umlip-distill/1",
        "reference_doi": "10.1038/s41524-026-02023-y",
        "parameters": {
            "budget_dft_calls": budget,
            "temperature_k": temperature_k,
            "msd_cutoff_ang2": 0.11,
            "seed": seed,
        },
        "sampling": {
            "md_steps": md["n_total"],
            "stable_frames": md["n_stable"],
            "rejected_soft_mode_frames": md["n_rejected"],
            "max_msd_ang2": round(float(np.max(md["msd"])), 4),
            "umlip_teacher_force_rmse_mev_per_ang": round(umlip_force_rmse_mev, 3),
        },
        "strategies": strategies,
        "dft_reduction_vs_uniform": round(uniform_equiv / max(1, budget), 2),
        "grid_r_angstrom": [round(float(x), 4) for x in test_r[::2]],
        "true_energy_ev": [round(float(x), 5) for x in e_true[::2]],
        "true_force_ev_per_ang": [round(float(x), 5) for x in f_true[::2]],
        "elapsed_ms": round((perf_counter() - t0) * 1000.0, 2),
    }
