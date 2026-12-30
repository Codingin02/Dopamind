@echo off
title Dopamind - Cermin Realitas
cd /d "%~dp0"

if not exist "dist\index.html" (
  echo [Dopamind] Membangun tampilan pertama kali...
  call npm run build
  if errorlevel 1 (
    echo Build gagal.
    pause
    exit /b 1
  )
)

start "Dopamind Server" /min cmd /c "node server/server.mjs"
timeout /t 2 /nobreak >nul

set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"

if exist "%EDGE%" (
  start "" "%EDGE%" --app=http://127.0.0.1:3740 --window-size=1380,860
) else if exist "%CHROME%" (
  start "" "%CHROME%" --app=http://127.0.0.1:3740 --window-size=1380,860
) else (
  start "" http://127.0.0.1:3740
)
