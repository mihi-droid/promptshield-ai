# Deploy the foundation

The scripts deploy a public Firebase Hosting website and a Cloud Run service with a public liveness endpoint. Only run them after deployment and billing are authorized. Minimum instances are zero, and build, storage, networking, and request charges can still apply.

## Prepare Google Cloud and Firebase

1. Choose a billing-enabled Google Cloud project. Add Firebase to that same project and initialize its default Hosting site in the Firebase console.
2. Install Node.js, the Google Cloud CLI, and the Firebase CLI. Authenticate using `gcloud auth login` and `firebase login`.
3. Enable the required APIs with `gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com --project PROJECT_ID`.
4. Create a dedicated runtime service account using `gcloud iam service-accounts create promptshield-runtime --project PROJECT_ID`. The foundation runtime requires no application IAM grants. The deployer needs Cloud Run source deployment, permission to act as the runtime identity, and Hosting deployment access. Grant the designated Cloud Build service account `roles/run.builder` at the project level if it lacks source-build permissions. Follow your organization's policy for disabling the Cloud Run invoker IAM check or granting unauthenticated access.
5. Confirm service availability in Mumbai (`asia-south1`). If another region is necessary, update both deployment scripts and the Hosting rewrite together.

## Bash

```sh
export GOOGLE_CLOUD_PROJECT=PROJECT_ID
export PROMPTSHIELD_RUNTIME_SA=promptshield-runtime@PROJECT_ID.iam.gserviceaccount.com
./scripts/deploy.sh
```

## Windows PowerShell

```powershell
$env:GOOGLE_CLOUD_PROJECT = 'PROJECT_ID'
$env:PROMPTSHIELD_RUNTIME_SA = 'promptshield-runtime@PROJECT_ID.iam.gserviceaccount.com'
./scripts/deploy.ps1
```

Cloud Build builds the service from `backend/Dockerfile`. Cloud Run uses port 8080, 512 MiB of memory, one CPU, a maximum of three instances, and an HTTP startup check. Uvicorn emits process logs to stdout and stderr for Cloud Logging. Hosting forwards `/health` to Cloud Run on the same origin. Keep `VITE_API_BASE_URL` empty for this deployment. The Hosting content security policy allows same-origin API calls.

Verify the deployed Hosting URL and its `/health` response. Confirm the website shows **API online** and inspect Cloud Run service logs for startup failures.

Firestore rules and indexes are staged in the repository. The deployment scripts target Hosting only. Apply the deny-all rules separately only to the intended database after approval, since they revoke client access. This milestone requires no secrets. Add future backend secrets as Secret Manager references with secret-level access for the runtime service account.

## Firebase Spark release

Spark Hosting can publish the landing page with billing disabled. The Spark build
shows that the API is pending and skips health requests. The Spark configuration
contains no Cloud Run rewrite and deploys Hosting only.

Run these commands from the project root after signing in to Firebase CLI.

```sh
npm --prefix frontend ci
VITE_API_ENABLED=false npm --prefix frontend run build
firebase deploy --config firebase.spark.json --only hosting --project PROJECT_ID
```

In PowerShell, set `$env:VITE_API_ENABLED = 'false'` before building and clear it
afterwards with `Remove-Item Env:VITE_API_ENABLED`. A later external API deployment
requires setting `VITE_API_BASE_URL`, enabling health checks in the build,
allowlisting the Hosting origin in the API's CORS configuration, and adding the
specific API origin to the Hosting content security policy.

## Free FastAPI service on Render

Open the [Render deployment page](https://render.com/deploy?repo=https://github.com/mihi-droid/promptshield-ai)
and sign in to Render. The repository's Blueprint selects the Free web service
plan and allows requests from the Firebase Hosting origin. Once the service
is live, open its assigned HTTPS URL at `/health` before connecting Firebase
Hosting to it. Free web services may sleep after inactivity.

For this project's live Render service, build and deploy the connected frontend
from the repository root:

```sh
npm --prefix frontend ci
VITE_API_ENABLED=true VITE_API_BASE_URL=https://promptshield-api-pz59.onrender.com npm --prefix frontend run build
firebase deploy --config firebase.spark.json --only hosting --project promptshield-ai-9cf2b
```

The Spark content security policy allows this exact API origin. The frontend
waits up to one minute for an external health request to accommodate a cold
start. Verify that the public Firebase page shows **API online**.
