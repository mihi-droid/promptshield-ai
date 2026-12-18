# PromptShield AI

PromptShield AI is a B.Tech Cyber Security project for reviewing suspicious instructions in LLM prompts and untrusted documents. The evidence console links matched indicators to verified input spans and shows the score calculation, advisory policy decision, and mitigations.

[Live site](https://promptshield-ai.pages.dev) · [Architecture](docs/ARCHITECTURE.md) · [Evaluation](docs/EVALUATION.md) · [Known limitations](docs/KNOWN_LIMITATIONS.md)

![PromptShield scanner in the paper theme](docs/console-screenshots/1440-light.png)

[Watch a short scanner demo](docs/console-screenshots/scanner-demo.gif) · [See the audit and before screenshots](AUDIT.md)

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

Open http://localhost:3000. The app calls the local API through the Vite proxy. Use **Recheck** to refresh status. The API documentation is at http://127.0.0.1:8009/docs.

## Verify

- In `backend`, run `.venv/bin/python -m pytest -q` or use the Windows virtual environment interpreter.
- In `frontend`, run `npm test`, `node --test tests/*.test.mjs`, and `npm run build`.
- Request `http://localhost:3000/health` to verify that the local frontend routes to FastAPI.

See [architecture](docs/ARCHITECTURE.md), [API](docs/API.md), and [deployment](docs/DEPLOYMENT.md).

## Workspaces

- **Prompt scanner** for individual prompts, linked findings, local output review, and PDF reports.
- **Batch and document scanners** for bounded uploads, risk filters, and CSV export.
- **Dashboard & history** for signed-in review of saved scans.
- **Evaluation, Threat library, and Methodology** for measured results and detection context.

## Prompt scanner

Use **Open scanner** on the landing page to submit nonconfidential text. The
API combines normalized rule matching and a small synthetic TF-IDF classifier
to produce an explainable risk score. The public scanner does not save prompts
and its results are advisory. Document uploads, authenticated scan history,
and administrator tools are planned.

Run `python -m training.evaluate` inside `backend/` to reproduce the synthetic
evaluation and save the model locally. The evaluation is a development
baseline and does not estimate performance on real attacks.

[Cloudflare Pages and Supabase setup](docs/SUPABASE_CLOUDFLARE.md) covers
frontend hosting, account configuration, and private scan history.

## Upload scanners

- **Batch:** Upload a UTF-8 TXT file with one prompt per nonempty line, a
  comma-separated CSV with a `prompt` header, or a JSON array of strings or
  objects with a `prompt` field. The limit is 256 KiB, 20 entries, and
  8,000 characters per entry. The results CSV includes entry numbers,
  risk scores, and indicator categories, without source prompt text.
- **Documents:** Upload UTF-8 TXT, Markdown, or a text-based PDF. The
  limit is 2 MiB, 12 PDF pages, and 20 passages. PDF pages without selectable
  text require OCR outside the app. Flagged passages are highlighted with an
  explanation of the matched indicators.

Files are parsed in the browser. The existing Render endpoint receives the
extracted text for scoring. Upload results are excluded from saved history.

After a single scan, use **Download PDF report** to export its scan date
(UTC), risk score, matched indicators, score explanation, and mitigations.
The PDF is created in the browser and excludes the original prompt.

The scanner checks for common sensitive values in the browser before sending
text to Render. Single scans require editing or redacting flagged values.
Batch and document scans offer opt-in redaction and otherwise stop when
values are found. These checks use pattern matching and can miss unfamiliar
secrets or flag ordinary text. The policy selector recommends Allow, Review,
or Block from the selected thresholds for a single scan. It does not enforce
policy in downstream applications.
