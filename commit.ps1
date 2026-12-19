# commit.ps1
# Smart commit helper: skips if working tree is clean, otherwise verifies tests + build and commits.

[CmdletBinding()]
param(
    [string]$Message = ""
)

$ErrorActionPreference = "Stop"

$status = git status --porcelain
if ([string]::IsNullOrWhiteSpace($status)) {
    Write-Host "Working tree is clean — nothing to commit, moving on." -ForegroundColor Gray
    exit 0
}

Write-Host "Uncommitted changes detected. Running tests and build before committing..." -ForegroundColor Cyan
npx vitest run
if ($LASTEXITCODE -ne 0) {
    Write-Error "Tests failed. Aborting commit."
    exit $LASTEXITCODE
}

npm run build
if ($LASTEXITCODE -ne 0) {
    Write-Error "Build failed. Aborting commit."
    exit $LASTEXITCODE
}

if ([string]::IsNullOrWhiteSpace($Message)) {
    $version = "0.0.0"
    if (Test-Path "package.json") {
        $pkg = Get-Content "package.json" -Raw | ConvertFrom-Json
        if ($pkg.version) { $version = $pkg.version }
    }
    $Message = "chore: update v$version"
}

Write-Host "Staging and committing changes: $Message" -ForegroundColor Green
git add -A
git commit -m $Message
if ($LASTEXITCODE -ne 0) {
    Write-Error "git commit failed."
    exit $LASTEXITCODE
}
