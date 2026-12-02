@echo off
rem Noetic setup for Windows (cmd): install dependencies, build, package NSIS .exe installer.
setlocal

pushd "%~dp0..\.."

echo ==> Installing dependencies (npm ci)
call npm ci || goto :error

echo ==> Building Noetic
call npm run build || goto :error

echo ==> Patching electron-builder
call node scripts/patch-electron-builder.mjs || goto :error

echo ==> Packaging Windows (NSIS installer + portable)
call npx electron-builder --win || goto :error

echo ==> Done. Artifacts in .\release
dir /b release\*.exe

popd
exit /b 0

:error
echo Setup failed with error %errorlevel%
popd
exit /b 1
