$ErrorActionPreference = 'Stop'
if (-not $env:GOOGLE_CLOUD_PROJECT -or -not $env:PROMPTSHIELD_RUNTIME_SA) {
    throw 'Set GOOGLE_CLOUD_PROJECT and PROMPTSHIELD_RUNTIME_SA first.'
}
Push-Location (Join-Path $PSScriptRoot '..')
try {
    npm --prefix frontend ci
    if ($LASTEXITCODE) { throw 'Dependency install failed.' }
    npm --prefix frontend run build
    if ($LASTEXITCODE) { throw 'Frontend build failed.' }
    gcloud run deploy promptshield-api --project $env:GOOGLE_CLOUD_PROJECT --source backend --region asia-south1 --port 8080 --memory 512Mi --cpu 1 --min-instances 0 --max-instances 3 --service-account $env:PROMPTSHIELD_RUNTIME_SA --allow-unauthenticated --startup-probe 'httpGet.path=/health,httpGet.port=8080,periodSeconds=3,failureThreshold=10'
    if ($LASTEXITCODE) { throw 'Cloud Run deploy failed.' }
    firebase deploy --only hosting --project $env:GOOGLE_CLOUD_PROJECT
    if ($LASTEXITCODE) { throw 'Firebase Hosting deploy failed.' }
} finally {
    Pop-Location
}
