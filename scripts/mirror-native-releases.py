"""Mirror each platform's current stable GitHub installer to private Cloud Storage."""

import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile

PLATFORMS = {
    "android": ("android", "apk"),
    "linux": ("linux-x86_64", "flatpak"),
    "windows": ("windows-x64", "zip"),
}
VERSION = re.compile(r"(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})")
DIGEST = re.compile(r"sha256:([0-9a-f]{64})")


def select_releases(pages):
    releases = {}
    for page in pages:
        for release in page:
            tag = release["tag_name"]
            version = tag[1:]
            if not tag.startswith("v") or not VERSION.fullmatch(version) or release["draft"] or release["prerelease"]:
                continue
            order = tuple(map(int, version.split(".")))
            assets = {item["name"]: item for item in release["assets"] if item["state"] == "uploaded"}
            for platform, (target, ext) in PLATFORMS.items():
                asset = assets.get(f"HZ-Life-OS-{target}-{version}.{ext}")
                if not asset or (platform in releases and order <= releases[platform][0]):
                    continue
                releases[platform] = order, tag, asset
    return releases


def cloud(*args, check=True, capture_output=False):
    return subprocess.run(["gcloud", "storage", *map(str, args)], check=check, capture_output=capture_output, text=True)


def mirror(platform, tag, asset, bucket, temp):
    meta = f"gs://{bucket}/native/{platform}/latest.json"
    extension = PLATFORMS[platform][1]
    binary = f"gs://{bucket}/native/{platform}/latest.{extension}"
    digest = DIGEST.fullmatch(asset.get("digest") or "")
    size = asset["size"]
    if not digest or type(size) is not int or not 0 < size <= 500_000_000:
        raise ValueError(f"GitHub has no valid digest or size for {asset['name']}.")
    checksum = digest[1]
    version = tag[1:]
    old = cloud("cat", meta, check=False, capture_output=True)
    if old.returncode == 0:
        published = json.loads(old.stdout)
        if (published["version"], published["sha256"], published["size"]) == (version, checksum, size):
            obj = cloud("objects", "describe", binary, "--format=value(generation)", check=False, capture_output=True)
            if obj.returncode == 0 and obj.stdout.strip() == published["generation"]:
                print(f"{platform} {tag} already mirrored.", flush=True)
                return
        if VERSION.fullmatch(published["version"]) and tuple(map(int, published["version"].split("."))) > tuple(map(int, version.split("."))):
            return
    elif "matched no objects" not in old.stderr and "404" not in old.stderr:
        raise RuntimeError("Could not read the current update manifest: " + old.stderr.strip())

    artifact = temp / asset["name"]
    subprocess.run(["gh", "release", "download", tag, "--pattern", asset["name"], "--dir", str(temp)], check=True)
    with artifact.open("rb") as handle:
        actual = hashlib.file_digest(handle, "sha256").hexdigest()
    if artifact.stat().st_size != size or actual != checksum:
        raise ValueError(f"Downloaded release asset failed verification: {asset['name']}")
    cloud("cp", "--cache-control=private,no-store", "--content-type=application/octet-stream", artifact, binary)
    generation = cloud("objects", "describe", binary, "--format=value(generation)", capture_output=True).stdout.strip()
    if not re.fullmatch(r"\d{1,22}", generation):
        raise ValueError("Missing Cloud Storage generation.")
    manifest = temp / "latest.json"
    manifest.write_text(json.dumps(dict(version=version, sha256=checksum, size=size, generation=generation)))
    cloud("cp", "--cache-control=private,no-store", "--content-type=application/json", manifest, meta)
    artifact.unlink()
    print(f"{platform} {tag} synced.", flush=True)


if __name__ == "__main__":
    bucket = os.environ["NATIVE_UPDATES_BUCKET"]
    repo = os.environ["GH_REPO"]
    response = subprocess.check_output(["gh", "api", "--paginate", "--slurp", f"repos/{repo}/releases?per_page=100"])
    results = select_releases(json.loads(response))
    if not results:
        raise SystemExit("No stable native release assets were found.")
    with tempfile.TemporaryDirectory(prefix="hz-native-release-") as location:
        for platform, (_, tag, asset) in results.items():
            mirror(platform, tag, asset, bucket, Path(location))
