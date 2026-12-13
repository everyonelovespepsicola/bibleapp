$port = 5173

$localIp = (Get-NetIPAddress -AddressFamily IPv4 |
    Where-Object {
        $_.IPAddress -ne '127.0.0.1' -and
        $_.IPAddress -notlike '169.254.*' -and
        $_.PrefixOrigin -ne 'WellKnown'
    } |
    Select-Object -First 1 -ExpandProperty IPAddress)

Write-Host ""
Write-Host "Starting ScriptureFlow local server..." -ForegroundColor Cyan
Write-Host "  Local:   http://localhost:$port" -ForegroundColor Green
if ($localIp) {
    Write-Host "  Network: http://${localIp}:$port" -ForegroundColor Yellow
} else {
    Write-Host "  Network: (Could not detect LAN IP)" -ForegroundColor DarkYellow
}
Write-Host ""
Write-Host "Close this window (or press Ctrl+C) to stop the server." -ForegroundColor Gray
Write-Host ""

Set-Location $PSScriptRoot
npm run dev -- --host --port $port
