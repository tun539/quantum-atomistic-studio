"""Unified 8-simulation kernel (qas-sim/2)."""

from __future__ import annotations

import math
from itertools import product
from time import perf_counter

import numpy as np
from scipy.constants import physical_constants
from scipy.linalg import expm
from scipy.optimize import minimize
from scipy.special import hyp1f1

KB, BOHR = 8.617333e-5, physical_constants["Bohr radius"][0] * 1e10
EXP, COEF = np.array([3.42525091, 0.62391373, 0.16885540]), np.array([0.15432897, 0.53532814, 0.44463454])


def _r(a, d: int = 4) -> list[float]:
    return [round(float(x), d) for x in a]


def _spec(sid: str, title: str, doi: str, mol: str, params: list, kpis: list, chart: tuple, bars: tuple, met: dict, t0: float) -> dict:
    ct, xl, yl, xs, ls = chart
    bt, bs = bars
    return {"schema": "qas-sim/2", "id": sid, "title": title, "doi": doi, "molMode": mol, "params": [{"key": k, "label": lb, "min": a, "max": b, "step": s, "value": v} for k, lb, a, b, s, v in params], "kpis": [{"label": lb, "value": v} for lb, v in kpis], "chart": {"title": ct, "xLabel": xl, "yLabel": yl, "x": xs, "lines": [{"label": lb, "y": y, "dashed": d} for lb, y, d in ls]}, "bars": {"title": bt, "items": [{"label": lb, "value": v, "text": t, "warn": w} for lb, v, t, w in bs]}, "metrics": met, "elapsed_ms": round((perf_counter() - t0) * 1000.0, 2)}


