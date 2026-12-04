# PromptShield AI

**Secure Intelligence. Defend Every Prompt.**

PromptShield AI is a B.Tech Cyber Security project for identifying and explaining suspicious instructions in LLM prompts and untrusted documents. Milestone 1 delivers a responsive project website and a live FastAPI health check. The site marks detection features as planned.

## Run locally

Requirements are Node.js 22 or later and Python 3.11 or later. Start the API in one terminal.

```sh
cd backend
python -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.txt
.venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8009
```

On Windows PowerShell, use `.\.venv\Scripts\python.exe` inside the backend directory for both Python commands.

Start the website in a second terminal from the project root.

```sh
cd frontend
npm ci
npm run dev -- --port 3000 --strictPort
```

Open http://localhost:3000. The detection pipeline panel calls the real API through the Vite proxy. Use **Recheck** to refresh status. The API documentation is at http://127.0.0.1:8009/docs.

## Verify

- In `backend`, run `.venv/bin/python -m pytest -q` or use the Windows virtual environment interpreter.
- In `frontend`, run `npm run build` for the TypeScript check and production bundle.
- Request `http://localhost:3000/health` to verify that the local frontend routes to FastAPI.

See [architecture](docs/ARCHITECTURE.md), [API](docs/API.md), and [deployment](docs/DEPLOYMENT.md).

## Milestones

1. Foundation with landing page, liveness API, and initial deployment configuration.
2. Authorized Firebase Hosting and Cloud Run deployment and public smoke testing.
3. Defensive detection engine and reproducible evaluation.
4. Firebase Authentication, Firestore persistence, and ownership checks.
5. Scanner modules, reports, threat intelligence, and administration.
6. Security hardening and integration tests.
7. Final deployment and verification.
