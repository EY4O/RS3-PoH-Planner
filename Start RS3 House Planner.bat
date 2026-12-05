@echo off
title RS3 House Planner
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get it from https://nodejs.org/ then run this file again.
  start "" "https://nodejs.org/"
  pause
  exit /b 1
)

if not exist "node_modules\" (
  echo First start: installing packages. This takes a minute...
  call npm install
  if errorlevel 1 (
    echo npm install failed.
    pause
    exit /b 1
  )
  echo Getting all furniture and GE prices from the RuneScape Wiki...
  call npm run sync-data
)

if exist "node_modules\three\" goto run
echo Installing new packages...
call npm install --no-audit --no-fund --loglevel=error

:run
echo Starting the planner. Your browser opens in a moment.
echo Close this window to stop the planner.
call npm run dev -- --open
pause
