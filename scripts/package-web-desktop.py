import argparse
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

parser = argparse.ArgumentParser()
parser.add_argument("--electron", type=Path, help="Official Electron Windows x64 runtime ZIP")
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
output = root / "artifacts"
output.mkdir(exist_ok=True)
dist = root / "dist"
version = json.loads((root / "package.json").read_text())["version"]

def add_tree(archive, source, prefix=""):
    for path in sorted(source.rglob("*")):
        if path.is_file():
            archive.write(path, prefix + path.relative_to(source).as_posix())

broker = root / "platforms/google-broker"
with ZipFile(output / f"HZ-Life-OS-cloud-run-{version}.zip", "w", ZIP_DEFLATED) as archive:
    for part in ["Dockerfile", "server.mjs", "finance-share.mjs", "native-updates.mjs", "birthdays.mjs", "contacts.mjs", "devices.mjs", "legal.mjs", "package.json", "package-lock.json"]:
        archive.write(broker / part, part)
    add_tree(archive, dist, "web/")

with ZipFile(output / f"HZ-Life-OS-apps-script-{version}.zip", "w", ZIP_DEFLATED) as archive:
    for name in ["ApplicationScript.html", "ApplicationStyles.html", "Code.gs", "Index.html", "appsscript.json"]:
        archive.write(root / "build/apps-script" / name, name)

if args.electron:
    with ZipFile(args.electron) as runtime, ZipFile(output / f"HZ-Life-OS-windows-x64-{version}.zip", "w", ZIP_DEFLATED, compresslevel=3) as archive:
        if "electron.exe" not in runtime.namelist():
            raise ValueError("Provide a Windows Electron runtime ZIP")
        prefix = "HZ-Life-OS/"
        for item in runtime.infolist():
            if not item.is_dir():
                name = "HZ Life OS.exe" if item.filename == "electron.exe" else item.filename
                archive.writestr(prefix + name, runtime.read(item))
        desktop = prefix + "resources/app/"
        for name in ["main.cjs", "preload.cjs", "native-update.cjs", "reminders.cjs", "windows-update-runner.cjs", "package.json"]:
            archive.write(root / "platforms/linux" / name, desktop + name)
        archive.write(root / "platforms/android/app/src/main/res/drawable/hz_logo.png", desktop + "hz-logo.png")
        add_tree(archive, dist, desktop + "web/")
        manifest = desktop + "distribution-files.json"
        files = [name.removeprefix(prefix) for name in [*archive.namelist(), manifest]]
        archive.writestr(manifest, json.dumps(files, separators=(",", ":")))

with ZipFile(output / f"HZ-Life-OS-linux-updater-{version}.zip", "w", ZIP_DEFLATED) as archive:
    for name in ["install-update-helper.sh", "update-host.py"]:
        archive.write(root / "platforms/linux" / name, name)
