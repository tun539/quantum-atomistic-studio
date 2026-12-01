# Built-In MCP Server & `--agent` CLI (`100x` Token Reduction)

`Quantum Atomistic Studio` embeds a zero-dependency stdio JSON-RPC 2.0 **Model Context Protocol (MCP)** server (`src/atomistic_studio/mcp_server.py`). AI coding agents and research assistants can query the catalogue, select uMLIP distillation strategies, run vibronic quantum dynamics, and inspect parity checks without loading raw Markdown or HTML files into context.

## Launch

```sh
pip install -e .
qas-mcp
# or without installing scripts:
PYTHONPATH=src python -m atomistic_studio.mcp_server
```

## Available MCP Tools

| Tool Name | Purpose | Typical Payload Size |
|---|---|---|
| `qas_repo_map` | Repo entrypoints, lab IDs, source DOIs, and verification commands | ~130 tokens |
| `qas_search_catalog` | Inverted-index search across 190+ atomistic ML methods | ~120 tokens |
| `qas_recommend_workflow` | Recommends models, uMLIP/MQB/Parity strategy, and CLI verifier | ~160 tokens |
| `qas_run_umlip_distill` | Runs HT-MD + MSD stability guard + D-optimal DFT savings audit | ~140 tokens |
| `qas_simulate_vibronic` | Runs MQB non-adiabatic dynamics & qubit gate reduction audit | ~120 tokens |
| `qas_quantum_material_parity` | Runs H2 RHF/FCI correlation & SMM critical field parity | ~90 tokens |

## Client Config Snippet

```json
{
  "mcpServers": {
    "quantum-atomistic-studio": {
      "command": "python",
      "args": ["-m", "atomistic_studio.mcp_server"]
    }
  }
}
```
