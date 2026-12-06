"""Scientific processing service. Internal only: called by the Laravel backend, never by browsers."""

from __future__ import annotations

import os
import secrets
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from rdkit import rdBase

from . import chemistry, prediction

app = FastAPI(title="MolecuLab Science Service", version="1.0.0")

MAX_STRUCTURE_LENGTH = 100_000
Format = Literal["smiles", "molfile"]


def require_service_key(x_service_key: str | None = Header(default=None)) -> None:
    expected = os.environ.get("SCIENCE_SERVICE_KEY", "")
    if not expected:
        raise HTTPException(503, "SCIENCE_SERVICE_KEY is not configured.")
    if not x_service_key or not secrets.compare_digest(x_service_key.encode(), expected.encode()):
        raise HTTPException(401, "Invalid service key.")


@app.exception_handler(chemistry.StructureError)
def structure_error(_: Request, error: chemistry.StructureError) -> JSONResponse:
    return JSONResponse(status_code=422, content={"error": error.message, "problems": error.problems})


@app.exception_handler(prediction.ModelUnavailable)
def model_unavailable(_: Request, error: prediction.ModelUnavailable) -> JSONResponse:
    return JSONResponse(status_code=503, content={"error": str(error)})


class StructureRequest(BaseModel):
    structure: str = Field(max_length=MAX_STRUCTURE_LENGTH)
    format: Format = "smiles"


class ConformerRequest(StructureRequest):
    num_conformers: int = Field(default=10, ge=1, le=50)
    seed: int = Field(default=42, ge=0, le=2_147_483_647)


class FingerprintOptions(BaseModel):
    radius: int = Field(default=2, ge=1, le=4)
    n_bits: Literal[1024, 2048, 4096] = 2048
    use_chirality: bool = True


class MatrixRequest(FingerprintOptions):
    smiles: list[str] = Field(min_length=2, max_length=50)


class ClusterRequest(FingerprintOptions):
    smiles: list[str] = Field(min_length=3, max_length=2000)
    k: int = Field(ge=2, le=12)


class SearchRequest(FingerprintOptions):
    query: str = Field(max_length=MAX_STRUCTURE_LENGTH)
    query_format: Format = "smiles"
    library: list[str] = Field(max_length=5000)


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "rdkit_version": rdBase.rdkitVersion}


# Plain `def` endpoints run in a worker thread, so slow embeddings do not block the event loop.
@app.post("/v1/molecules/analyze", dependencies=[Depends(require_service_key)])
def analyze(body: StructureRequest) -> dict:
    return chemistry.analyze(body.structure, body.format)


@app.post("/v1/molecules/conformer", dependencies=[Depends(require_service_key)])
def conformer(body: ConformerRequest) -> dict:
    return chemistry.conformer_3d(body.structure, body.format, body.num_conformers, body.seed)


@app.post("/v1/predictions/solubility", dependencies=[Depends(require_service_key)])
def solubility(body: StructureRequest) -> dict:
    return prediction.predict_solubility(body.structure, body.format)


@app.post("/v1/similarity/matrix", dependencies=[Depends(require_service_key)])
def matrix(body: MatrixRequest) -> dict:
    return chemistry.similarity_matrix(body.smiles, body.radius, body.n_bits, body.use_chirality)


@app.post("/v1/similarity/search", dependencies=[Depends(require_service_key)])
def search(body: SearchRequest) -> dict:
    return chemistry.similarity_search(
        body.query, body.query_format, body.library, body.radius, body.n_bits, body.use_chirality
    )


@app.post("/v1/clustering/kmeans", dependencies=[Depends(require_service_key)])
def kmeans(body: ClusterRequest) -> dict:
    return chemistry.cluster_kmeans(body.smiles, body.k, body.radius, body.n_bits, body.use_chirality)
