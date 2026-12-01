# One-click installer for ReplyAnchor (句读Dou) Antigravity MCP App Plugin (Windows)
$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$src = Join-Path $repoRoot "packages\mcp-app"
$dst = Join-Path $env:USERPROFILE ".gemini\config\plugins\replyanchor"

Write-Host "Installing ReplyAnchor (句读Dou) MCP App Plugin to $dst ..." -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path $dst | Out-Null
Copy-Item -Path "$src\*" -Destination $dst -Recurse -Force

Write-Host "Installing server runtime dependencies..." -ForegroundColor Cyan
Set-Location (Join-Path $dst "server")
npm install --omit=dev --no-audit --no-fund

Write-Host ""
Write-Host "Done! ReplyAnchor (句读Dou) is now installed in Antigravity." -ForegroundColor Green
Write-Host "Open the side pane '+' menu or left sidebar in Antigravity and select '句读Dou · ReplyAnchor'." -ForegroundColor Green
