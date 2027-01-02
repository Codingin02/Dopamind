@echo off
title Dopamind Server (Manual - Tutup jendela untuk berhenti)
cd /d "%~dp0"

if not exist "dist\index.html" (
  echo [Dopamind] Tampilan belum dibangun. Menjalankan Setup...
  call "%~dp0Setup.bat"
  exit /b 0
)

powershell -NoProfile -Command "try { $r=Invoke-WebRequest -UseBasicParsing -TimeoutSec 1 http://127.0.0.1:3740/api/health; exit 0 } catch { exit 1 }"
if not errorlevel 1 (
  echo [Dopamind] Server sudah aktif di http://127.0.0.1:3740
  call :open_browser
  exit /b 0
)

echo.
echo ============================================================
echo   DOPAMIND - Mode Manual On-Demand (tanpa autostart)
echo ============================================================
echo [Laptop]  http://127.0.0.1:3740
powershell -NoProfile -Command "$ips = Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.IPAddress -notlike '192.168.56.*' -and $_.InterfaceAlias -notmatch 'vEthernet|WSL|VirtualBox|Docker' } | Select-Object -ExpandProperty IPAddress; if ($ips) { Write-Host ('[Android] http://' + ($ips | Select-Object -First 1) + ':3740 (Wi-Fi sama)') }"
echo.
echo Tutup jendela ini atau tekan Ctrl+C untuk mematikan server.
echo ============================================================
echo.

REM Buka jendela aplikasi setelah 2 detik sementara server berjalan di foreground
start "" /b powershell -NoProfile -Command "Start-Sleep -Seconds 2; $edge = Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'; $chrome = Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'; if (Test-Path $edge) { Start-Process $edge -ArgumentList '--app=http://127.0.0.1:3740','--window-size=1400,880' } elseif (Test-Path $chrome) { Start-Process $chrome -ArgumentList '--app=http://127.0.0.1:3740','--window-size=1400,880' } else { Start-Process 'http://127.0.0.1:3740' }"

node server/server.mjs
exit /b %errorlevel%

:open_browser
set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if exist "%EDGE%" (
  start "" "%EDGE%" --app=http://127.0.0.1:3740 --window-size=1400,880
) else if exist "%CHROME%" (
  start "" "%CHROME%" --app=http://127.0.0.1:3740 --window-size=1400,880
) else (
  start "" http://127.0.0.1:3740
)
exit /b 0
