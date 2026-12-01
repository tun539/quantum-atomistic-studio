"""Build the portable Quantum Atomistic Studio site, search index, llms.txt, and offline ZIP."""

from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ROOT / "src"))

from atomistic_studio.catalog import bibtex_text, build_catalog_bundle, compact_json, csv_text  # noqa: E402
from atomistic_studio.quantum_parity import run_quantum_parity  # noqa: E402
from atomistic_studio.registry import LIVE_URL, REPO_URL, SOURCES  # noqa: E402
from atomistic_studio.umlip_distill import run_distillation_audit  # noqa: E402
from atomistic_studio.vibronic_dynamics import simulate_vibronic  # noqa: E402

STUDIO = ROOT / "studio"
STATIC_EXTS = {".html", ".css", ".js", ".json", ".svg"}
ASSET_REF_RE = re.compile(r'((?:href|src)=["\'])([^"\'?#]+\.(?:css|js))(["\'])')


def _git_revision() -> str:
    try:
        return subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True, stderr=subprocess.DEVNULL).strip()
    except Exception:
        return "local"


def _stamp_assets(out_dir: Path, tag: str) -> None:
    html_path = out_dir / "index.html"
    text = html_path.read_text(encoding="utf-8")

    def repl(match: re.Match[str]) -> str:
        pre, url, suf = match.groups()
        if url.startswith(("http://", "https://", "//", "data:")) or not (out_dir / url).is_file():
            return match.group(0)
        return f"{pre}{url}?v={tag}{suf}"

    html_path.write_text(ASSET_REF_RE.sub(repl, text), encoding="utf-8")


def _emit_seo_and_llm_files(out_dir: Path, catalog_bundle: dict, prd: dict, umlip: dict, vib: dict) -> None:
    llms = f"""# Quantum Atomistic Studio

> Open browser-native drylab studio & MCP toolkit unifying 190+ atomistic ML models, data-efficient uMLIP distillation, light-driven non-adiabatic vibronic quantum dynamics, and ASE/PySCF/pymatgen/RDKit parity audits.

- Live Studio: {LIVE_URL}
- Source Repository: {REPO_URL}
- License: MIT (Minh Tuan Ngo)
- Indexed Models: {catalog_bundle['count']} unique implementations ({catalog_bundle['revision'][:12]})
- Agent MCP Server: `python -m atomistic_studio.mcp_server` (`qas-mcp`)
- Compact CLI Mode: `qas search "equivariant" --agent`

## Core Artifacts
- [Catalogue JSON]({LIVE_URL}catalog.json): Machine-readable model index with inverted token lookup.
- [Catalogue CSV]({LIVE_URL}catalog.csv): Spreadsheet-safe model table.
- [Catalogue BibTeX]({LIVE_URL}catalog.bib): Citation entries.
- [Full LLM Technical Reference]({LIVE_URL}llms-full.txt): Equations, benchmarks, and tool schemas.

## Scientific Pillars
{chr(10).join(f"- **{s['pillar']}**: {s['title']} ({s['url']})" for s in SOURCES)}
"""
    (out_dir / "llms.txt").write_text(llms, encoding="utf-8")

    llms_full = llms + f"""
## Verified Quantitative Benchmarks
- uMLIP + MSD + D-optimal active distillation (`K=8`): force RMSE {umlip['strategies']['umlip_msd_dopt']['force_rmse_mev_per_ang']} meV/A vs naive uniform {umlip['strategies']['uniform_grid']['force_rmse_mev_per_ang']} meV/A ({umlip['dft_reduction_vs_uniform']}x DFT label reduction; {umlip['sampling']['rejected_soft_mode_frames']} unstable soft-mode frames filtered).
- MQB Non-Adiabatic Vibronic Dynamics (`N_vib=10`): unitary norm drift {vib['invariants']['max_norm_error']:.2e}, gate reduction {vib['resources']['gate_reduction_factor']}x vs digital qubit Trotter encoding.
- Declarative Benchmark Suite: {len(prd.get('items', []))} verified parity checks across ASE, PySCF, pymatgen, RDKit, and SciPy.
"""
    (out_dir / "llms-full.txt").write_text(llms_full, encoding="utf-8")

    (out_dir / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {LIVE_URL}sitemap.xml\n", encoding="utf-8")
    sitemap = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        f"  <url><loc>{LIVE_URL}</loc></url>\n"
        f"  <url><loc>{LIVE_URL}llms.txt</loc></url>\n"
        f"  <url><loc>{LIVE_URL}llms-full.txt</loc></url>\n"
        f"  <url><loc>{LIVE_URL}catalog.json</loc></url>\n"
        "</urlset>\n"
    )
    (out_dir / "sitemap.xml").write_text(sitemap, encoding="utf-8")


