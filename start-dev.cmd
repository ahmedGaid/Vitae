@echo off
REM Vitae dev server launcher — double-click this, or run it from a terminal.
REM Keeps the Next.js dev server running as long as this window is open.
cd /d "%~dp0apps\web"
echo Starting Vitae dev server at http://localhost:3000 ...
echo (Keep this window open. Press Ctrl+C or close it to stop.)
echo.
call npm run dev
echo.
echo Dev server stopped. Press any key to close.
pause >nul
