@echo off
cd /d "%~dp0"
node --version >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 20 or later, then run this file again.
  pause
  exit /b 1
)
if not exist "node_modules\leaflet\dist\leaflet.js" (
  call npm ci
  if errorlevel 1 (
    echo Dependency installation failed. Check your internet connection.
    pause
    exit /b 1
  )
)
echo Open http://localhost:3000 in your browser. Internet is required. Keep this window open.
if not exist ".venv\Scripts\python.exe" (
  call npm run setup
  if errorlevel 1 (
    echo Backend setup failed. Install Python 3.11 or newer and try again.
    pause
    exit /b 1
  )
)
call npm start
pause
