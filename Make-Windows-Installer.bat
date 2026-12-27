@echo off
title Build Windows installer
cd /d "%~dp0"
echo  Builds release\*.exe (installer + portable). Needs internet.
if not exist "node_modules\next" call npm install
call npm install --no-save electron@45.2.3 electron-builder@26.18.0
if errorlevel 1 (
  echo  Could not download Electron. Check the internet connection and try again.
  pause
  exit /b 1
)
call npm run dist:win
pause
