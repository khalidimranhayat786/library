@echo off
title Mudasir Riaz Library (offline)
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo  Node.js is not installed. Install the LTS version from https://nodejs.org
  pause
  exit /b 1
)
if not exist "node_modules\next" (
  echo  First-time setup is needed. Internet is required for this one time only.
  call Install-Once.bat
)
node scripts\offline-server.cjs
pause
