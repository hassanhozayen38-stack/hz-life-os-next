import argparse
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

parser = argparse.ArgumentParser()
parser.add_argument("--electron", type=Path, help="Official Electron Windows x64 runtime ZIP")
parser.add_argument("--electron-win-arm64", type=Path, help="Official Electron Windows arm64 runtime ZIP")
parser.add_argument("--electron-mac-arm64", type=Path, help="Official Electron macOS arm64 runtime ZIP")
parser.add_argument("--electron-mac-x64", type=Path, help="Official Electron macOS x64 runtime ZIP")
parser.add_argument("--ports-only", action="store_true", help="Skip Cloud Run and Apps Script web zips (for GitHub Releases)")
args = parser.parse_args()

root = Path(__file__).resolve().parents[1]
output = root / "artifacts"
output.mkdir(exist_ok=True)
dist = root / "dist"
version = json.loads((root / "package.json").read_text())["version"]
desktop_files = ["main.cjs", "preload.cjs", "native-update.cjs", "reminders.cjs", "windows-update-runner.cjs", "package.json"]


def add_tree(archive, source, prefix=""):
    for path in sorted(source.rglob("*")):
        if path.is_file():
            archive.write(path, prefix + path.relative_to(source).as_posix())


if not args.ports_only:
    broker = root / "platforms/google-broker"
    with ZipFile(output / f"HZ-Life-OS-cloud-run-{version}.zip", "w", ZIP_DEFLATED) as archive:
        for part in ["Dockerfile", "server.mjs", "finance-share.mjs", "native-updates.mjs", "birthdays.mjs", "contacts.mjs", "devices.mjs", "legal.mjs", "package.json", "package-lock.json"]:
            archive.write(broker / part, part)
        add_tree(archive, dist, "web/")

    with ZipFile(output / f"HZ-Life-OS-apps-script-{version}.zip", "w", ZIP_DEFLATED) as archive:
        for name in ["ApplicationScript.html", "ApplicationStyles.html", "Code.gs", "Index.html", "appsscript.json"]:
            archive.write(root / "build/apps-script" / name, name)


def package_windows(runtime_zip: Path, arch: str):
    with ZipFile(runtime_zip) as runtime, ZipFile(output / f"HZ-Life-OS-windows-{arch}-{version}.zip", "w", ZIP_DEFLATED, compresslevel=3) as archive:
        if "electron.exe" not in runtime.namelist():
            raise ValueError(f"Provide a Windows {arch} Electron runtime ZIP")
        prefix = "HZ-Life-OS/"
        for item in runtime.infolist():
            if not item.is_dir():
                name = "HZ Life OS.exe" if item.filename == "electron.exe" else item.filename
                archive.writestr(prefix + name, runtime.read(item))
        desktop = prefix + "resources/app/"
        for name in desktop_files:
            archive.write(root / "platforms/linux" / name, desktop + name)
        archive.write(root / "platforms/android/app/src/main/res/drawable/hz_logo.png", desktop + "hz-logo.png")
        add_tree(archive, dist, desktop + "web/")
        manifest = desktop + "distribution-files.json"
        files = [name.removeprefix(prefix) for name in [*archive.namelist(), manifest]]
        archive.writestr(manifest, json.dumps(files, separators=(",", ":")))


def package_macos(runtime_zip: Path, arch: str):
    with ZipFile(runtime_zip) as runtime, ZipFile(output / f"HZ-Life-OS-macos-{arch}-{version}.zip", "w", ZIP_DEFLATED, compresslevel=3) as archive:
        for item in runtime.infolist():
            if not item.is_dir():
                target = item.filename.replace("Electron.app/", "HZ Life OS.app/", 1)
                archive.writestr(target, runtime.read(item))
        desktop = "HZ Life OS.app/Contents/Resources/app/"
        for name in desktop_files:
            archive.write(root / "platforms/linux" / name, desktop + name)
        archive.write(root / "platforms/android/app/src/main/res/drawable/hz_logo.png", desktop + "hz-logo.png")
        add_tree(archive, dist, desktop + "web/")


if args.electron:
    package_windows(args.electron, "x64")
if args.electron_win_arm64:
    package_windows(args.electron_win_arm64, "arm64")
if args.electron_mac_arm64:
    package_macos(args.electron_mac_arm64, "arm64")
if args.electron_mac_x64:
    package_macos(args.electron_mac_x64, "x64")

# Browser Extension (Chrome / Edge / Brave — Manifest V3)
ext_dir = root / "platforms/browser-extension"
if ext_dir.exists():
    with ZipFile(output / f"HZ-Life-OS-browser-extension-{version}.zip", "w", ZIP_DEFLATED) as archive:
        add_tree(archive, ext_dir)

with ZipFile(output / f"HZ-Life-OS-linux-updater-{version}.zip", "w", ZIP_DEFLATED) as archive:
    for name in ["install-update-helper.sh", "update-host.py"]:
        archive.write(root / "platforms/linux" / name, name)
