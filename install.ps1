<#
.SYNOPSIS
  Installs GeminiSwitcherX (AGY Accounts) on Windows:
  1. Ensures bin\agy-auth.exe is built (from https://github.com/fikrilal/agy-auth)
  2. Creates the "AGY Accounts" Start Menu app shortcut with custom icon
  3. Adds this folder to User PATH so `agysw` works in any terminal
#>
[CmdletBinding()]
param(
  [switch]$NoPath,
  [switch]$NoShortcut,
  [switch]$RebuildEngine
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$BinDir = Join-Path $Root "bin"
$EngineDir = Join-Path $Root "engine\agy-auth"
$ExePath = Join-Path $BinDir "agy-auth.exe"

Write-Host "Installing GeminiSwitcherX from $Root ..." -ForegroundColor Cyan

# 1. Build agy-auth.exe if missing or -RebuildEngine
if ($RebuildEngine -or -not (Test-Path $ExePath)) {
  if (-not (Get-Command go -ErrorAction SilentlyContinue)) {
    throw "Go is required to build bin\agy-auth.exe. Install Go 1.24+ from https://go.dev/dl/ and re-run install.ps1."
  }
  if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    throw "Git is required to fetch agy-auth source. Install Git and re-run install.ps1."
  }
  New-Item -ItemType Directory -Force -Path $BinDir | Out-Null
  if (-not (Test-Path $EngineDir)) {
    Write-Host "Cloning upstream agy-auth engine..." -ForegroundColor Yellow
    git clone --depth 1 https://github.com/fikrilal/agy-auth.git $EngineDir
  }
  Write-Host "Building bin\agy-auth.exe..." -ForegroundColor Yellow
  Push-Location $EngineDir
  try {
    go build -trimpath -ldflags "-s -w" -o $ExePath ./cmd/agy-auth
    if ($LASTEXITCODE -ne 0) { throw "go build failed" }
  } finally {
    Pop-Location
  }
  Write-Host "Built: $ExePath" -ForegroundColor Green
} else {
  Write-Host "Engine already present: $ExePath" -ForegroundColor Green
}

# 2. Create Start Menu shortcut ("AGY Accounts")
if (-not $NoShortcut) {
  $pyw = (Get-Command pythonw.exe -ErrorAction SilentlyContinue).Source
  if (-not $pyw) { $pyw = (Get-Command python.exe -ErrorAction SilentlyContinue).Source }
  if (-not $pyw) { throw "Python 3.9+ not found on PATH." }

  $startMenu = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs"
  $lnkPath = Join-Path $startMenu "AGY Accounts.lnk"
  $icoPath = Join-Path $Root "src\icon.ico"
  $scriptPath = Join-Path $Root "src\antigravity_accounts.py"

  $ws = New-Object -ComObject WScript.Shell
  $sc = $ws.CreateShortcut($lnkPath)
  $sc.TargetPath = $pyw
  $sc.Arguments = "`"$scriptPath`""
  $sc.WorkingDirectory = $Root
  if (Test-Path $icoPath) { $sc.IconLocation = "$icoPath,0" }
  $sc.Description = "AGY Accounts - Antigravity CLI multi-account switcher and quota dashboard"
  $sc.Save()
  Write-Host "Start Menu shortcut created: $lnkPath" -ForegroundColor Green
}

# 3. Add folder to User PATH for `agysw`
if (-not $NoPath) {
  $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
  $parts = @($userPath -split ';' | Where-Object { $_ -and ($_ -ne "") })
  if ($parts -notcontains $Root) {
    $newPath = ($parts + $Root) -join ';'
    [Environment]::SetEnvironmentVariable("Path", $newPath, "User")
    Write-Host "Added to User PATH: $Root (open a new terminal to use 'agysw')" -ForegroundColor Green
  } else {
    Write-Host "Already on User PATH: $Root" -ForegroundColor Green
  }
}

Write-Host "`nDone! Press Win, search 'agy', and open 'AGY Accounts' (or run .\Open-AntigravityAccounts.cmd)." -ForegroundColor Cyan
