"""Verify RDKit SMILES sanitization, 3D ETKDGv3 embedding, and invalid-valence rejection."""

from __future__ import annotations

import importlib.metadata

from rdkit import Chem
from rdkit.Chem import AllChem, Descriptors


def main() -> dict:
    # Pyrazine is the classic conical-intersection vibronic system; aspirin validates heteroatom 3D embed
    targets = {
        "pyrazine": ("c1cnccn1", 80.09),
        "benzene": ("c1ccccc1", 78.11),
        "aspirin": ("CC(=O)Oc1ccccc1C(=O)O", 180.16),
    }
    results = {}
    for name, (smiles, expected_mw) in targets.items():
        mol = Chem.MolFromSmiles(smiles)
        assert mol is not None, f"Failed to parse {name}"
        mw = Descriptors.MolWt(mol)
        assert abs(mw - expected_mw) < 0.05, f"Unexpected MW for {name}: {mw}"
        mol_h = Chem.AddHs(mol)
        status = AllChem.EmbedMolecule(mol_h, AllChem.ETKDGv3())
        assert status == 0, f"ETKDGv3 3D conformer failed for {name}"
        assert mol_h.GetNumConformers() == 1
        results[name] = {"atoms_with_h": mol_h.GetNumAtoms(), "mw": round(mw, 3)}

    # Negative test: hypervalent pentavalent carbon must be rejected
    bad_mol = Chem.MolFromSmiles("C(C)(C)(C)(C)C")
    assert bad_mol is None, "RDKit unexpectedly accepted pentavalent carbon"

    ver = importlib.metadata.version("rdkit")
    print(f"RDKit {ver} Molecular Audit PASSED | 3D ETKDGv3 embedded {list(results)} | bad-valence rejected")
    return {"verdict": "PASS", "rdkit_version": ver, "molecules": results}


if __name__ == "__main__":
    main()
