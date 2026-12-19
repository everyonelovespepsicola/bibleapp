# push.ps1
# Clean push helper: ensures changes are committed, rebases on origin/main, pushes,
# and monitors/auto-reruns the Deploy to GitHub Pages workflow if it hits a transient failure.

[CmdletBinding()]
param(
    [string]$Message = ""
)

$ErrorActionPreference = "Stop"

$commitScript = Join-Path $PSScriptRoot "commit.ps1"
if (Test-Path $commitScript) {
    if ([string]::IsNullOrWhiteSpace($Message)) {
        & $commitScript
    } else {
        & $commitScript -Message $Message
    }
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

Write-Host "Rebasing on origin/main..." -ForegroundColor Cyan
git pull --rebase origin main
if ($LASTEXITCODE -ne 0) {
    Write-Error "git pull --rebase origin main failed."
    exit $LASTEXITCODE
}

Write-Host "Pushing to origin/main..." -ForegroundColor Green
git push origin main
if ($LASTEXITCODE -ne 0) {
    Write-Error "git push origin main failed."
    exit $LASTEXITCODE
}

if (Get-Command gh -ErrorAction SilentlyContinue) {
    Write-Host "Waiting for Deploy to GitHub Pages workflow..." -ForegroundColor Cyan
    Start-Sleep -Seconds 10
    $runJson = gh run list --repo everyonelovespepsicola/bibleapp --workflow deploy.yml --limit 1 --json databaseId | ConvertFrom-Json
    if ($runJson -and $runJson.Count -gt 0) {
        $runId = $runJson[0].databaseId
        gh run watch $runId --repo everyonelovespepsicola/bibleapp --exit-status
        if ($LASTEXITCODE -ne 0) {
            Write-Host "Deploy to GitHub Pages failed (likely transient artifact metadata error). Re-running..." -ForegroundColor Yellow
            gh run rerun $runId --repo everyonelovespepsicola/bibleapp --failed
            gh run watch $runId --repo everyonelovespepsicola/bibleapp --exit-status
        }
    }
}
