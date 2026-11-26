# Creates a Desktop shortcut for the packaged Soren app. No admin rights required.
# Paths with spaces are handled by quoting every path passed to COM.

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$exe = Join-Path $projectRoot 'release\win-unpacked\Soren.exe'

if (-not (Test-Path -LiteralPath $exe)) {
  Write-Error "Packaged app not found: $exe (run npm run dist first)."
  exit 1
}

$logDir = Join-Path $projectRoot 'logs'
if (-not (Test-Path -LiteralPath $logDir)) { New-Item -ItemType Directory -Path $logDir | Out-Null }
Add-Content -LiteralPath (Join-Path $logDir 'launcher.log') "$(Get-Date -Format s) make-shortcut invoked"

$desktop = [Environment]::GetFolderPath('Desktop')
$shortcutPath = Join-Path $desktop 'Soren.lnk'
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $exe
$shortcut.WorkingDirectory = $projectRoot
$shortcut.IconLocation = "$exe,0"
$shortcut.Description = 'Soren desktop workspace'
$shortcut.Save()

Write-Host "Desktop shortcut created: $shortcutPath"
