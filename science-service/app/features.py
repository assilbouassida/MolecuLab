"""Model inputs built from a structure.

The training notebook and the service both import this module, so that a model is never fed
features computed differently from the ones it learned on. Bump FEATURE_VERSION on any change.
"""

from __future__ import annotations

import hashlib

import numpy as np
from rdkit import Chem, DataStructs
from rdkit.Chem import Descriptors, rdFingerprintGenerator

FEATURE_VERSION = "2"
FINGERPRINT_RADIUS = 2
FINGERPRINT_BITS = 1024

# Every 2D descriptor RDKit offers, except Ipc whose values span many orders of magnitude.
RDKIT_DESCRIPTOR_NAMES = tuple(name for name, _ in Descriptors._descList if name != "Ipc")
FEATURE_NAMES = (
    ("aromatic_atom_fraction",)
    + RDKIT_DESCRIPTOR_NAMES
    + tuple(f"morgan_{i}" for i in range(FINGERPRINT_BITS))
)
# Stored with each model: a different RDKit release may offer other descriptors, and the model must refuse them.
FEATURE_NAMES_SHA256 = hashlib.sha256("\n".join(FEATURE_NAMES).encode()).hexdigest()

_GENERATOR = rdFingerprintGenerator.GetMorganGenerator(radius=FINGERPRINT_RADIUS, fpSize=FINGERPRINT_BITS)
_LIMIT = 1e6


def fingerprint(mol: Chem.Mol) -> np.ndarray:
    """Morgan fingerprint as a vector of 0 and 1."""
    bits = np.zeros(FINGERPRINT_BITS, dtype=np.uint8)
    DataStructs.ConvertToNumpyArray(_GENERATOR.GetFingerprint(mol), bits)
    return bits


def feature_vector(mol: Chem.Mol) -> np.ndarray:
    """Features of a molecule already accepted by `parse_structure`, in the order of FEATURE_NAMES."""
    heavy = mol.GetNumHeavyAtoms()
    aromatic = sum(1 for atom in mol.GetAtoms() if atom.GetIsAromatic())
    values = Descriptors.CalcMolDescriptors(mol, missingVal=np.nan)
    descriptors = np.array([values[name] for name in RDKIT_DESCRIPTOR_NAMES], dtype=np.float64)
    # Undefined descriptors (for instance BCUT without heteroatoms) become 0 rather than breaking the model.
    descriptors = np.clip(np.nan_to_num(descriptors, nan=0.0, posinf=_LIMIT, neginf=-_LIMIT), -_LIMIT, _LIMIT)
    head = np.array([aromatic / heavy if heavy else 0.0])
    return np.concatenate([head, descriptors, fingerprint(mol)]).astype(np.float32)


def nearest_similarity(bits: np.ndarray, reference: np.ndarray) -> float:
    """Highest Tanimoto coefficient between one fingerprint and each row of `reference`."""
    common = reference.astype(np.int32) @ bits.astype(np.int32)
    union = reference.sum(axis=1, dtype=np.int32) + int(bits.sum()) - common
    return float(np.max(common / np.maximum(union, 1)))
