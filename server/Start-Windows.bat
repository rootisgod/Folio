@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 24 or 26 LTS from https://nodejs.org and try again.
  pause
  exit /b 1
)
node server.js
if errorlevel 1 pause
