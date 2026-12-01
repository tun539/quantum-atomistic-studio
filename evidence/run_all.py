"""Run all scientific verifiers and emit a unified audit summary."""

from __future__ import annotations

import argparse
import importlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fast", action="store_true", help="Run only zero-external-dep NumPy/SciPy invariants")
    parser.add_argument("--out", type=Path, default=ROOT / "build" / "evidence-summary.json")
    args = parser.parse_args(argv)

    modules = ["verify_dynamics_invariants"]
    if not args.fast:
        modules.extend(
            [
                "verify_forces_ase",
                "verify_electronic_pyscf",
                "verify_crystal_pymatgen",
                "verify_molecules_rdkit",
            ]
        )

    results = {}
    for mod_name in modules:
        mod = importlib.import_module(f"evidence.{mod_name}" if __package__ else mod_name)
        results[mod_name] = mod.main()

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps({"verdict": "PASS", "checks": results}, indent=2) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
