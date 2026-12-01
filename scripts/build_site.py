"""Compile lean Studio, 8 precomputed simulations, slimmed bundle, llms.txt & offline ZIP."""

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

from atomistic_studio.catalog import bibtex_text, build_catalog_bundle, compact_json, csv_text
from atomistic_studio.registry import LIVE_URL, REPO_URL, SIM_META, SOURCES
from atomistic_studio.sims import run_all_sims

STUDIO = ROOT / "studio"
STATIC_EXTS = {".html", ".css", ".js", ".json", ".svg"}
ASSET_RE = re.compile(r'((?:href|src)=["\'])([^"\'?#]+\.(?:css|js))(["\'])')


def _git_rev() -> str:
    try:
        return subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True, stderr=subprocess.DEVNULL).strip()
    except (subprocess.SubprocessError, OSError):
        return "local"


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", type=Path, default=ROOT / "_site")
    ap.add_argument("--source", type=Path, default=ROOT / "data" / "catalog_sources.md")
    args = ap.parse_args(argv)
    out = args.out.resolve()
    if out in {ROOT, STUDIO}:
        ap.error("Bad --out directory")
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True, exist_ok=True)

    rev = _git_rev()
    cat = build_catalog_bundle(args.source, revision=rev)
    sims = run_all_sims()
    prd = json.loads((STUDIO / "prds" / "benchmarks.prd.json").read_text(encoding="utf-8"))

    for f in sorted(STUDIO.rglob("*")):
        if f.is_file() and f.suffix in STATIC_EXTS:
            dest = out / f.relative_to(STUDIO)
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(f, dest)

    # Slim embedded bundle (~45% smaller payload for fast mobile page load)
    slim_cat = {
        "schema": cat["schema"],
        "revision": rev,
        "count": cat["count"],
        "index": cat["index"],
        "records": [{"id": r["id"], "name": r["name"], "url": r["url"], "kind": r["kind"], "categories": r["categories"], "tags": r["tags"], "description": r["description"], "lines": [m["line"] for m in r["mentions"]]} for r in cat["records"]],
    }
    bundle = compact_json({"catalog": slim_cat, "sims": sims, "prd": prd}).replace("<", "\\u003c")
    tag = rev[:8] if rev != "local" else datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")
    html = ASSET_RE.sub(lambda m: f"{m[1]}{m[2]}?v={tag}{m[3]}" if (out / m[2]).is_file() else m[0], (STUDIO / "index.html").read_text(encoding="utf-8").replace("__QAS_BUNDLE__", bundle))
    (out / "index.html").write_text(html, encoding="utf-8")

    (out / "catalog.json").write_text(compact_json(cat) + "\n", encoding="utf-8")
    (out / "catalog.csv").write_text(csv_text(cat["records"]), encoding="utf-8")
    (out / "catalog.bib").write_text(bibtex_text(cat["records"]), encoding="utf-8")
    (out / ".nojekyll").write_text("", encoding="utf-8")

    llms = f"# Quantum Atomistic Studio\n\n> {cat['count']} atomistic ML models, {len(sims)} verified simulations, `qas-mcp` server, and 7 CI oracles.\n\n- Live: {LIVE_URL}\n- Repo: {REPO_URL}\n- CLI: `qas sim <id> --agent` · `qas search <q> --agent`\n\n## Simulations\n" + "\n".join(f"- `{s[0]}`: {s[1]} — {s[2]}" for s in SIM_META) + "\n\n## Sources\n" + "\n".join(f"- {s['pillar']}: {s['url']}" for s in SOURCES) + "\n"
    (out / "llms.txt").write_text(llms, encoding="utf-8")
    (out / "llms-full.txt").write_text(llms + "\n## Metrics\n" + "\n".join(f"- `{k}`: {compact_json(v['metrics'])}" for k, v in sims.items()) + "\n", encoding="utf-8")
    (out / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {LIVE_URL}sitemap.xml\n", encoding="utf-8")
    (out / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(f"  <url><loc>{LIVE_URL}{p}</loc></url>\n" for p in ("", "llms.txt", "llms-full.txt", "catalog.json")) + "</urlset>\n", encoding="utf-8")

    zip_path = out / "quantum-atomistic-studio-offline.zip"
    with ZipFile(zip_path, "w", ZIP_DEFLATED) as zf:
        for f in sorted(out.rglob("*")):
            if f.is_file() and f.name != zip_path.name:
                zf.write(f, Path("QuantumAtomisticStudio") / f.relative_to(out))
    with ZipFile(zip_path) as zf:
        if bad := zf.testzip():
            raise OSError(f"Corrupt ZIP: {bad}")

    (out / "build-info.json").write_text(json.dumps({"revision": rev, "builtAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"), "models": cat["count"], "simulations": len(sims), "sourceSha256": cat["source_sha256"]}, indent=2) + "\n", encoding="utf-8")
    print(f"Built {cat['count']} models & {len(sims)} simulations into {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
