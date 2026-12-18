# PromptShield API

`GET /health` is public and returns HTTP 200 with a small liveness response.

```json
{"status":"ok","service":"promptshield-api","version":"0.1.0"}
```

This endpoint confirms the API process is serving requests. FastAPI also exposes OpenAPI through `/openapi.json` and Swagger UI through `/docs` on the backend origin.

## Prompt scanning

`POST /api/v1/scan` accepts JSON with one field, `prompt`, containing 1–8,000
characters. Results include a risk level and score, rule indicators, score
components, and mitigation guidance. Each rule indicator includes a detector ID,
category, weight, severity, and explanation. A verified original-text match also
includes a half-open `span` in UTF-16 code units for browser clients. A
normalization-only or decoded finding can have a null span. FastAPI does not
persist prompt text or scan results.

The public endpoint enforces a 60-request rolling minute limit per API process
and bounds raw requests before JSON decoding. Results are advisory and require
analyst context. See the [evaluation report](EVALUATION.md) for measured coverage.
The TF-IDF classifier is trained on short synthetic descriptions. Its held-out
evaluation is available in `backend/datasets/evaluation.json`; run
`python -m training.evaluate` inside `backend/` to regenerate it and serialize
a local model.

## Account-scoped scan limits

Configure `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` and allow the site origin
through `CORS_ORIGINS`. When these settings are present, clients may send a
Supabase session as an `Authorization: Bearer …` header on scan requests. The
API verifies it with the configured Supabase Auth endpoint and derives the
account ID from the response. Invalid supplied sessions return 401. The API
also accepts guest scans without a bearer token. Both kinds share a limit of
60 requests per minute per process. Each verified account additionally has a
limit of 24 scans per minute. These counters are in memory and reset on restart.
`GET /api/v1/capabilities` reports whether account-scoped limiting is available.

## Scan feedback

Signed-in users can submit one verdict per scan ID. Supabase stores the verdict,
risk level, rule IDs and account ID. It never receives prompt text from the
feedback form. Browser roles cannot read the feedback table or choose a row
owner. Authorized project operators can review it in the Supabase dashboard.
Verdicts are user-submitted annotations, not authoritative incident records.
