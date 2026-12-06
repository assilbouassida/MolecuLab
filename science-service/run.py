"""Start the service on the loopback interface, reading SCIENCE_SERVICE_KEY from .env if present."""

import os
from pathlib import Path

import uvicorn

ROOT = Path(__file__).resolve().parent

if __name__ == "__main__":
    env_file = ROOT / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            if "=" in line and not line.lstrip().startswith("#"):
                name, value = line.split("=", 1)
                os.environ.setdefault(name.strip(), value.strip())
    uvicorn.run("app.main:app", host="127.0.0.1", port=int(os.environ.get("SCIENCE_PORT", "8001")), app_dir=str(ROOT))
