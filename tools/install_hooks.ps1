$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$hooksDir = Join-Path $repoRoot '.git\hooks'
$hookPath = Join-Path $hooksDir 'pre-push'

if (-not (Test-Path $hooksDir)) {
    New-Item -ItemType Directory -Force -Path $hooksDir | Out-Null
}

$hookLines = @(
    '#!/bin/sh',
    '# Auto-sync code snapshot to Google Drive before every git push',
    'REPO_ROOT="$(git rev-parse --show-toplevel 2>/dev/null)"',
    'if [ -z "$REPO_ROOT" ]; then',
    '    REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"',
    'fi',
    'SCRIPT="$REPO_ROOT/tools/sync_drive.py"',
    '',
    'if [ ! -f "$SCRIPT" ]; then',
    '    echo "[pre-push] Warning: $SCRIPT not found, skipping Drive sync."',
    '    exit 0',
    'fi',
    '',
    'if command -v python >/dev/null 2>&1; then',
    '    python "$SCRIPT" || echo "[pre-push] Warning: sync_drive.py exited with error."',
    'elif command -v py >/dev/null 2>&1; then',
    '    py -3 "$SCRIPT" || echo "[pre-push] Warning: sync_drive.py exited with error."',
    'elif command -v python3 >/dev/null 2>&1; then',
    '    python3 "$SCRIPT" || echo "[pre-push] Warning: sync_drive.py exited with error."',
    'else',
    '    echo "[pre-push] Warning: Python not found, skipping Drive sync."',
    'fi',
    'exit 0',
    ''
)

$hookContent = $hookLines -join "`n"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($hookPath, $hookContent, $utf8NoBom)

Write-Host "Installed pre-push hook at: $hookPath"
