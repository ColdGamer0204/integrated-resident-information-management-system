@echo off
rem Double-click to start IRIMS in development demo mode (fictional sample data, no Supabase).
rem Close this window (or press Ctrl+C) to stop the system.
cd /d "%~dp0"
if not exist node_modules (
  echo Installing dependencies, this happens only once...
  call npm install || (echo npm install failed. & pause & exit /b 1)
)
echo Starting IRIMS... the browser opens at http://localhost:5173 in a few seconds.
start "" cmd /c "timeout /t 6 >nul & start http://localhost:5173"
call npm run dev
pause
