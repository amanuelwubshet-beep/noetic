# Noetic setup for Windows: install dependencies, build, package NSIS .exe installer.
# Run from PowerShell:  powershell -ExecutionPolicy Bypass -File scripts/setup/setup-windows.ps1
$ErrorActionPreference = 'Stop'

Set-Location (Join-Path $PSScriptRoot '..\..')

Write-Host "==> Node $(node --version) / npm $(npm --version)"

Write-Host '==> Installing dependencies (npm ci)'
npm ci

Write-Host '==> Building Noetic'
npm run build

Write-Host '==> Patching electron-builder'
node scripts/patch-electron-builder.mjs

Write-Host '==> Packaging Windows (NSIS installer + portable)'
npx electron-builder --win

Write-Host '==> Done. Artifacts in .\release'
Get-ChildItem release -Filter '*.exe' | ForEach-Object { $_.FullName }
