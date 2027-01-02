@echo off
title Stop Dopamind Server
cd /d "%~dp0"

echo [Dopamind] Memeriksa server di port 3740...
powershell -NoProfile -Command "$stopped = $false; $conns = Get-NetTCPConnection -LocalPort 3740 -State Listen -ErrorAction SilentlyContinue; if ($conns) { $pids = $conns.OwningProcess | Select-Object -Unique; foreach ($p in $pids) { Stop-Process -Id $p -Force -ErrorAction SilentlyContinue; Write-Host ('  - Menghentikan proses port 3740 (PID ' + $p + ')'); $stopped = $true } }; $extra = Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like '*Dopamind*server*server.mjs*' -or $_.CommandLine -eq 'node server/server.mjs' }; foreach ($e in $extra) { Stop-Process -Id $e.ProcessId -Force -ErrorAction SilentlyContinue; Write-Host ('  - Menghentikan server.mjs (PID ' + $e.ProcessId + ')'); $stopped = $true }; if (-not $stopped) { Write-Host '  - Tidak ada server Dopamind yang sedang berjalan.' } else { Write-Host '  - Server Dopamind berhasil dimatikan.' }; $omni = Get-Process -Name 'OmniRoute*' -ErrorAction SilentlyContinue; if ($omni) { Write-Host '  [Info] OmniRoute masih berjalan terpisah (tutup manual dari tray/aplikasinya bila perlu).' }"

if /I "%~1" NEQ "--quiet" (
  echo.
  pause
)
