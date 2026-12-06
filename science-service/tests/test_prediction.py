import os
import shutil

import pytest
from fastapi.testclient import TestClient

os.environ["SCIENCE_SERVICE_KEY"] = "test-key"

from app import prediction  # noqa: E402
from app.main import app  # noqa: E402

client = TestClient(app)
HEADERS = {"X-Service-Key": "test-key"}
URL = "/v1/predictions/solubility"
trained = pytest.mark.skipif(not (prediction.DEFAULT_MODEL_DIR / "solubility_v1.joblib").is_file(), reason="model not trained")


def ask(structure, headers=HEADERS):
    return client.post(URL, json={"structure": structure, "format": "smiles"}, headers=headers)


def test_requires_the_service_key():
    assert ask("CCO", headers={}).status_code == 401


@pytest.mark.parametrize("smiles", ["CCO.Cl", "O", "C(C)(C)(C)(C)C"])
def test_unsuitable_structures_are_refused(smiles):
    assert ask(smiles).status_code == 422


def test_missing_model_is_reported(monkeypatch, tmp_path):
    monkeypatch.setenv("MOLECULAB_MODEL_DIR", str(tmp_path))
    response = ask("CCO")
    assert response.status_code == 503
    assert "n'est pas installé" in response.json()["error"]


@trained
def test_a_modified_model_file_is_never_loaded(monkeypatch, tmp_path):
    for name in ("solubility_v1.joblib", "solubility_v1.json"):
        shutil.copy(prediction.DEFAULT_MODEL_DIR / name, tmp_path / name)
    with open(tmp_path / "solubility_v1.joblib", "ab") as handle:
        handle.write(b"x")
    monkeypatch.setenv("MOLECULAB_MODEL_DIR", str(tmp_path))
    assert ask("CCO").status_code == 503


@trained
def test_prediction_comes_with_its_error_and_origin():
    ethanol = ask("OCC").json()
    assert ethanol["in_training_data"] is True and ethanol["warnings"]
    assert ethanol["model"]["rmse_new_scaffolds"] > 0

    # More carbons make an alcohol less soluble in water.
    assert ask("CCCCCCCCCCCCCCCCO").json()["value"] < ethanol["value"]
