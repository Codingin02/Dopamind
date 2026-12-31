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

echo [Dopamind] Server aktif di laptop: http://127.0.0.1:3740
powershell -NoProfile -Command "$ips = Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.IPAddress -notlike '192.168.56.*' -and $_.InterfaceAlias -notmatch 'vEthernet|WSL|VirtualBox|Docker' } | Select-Object -ExpandProperty IPAddress; if ($ips) { Write-Host ('[Dopamind] Untuk Android (Wi-Fi sama): http://' + ($ips | Select-Object -First 1) + ':3740') }"

set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"

if exist "%EDGE%" (
  start "" "%EDGE%" --app=http://127.0.0.1:3740 --window-size=1400,880
) else if exist "%CHROME%" (
  start "" "%CHROME%" --app=http://127.0.0.1:3740 --window-size=1400,880
) else (
  start "" http://127.0.0.1:3740
)
