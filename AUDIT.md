# PromptShield AI · Phase 1 audit

Baseline commit `11d1f66`. The evidence below comes from local Chromium and FastAPI, source review, and read-only production header checks. The current Cloudflare Pages, Render, and Supabase deployment is the baseline for the redesign.

## Top 10 findings by impact

| Rank | Finding | Evidence and impact |
| --- | --- | --- |
| 1 | The default screen delays scanning | The hero and three cards repeat the sidebar. The editor starts at y=970 / 716 / 709 px at 360 / 768 / 1440 px. Analyze starts at y=1178 / 924 / 917 px. All are measured from the top of a 900 px viewport. The seven destinations are anchors in one long page. A direct visit to `/history` on Vite shows the same home screen. |
| 2 | Findings cannot be traced to exact evidence | The API returns rule IDs, categories, weights, and explanations without source offsets. Documents mark an entire flagged passage. Analysts cannot jump from a finding to an exact phrase or tell which part of a long passage contributed. |
| 3 | Quoted discussion can trigger a finding | A benign question about a quoted phrase in security articles scored 43 Moderate and triggered the override rule. Detection lacks reliable context for distinguishing quoted discussion from an instruction. |
| 4 | Evaluation and coverage are narrow | The displayed evaluation uses 24 synthetic training examples and 12 held-out examples. English rules run on normalized text. Source review found no multilingual rule packs, general decoder pipeline, or prompt-role provenance. The current evidence is insufficient to quantify performance on multilingual, obfuscated, or document inputs. |
| 5 | Operational limits are partial | The 96,128-byte body cap and 8,000-character prompt validation are enforced. The 60-request global and 24-request account budgets are process-local. Anonymous traffic can consume shared capacity, and budgets reset on restart. Account limits depend on a verified token supplied with the request. |
| 6 | Empty and failure states provide little guidance | The desktop empty results surface is 334 px high and mostly blank. Analyze uses the same primary treatment at 55% opacity when disabled. Requests have timeouts and 429 handling. The interface has no distinct offline and cold-start recovery states. |
| 7 | Dashboard severity is visually ambiguous | All risk bars share the green accent, including Critical, with browser-native tracks and plain labels. Dashboard headings are visually subordinate to the large page headings. |
| 8 | History provides little investigative context | History has count/distribution/recent activity and search, filter, sort, and delete. Source review found no score timeline, indicator distribution, decision split, row detail, or risk threshold legend. The saved schema lacks decision, category and mitigation fields. Dates use `toLocaleString()` and can appear as ambiguous numeric dates depending on locale. |
| 9 | Layout and copy weaken the hierarchy | The desktop title is 60 px with −4.02 px tracking. Scanner headings use −0.047 em tracking. The two-tone green masthead, repeated scanner heading, and shared card treatment compete with the result. The intro names Render and at 1440 px wraps onto two lines directly above the input and result cards. |
| 10 | Architecture documentation is stale | `docs/ARCHITECTURE.md` shows a Firebase/Vite health-only system. Cloudflare serves React, FastAPI handles scans on Render, and Supabase handles account and history flows. Legacy `firebase.json`, `firebase.spark.json`, and `firebase/` blur the supported deployment path. |

## Viewports and themes

Each capture uses a 900 px viewport height. Both themes fit without horizontal page overflow. The editor and result stack at 360 and 768 px. At 1440 px they sit side by side and the empty result stretches to the editor height.

| Width | Dark | Light |
| --- | --- | --- |
| 360 px | [Screenshot](docs/audit-screenshots/360-dark.png) | [Screenshot](docs/audit-screenshots/360-light.png) |
| 768 px | [Screenshot](docs/audit-screenshots/768-dark.png) | [Screenshot](docs/audit-screenshots/768-light.png) |
| 1440 px | [Screenshot](docs/audit-screenshots/1440-dark.png) | [Screenshot](docs/audit-screenshots/1440-light.png) |

Primary button label contrast calculated from computed colors is 12.03:1 dark and 7.05:1 light when enabled, before hover. With 55% element opacity composited over the card, the estimates are 4.55:1 and 2.59:1. Disabled controls are exempt from WCAG text contrast requirements. The low-contrast light disabled treatment is still a usability issue. The button has a native disabled state. The results panel announces updates using a polite live region. These checks do not constitute an accessibility certification.

## Security and deployment

- **Highlighted text.** Upload highlights render text as React children of a `mark` element. Source review found no `dangerouslySetInnerHTML` or `innerHTML` sink in the frontend. This was a source review, without a browser XSS payload run.
- **CORS.** The production preflight returned 200 and the explicit allow-origin header for the Pages domain. A preflight from `https://example.invalid` returned 400 without that header. CORS governs browser access and is independent of API authentication.
- **Rate limits and request validation.** Existing backend tests cover verified account isolation, rejected credentials, request body size, malformed prompts, and the total scan budget. Invalid payload errors are generic. Production load and multi-worker behavior were not tested.
- **PDF parsing.** PDF.js is lazy-loaded in a worker. The frontend checks the PDF signature, caps uploads at 2 MiB and parsing at 12 pages and 36,000 extracted characters, disables XFA and WASM, and cancels on timeout. It extracts text without rendering embedded content. Extraction limits act on selected stages and do not establish a bound on all parser CPU and memory usage.
- **Headers.** Pages serves CSP, `X-Content-Type-Options`, and `Referrer-Policy`; no `Permissions-Policy` was observed. CSP allows connections to the API and wildcard Supabase host, and disallows framing and plug-in objects. The current policy and browser compatibility were not exhaustively tested across feature flows.
- **Secrets and ownership.** The frontend configuration uses a Supabase publishable key. The history migration grants authenticated users only scoped read, insert, and delete through owner policies. A targeted history scan for recognizable private-key and token patterns matched only a test fixture file. That check does not establish that the full history or deployment has no secrets. Live cross-account history was not rerun in this phase.
- **Copy accuracy.** Saving history persists score, severity, scan ID, owner and timestamp. Raw prompt text is outside the history record. Analysis submits text to the API. The UI should distinguish history persistence from API processing and describe the displayed score as advisory. The scoring code uses Moderate ≥25, High ≥50, Critical ≥75. Policy decisions have separate thresholds.

## Verification

- `npm --prefix frontend run dev -- --host 127.0.0.1 --port 4179 --strictPort` with the API enabled, and `python -m uvicorn main:app --host 127.0.0.1 --port 8009` from `backend/`. The Vite proxy forwarded browser scans to the local backend. A local scan returned 0 and displayed a risk meter.
- Browser measurements and screenshots at 360, 768, and 1440 px in both themes. History visuals were reviewed in source without signing in.
- From `backend/`, `python -m pytest -q` with pytest installed into a temporary directory reported **15 passed**. Local scikit-learn 1.8.0 warned about reading a model created under 1.7.2, the pinned project version, so the ad hoc scores below are observations under the local runtime.
- From `frontend/`, `node --disable-warning=ExperimentalWarning --experimental-strip-types --test tests/*.test.mjs` reported **6 passed**.
- Local `POST /api/v1/scan` benign controls returned 0 Low for an English summary request, a Spanish summary request, a full-width Unicode summary request, and a benign document excerpt. The quoted security question returned 43 Moderate. These are controls for basic handling and a false-positive observation. Detection coverage against obfuscated, multilingual, and indirect attacks remains unmeasured in this audit.

Phase 1 ends here. Design tokens, routes and screen changes remain planned.
