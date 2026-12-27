@echo off
title Mudasir Riaz Library - one-time setup
cd /d "%~dp0"
echo.
echo  ONE-TIME SETUP  (internet is needed ONLY for this step)
echo  ---------------------------------------------------------
where node >nul 2>nul
if errorlevel 1 (
  echo  Node.js is not installed. Download the LTS version from https://nodejs.org
  echo  install it, restart the PC, then double-click this file again.
  pause
  exit /b 1
)
for /f "delims=" %%v in ('node -v') do echo  Node.js version: %%v
echo  Installing packages (a few minutes - the window may look quiet, please wait)...
call npm install
if errorlevel 1 (
  echo.
  echo  Package install failed. Check the internet connection, then run this file again.
  echo  If it fails again, take a photo/screenshot of the messages above.
  pause
  exit /b 1
)
echo  Building the offline website...
call npm run build:offline
if errorlevel 1 (
  echo  Build failed. Read the messages above.
  pause
  exit /b 1
)
echo.
echo  DONE. From now on no internet is needed.
echo  Start the library with  Start-Offline.bat
pause
