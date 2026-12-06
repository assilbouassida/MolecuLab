"""Aqueous solubility predicted by the model trained in ml/train_solubility.ipynb.

A prediction is neither a descriptor calculated by a rule nor a measurement, and is returned with the
error observed on held-out molecules.
"""

from __future__ import annotations

import hashlib
import json
import os
from functools import lru_cache
from pathlib import Path

import joblib
import sklearn

from .chemistry import canonical_smiles, parse_structure, StructureError
from .features import FEATURE_NAMES_SHA256, FEATURE_VERSION, feature_vector, fingerprint, nearest_similarity

DEFAULT_MODEL_DIR = Path(__file__).resolve().parent.parent / "models"
# Below this Tanimoto coefficient the training data holds nothing resembling the molecule. A rule of thumb.
LOW_SIMILARITY = 0.3


class ModelUnavailable(RuntimeError):
    """No usable model on this machine."""


def model_dir() -> Path:
    return Path(os.environ.get("MOLECULAB_MODEL_DIR") or DEFAULT_MODEL_DIR)


@lru_cache(maxsize=1)
def _load(directory: Path) -> tuple[dict, dict]:
    model_path, info_path = directory / "solubility_v1.joblib", directory / "solubility_v1.json"
    if not model_path.is_file() or not info_path.is_file():
        raise ModelUnavailable("Le modèle de solubilité n'est pas installé. Exécutez le notebook d'entraînement.")
    info = json.loads(info_path.read_text(encoding="utf-8"))
    # Loading a joblib file can run code: only the exact file described by the notebook is opened.
    if hashlib.sha256(model_path.read_bytes()).hexdigest() != info.get("model_sha256"):
        raise ModelUnavailable("Le fichier du modèle ne correspond pas à sa fiche. Réexécutez le notebook.")
    if (
        info.get("feature_version") != FEATURE_VERSION
        or info.get("feature_names_sha256") != FEATURE_NAMES_SHA256
        or info.get("versions", {}).get("scikit-learn") != sklearn.__version__
    ):
        raise ModelUnavailable("Le modèle a été entraîné avec une autre version du code. Réexécutez le notebook.")
    bundle = joblib.load(model_path)
    bundle["model"].n_jobs = 1
    return bundle, info


def predict_solubility(structure: str, fmt: str) -> dict:
    mol = parse_structure(structure, fmt)
    if len(mol.GetAtoms()) and not any(atom.GetAtomicNum() == 6 for atom in mol.GetAtoms()):
        raise StructureError("Le modèle ne concerne que des composés organiques (au moins un carbone).")
    smiles = canonical_smiles(mol)
    if "." in smiles.split(" ")[0]:
        raise StructureError("Pas de prédiction pour un enregistrement à plusieurs composants (sel, solvate, mélange).")

    bundle, info = _load(model_dir())
    value = float(bundle["model"].predict(feature_vector(mol)[None])[0])
    similarity = nearest_similarity(fingerprint(mol), bundle["training_fingerprints"])
    known = smiles in bundle["training_smiles"]

    warnings = []
    if known:
        warnings.append("Cette molécule fait partie des données d'entraînement : la valeur n'est pas une vraie prédiction.")
    elif similarity < LOW_SIMILARITY:
        warnings.append("Aucune molécule proche dans les données d'entraînement : prédiction à considérer avec prudence.")
    if any(atom.GetFormalCharge() for atom in mol.GetAtoms()):
        warnings.append("La structure porte des charges ; ce cas est peu représenté dans les données et le pH n'est pas pris en compte.")

    return {
        "property": "LogS",
        "value": round(value, 2),
        "unit": "log10(mol/L)",
        "nearest_similarity": round(similarity, 2),
        "in_training_data": known,
        "warnings": warnings,
        "model": {
            "name": info["name"],
            "version": info["version"],
            "algorithm": info.get("algorithm_label", info["algorithm"]),
            "trained_on": info["trained_on"],
            "n_molecules": info["n_molecules"],
            "dataset": info["datasets"],
            "rmse_new_scaffolds": round(info["test_metrics"]["squelette"]["rmse"], 2),
            "rmse_random_split": round(info["test_metrics"]["aleatoire"]["rmse"], 2),
        },
    }
