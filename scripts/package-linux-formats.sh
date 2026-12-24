#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VERSION="$(node -p 'require("./package.json").version' < /dev/null 2>/dev/null || python3 -c "import json; print(json.load(open('$ROOT/package.json'))['version'])")"
ARCH="${1:-x64}"
ELECTRON_ZIP="${2:-}"
OUT="$ROOT/artifacts"
mkdir -p "$OUT"

if [[ -z "$ELECTRON_ZIP" || ! -f "$ELECTRON_ZIP" ]]; then
  echo "Usage: $0 <x64|arm64> <electron-linux-zip>" >&2
  exit 1
fi

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

APP_DIR="$WORK/hz-life-os"
mkdir -p "$APP_DIR"
unzip -q "$ELECTRON_ZIP" -d "$APP_DIR"

RES="$APP_DIR/resources/app"
mkdir -p "$RES/web"
for f in main.cjs preload.cjs native-update.cjs reminders.cjs windows-update-runner.cjs package.json; do
  cp "$ROOT/platforms/linux/$f" "$RES/$f"
done
cp "$ROOT/platforms/android/app/src/main/res/drawable/hz_logo.png" "$RES/hz-logo.png"
cp -r "$ROOT/dist/"* "$RES/web/"

cat > "$APP_DIR/hz-life-os" << 'EOF'
#!/usr/bin/env bash
DIR="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
exec "$DIR/electron" --no-sandbox "$@"
EOF
chmod +x "$APP_DIR/hz-life-os"

TAR_ARCH="$([[ "$ARCH" == "x64" ]] && echo "x86_64" || echo "arm64")"
tar -C "$WORK" -czf "$OUT/HZ-Life-OS-linux-${TAR_ARCH}-${VERSION}.tar.gz" hz-life-os

if [[ "$ARCH" != "x64" ]]; then
  exit 0
fi

# 1. Debian / Ubuntu (.deb)
if command -v dpkg-deb >/dev/null 2>&1; then
  DEB_ROOT="$WORK/deb"
  mkdir -p "$DEB_ROOT/DEBIAN" "$DEB_ROOT/opt/hz-life-os" "$DEB_ROOT/usr/bin" "$DEB_ROOT/usr/share/applications" "$DEB_ROOT/usr/share/icons/hicolor/256x256/apps"
  cp -a "$APP_DIR/." "$DEB_ROOT/opt/hz-life-os/"
  ln -sf /opt/hz-life-os/hz-life-os "$DEB_ROOT/usr/bin/hz-life-os"
  cp "$ROOT/platforms/android/app/src/main/res/drawable/hz_logo.png" "$DEB_ROOT/usr/share/icons/hicolor/256x256/apps/io.github.hassanhozayen38_stack.HZLifeOS.png"
  cat > "$DEB_ROOT/usr/share/applications/io.github.hassanhozayen38_stack.HZLifeOS.desktop" << 'EOF'
[Desktop Entry]
Type=Application
Name=HZ Life OS
Comment=Personal Life OS — Tasks, Finances, Library, Habits & Markdown Vault
Exec=/usr/bin/hz-life-os %U
Icon=io.github.hassanhozayen38_stack.HZLifeOS
Terminal=false
Categories=Office;Utility;
StartupWMClass=HZ Life OS
EOF
  cat > "$DEB_ROOT/DEBIAN/control" << EOF
Package: hz-life-os
Version: ${VERSION}
Section: utils
Priority: optional
Architecture: amd64
Maintainer: Hassan Hozayen <hassanhozayen38@gmail.com>
Depends: libgtk-3-0, libnotify4, libnss3, libxss1, libxtst6, xdg-utils, libatspi2.0-0, libsecret-1-0
Description: HZ Life OS — Personal Life Management & Markdown Workspace
 Arabic & English personal life OS for tasks, calendar, habits, Egyptian bank/fintech finances, PDF book reading, knowledge & SRS, and Google Drive Markdown sync.
EOF
  dpkg-deb --build --root-owner-group "$DEB_ROOT" "$OUT/HZ-Life-OS-linux-amd64-${VERSION}.deb"
fi

