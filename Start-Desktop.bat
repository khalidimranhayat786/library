@echo off
title Mudasir Riaz Library (desktop app)
cd /d "%~dp0"
if not exist "node_modules\next" call Install-Once.bat
if not exist "node_modules\.bin\electron.cmd" (
  echo  Downloading the desktop shell (Electron), internet needed one time...
  call npm install --no-save electron@45.2.3
)
if not exist ".next\standalone\server.js" call npm run build:offline
if not exist "node_modules\.bin\electron.cmd" (
  echo  Electron could not be installed. Use Start-Offline.bat instead.
  pause
  exit /b 1
)
call node_modules\.bin\electron.cmd desktop\main.cjs
