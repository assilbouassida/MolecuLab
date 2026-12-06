import os

import pytest
from fastapi.testclient import TestClient
from rdkit import Chem

os.environ["SCIENCE_SERVICE_KEY"] = "test-key"

from app import chemistry  # noqa: E402
from app.main import app  # noqa: E402

client = TestClient(app)
HEADERS = {"X-Service-Key": "test-key"}
ASPIRIN = "CC(=O)Oc1ccccc1C(=O)O"


def test_aspirin_descriptors_match_reference_values():
    result = chemistry.analyze(ASPIRIN, "smiles")
    d = result["descriptors"]
    assert d["molecular_formula"] == "C9H8O4"
    assert d["molecular_weight"] == pytest.approx(180.159, abs=0.01)
    assert d["exact_molecular_weight"] == pytest.approx(180.04226, abs=0.0001)
    assert d["logp"] == pytest.approx(1.31, abs=0.01)
    assert d["tpsa"] == pytest.approx(63.6, abs=0.1)
    assert d["h_bond_donors"] == 1
    assert d["h_bond_acceptors"] == 3
    assert d["rotatable_bonds"] == 2
    assert d["heavy_atom_count"] == 13
    assert d["ring_count"] == 1
    assert d["fraction_csp3"] == pytest.approx(1 / 9, abs=0.001)
    assert result["inchikey"] == "BSYNRYMUTXBXSQ-UHFFFAOYSA-N"


def test_canonical_smiles_is_independent_of_input_order():
    a = chemistry.analyze("OCC", "smiles")["canonical_smiles"]
    b = chemistry.analyze("CCO", "smiles")["canonical_smiles"]
    assert a == b == "CCO"


@pytest.mark.parametrize("smiles", ["C(C)(C)(C)(C)C", "c1cccc1", "C1CC", "not a molecule", ""])
def test_invalid_structures_are_rejected(smiles):
    with pytest.raises(chemistry.StructureError):
        chemistry.analyze(smiles, "smiles")


def test_valence_problem_is_explained():
    with pytest.raises(chemistry.StructureError) as error:
        chemistry.analyze("C(C)(C)(C)(C)C", "smiles")
    assert any("Valence trop élevée pour l'atome n° 1 (C)" in p for p in error.value.problems)


def test_query_atoms_are_rejected():
    with pytest.raises(chemistry.StructureError):
        chemistry.analyze("*CCO", "smiles")


def test_formal_charge_and_fragments():
    result = chemistry.analyze("CC(=O)[O-].[Na+]", "smiles")
    assert result["formal_charge"] == 0
    assert any("composants non liés" in w for w in result["warnings"])
    assert chemistry.analyze("[NH4+]", "smiles")["formal_charge"] == 1


def test_stereochemistry_is_preserved_through_smiles_and_molfile():
    l_ala = "C[C@H](N)C(=O)O"
    d_ala = "C[C@@H](N)C(=O)O"
    first = chemistry.analyze(l_ala, "smiles")
    second = chemistry.analyze(d_ala, "smiles")
    assert first["canonical_smiles"] != second["canonical_smiles"]
    assert first["inchikey"] != second["inchikey"]
    round_trip = chemistry.analyze(first["molblock_2d"], "molfile")
    assert round_trip["canonical_smiles"] == first["canonical_smiles"]
    trans = chemistry.analyze("C/C=C/C", "smiles")
    assert chemistry.analyze(trans["molblock_2d"], "molfile")["canonical_smiles"] == trans["canonical_smiles"]


@pytest.mark.parametrize("smiles", ["CC=CC", "CC=C/C=C/C", "CCC(C)=NO", "OC(=O)C=CC(=O)O", "CC=C[C@H](C)O", "CC(N)C(=O)O"])
def test_drawing_does_not_invent_unspecified_stereochemistry(smiles):
    first = chemistry.analyze(smiles, "smiles")
    second = chemistry.analyze(first["molblock_2d"], "molfile")
    assert second["canonical_smiles"] == first["canonical_smiles"]
    assert second["stereochemistry"] == first["stereochemistry"]


def test_enhanced_stereo_groups_survive():
    result = chemistry.analyze("C[C@H](N)C(=O)O |&1:1|", "smiles")
    assert "&1" in result["canonical_smiles"]
    again = chemistry.analyze(result["molblock_2d"], "molfile")
    assert again["canonical_smiles"] == result["canonical_smiles"]


def _chiral_flag(molblock: str) -> str:
    return molblock.splitlines()[3][12:15].strip()


def test_generated_molfiles_declare_absolute_stereochemistry():
    """Without the flag, Ketcher reads a single enantiomer as a racemate."""
    smiles = "C[C@H](O)C(=O)O"
    assert _chiral_flag(chemistry.analyze(smiles, "smiles")["molblock_2d"]) == "1"
    assert _chiral_flag(chemistry.conformer_3d(smiles, "smiles", num_conformers=1)["molblock_3d"]) == "1"
    assert _chiral_flag(chemistry.analyze("CCO", "smiles")["molblock_2d"]) == "0"


