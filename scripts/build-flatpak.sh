#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node -p 'require("./package.json").version')
app_id=io.github.hassanhozayen38_stack.HZLifeOS
electron_runtime=${HZ_ELECTRON_RUNTIME:-"$PWD/build/electron/runtime"}
stage=$(mktemp -d "$PWD/build/flatpak-stage.XXXXXX")
trap 'rm -rf "$stage"' EXIT
[[ -x "$electron_runtime/electron" && -f "$PWD/dist/index.html" ]] || {
  echo 'Build dist and extract the Linux x64 Electron runtime before packaging.' >&2; exit 1;
}
flatpak build-init "$stage" "$app_id" org.freedesktop.Platform org.freedesktop.Platform 25.08
mkdir -p "$stage/files/lib/hz-life-os/resources/app/web" "$stage/files/bin" "$stage/files/share/applications" \
  "$stage/files/share/icons/hicolor/scalable/apps"
cp -a "$electron_runtime/." "$stage/files/lib/hz-life-os/"
cp platforms/linux/{main.cjs,preload.cjs,native-update.cjs,reminders.cjs,package.json} "$stage/files/lib/hz-life-os/resources/app/"
cp -a dist/. "$stage/files/lib/hz-life-os/resources/app/web/"
cp platforms/android/app/src/main/res/drawable/hz_logo.png "$stage/files/lib/hz-life-os/resources/app/hz-logo.png"
cp assets/hz-logo.svg "$stage/files/share/icons/hicolor/scalable/apps/$app_id.svg"
cp "platforms/linux/$app_id.desktop" "$stage/files/share/applications/"
cat > "$stage/files/bin/hz-life-os" <<'RUN'
#!/bin/sh
exec /app/lib/hz-life-os/electron --no-sandbox "$@"
RUN
chmod +x "$stage/files/bin/hz-life-os"
flatpak build-finish --command=hz-life-os --share=ipc --share=network --socket=wayland --socket=fallback-x11 \
  --filesystem=xdg-run/hz-life-os-updater --socket=pulseaudio --device=dri --talk-name=org.kde.StatusNotifierWatcher --talk-name=org.freedesktop.Notifications \
  --talk-name=org.freedesktop.secrets --talk-name=org.kde.kwalletd6 "$stage"
mkdir -p artifacts
flatpak build-export --no-update-summary build/flatpak-repo "$stage"
flatpak build-bundle build/flatpak-repo "artifacts/HZ-Life-OS-linux-x86_64-$version.flatpak" "$app_id"
