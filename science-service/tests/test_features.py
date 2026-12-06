import numpy as np

from app.chemistry import parse_structure
from app.features import FEATURE_NAMES, feature_vector, fingerprint, nearest_similarity


def mol(smiles):
    return parse_structure(smiles, "smiles")


def test_vector_matches_declared_names():
    vector = feature_vector(mol("CC(=O)Oc1ccccc1C(=O)O"))
    assert vector.shape == (len(FEATURE_NAMES),)
    assert np.isfinite(vector).all()


def test_same_molecule_written_differently_gives_same_features():
    assert np.array_equal(feature_vector(mol("OCC")), feature_vector(mol("CCO")))


def test_nearest_similarity():
    reference = np.array([fingerprint(mol("CCO")), fingerprint(mol("c1ccccc1"))])
    assert nearest_similarity(fingerprint(mol("CCO")), reference) == 1.0
    assert nearest_similarity(fingerprint(mol("N#N")), reference) < 0.2