def test_lone_absolute_group_does_not_create_a_second_identity():
    plain = chemistry.analyze("C[C@H](O)C(=O)O", "smiles")
    labelled = chemistry.analyze("C[C@H](O)C(=O)O |a:1|", "smiles")
    assert labelled["canonical_smiles"] == plain["canonical_smiles"]
    assert labelled["stereochemistry"]["enhanced_stereo_groups"] == 0


def test_unspecified_stereocenter_is_flagged():
    result = chemistry.analyze("CC(N)C(=O)O", "smiles")
    assert result["stereochemistry"]["unspecified_stereocenters"] == 1


def test_conformer_is_three_dimensional_optimised_and_reproducible():
    first = chemistry.conformer_3d("C[C@H](N)C(=O)O", "smiles", num_conformers=5)
    second = chemistry.conformer_3d("C[C@H](N)C(=O)O", "smiles", num_conformers=5)
    assert first["force_field"] == "MMFF94s"
    assert first["molblock_3d"] == second["molblock_3d"]
    mol = Chem.MolFromMolBlock(first["molblock_3d"], removeHs=False)
    positions = mol.GetConformer().GetPositions()
    assert abs(positions[:, 2]).max() > 0.1
    Chem.AssignStereochemistryFrom3D(mol)
    assert Chem.MolToSmiles(Chem.RemoveHs(mol)) == chemistry.analyze("C[C@H](N)C(=O)O", "smiles")["canonical_smiles"]


def test_uff_fallback_when_mmff_has_no_parameters():
    result = chemistry.conformer_3d("OB(O)c1ccccc1", "smiles", num_conformers=2)
    assert result["force_field"] == "UFF"


def test_similarity_matrix_properties():
    result = chemistry.similarity_matrix([ASPIRIN, "OC(=O)c1ccccc1O", ASPIRIN])
    matrix = result["matrix"]
    assert matrix[0][0] == 1.0
    assert matrix[0][2] == 1.0
    assert matrix[0][1] == matrix[1][0]
    assert 0 < matrix[0][1] < 1


def test_chirality_option_changes_similarity():
    pair = ["C[C@H](N)C(=O)O", "C[C@@H](N)C(=O)O"]
    assert chemistry.similarity_matrix(pair)["matrix"][0][1] < 1
    assert chemistry.similarity_matrix(pair, use_chirality=False)["matrix"][0][1] == 1


def test_api_requires_service_key():
    assert client.post("/v1/molecules/analyze", json={"structure": "CCO"}).status_code == 401
    assert client.post("/v1/molecules/analyze", json={"structure": "CCO"}, headers={"X-Service-Key": "no"}).status_code == 401


def test_api_analyze_and_error_shape():
    ok = client.post("/v1/molecules/analyze", json={"structure": "CCO"}, headers=HEADERS)
    assert ok.status_code == 200 and ok.json()["descriptors"]["molecular_formula"] == "C2H6O"
    bad = client.post("/v1/molecules/analyze", json={"structure": "c1cccc1"}, headers=HEADERS)
    assert bad.status_code == 422 and bad.json()["problems"]


def test_api_search():
    response = client.post("/v1/similarity/search", json={"query": "CCO", "library": ["CCO", "c1ccccc1"]}, headers=HEADERS)
    assert response.json()["scores"][0] == 1.0


ALKANES = ["CCCC", "CCCCC", "CCCCCC", "CCCCCCC"]
AROMATICS = ["c1ccccc1", "Cc1ccccc1", "CCc1ccccc1", "Oc1ccccc1"]


def test_kmeans_separates_chains_from_aromatics_and_is_reproducible():
    first = chemistry.cluster_kmeans(ALKANES + AROMATICS, 2)
    again = chemistry.cluster_kmeans(ALKANES + AROMATICS, 2)
    assert first["labels"] == again["labels"]
    assert len(set(first["labels"][:4])) == 1 and len(set(first["labels"][4:])) == 1
    assert first["labels"][0] != first["labels"][4]
    assert first["silhouette"] is not None and first["silhouette"] > 0.2
    assert set(first["representatives"]) == {"0", "1"}


def test_kmeans_endpoint_validates_the_group_count():
    ok = client.post("/v1/clustering/kmeans", headers=HEADERS, json={"smiles": ALKANES + AROMATICS, "k": 2})
    assert ok.status_code == 200 and len(ok.json()["labels"]) == 8
    assert client.post("/v1/clustering/kmeans", headers=HEADERS, json={"smiles": ALKANES + AROMATICS, "k": 1}).status_code == 422
    assert client.post("/v1/clustering/kmeans", json={"smiles": ALKANES, "k": 2}).status_code == 401
