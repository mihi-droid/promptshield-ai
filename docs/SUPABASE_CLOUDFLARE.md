# Cloudflare Pages and Supabase deployment

PromptShield AI uses Cloudflare Pages for the React frontend, Supabase for
account and history data, and the existing Render service for scans. Keep the
old Firebase site available until the replacement is verified.

## Supabase

1. Create a Free project. In its SQL Editor, run
   `supabase/migrations/20261206000000_create_scan_history.sql` once.
2. In **Connect** or **Settings → API Keys**, copy the project URL and the
   publishable key. Only these public settings belong in the frontend.
3. Enable email and password authentication. After Cloudflare assigns the Pages
   URL, set Supabase Auth's **Site URL** to that exact URL. Add it to the
   redirect allowlist if needed for your email confirmation configuration.

The database stores a scan ID, score, risk level, account ID and timestamp.
It never receives raw prompts. The authenticated database role can read,
insert and delete only its own rows. Database-generated owner IDs and
timestamps prevent clients from supplying those columns. Scores saved through
the browser are personal records and are not authoritative audit evidence.

## Cloudflare Pages

The live project at https://promptshield-ai.pages.dev uses Wrangler Direct
Upload on the Free plan. After building with the production variables below,
publish from the repository root using these commands:

```sh
npx wrangler login --device
npx wrangler pages deploy frontend/dist --project-name promptshield-ai --branch main
```

For a separate Git-integrated Pages project, import `mihi-droid/promptshield-ai`
and use these build settings.

| Setting | Value |
| --- | --- |
| Branch | `main` |
| Root directory | `frontend` |
| Build command | `npm run build` |
| Build output | `dist` |

Set these production build variables and deploy:

| Variable | Value |
| --- | --- |
| `VITE_API_ENABLED` | `true` |
| `VITE_API_BASE_URL` | `https://promptshield-api-pz59.onrender.com` |
| `VITE_SUPABASE_URL` | The Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | The Supabase publishable key |

## Render and verification

In Render, add the exact Cloudflare Pages origin to `CORS_ORIGINS` as a
comma-separated entry. Keep the Firebase origin during the migration so the
currently published site can still scan. A later Blueprint sync may reapply
the version-controlled environment value in `render.yaml`.

Verify a scan from the Pages site. Then confirm email sign-in, save a result,
refresh, and verify history. Sign in with a different test account and check
that the first account's record is absent. Delete the saved result and confirm
it no longer appears. Retire Firebase Hosting after these checks.

## Google sign-in

Create a **Web application** OAuth client in Google Auth Platform. Add
`https://lnumkrlcxjheqitlekab.supabase.co/auth/v1/callback` as an authorized
redirect URI. In Supabase, open **Authentication → Sign In / Providers →
Google**, enable the provider, and enter the client ID and client secret
there. Keep the secret in Supabase. The public frontend detects the provider
automatically and displays **Continue with Google** after it is enabled. An
OAuth application in Testing mode can only be used by configured test users.
