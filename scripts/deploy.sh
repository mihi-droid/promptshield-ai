#!/usr/bin/env bash
set -euo pipefail
: "${GOOGLE_CLOUD_PROJECT:?Set GOOGLE_CLOUD_PROJECT}"
: "${PROMPTSHIELD_RUNTIME_SA:?Set PROMPTSHIELD_RUNTIME_SA to the runtime service account email}"
cd "$(dirname "$0")/.."
npm --prefix frontend ci
npm --prefix frontend run build
gcloud run deploy promptshield-api --project "$GOOGLE_CLOUD_PROJECT" \
  --source backend --region asia-south1 --port 8080 --memory 512Mi --cpu 1 \
  --min-instances 0 --max-instances 3 --service-account "$PROMPTSHIELD_RUNTIME_SA" \
  --allow-unauthenticated --startup-probe 'httpGet.path=/health,httpGet.port=8080,periodSeconds=3,failureThreshold=10'
firebase deploy --only hosting --project "$GOOGLE_CLOUD_PROJECT"
