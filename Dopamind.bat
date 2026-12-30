@echo off
title Dopamind - Cermin Realitas
cd /d "%~dp0"

if not exist "dist\index.html" (
  echo [Dopamind] Tampilan belum dibangun. Menjalankan Setup...
  call "%~dp0Setup.bat"
  exit /b 0
)

powershell -NoProfile -Command "try { $r=Invoke-WebRequest -UseBasicParsing -TimeoutSec 1 http://127.0.0.1:3740/api/health; exit 0 } catch { exit 1 }"
if errorlevel 1 (
  start "Dopamind Server" /min cmd /c "node server/server.mjs"
  timeout /t 2 /nobreak >nul
)

set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"

if exist "%EDGE%" (
  start "" "%EDGE%" --app=http://127.0.0.1:3740 --window-size=1400,880
) else if exist "%CHROME%" (
  start "" "%CHROME%" --app=http://127.0.0.1:3740 --window-size=1400,880
) else (
  start "" http://127.0.0.1:3740
)
