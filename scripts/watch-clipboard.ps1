# Dynamically watches the Windows clipboard and prints Plain Text + HTML payloads whenever it changes.
# Run with: .\scripts\watch-clipboard.ps1
# Press Ctrl+C to stop.

Add-Type -AssemblyName System.Windows.Forms

Write-Host "Watching clipboard... Copy anything to see exact Plain Text & HTML payloads (Ctrl+C to exit)." -ForegroundColor Cyan

$lastPlain = $null
$lastHtml  = $null

while ($true) {
    $plain = ""
    $html  = ""
    try {
        if ([System.Windows.Forms.Clipboard]::ContainsText([System.Windows.Forms.TextDataFormat]::UnicodeText)) {
            $plain = [System.Windows.Forms.Clipboard]::GetText([System.Windows.Forms.TextDataFormat]::UnicodeText)
        } elseif ([System.Windows.Forms.Clipboard]::ContainsText()) {
            $plain = [System.Windows.Forms.Clipboard]::GetText()
        }

        if ([System.Windows.Forms.Clipboard]::ContainsText([System.Windows.Forms.TextDataFormat]::Html)) {
            $html = [System.Windows.Forms.Clipboard]::GetText([System.Windows.Forms.TextDataFormat]::Html)
        }
    } catch {
        # Clipboard can be transiently locked by another app; retry next tick
        Start-Sleep -Milliseconds 150
        continue
    }

    if ($plain -ne $lastPlain -or $html -ne $lastHtml) {
        $lastPlain = $plain
        $lastHtml  = $html

        $ts = Get-Date -Format "HH:mm:ss"
        Write-Host ""
        Write-Host "==================== [$ts] CLIPBOARD UPDATED ====================" -ForegroundColor Yellow

        Write-Host "--- PLAIN TEXT ---" -ForegroundColor Green
        if ($plain -ne "") {
            Write-Host $plain
        } else {
            Write-Host "(empty)" -ForegroundColor DarkGray
        }

        Write-Host "--- HTML ---" -ForegroundColor Magenta
        if ($html -ne "") {
            Write-Host $html
        } else {
            Write-Host "(none)" -ForegroundColor DarkGray
        }
    }

    Start-Sleep -Milliseconds 250
}