def _package_offline_zip(out_dir: Path) -> None:
    zip_path = out_dir / "quantum-atomistic-studio-offline.zip"
    root_name = Path("QuantumAtomisticStudio")
    with ZipFile(zip_path, "w", ZIP_DEFLATED) as zf:
        for file in sorted(out_dir.rglob("*")):
            if file.is_file() and file.name != zip_path.name:
                zf.write(file, root_name / file.relative_to(out_dir))
    with ZipFile(zip_path) as zf:
        if bad := zf.testzip():
            raise OSError(f"Corrupted entry in offline ZIP: {bad}")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=ROOT / "_site")
    parser.add_argument("--source", type=Path, default=ROOT / "data" / "catalog_sources.md")
    args = parser.parse_args(argv)

    out_dir = args.out.resolve()
    if out_dir == ROOT or out_dir == STUDIO:
        parser.error("Output directory must not overwrite repo root or studio/")
    if out_dir.exists():
        shutil.rmtree(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    rev = _git_revision()
    catalog_bundle = build_catalog_bundle(args.source, revision=rev)
    umlip = run_distillation_audit(budget=8, temperature_k=1050.0, seed=42)
    vib = simulate_vibronic(coupling=0.35, n_vib=10, dephasing=0.0)
    parity = run_quantum_parity()
    prd = json.loads((STUDIO / "prds" / "benchmarks.prd.json").read_text(encoding="utf-8"))

    for f in sorted(STUDIO.rglob("*")):
        if f.is_file() and f.suffix in STATIC_EXTS:
            dest = out_dir / f.relative_to(STUDIO)
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(f, dest)

    bundle = {
        "catalog": catalog_bundle,
        "umlip": umlip,
        "vibronic": vib,
        "parity": parity,
        "prd": prd,
    }
    bundle_json = compact_json(bundle).replace("<", "\\u003c")
    template = (STUDIO / "index.html").read_text(encoding="utf-8")
    (out_dir / "index.html").write_text(template.replace("__QAS_BUNDLE__", bundle_json), encoding="utf-8")

    (out_dir / "catalog.json").write_text(compact_json(catalog_bundle) + "\n", encoding="utf-8")
    (out_dir / "catalog.csv").write_text(csv_text(catalog_bundle["records"]), encoding="utf-8")
    (out_dir / "catalog.bib").write_text(bibtex_text(catalog_bundle["records"]), encoding="utf-8")
    (out_dir / ".nojekyll").write_text("", encoding="utf-8")

    _emit_seo_and_llm_files(out_dir, catalog_bundle, prd, umlip, vib)
    tag = rev[:8] if rev != "local" else datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")
    _stamp_assets(out_dir, tag)
    _package_offline_zip(out_dir)

    meta = {
        "revision": rev,
        "builtAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "models": catalog_bundle["count"],
        "sourceSha256": catalog_bundle["source_sha256"],
    }
    (out_dir / "build-info.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    print(f"Built Quantum Atomistic Studio into {out_dir} ({catalog_bundle['count']} models, rev {rev[:8]})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
