# Milestone 1 API

`GET /health` is public and returns HTTP 200 with a small liveness response.

```json
{"status":"ok","service":"promptshield-api","version":"0.1.0"}
```

This endpoint confirms the API process is serving requests. FastAPI also exposes OpenAPI through `/openapi.json` and Swagger UI through `/docs` on the backend origin. Future scan and administration endpoints require verified identity and server-side authorization.

## Prompt scanning

`POST /api/v1/scan` accepts JSON with one field, `prompt`, containing 1–8,000
characters. Results include a risk level and score, rule indicators, score
components, and mitigation guidance. A scan identifier identifies the response
for the caller. This release does not persist it or the supplied text.

The public endpoint enforces a 60-request rolling minute limit per API process
and bounds raw requests before JSON decoding. Authentication and per-user
storage are later milestones. Results are advisory and require analyst context.
The TF-IDF classifier is trained on short synthetic descriptions. Its held-out
evaluation is available in `backend/datasets/evaluation.json`; run
`python -m training.evaluate` inside `backend/` to regenerate it and serialize
a local model.
