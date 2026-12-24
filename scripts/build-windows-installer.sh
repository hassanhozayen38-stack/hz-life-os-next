#!/usr/bin/env bash
set -euo pipefail

# Build a genuine native Windows PE GUI Setup Installer (.exe) alongside the Portable ZIP
# Uses the official 7-Zip Windows SFX GUI module (7zSD.sfx from LZMA SDK) + PowerShell setup script.
# Installs per-user into %LOCALAPPDATA%\Programs\HZ Life OS (no UAC admin required),
# creates Start Menu + Desktop shortcuts, registers Windows Add/Remove Programs entry, and launches the app.

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VERSION="${1:-$(node -p "require('$ROOT/package.json').version")}"
PORTABLE_ZIP="${2:-$ROOT/artifacts/HZ-Life-OS-windows-x64-${VERSION}.zip}"
OUT_EXE="$ROOT/artifacts/HZ-Life-OS-windows-x64-setup-${VERSION}.exe"

if [ ! -f "$PORTABLE_ZIP" ]; then
  echo "Portable ZIP not found: $PORTABLE_ZIP" >&2
  exit 1
fi

SFX_CACHE="$ROOT/build/win-sfx"
mkdir -p "$SFX_CACHE"
SFX_MOD="$SFX_CACHE/7zSD.sfx"

if [ ! -f "$SFX_MOD" ]; then
  echo "Downloading official 7-Zip LZMA SDK SFX module..."
  LZMA_7Z="$SFX_CACHE/lzma2606.7z"
  curl -fSL --retry 3 "https://github.com/ip7z/7zip/releases/download/26.06/lzma2606.7z" -o "$LZMA_7Z"
  7z e -y "$LZMA_7Z" "bin/7zSD.sfx" -o"$SFX_CACHE" >/dev/null
  rm -f "$LZMA_7Z"
fi

WORK="$(mktemp -d /tmp/hz-win-setup.XXXXXX)"
trap 'rm -rf "$WORK"' EXIT

mkdir -p "$WORK/payload/app"
unzip -q "$PORTABLE_ZIP" -d "$WORK/unpack"
TOP_DIR=$(find "$WORK/unpack" -mindepth 1 -maxdepth 1 -type d | head -n1)
if [ -n "$TOP_DIR" ]; then
  cp -a "$TOP_DIR/." "$WORK/payload/app/"
else
  cp -a "$WORK/unpack/." "$WORK/payload/app/"
fi

cat > "$WORK/payload/install.ps1" <<'PSEOF'
$ErrorActionPreference = 'Stop'
$Version = '__VERSION__'
$InstallDir = Join-Path $env:LOCALAPPDATA 'Programs\HZ Life OS'
$ExePath = Join-Path $InstallDir 'HZ Life OS.exe'
if (-not (Test-Path $ExePath)) { $ExePath = Join-Path $InstallDir 'hz-life-os.exe' }

# Stop running instance if updating
Get-Process | Where-Object { $_.ProcessName -match '^hz[- ]?life[- ]?os$|^electron$' -and $_.Path -like "$InstallDir*" } | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 300

New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
$SourceApp = Join-Path $PSScriptRoot 'app'
Copy-Item -Path (Join-Path $SourceApp '*') -Destination $InstallDir -Recurse -Force

# Determine actual executable
$ActualExe = Get-ChildItem -Path $InstallDir -Filter '*.exe' | Where-Object { $_.Name -match 'HZ Life OS|hz-life-os|electron' } | Select-Object -First 1 -ExpandProperty FullName
if (-not $ActualExe) { $ActualExe = Join-Path $InstallDir 'HZ Life OS.exe' }

# Write clean uninstaller script
$UninstallBat = Join-Path $InstallDir 'Uninstall HZ Life OS.cmd'
@"
@echo off
title Uninstall HZ Life OS
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-Process | Where-Object { `$_.Path -like '$InstallDir*' } | Stop-Process -Force -ErrorAction SilentlyContinue"
timeout /t 1 /nobreak >nul
del /f /q "%APPDATA%\Microsoft\Windows\Start Menu\Programs\HZ Life OS.lnk" 2>nul
del /f /q "%USERPROFILE%\Desktop\HZ Life OS.lnk" 2>nul
reg delete "HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\HZLifeOS" /f 2>nul
start "" /b cmd /c "timeout /t 2 /nobreak >nul & rmdir /s /q \"$InstallDir\""
"@ | Set-Content -Path $UninstallBat -Encoding ASCII

# Create Start Menu & Desktop shortcuts
$Wsh = New-Object -ComObject WScript.Shell
$StartMenuLnk = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\HZ Life OS.lnk'
$DesktopLnk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'HZ Life OS.lnk'
foreach ($LnkPath in @($StartMenuLnk, $DesktopLnk)) {
  $sc = $Wsh.CreateShortcut($LnkPath)
  $sc.TargetPath = $ActualExe
  $sc.WorkingDirectory = $InstallDir
  $sc.Description = 'HZ Life OS - Personal Life Operating System'
  $sc.Save()
}

# Register in Windows Add/Remove Programs (HKCU - no admin required)
$RegPath = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\HZLifeOS'
New-Item -Path $RegPath -Force | Out-Null
Set-ItemProperty -Path $RegPath -Name 'DisplayName' -Value 'HZ Life OS'
Set-ItemProperty -Path $RegPath -Name 'DisplayVersion' -Value $Version
Set-ItemProperty -Path $RegPath -Name 'Publisher' -Value 'Hassan Hozayen'
Set-ItemProperty -Path $RegPath -Name 'InstallLocation' -Value $InstallDir
Set-ItemProperty -Path $RegPath -Name 'DisplayIcon' -Value $ActualExe
Set-ItemProperty -Path $RegPath -Name 'UninstallString' -Value "`"$UninstallBat`""
Set-ItemProperty -Path $RegPath -Name 'NoModify' -Value 1 -Type DWord
Set-ItemProperty -Path $RegPath -Name 'NoRepair' -Value 1 -Type DWord

# Launch HZ Life OS
Start-Process -FilePath $ActualExe -WorkingDirectory $InstallDir
PSEOF

sed -i "s|__VERSION__|${VERSION}|g" "$WORK/payload/install.ps1"

cat > "$WORK/payload/install.cmd" <<'CMDEOF'
@echo off
powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0install.ps1"
CMDEOF

cat > "$WORK/config.txt" <<EOF
;!@Install@!UTF-8!
Title="HZ Life OS ${VERSION} Setup"
BeginPrompt="Install HZ Life OS ${VERSION} to your computer?"
RunProgram="hidcon:install.cmd"
ExecuteFile="install.cmd"
;!@InstallEnd@!
EOF

(cd "$WORK/payload" && 7z a -t7z -mx=5 -m0=lzma2 "$WORK/archive.7z" . >/dev/null)
cat "$SFX_MOD" "$WORK/config.txt" "$WORK/archive.7z" > "$OUT_EXE"
chmod +x "$OUT_EXE"
ls -lh "$OUT_EXE"
file "$OUT_EXE"