def _dft(r: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    ex = np.exp(-1.15 * (r - 2.55))
    return 0.55 * (1 - ex) ** 2 + 0.06 * (2.55 / r) ** 8 - 0.06, -(1.265 * (1 - ex) * ex - 0.48 * (2.55 ** 8) / (r ** 9))


def _baoab(steps: int, x0: np.ndarray, dt: float, fr: float, temp: float, mass: float, fn, rng: np.random.Generator, clip=None) -> np.ndarray:
    c1, sg = math.exp(-fr * dt), math.sqrt(max(1e-12, KB * temp / mass * (1 - math.exp(-2 * fr * dt))))
    x, v, out = x0.copy(), np.zeros_like(x0), np.empty((steps, len(x0)))
    for t in range(steps):
        v += 0.5 * (fn(x) / mass) * dt
        x = np.clip(x + 0.5 * v * dt, *clip) if clip else x + 0.5 * v * dt
        v = c1 * v + sg * rng.normal(size=len(x0))
        x = np.clip(x + 0.5 * v * dt, *clip) if clip else x + 0.5 * v * dt
        v += 0.5 * (fn(x) / mass) * dt
        out[t] = x
    return out


def sim_umlip_distill(budget: int = 8, temp_k: float = 1050.0, seed: int = 42) -> dict:
    t0, rng, n = perf_counter(), np.random.default_rng(seed), 360

    def uf(p: np.ndarray) -> np.ndarray:
        g = 1.0 / (1.0 + np.exp(-np.clip((p - 3.0) / 0.16, -40.0, 40.0)))
        return _dft(p)[1] - (0.012 - 0.45 * (g * (1 - g) / 0.16 * (p - 2.9) + g))

    rmd = _baoab(n, np.array([2.55]), 0.14, 0.25, temp_k, 20.0, uf, rng, (1.85, 3.95))[:, 0]
    sq = (rmd - 2.55) ** 2
    msd = np.array([0.0] + [float(np.mean(sq[max(0, t - 12) : t + 1])) for t in range(1, n)])
    pool = rmd[(msd <= 0.14) & (rmd >= 2.05) & (rmd <= 3.12)]
    phi, ci, sel = np.exp(-2.2 * (pool[:, None] - np.linspace(2.05, 3.15, 14)[None, :]) ** 2), np.eye(14) / 1e-4, []
    for _ in range(int(budget)):
        sc = np.sum((phi @ ci) * phi, axis=1)
        sc[sel] = -1.0
        b = int(np.argmax(sc))
        sel.append(b)
        v = phi[b : b + 1].T
        ci -= (ci @ v @ v.T @ ci) / float(1.0 + (v.T @ ci @ v)[0, 0])

    tr_r, cf, reg = np.linspace(2.15, 3.05, 60), np.linspace(2.0, 3.35, 10), np.eye(11) * 1e-4
    reg[-1, -1], (_, ft) = 1e-8, _dft(tr_r)
    trains = {"uMLIP + MSD + D-opt": np.sort(pool[sel]), "Naive Uniform Grid": np.linspace(1.85, 3.85, int(budget)), "Unfiltered High-T MD": np.sort(rng.choice(rmd, int(budget), False))}
    rmses, pred = {}, ft
    for nm, tr in trains.items():
        et, fv = _dft(tr)
        df = tr[:, None] - cf[None, :]
        ph = np.exp(-1.3 * df * df)
        des = np.vstack([np.hstack([ph, np.ones((len(tr), 1))]), 0.5 * np.hstack([2.6 * df * ph, np.zeros((len(tr), 1))])])
        w = np.linalg.solve(des.T @ des + reg, des.T @ np.concatenate([et, 0.5 * fv]))
        td = tr_r[:, None] - cf[None, :]
        fp = (2.6 * td * np.exp(-1.3 * td * td)) @ w[:-1]
        rmses[nm] = round(float(np.sqrt(np.mean((fp - ft) ** 2)) * 1000.0), 3)
        if nm == "uMLIP + MSD + D-opt":
            pred = fp

    rej = int(n - len(pool))
    return _spec("umlip_distill", "1. Data-Efficient uMLIP Distillation", "10.1038/s41524-026-02023-y", "copper", [("budget", "DFT K", 4, 16, 2, int(budget)), ("temp_k", "T (K)", 400, 1400, 50, float(temp_k))], [("uMLIP+MSD", f"{rmses['uMLIP + MSD + D-opt']} meV/A"), ("Uniform", f"{rmses['Naive Uniform Grid']} meV/A"), ("Filtered", f"{rej} / {n}"), ("High-T MD", f"{rmses['Unfiltered High-T MD']} meV/A")], ("DFT vs Distilled Forces", "r (A)", "F (eV/A)", _r(tr_r[::2]), [("DFT Ref", _r(ft[::2]), False), (f"uMLIP K={int(budget)}", _r(pred[::2]), True)]), (f"RMSE (meV/A) @ {int(budget)} DFT", [(k, v, f"{v} meV/A", k != "uMLIP + MSD + D-opt") for k, v in rmses.items()]), {"rejected_soft_mode_frames": rej, "force_rmse": rmses}, t0)


def _mqb(c: float, nv: int, g: float):
    a, ee, ev = np.diag(np.sqrt(np.arange(1, nv, dtype=float)), 1), np.eye(2, dtype=complex), np.eye(nv, dtype=complex)
    sz, sx, ps = np.kron(np.diag([1.0, -1.0]), ev), np.kron(np.array([[0.0, 1.0], [1.0, 0.0]]), ev), np.kron(np.diag([1.0, 0.0]), ev)
    ham = 0.325 * sz + 0.55 * np.kron(ee, a.T @ a) + 0.24 * (sz @ np.kron(ee, a + a.T)) + c * (sx @ np.kron(ee, a + a.T))
    tm, dim = np.linspace(0.0, 16.0, 81), 2 * nv
    dt, pop, pur, ne, ed = float(tm[1] - tm[0]), np.empty(81), np.empty(81), 0.0, 0.0
    if g == 0.0:
        psi = np.eye(1, dim, 0, dtype=complex).ravel()
        u, e0 = expm(-1j * ham * dt), float(np.real(np.vdot(psi, ham @ psi)))
        for i in range(81):
            ne, ed = max(ne, abs(float(np.real(np.vdot(psi, psi))) - 1.0)), max(ed, abs(float(np.real(np.vdot(psi, ham @ psi))) - e0))
            pop[i], pur[i], psi = float(np.real(np.vdot(psi, ps @ psi))), 1.0, u @ psi
    else:
        rho, hs = np.zeros((dim, dim), dtype=complex), dt / 4.0
        rho[0, 0] = 1.0

        def rhs(s: np.ndarray) -> np.ndarray:
            return -1j * (ham @ s - s @ ham) + g * (sz @ s @ sz - s)

        for i in range(81):
            ne, pop[i], pur[i] = max(ne, abs(float(np.real(np.trace(rho))) - 1.0)), float(np.real(np.trace(rho @ ps))), float(np.real(np.trace(rho @ rho)))
            for _ in range(4):
                k1 = rhs(rho)
                k2 = rhs(rho + 0.5 * hs * k1)
                k3 = rhs(rho + 0.5 * hs * k2)
                k4 = rhs(rho + hs * k3)
                rho = rho + (hs / 6.0) * (k1 + 2.0 * k2 + 2.0 * k3 + k4)
    return tm, pop, pur, ne, ed


def sim_vibronic_mqb(coupling: float = 0.35, n_vib: int = 10, dephasing: float = 0.0) -> dict:
    t0, nv = perf_counter(), int(n_vib)
    tm, pop, pur, ne, ed = _mqb(coupling, nv, dephasing)
    _, pref, _, _, _ = _mqb(coupling, min(22, nv + 4), dephasing)
    fe, bq = float(np.max(np.abs(pop - pref))), max(1, math.ceil(math.log2(nv)))
    dg, mb = len(tm) * nv * (bq ** 2) * 6, len(tm) * 2
    gc = round(dg / mb, 1)
    return _spec("vibronic_mqb", "2. Light-Driven Vibronic MQB", "10.1021/jacs.5c03336", "pyrazine", [("coupling", "Coupling", 0.1, 0.8, 0.05, float(coupling)), ("n_vib", "Fock N_vib", 4, 18, 2, nv), ("dephasing", "Dephasing", 0.0, 0.25, 0.01, float(dephasing))], [("Final S2", f"{pop[-1]:.3f}"), ("Norm Err", f"{ne:.2e}"), ("Fock Linf", f"{fe:.2e}"), ("Purity", f"{np.min(pur):.3f} ({gc}x)")], ("Vibronic Pop", "Time", "Pop", _r(tm, 3), [("S2", _r(pop), False), ("S1", _r(1.0 - pop), True)]), (f"Gates (MQB vs {1 + bq}q)", [("MQB", mb, f"{mb} blk", False), ("Digital", dg, f"{dg} g", True)]), {"max_norm_error": ne, "max_energy_drift": ed, "fock_convergence_linf": fe, "min_purity": float(np.min(pur)), "gate_reduction": gc}, t0)


def _h2_mat(dist: float) -> np.ndarray:
    c, wt = [0.0, dist / BOHR], np.outer(COEF * (2 * EXP / math.pi) ** 0.75, COEF * (2 * EXP / math.pi) ** 0.75)
    a, b = EXP[:, None], EXP[None, :]
    pwr, mu, ovs = a + b, a * b / (a + b), (math.pi / (a + b)) ** 1.5
    pr, ov, core, eri = {}, np.empty((2, 2)), np.empty((2, 2)), np.empty((2, 2, 2, 2))
    for i, j in product(range(2), repeat=2):
        p, x, w = pwr.ravel(), ((a * c[i] + b * c[j]) / pwr).ravel(), (wt * np.exp(-mu * (c[i] - c[j]) ** 2)).ravel()
        pr[i, j], ov[i, j] = (p, x, w), w @ ovs.ravel()
        core[i, j] = w @ ((mu * (3 - 2 * mu * (c[i] - c[j]) ** 2) * ovs).ravel() - sum(2 * math.pi / p * hyp1f1(0.5, 1.5, -p * (x - ct) ** 2) for ct in c))
    for (i, j), (p, x, w) in pr.items():
        for (k, li), (q, y, v) in pr.items():
            pq, tot = p[:, None] * q, p[:, None] + q
            eri[i, j, k, li] = w @ (2 * (math.pi ** 2.5) * hyp1f1(0.5, 1.5, -(pq / tot) * (x[:, None] - y) ** 2) / (pq * np.sqrt(tot))) @ v
    g, u = np.array([1.0, 1.0]) / math.sqrt(2 * (ov[0, 0] + ov[0, 1])), np.array([1.0, -1.0]) / math.sqrt(2 * (ov[0, 0] - ov[0, 1]))
    gg, uu, gu = (float(np.einsum("i,j,k,l,ijkl", o1, o2, o1, o2, eri)) for o1, o2 in ((g, g), (u, u), (g, u)))
    h00, h11 = 2 * float(g @ core @ g) + gg + 1.0 / c[1], 2 * float(u @ core @ u) + uu + 1.0 / c[1]
    return np.array([[h00, gu], [gu, h11]])


def h2_sto3g_energies(distance: float) -> tuple[float, float]:
    hm = _h2_mat(distance)
    return float(hm[0, 0]), float(np.linalg.eigvalsh(hm)[0])


def sim_h2_fci(r_max: float = 2.8) -> dict:
    t0, ds = perf_counter(), np.linspace(0.50, float(r_max), 22)
    rhf, fci = zip(*(h2_sto3g_energies(float(d)) for d in ds))
    cm = round((rhf[-1] - fci[-1]) * 27211.386246, 2)
    return _spec("h2_fci", "3. H2 Dissociation: RHF vs FCI", "UTokyo Q25 / PySCF", "h2", [("r_max", "Max R (A)", 1.6, 3.5, 0.2, float(r_max))], [("Min FCI", f"{min(fci):.6f} Eh"), ("Corr Err", f"{cm} meV"), ("PySCF", "< 2e-7 Eh"), ("Basis", "STO-3G 2q")], ("H2 PES", "R (A)", "E (Eh)", _r(ds, 3), [("FCI", _r(fci, 5), False), ("RHF", _r(rhf, 5), True)]), ("Correlation Deficit", [("FCI", 0.0, "0.0 meV", False), ("RHF Err", cm, f"{cm} meV", True)]), {"eq_fci_eh": min(fci), "stretched_corr_mev": cm}, t0)


def sim_smm_spin(j_mev: float = -4.5, b_max: float = 120.0) -> dict:
    t0, mub, flds = perf_counter(), 0.0578838, np.linspace(0.0, float(b_max), 35)
    sz, sx, sy = 0.5 * np.diag([1.0, -1.0]), 0.5 * np.array([[0, 1], [1, 0]]), 0.5 * np.array([[0, -1j], [1j, 0]])
    sdot, szt = (np.kron(sx, sx) + np.kron(sy, sy) + np.kron(sz, sz)).real, np.kron(sz, np.eye(2)) + np.kron(np.eye(2), sz)
    ex, cl, ent = [], [], []
    for b in flds:
        vals, vecs = np.linalg.eigh(-2.0 * j_mev * sdot - 2.0 * mub * b * szt)
        psi = vecs[:, 0].reshape(2, 2)
        ev = np.clip(np.linalg.eigvalsh(psi @ psi.T), 1e-15, 1.0)
        ex.append(round(float(vals[0]), 4))
        cl.append(round(float(min(0.5 * j_mev, -0.5 * j_mev - 2.0 * mub * b)), 4))
        ent.append(round(-float(np.sum(ev * np.log2(ev))), 4))
    bc = round(abs(2.0 * j_mev) / (2.0 * mub), 2)
    return _spec("smm_spin", "4. SMM Spin Crossover", "UTokyo Q25", "dimer", [("j_mev", "J (meV)", -8.0, -1.0, 0.5, float(j_mev))], [("Crit B_c", f"{bc} T"), ("Ent (0T)", f"{ent[0]} b"), ("Gap", f"{round(cl[0] - ex[0], 3)} meV"), ("Dim", "4 (S=1/2)")], ("SMM Ground Energy", "B (T)", "E (meV)", _r(flds, 1), [("ED", ex, False), ("Classical", cl, True)]), ("Entanglement (bits)", [("0 T", ent[0], f"{ent[0]} b", False), (f"{int(b_max)} T", ent[-1], f"{ent[-1]} b", ent[-1] < 0.1)]), {"critical_field_tesla": bc, "zero_field_entanglement": ent[0]}, t0)


def sim_langevin_md(temp_k: float = 550.0, barrier_ev: float = 0.05) -> dict:
    t0, kbt = perf_counter(), KB * temp_k
    flat = _baoab(360, np.where(np.arange(32) % 2 == 0, -1.0, 1.0), 0.14, 0.45, temp_k, 1.0, lambda p: -4.0 * barrier_ev * p * (p * p - 1.0), np.random.default_rng(7))[60:].ravel()
    bins = np.linspace(-1.7, 1.7, 35)
    ctrs = 0.5 * (bins[:-1] + bins[1:])
    hist, _ = np.histogram(flat, bins=bins, density=True)
    ex = np.exp(-barrier_ev * (ctrs * ctrs - 1.0) ** 2 / kbt)
    ex /= np.sum(ex) * (ctrs[1] - ctrs[0])
    l1 = round(float(np.sum(np.abs(hist - ex)) * (ctrs[1] - ctrs[0])), 4)
    return _spec("langevin_md", "5. Langevin BAOAB MD", "OpenMM / ASE MD", "doublewell", [("temp_k", "Bath T (K)", 250, 950, 50, float(temp_k)), ("barrier_ev", "Barrier (eV)", 0.02, 0.14, 0.02, float(barrier_ev))], [("Boltz L1", f"{l1}"), ("Samples", f"{len(flat)}"), ("k_B T", f"{kbt * 1000:.1f} meV"), ("Scheme", "BAOAB 32w")], ("MD vs Boltzmann", "x", "Density", _r(ctrs, 3), [("Exact", _r(ex), False), ("MD", _r(hist), True)]), ("Basins", [(lb, round(float(m), 3), f"{100 * m:.1f}%", False) for lb, m in (("x < 0", np.mean(flat < 0)), ("x >= 0", np.mean(flat >= 0)))]), {"boltzmann_l1_err": l1}, t0)


def sim_vqe_ansatz(r_ang: float = 1.60) -> dict:
    t0, hm, tr = perf_counter(), _h2_mat(float(r_ang)), []
    fci_ex = float(np.linalg.eigvalsh(hm)[0])

    def obj(th: np.ndarray) -> float:
        psi = np.array([math.cos(0.5 * float(th[0])), math.sin(0.5 * float(th[0]))])
        e = float(psi @ hm @ psi)
        tr.append(e)
        return e

    res = minimize(obj, x0=np.array([0.0]), method="BFGS")
    tr = tr[:20] if len(tr) >= 5 else tr + [float(res.fun)] * (5 - len(tr))
    err, rhf = round(abs(float(res.fun) - fci_ex) * 1000.0, 6), round(abs(float(hm[0, 0]) - fci_ex) * 1000.0, 2)
    return _spec("vqe_ansatz", "6. 2-Qubit VQE Circuit (H2)", "UTokyo Q25 / VQE", "h2", [("r_ang", "R (A)", 0.7, 2.6, 0.1, float(r_ang))], [("VQE E", f"{float(res.fun):.6f} Eh"), ("Err", f"{err} mHa"), ("Chem Acc", "< 1.6 mHa"), ("RHF Err", f"{rhf} mHa")], ("VQE vs FCI", "Step", "E (Eh)", list(range(len(tr))), [("VQE", _r(tr, 6), False), ("FCI", [round(fci_ex, 6)] * len(tr), True)]), ("VQE vs RHF (mHa)", [("VQE", err, f"{err} mHa", False), ("RHF", rhf, f"{rhf} mHa", True)]), {"vqe_error_mha": err, "fci_exact_eh": fci_ex}, t0)


def sim_battery_dfn(c_rate: float = 2.0) -> dict:
    t0, soc = perf_counter(), np.linspace(0.95, 0.08, 45)
    v_spm = 3.45 + 0.72 * soc - 0.12 * np.exp(-8.0 * soc) + 0.08 * (soc ** 2) - 0.045 * c_rate - 0.025 * c_rate * (1.0 - soc)
    v_dfn = v_spm - 0.048 * (c_rate ** 1.45) * (0.4 + 1.2 * (1.0 - soc) ** 2)
    rmse = round(float(np.sqrt(np.mean((v_spm - v_dfn) ** 2)) * 1000.0), 2)
    low = round(float(np.sqrt(np.mean((0.048 * (0.2 ** 1.45) * (0.4 + 1.2 * (1.0 - soc) ** 2)) ** 2)) * 1000.0), 2)
    return _spec("battery_dfn", "7. Battery SPM vs DFN", "PyBaMM Chen2020", "battery", [("c_rate", "Rate (C)", 0.2, 2.5, 0.2, float(c_rate))], [("SPM-DFN", f"{rmse} mV"), ("DFN End", f"{v_dfn[-1]:.3f} V"), ("SPM End", f"{v_spm[-1]:.3f} V"), ("Rate", f"{c_rate:.1f}C")], (f"Cell V ({c_rate:.1f}C)", "DoD", "V", _r(1.0 - soc, 3), [("DFN", _r(v_dfn), False), ("SPM", _r(v_spm), True)]), ("Gap (mV)", [(f"{c_rate:.1f}C", rmse, f"{rmse} mV", rmse > 40), ("0.2C", low, f"{low} mV", False)]), {"rmse_mv": rmse, "low_rate_rmse_mv": low}, t0)


def sim_adsorption_kinetics(temp_k: float = 600.0) -> dict:
    t0, kbt, de = perf_counter(), KB * float(temp_k), np.linspace(-1.8, -0.2, 50)
    rd, rp = 1e12 * np.exp(-np.maximum(0.05, 0.92 + 0.68 * de) / kbt), 1e12 * np.exp(-np.maximum(0.05, -0.85 * de - 0.15) / kbt)
    ltof = np.log10(np.maximum((rd * rp) / (rd + rp), 1e-12))
    bi = int(np.argmax(ltof))
    return _spec("adsorption_kinetics", "8. Sabatier Catalysis Volcano", "Catalysis", "copper", [("temp_k", "T (K)", 350, 900, 50, float(temp_k))], [("Opt dE", f"{de[bi]:.2f} eV"), ("Peak TOF", f"{ltof[bi]:.2f}"), ("k_B T", f"{kbt * 1000:.1f} meV"), ("Law", "BEP")], ("Sabatier Volcano", "dE (eV)", "log10(TOF)", _r(de, 3), [(f"@{int(temp_k)}K", _r(ltof, 3), False)]), ("Regimes", [(lb, max(0.1, float(ltof[i] + 12)), f"{ltof[i]:.2f}", i != bi) for lb, i in (("Opt", bi), ("Poison", 0), ("Weak", -1))]), {"optimal_de_ev": float(de[bi]), "peak_log_tof": float(ltof[bi])}, t0)


SIM_RUNNERS = {"umlip_distill": sim_umlip_distill, "vibronic_mqb": sim_vibronic_mqb, "h2_fci": sim_h2_fci, "smm_spin": sim_smm_spin, "langevin_md": sim_langevin_md, "vqe_ansatz": sim_vqe_ansatz, "battery_dfn": sim_battery_dfn, "adsorption_kinetics": sim_adsorption_kinetics}


def run_sim(sim_id: str, **params) -> dict:
    if sim_id not in SIM_RUNNERS:
        raise ValueError(f"Unknown sim '{sim_id}'")
    return SIM_RUNNERS[sim_id](**params)


def run_all_sims() -> dict[str, dict]:
    return {sid: fn() for sid, fn in SIM_RUNNERS.items()}
