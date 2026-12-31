@echo off
title Setup Dopamind (Klik 2 Kali)
cd /d "%~dp0"
echo.
echo ==================================================
echo    DOPAMIND - Setup Cepat Lokal (Windows)
echo ==================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [WAJIB] Node.js belum terpasang.
  set /p "INST_NODE=Pasang Node.js LTS otomatis lewat winget? (Y/N): "
  if /I "%INST_NODE%"=="Y" (
    winget install --id OpenJS.NodeJS.LTS -e --source winget
    echo Silakan tutup lalu jalankan ulang Setup.bat setelah instalasi Node.js selesai.
  ) else (
    echo Silakan pasang Node.js LTS dari https://nodejs.org lalu jalankan Setup.bat lagi.
  )
  pause
  exit /b 1
)

echo [1/4] Node.js terdeteksi:
node -v

echo.
echo [2/4] Memasang dependensi dan membangun tampilan...
if not exist "node_modules" (
  call npm install
  if errorlevel 1 (
    echo Gagal menjalankan npm install.
    pause
    exit /b 1
  )
) else (
  echo node_modules sudah ada (dilewati).
)
call npm run build
if errorlevel 1 (
  echo Gagal build frontend.
  pause
  exit /b 1
)

echo.
echo [3/4] Komponen Opsional:
set /p "OPT_SHORTCUT=Buat shortcut Dopamind di Desktop? (Y/N): "
if /I "%OPT_SHORTCUT%"=="Y" (
  powershell -NoProfile -Command "$ws=New-Object -ComObject WScript.Shell; $s=$ws.CreateShortcut([Environment]::GetFolderPath('Desktop')+'\Dopamind.lnk'); $s.TargetPath='%~dp0Dopamind.bat'; $s.WorkingDirectory='%~dp0'; if (Test-Path '%~dp0public\dopamind.ico') { $s.IconLocation='%~dp0public\dopamind.ico,0' }; $s.Description='Dopamind - Cermin Realitas'; $s.Save()"
  echo   - Shortcut Desktop dibuat.
)

set /p "OPT_MCP=Daftarkan MCP server dopamind ke Antigravity (~/.gemini/config/mcp_config.json)? (Y/N): "
if /I "%OPT_MCP%"=="Y" (
  node -e "const fs=require('fs'),p=require('path'),os=require('os'); const dir=p.join(os.homedir(),'.gemini','config'); fs.mkdirSync(dir,{recursive:true}); const file=p.join(dir,'mcp_config.json'); let cfg={}; try{cfg=JSON.parse(fs.readFileSync(file,'utf8'));}catch{} cfg.mcpServers=cfg.mcpServers||{}; cfg.mcpServers.dopamind={command:'node',args:[p.resolve('mcp/index.mjs')]}; fs.writeFileSync(file,JSON.stringify(cfg,null,2)); console.log('  - MCP dopamind didaftarkan ke',file);"
)

set /p "OPT_FFMPEG=Pasang FFmpeg opsional (untuk olah video/audio lokal via winget)? (Y/N): "
if /I "%OPT_FFMPEG%"=="Y" (
  winget install --id Gyan.FFmpeg -e --source winget
)

set /p "OPT_FW=Buka port TCP 3740 di Firewall Private (agar HP Android di Wi-Fi sama bisa tersambung)? (Y/N): "
if /I "%OPT_FW%"=="Y" (
  netsh advfirewall firewall add rule name="Dopamind LAN Server (3740)" dir=in action=allow protocol=TCP localport=3740 profile=private
  echo   - Aturan Firewall ditambahkan (khusus jaringan Private).
)

echo.
echo [4/4] Info OmniRoute ^& Fitur Suara (Opsional):
echo   - Voice Note otomatis memakai Web Speech API Bahasa Indonesia (id-ID) di Edge/Chrome.
echo   - Jika memakai OmniRoute lokal, aktifkan di Command Center ^> Pengaturan
echo     dengan endpoint default: http://127.0.0.1:20128/v1 (model: auto)
echo   - Untuk transkrip Whisper offline (opsional): uv tool install faster-whisper
echo   - Panduan lengkap: docs\VOICE_AND_BRIDGE.md
echo.
set /p "RUN_NOW=Jalankan Dopamind sekarang? (Y/N): "
if /I "%RUN_NOW%"=="Y" (
  call "%~dp0Dopamind.bat"
)
echo.
echo Selesai!
pause
