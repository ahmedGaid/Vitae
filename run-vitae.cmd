@echo off
REM ============================================================
REM  Vitae launcher (production). Double-click this file, OR run
REM  it from a terminal. Open http://localhost:3000 once it says
REM  it's ready. KEEP THIS WINDOW OPEN - closing it stops the app.
REM ============================================================
title Vitae server (keep open)
cd /d "%~dp0apps\web"

REM Build only if there's no production build yet (first run / after a pull).
if not exist ".next\BUILD_ID" (
  echo No build found - building once, please wait...
  call npm run build
)

echo.
echo ================================================================
echo  Vitae is starting at  http://localhost:3000
echo  Keep this window OPEN. Press Ctrl+C or close it to stop.
echo ================================================================
echo.
call npm run start

echo.
echo Server stopped. Press any key to close.
pause >nul
