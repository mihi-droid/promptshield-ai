# Deployment

The active deployment uses Cloudflare Pages for the frontend, Render for FastAPI, and Supabase for authentication and scan history. Use the [Supabase and Cloudflare guide](SUPABASE_CLOUDFLARE.md) for setup details.

1. Apply the SQL migrations in `supabase/migrations/` to the intended Supabase project. Apply the history evidence metadata migration before publishing the updated frontend.
2. Deploy `backend/` on Render using `render.yaml` as the environment reference. Set `CORS_ORIGINS` to the exact production Pages origin. Supply the Supabase URL and publishable key for verified account rate limits.
3. Copy `frontend/.env.example` to a local environment file or set those variables in the Pages build environment. Set `VITE_API_BASE_URL` to the Render URL and configure the Supabase URL and publishable key. Build with `npm ci` and `npm run build` in `frontend/`. Publish `frontend/dist/`, including `_headers` and `_redirects`.
4. Confirm the configured Google sign-in redirect returns to the Pages origin. Verify direct routes, a scan with evidence, batch and document scans, PDF export, and private history using two accounts.

Use `backend/.env.example` for local API settings. Run `uvicorn main:app --port 8009` from `backend/` and `npm run dev` from `frontend/`. Leave `VITE_API_BASE_URL` empty for the local proxy.

Firebase files at the repository root and in `firebase/` are historical deployment configuration. The live app uses Supabase for identity and records.
