import os
import re
from functools import lru_cache
from time import monotonic
from collections import deque
from uuid import uuid4
from typing import Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator
from starlette.concurrency import run_in_threadpool

from app import account_auth
from app.detector.ml_classifier import MODEL_VERSION, load_model
from app.detector.risk_scoring import RiskLevel, level_for_score, score
from app.detector.rule_engine import MULTILINGUAL_OVERRIDE, Rule, find_indicators, normalize

app = FastAPI(title="PromptShield AI", version="0.1.0")

origins = [origin.strip() for origin in os.getenv("CORS_ORIGINS", "").split(",") if origin.strip()]
if origins:
    if "*" in origins:
        raise ValueError("CORS_ORIGINS requires explicit origins")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_methods=["GET", "POST"],
        allow_headers=["Accept", "Authorization", "Content-Type"],
    )


class Health(BaseModel):
    status: Literal["ok"]
    service: Literal["promptshield-api"]
    version: str


@app.get("/health", response_model=Health, tags=["Operations"])
def health() -> Health:
    """Report API liveness without exposing configuration or credentials."""
    return Health(status="ok", service="promptshield-api", version=app.version)


class ScanInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    prompt: str = Field(min_length=1, max_length=8_000)

    @field_validator("prompt")
    @classmethod
    def require_visible_text(cls, value: str) -> str:
        if not normalize(value) or any(0xD800 <= ord(char) <= 0xDFFF for char in value):
            raise ValueError("Prompt must contain valid, visible text.")
        return value


class Indicator(BaseModel):
    id: str
    category: str
    weight: int
    severity: RiskLevel
    explanation: str
    span: tuple[int, int] | None = None


class ScanResult(BaseModel):
    scan_id: str
    risk_score: int
    risk_level: RiskLevel
    is_suspicious: bool
    attack_categories: list[str]
    detected_patterns: list[Indicator]
    ml_confidence: float
    model_version: str
    explanation: list[str]
    recommendations: list[str]
    sanitized_preview: None = None
    engine_version: str = "1.0.0"


cached_model = lru_cache(maxsize=1)(load_model)
scan_times: deque[float] = deque()
MAX_BODY_BYTES = 96_128
MAX_SCANS_PER_MINUTE = 60
MAX_ACCOUNT_SCANS_PER_MINUTE = 24
account_scan_times: dict[str, deque[float]] = {}


@app.get("/api/v1/capabilities", tags=["Operations"])
def capabilities() -> dict[str, bool]:
    return {"account_rate_limits": account_auth.configured}


def consume_account_budget(account_id: str) -> None:
    now = monotonic()
    for key, times in tuple(account_scan_times.items()):
        while times and now - times[0] >= 60:
            times.popleft()
        if not times:
            del account_scan_times[key]
    times = account_scan_times.setdefault(account_id, deque())
    if len(times) >= MAX_ACCOUNT_SCANS_PER_MINUTE:
        raise HTTPException(429, "Account scan limit reached.", headers={"Retry-After": "60"})
    times.append(now)


def evidence_span(prompt: str, normalized: str, rule: Rule) -> tuple[int, int] | None:
    """Return a verified original-text span in browser UTF-16 offsets."""
    patterns = [rule.pattern, MULTILINGUAL_OVERRIDE] if rule.id == "override" else [rule.pattern]
    for pattern in patterns:
        match = pattern.search(normalized)
        if match is None:
            continue
        for original in re.finditer(pattern.pattern, prompt, re.IGNORECASE):
            if normalize(original.group()) == match.group():
                start = len(prompt[:original.start()].encode("utf-16-le")) // 2
                end = start + len(original.group().encode("utf-16-le")) // 2
                return start, end
    return None


def analyze(prompt: str) -> ScanResult:
    indicators = find_indicators(prompt)
    normalized = normalize(prompt)
    confidence = float(cached_model().predict_proba([normalized])[0, 1])
    risk_score, level, explanation = score(indicators, confidence)
    return ScanResult(
        scan_id=str(uuid4()),
        risk_score=risk_score,
        risk_level=level,
        is_suspicious=bool(indicators),
        attack_categories=list(dict.fromkeys(item.category for item in indicators)),
        detected_patterns=[
            Indicator(id=item.id, category=item.category, weight=item.weight, severity=level_for_score(item.weight),
                      explanation=item.explanation,
                      span=evidence_span(prompt, normalized, item))
            for item in indicators
        ],
        ml_confidence=round(confidence, 4),
        model_version=MODEL_VERSION,
        explanation=explanation,
        recommendations=list(dict.fromkeys(item.recommendation for item in indicators)),
    )


@app.post("/api/v1/scan", response_model=ScanResult, tags=["Detection"],
          openapi_extra={"requestBody": {"required": True, "content": {
              "application/json": {"schema": ScanInput.model_json_schema()},
          }}})
async def scan(request: Request) -> ScanResult:
    if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "application/json":
        raise HTTPException(415, "Use application/json.")
    now = monotonic()
    while scan_times and now - scan_times[0] >= 60:
        scan_times.popleft()
    if len(scan_times) >= MAX_SCANS_PER_MINUTE:
        raise HTTPException(429, "Scan limit reached. Try again shortly.", headers={"Retry-After": "60"})
    scan_times.append(now)

    # Bound the body before JSON decoding, including chunked requests.
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > MAX_BODY_BYTES:
            raise HTTPException(413, "Scan request is too large.")
        body.extend(chunk)
    try:
        payload = ScanInput.model_validate_json(body)
    except ValidationError:
        raise HTTPException(422, "Provide a nonempty prompt of at most 8,000 characters.") from None
    authorization = request.headers.get("authorization")
    if authorization is not None:
        account_id = await run_in_threadpool(account_auth.verify_account, authorization)
        consume_account_budget(account_id)
    return await run_in_threadpool(analyze, payload.prompt)
