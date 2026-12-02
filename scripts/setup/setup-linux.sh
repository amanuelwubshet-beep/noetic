#!/usr/bin/env bash
# Noetic setup for Linux: install dependencies, build, package AppImage + deb.
set -euo pipefail

cd "$(dirname "$0")/../.."

echo "==> Node $(node --version) / npm $(npm --version)"

echo "==> Installing dependencies (npm ci)"
npm ci

echo "==> Building Noetic"
npm run build

echo "==> Patching electron-builder (native NSIS uninstaller extraction)"
node scripts/patch-electron-builder.mjs

echo "==> Packaging Linux (AppImage + deb)"
npx electron-builder --linux AppImage deb
node scripts/build-deb.mjs

echo "==> Done. Artifacts in ./release"
ls -1 release/Noetic-*.AppImage release/*.deb 2>/dev/null || true
