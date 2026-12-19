# publish.ps1
# Interactive version bump + builds Vite, Tauri Windows, and Capacitor Android,
# then packages renamed binaries into ./publish/*.zip.

[CmdletBinding()]
param(
    [ValidateSet("all", "windows", "android")]
    [string]$Target = "all"
)

$ErrorActionPreference = "Stop"

Write-Host "=========================================" -ForegroundColor Cyan
Write-Host " ScriptureFlow - Desktop & Mobile Build  " -ForegroundColor Cyan
Write-Host "=========================================" -ForegroundColor Cyan
Write-Host ""

# 0. Version Control Prompt
$pkgPath = "package.json"
$pkg = Get-Content $pkgPath -Raw | ConvertFrom-Json
$currentVersion = if ($pkg.version -and $pkg.version -ne "0.0.0") { $pkg.version } else { "0.1.0" }
$parts = $currentVersion.Split(".")
$major = [int]$parts[0]
$minor = [int]$parts[1]
$patch = [int]$parts[2]

Write-Host "Current version: v$currentVersion" -ForegroundColor Yellow
Write-Host "Would you like to update the version?" -ForegroundColor Cyan
Write-Host "  [1] Incremental / Patch (v$major.$minor.$($patch + 1))"
Write-Host "  [2] Minor               (v$major.$($minor + 1).0)"
Write-Host "  [3] Major               (v$($major + 1).0.0)"
Write-Host "  [N] No (default - press Enter)"
$choice = Read-Host "Select [1/2/3/N]"

$newVersion = $currentVersion
switch ($choice.Trim().ToUpper()) {
    "1" { $newVersion = "$major.$minor.$($patch + 1)" }
    "2" { $newVersion = "$major.$($minor + 1).0" }
    "3" { $newVersion = "$($major + 1).0.0" }
    default { $newVersion = $currentVersion }
}

if ($newVersion -ne $currentVersion -or $pkg.version -eq "0.0.0") {
    Write-Host "Setting version to v$newVersion..." -ForegroundColor Green
    $pkgRaw = Get-Content $pkgPath -Raw
    $pkgRaw = $pkgRaw -replace '"version":\s*"[^"]+"', "`"version`": `"$newVersion`""
    Set-Content $pkgPath $pkgRaw -NoNewline

    if (Test-Path "src-tauri\tauri.conf.json") {
        $tauriRaw = Get-Content "src-tauri\tauri.conf.json" -Raw
        $tauriRaw = $tauriRaw -replace '"version":\s*"[^"]+"', "`"version`": `"$newVersion`""
        Set-Content "src-tauri\tauri.conf.json" $tauriRaw -NoNewline
    }
    if (Test-Path "android\app\build.gradle") {
        $gradleRaw = Get-Content "android\app\build.gradle" -Raw
        $gradleRaw = $gradleRaw -replace 'versionName\s+"[^"]+"', "versionName `"$newVersion`""
        Set-Content "android\app\build.gradle" $gradleRaw -NoNewline
    }
} else {
    Write-Host "Keeping version v$newVersion." -ForegroundColor Gray
}
Write-Host ""

# Commit any pending changes (or skip if already committed)
$commitScript = Join-Path $PSScriptRoot "commit.ps1"
if (Test-Path $commitScript) {
    & $commitScript -Message "chore(release): v$newVersion"
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

# 1. Build Vite Web Bundle
Write-Host "[1/3] Building Vite production bundle (dist/)..." -ForegroundColor Green
& npm run build
if ($LASTEXITCODE -ne 0) {
    Write-Error "Vite build failed."
    exit 1
}
Write-Host ""

$publishDir = "publish"
if (-not (Test-Path $publishDir)) {
    New-Item -ItemType Directory -Path $publishDir | Out-Null
}

# 2. Build Tauri Windows App
if ($Target -eq "all" -or $Target -eq "windows") {
    Write-Host "[2/3] Building Tauri Windows app..." -ForegroundColor Green
    if (-not (Test-Path "src-tauri")) {
        Write-Warning "src-tauri/ not found. Initialize Tauri first with: npx tauri init"
    } else {
        & npx tauri build
        if ($LASTEXITCODE -ne 0) {
            Write-Error "Tauri build failed."
            exit 1
        }
        $exeSrc = "src-tauri\target\release\app.exe"
        if (Test-Path $exeSrc) {
            $exeDest = Join-Path $publishDir "ScriptureFlow.exe"
            $exeZip = Join-Path $publishDir "ScriptureFlow-v$newVersion-windows.zip"
            Copy-Item $exeSrc $exeDest -Force
            Compress-Archive -Path $exeDest -DestinationPath $exeZip -Force
            Write-Host "  [+] Packaged: $exeZip" -ForegroundColor Green
        }
    }
    Write-Host ""
}

# 3. Build Capacitor Android APK
if ($Target -eq "all" -or $Target -eq "android") {
    Write-Host "[3/3] Building Capacitor Android APK..." -ForegroundColor Green
    if (-not (Test-Path "android")) {
        Write-Warning "android/ not found. Initialize Capacitor first with: npx cap add android"
    } else {
        & npx cap sync android
        if ($LASTEXITCODE -ne 0) {
            Write-Error "Capacitor sync failed."
            exit 1
        }

        Push-Location "android"
        try {
            $jdk = Get-ChildItem "C:\Program Files\Eclipse Adoptium\jdk-25*", "C:\Program Files\Eclipse Adoptium\jdk-21*", "C:\Program Files\Eclipse Adoptium\jdk-17*" -ErrorAction SilentlyContinue | Select-Object -First 1
            if ($jdk) {
                $env:JAVA_HOME = $jdk.FullName
                $env:Path = "$($jdk.FullName)\bin;$env:Path"
            }
            if (-not $env:ANDROID_HOME -and (Test-Path "$env:LOCALAPPDATA\Android\Sdk")) {
                $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
            }
            & .\gradlew.bat assembleDebug
            if ($LASTEXITCODE -ne 0) {
                Write-Error "Android Gradle build failed."
                exit 1
            }
        }
        finally {
            Pop-Location
        }
        $apkSrc = "android\app\build\outputs\apk\debug\app-debug.apk"
        if (Test-Path $apkSrc) {
            $apkDest = Join-Path $publishDir "ScriptureFlow.apk"
            $apkZip = Join-Path $publishDir "ScriptureFlow-v$newVersion-android.zip"
            Copy-Item $apkSrc $apkDest -Force
            Compress-Archive -Path $apkDest -DestinationPath $apkZip -Force
            Write-Host "  [+] Packaged: $apkZip" -ForegroundColor Green
        }
    }
    Write-Host ""
}

Write-Host "=========================================" -ForegroundColor Green
Write-Host " Publish complete! (v$newVersion)        " -ForegroundColor Green
Write-Host "=========================================" -ForegroundColor Green