# 2. Fedora / RHEL / dnf (.rpm)
if command -v rpmbuild >/dev/null 2>&1; then
  RPM_TOP="$WORK/rpmbuild"
  mkdir -p "$RPM_TOP"/{BUILD,RPMS,SOURCES,SPECS,SRPMS}
  cp "$OUT/HZ-Life-OS-linux-x86_64-${VERSION}.tar.gz" "$RPM_TOP/SOURCES/"
  cp "$ROOT/platforms/android/app/src/main/res/drawable/hz_logo.png" "$RPM_TOP/SOURCES/hz-logo.png"
  cat > "$RPM_TOP/SPECS/hz-life-os.spec" << EOF
Name:           hz-life-os
Version:        ${VERSION}
Release:        1%{?dist}
Summary:        HZ Life OS — Personal Life Management & Markdown Workspace
License:        MIT
URL:            https://github.com/hassanhozayen38-stack/hz-life-os-next
Source0:        HZ-Life-OS-linux-x86_64-%{version}.tar.gz
Source1:        hz-logo.png
AutoReqProv:    no
%define _build_id_links none

%description
Arabic & English personal life OS for tasks, calendar, habits, finances, PDF reading, knowledge & SRS, and Markdown sync.

%prep
%setup -q -n hz-life-os

%install
mkdir -p %{buildroot}/opt/hz-life-os %{buildroot}/usr/bin %{buildroot}/usr/share/applications %{buildroot}/usr/share/icons/hicolor/256x256/apps
cp -a . %{buildroot}/opt/hz-life-os/
ln -sf /opt/hz-life-os/hz-life-os %{buildroot}/usr/bin/hz-life-os
cp %{SOURCE1} %{buildroot}/usr/share/icons/hicolor/256x256/apps/io.github.hassanhozayen38_stack.HZLifeOS.png
cat > %{buildroot}/usr/share/applications/io.github.hassanhozayen38_stack.HZLifeOS.desktop << 'DESK'
[Desktop Entry]
Type=Application
Name=HZ Life OS
Comment=Personal Life OS — Tasks, Finances, Library, Habits & Markdown Vault
Exec=/usr/bin/hz-life-os %U
Icon=io.github.hassanhozayen38_stack.HZLifeOS
Terminal=false
Categories=Office;Utility;
StartupWMClass=HZ Life OS
DESK

%files
/opt/hz-life-os
/usr/bin/hz-life-os
/usr/share/applications/io.github.hassanhozayen38_stack.HZLifeOS.desktop
/usr/share/icons/hicolor/256x256/apps/io.github.hassanhozayen38_stack.HZLifeOS.png
EOF
  rpmbuild --define "_topdir $RPM_TOP" -bb "$RPM_TOP/SPECS/hz-life-os.spec"
  cp "$RPM_TOP/RPMS/x86_64"/hz-life-os-*.rpm "$OUT/HZ-Life-OS-linux-x86_64-${VERSION}.rpm"
fi

# 3. Universal Linux AppImage (.AppImage)
if command -v appimagetool >/dev/null 2>&1; then
  APPIMAGE_DIR="$WORK/HZ-Life-OS.AppDir"
  mkdir -p "$APPIMAGE_DIR/usr/bin"
  cp -a "$APP_DIR/." "$APPIMAGE_DIR/usr/bin/"
  cp "$ROOT/platforms/android/app/src/main/res/drawable/hz_logo.png" "$APPIMAGE_DIR/hz-life-os.png"
  cat > "$APPIMAGE_DIR/AppRun" << 'EOF'
#!/usr/bin/env bash
HERE="$(dirname "$(readlink -f "${0}")")"
exec "$HERE/usr/bin/electron" --no-sandbox "$@"
EOF
  chmod +x "$APPIMAGE_DIR/AppRun"
  cat > "$APPIMAGE_DIR/hz-life-os.desktop" << 'EOF'
[Desktop Entry]
Type=Application
Name=HZ Life OS
Exec=AppRun %U
Icon=hz-life-os
Categories=Office;Utility;
EOF
  ARCH=x86_64 APPIMAGE_EXTRACT_AND_RUN=1 appimagetool "$APPIMAGE_DIR" "$OUT/HZ-Life-OS-linux-x86_64-${VERSION}.AppImage"
fi
