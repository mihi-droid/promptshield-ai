# Milestone 1 API

`GET /health` is public and returns HTTP 200 with a small liveness response.

```json
{"status":"ok","service":"promptshield-api","version":"0.1.0"}
```

This endpoint confirms the API process is serving requests. FastAPI also exposes OpenAPI through `/openapi.json` and Swagger UI through `/docs` on the backend origin. Future scan and administration endpoints require verified identity and server-side authorization.
