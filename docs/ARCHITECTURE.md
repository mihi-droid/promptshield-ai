# Architecture

PromptShield analyzes untrusted prompt and document text and shows advisory risk evidence. The application that calls an LLM owns authorization and enforcement decisions.

```mermaid
flowchart LR
  Browser[React evidence console] -->|HTTPS JSON scan| API[FastAPI on Render]
  Browser -->|Sign-in and scoped history| Supabase[Supabase Auth and Postgres]
  Pages[Cloudflare Pages] -->|HTML, JS and SPA routes| Browser
  Browser -->|Local extraction| PDF[PDF.js worker]
  API --> Rules[Normalized rules and TF-IDF baseline]
  API -->|Verify account token when supplied| Supabase
```

- The browser accepts text or extracts it from supported uploads. Local redaction can replace candidate sensitive values before sending text. PDF parsing and report generation load on demand.
- The scan endpoint bounds the request body and applies global and authenticated-account budgets. The detector combines independent rule categories and an advisory classifier contribution. Original offsets are returned only when a source match can be verified against normalized evidence.
- The browser sends a scan snapshot to history only on request. Supabase row-level policies scope reads, inserts, and deletes to the owner. Saved metadata is user-owned and advisory. Older rows may lack decisions and indicator IDs.
- Render hosts the API. Cloudflare Pages serves the browser bundle and handles direct links. Firebase files remain for the archived deployment configuration.
