param (
    [switch]$Launch,
    [switch]$LaunchOnly,
    [int]$Port = 19877,
    [string[]]$ExtraArgs = @()
)

$ErrorActionPreference = "Stop"

$SCRIPT_DIR = Split-Path -Parent $MyInvocation.MyCommand.Path
$BIN_OUT = Join-Path $SCRIPT_DIR "bin"
$TEST_OUT_DIR = Join-Path $BIN_OUT "bibleapp-windows-test"
$TARGET_TEST_EXE = Join-Path $TEST_OUT_DIR "ScriptureFlow.exe"
$BUILT_EXE = Join-Path $SCRIPT_DIR "src-tauri\target\release\app.exe"

Write-Host "==================================================" -ForegroundColor Cyan
Write-Host "   SCRIPTUREFLOW - ISOLATED TEST BUILD            " -ForegroundColor Cyan
Write-Host "==================================================" -ForegroundColor Cyan
Write-Host "  Output:   $TEST_OUT_DIR" -ForegroundColor DarkCyan
Write-Host "  Endpoint: http://127.0.0.1:$Port/health" -ForegroundColor DarkCyan
Write-Host ""

Set-Location $SCRIPT_DIR

if (-not $LaunchOnly) {
    # 1. Stop only test exe processes running out of bibleapp-windows-test
    $running = Get-Process -Name "ScriptureFlow" -ErrorAction SilentlyContinue | Where-Object {
        $_.Path -and ($_.Path -like "*bibleapp-windows-test*")
    }
    if ($running) {
        Write-Host "[!] Stopping running test build process(es)..." -ForegroundColor Yellow
        $running | Stop-Process -Force -ErrorAction SilentlyContinue
        Start-Sleep -Milliseconds 400
    }

    # 2. Build Vite frontend with VITE_AGENT_TEST=true (stripped from prod builds)
    $prevAgentTest = $env:VITE_AGENT_TEST
    $env:VITE_AGENT_TEST = "true"
    try {
        Write-Host "[+] Building Tauri isolated test binary (VITE_AGENT_TEST=true, --features agent-test)..." -ForegroundColor Yellow
        & npx tauri build --no-bundle -- --features agent-test
        if ($LASTEXITCODE -ne 0) {
            Write-Host "[-] Tauri test build failed with exit code $LASTEXITCODE" -ForegroundColor Red
            exit $LASTEXITCODE
        }
    } finally {
        if ($null -eq $prevAgentTest) {
            Remove-Item Env:VITE_AGENT_TEST -ErrorAction SilentlyContinue
        } else {
            $env:VITE_AGENT_TEST = $prevAgentTest
        }
    }

    if (-not (Test-Path $BUILT_EXE)) {
        Write-Host "[-] Expected binary not found: $BUILT_EXE" -ForegroundColor Red
        exit 1
    }

    if (-not (Test-Path $TEST_OUT_DIR)) {
        New-Item -ItemType Directory -Path $TEST_OUT_DIR -Force | Out-Null
    }

    Copy-Item -Path $BUILT_EXE -Destination $TARGET_TEST_EXE -Force
    $webviewDll = Join-Path (Split-Path -Parent $BUILT_EXE) "WebView2Loader.dll"
    if (Test-Path $webviewDll) {
        Copy-Item -Path $webviewDll -Destination (Join-Path $TEST_OUT_DIR "WebView2Loader.dll") -Force
    }

    $LAUNCH_SCRIPT_PATH = Join-Path $TEST_OUT_DIR "launch_test.ps1"
    $PS_LAUNCH_SCRIPT = @"
param (
    [int]`$Port = $Port,
    [string[]]`$ExtraArgs = @()
)

`$ErrorActionPreference = "Stop"
`$exePath = Join-Path `$PSScriptRoot "ScriptureFlow.exe"
if (-not (Test-Path `$exePath)) {
    Write-Host "[-] Missing ScriptureFlow.exe at `$exePath" -ForegroundColor Red
    exit 1
}

`$launchArgs = @("--test-port=`$Port")
foreach (`$arg in `$ExtraArgs) {
    if (-not [string]::IsNullOrWhiteSpace(`$arg)) {
        `$launchArgs += `$arg
    }
}

Write-Host "[+] Starting ScriptureFlow Test Build..." -ForegroundColor Cyan
Write-Host "    EXE:      `$exePath" -ForegroundColor DarkCyan
Write-Host "    Args:     `$(`$launchArgs -join ' ')" -ForegroundColor DarkCyan
Write-Host "    Endpoint: http://127.0.0.1:`$Port/health" -ForegroundColor Green

Start-Process -FilePath `$exePath -ArgumentList `$launchArgs -WorkingDirectory `$PSScriptRoot
"@
    Set-Content -Path $LAUNCH_SCRIPT_PATH -Value $PS_LAUNCH_SCRIPT -Encoding UTF8

    Write-Host ""
    Write-Host "[+] Isolated test build ready: $TARGET_TEST_EXE" -ForegroundColor Green
    Write-Host "    Launch via: .\bin\bibleapp-windows-test\launch_test.ps1" -ForegroundColor Gray
}

if ($Launch -or $LaunchOnly) {
    $launchScript = Join-Path $TEST_OUT_DIR "launch_test.ps1"
    if (-not (Test-Path $launchScript)) {
        Write-Host "[-] Missing launch_test.ps1. Run .\test-only.ps1 without -LaunchOnly first." -ForegroundColor Red
        exit 1
    }
    & $launchScript -Port $Port -ExtraArgs $ExtraArgs
}
