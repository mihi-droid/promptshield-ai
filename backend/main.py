import os
from typing import Literal

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI(title="PromptShield AI", version="0.1.0")

origins = [origin.strip() for origin in os.getenv("CORS_ORIGINS", "").split(",") if origin.strip()]
if origins:
    if "*" in origins:
        raise ValueError("CORS_ORIGINS requires explicit origins")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_methods=["GET"],
        allow_headers=["Accept"],
    )


class Health(BaseModel):
    status: Literal["ok"]
    service: Literal["promptshield-api"]
    version: str


@app.get("/health", response_model=Health, tags=["Operations"])
def health() -> Health:
    """Report API liveness without exposing configuration or credentials."""
    return Health(status="ok", service="promptshield-api", version=app.version)
