"""Core regression tests for catalog, uMLIP distillation, vibronic MQB, quantum parity, MCP, and CLI."""

from __future__ import annotations

import csv
import io
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ROOT / "src"))

from atomistic_studio.catalog import (  # noqa: E402
    ROOT as PKG_ROOT,
    agent_compact,
    bibtex_text,
    build_inverted_index,
    csv_text,
    parse_catalog,
    select_records,
)
from atomistic_studio.cli import main as cli_main  # noqa: E402
from atomistic_studio.mcp_server import call_tool, handle_request  # noqa: E402
from atomistic_studio.quantum_parity import run_quantum_parity  # noqa: E402
from atomistic_studio.umlip_distill import run_distillation_audit  # noqa: E402
from atomistic_studio.vibronic_dynamics import simulate_vibronic  # noqa: E402

SAMPLE_MD = """# Methods
- [Ignore Nav](#top)

### Recently added or updated models
- [MACE](https://github.com/ACEsuit/mace) Equivariant foundation potential for energies and forces.

## Force Field Method
### Universal models
- [MACE](https://github.com/ACEsuit/mace)
<br>Universal periodic crystal potential.
- [=FormulaName](https://example.org/model_(v1)) </script> safe check.
"""


def test_catalog_inverted_index_and_exports():
    records = parse_catalog(SAMPLE_MD)
    assert len(records) == 2
    idx = build_inverted_index(records)
    hits_idx = select_records(records, "equivariant forces", inverted_index=idx)
    hits_lin = select_records(records, "equivariant forces", inverted_index=None)
    assert [h["id"] for h in hits_idx] == [h["id"] for h in hits_lin] == [hits_idx[0]["id"]]
    assert "uMLIP" in hits_idx[0]["tags"]

    rows = list(csv.DictReader(io.StringIO(csv_text(records))))
    assert any(r["name"] == "'=FormulaName" for r in rows)
    bib = bibtex_text(records)
    assert "@misc{qas_mace_" in bib

    compact = agent_compact(records, limit=1)
    assert compact["total_matches"] == 2 and compact["returned"] == 1


def test_full_upstream_catalogue_indexed():
    src = PKG_ROOT / "data" / "catalog_sources.md"
    records = parse_catalog(src.read_text(encoding="utf-8"))
    assert len(records) > 150
    idx = build_inverted_index(records)
    assert len(select_records(records, "mace", inverted_index=idx)) >= 1


def test_umlip_distillation_msd_filter_and_dopt():
    res = run_distillation_audit(budget=8, temperature_k=1050.0, seed=42)
    assert res["sampling"]["rejected_soft_mode_frames"] > 0
    dopt = res["strategies"]["umlip_msd_dopt"]["force_rmse_mev_per_ang"]
    unif = res["strategies"]["uniform_grid"]["force_rmse_mev_per_ang"]
    raw = res["strategies"]["unfiltered_md"]["force_rmse_mev_per_ang"]
    assert dopt <= unif and dopt < raw


def test_vibronic_conservation_and_open_system():
    unitary = simulate_vibronic(coupling=0.35, n_vib=10, dephasing=0.0)
    assert unitary["invariants"]["max_norm_error"] < 1e-11
    assert unitary["invariants"]["max_energy_drift"] < 1e-10
    assert unitary["resources"]["gate_reduction_factor"] > 10.0

    open_sys = simulate_vibronic(coupling=0.35, n_vib=10, dephasing=0.08)
    assert open_sys["invariants"]["max_norm_error"] < 1e-4
    assert open_sys["invariants"]["min_purity"] < 1.0


def test_quantum_parity_correlation_and_smm():
    res = run_quantum_parity()
    assert res["h2_bond_scan"]["eq_fci_eh"] < -1.13
    assert res["h2_bond_scan"]["stretched_corr_mev"] > 1000.0
    assert res["smm_crossover"]["critical_field_tesla"] > 50.0


def test_mcp_server_and_agent_cli(capsys):
    init = handle_request({"jsonrpc": "2.0", "id": 1, "method": "initialize"})
    assert init["result"]["serverInfo"]["name"] == "quantum-atomistic-studio"
    tools = handle_request({"jsonrpc": "2.0", "id": 2, "method": "tools/list"})["result"]["tools"]
    assert len(tools) == 6
    for t in tools:
        out = call_tool(t["name"], {})
        assert len(json.dumps(out)) < 3000

    assert cli_main(["map", "--agent"]) == 0
    assert cli_main(["check", "--agent"]) == 0
    assert cli_main(["recommend", "--system", "crystal", "--agent"]) == 0
    captured = capsys.readouterr().out
    assert "qas-repo-map/1" in captured
