#!/usr/bin/env python3
"""Apply a GitHub release bundle to the user Flatpak over its private update socket."""

import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

APP_ID = "io.github.hassanhozayen38_stack.HZLifeOS"
PACKAGE = Path("files/lib/hz-life-os/resources/app/package.json")
DOWNLOAD_PATH = "/hz-life-os-next-native-992900006219/native/linux/latest.flatpak"
VERSION = re.compile(r"(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})")


def version_tuple(value):
    if not isinstance(value, str) or not VERSION.fullmatch(value):
        raise ValueError("رقم الإصدار غير صالح.")
    return tuple(map(int, value.split(".")))


def installed_version():
    location = subprocess.check_output(
        ["/usr/bin/flatpak", "info", "--user", "--show-location", APP_ID], text=True, timeout=10
    ).strip()
    return json.loads((Path(location) / PACKAGE).read_text())["version"]


def validate(grant, current):
    target = grant.get("version")
    if version_tuple(target) <= version_tuple(current):
        raise ValueError("نسخة لينكس المثبّتة محدّثة بالفعل.")
    url = urllib.parse.urlsplit(grant["url"])
    size = grant.get("size")
    if (url.scheme != "https" or url.netloc != "storage.googleapis.com" or url.path != DOWNLOAD_PATH
            or not url.query or url.fragment or type(size) is not int or not 0 < size <= 500_000_000
            or not re.fullmatch(r"[a-f0-9]{64}", grant.get("sha256", ""))
            or grant.get("name") != f"HZ-Life-OS-linux-x86_64-{target}.flatpak"):
        raise ValueError("حزمة التحديث غير صالحة.")
    return target


class RejectRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def download(grant, destination):
    size = grant["size"]
    digest = hashlib.sha256()
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), RejectRedirect())
    deadline = time.monotonic() + 480
    with opener.open(grant["url"], timeout=25) as response, destination.open("xb") as output:
        if response.status != 200 or response.headers.get("Content-Length") != str(size):
            raise ValueError("تعذّر تنزيل حزمة لينكس.")
        received = 0
        while chunk := response.read(128 * 1024):
            received += len(chunk)
            if received > size or time.monotonic() > deadline:
                raise ValueError("انقطع تنزيل حزمة لينكس.")
            digest.update(chunk)
            output.write(chunk)
    if received != size or digest.hexdigest() != grant["sha256"]:
        raise ValueError("فشل التحقق من حزمة لينكس.")


def instances():
    running = subprocess.check_output(
        ["/usr/bin/flatpak", "ps", "--columns=instance,application"], text=True, timeout=10,
    )
    return {line.split()[0] for line in running.splitlines() if line.split()[1:] == [APP_ID]}


def reply(**result):
    print(json.dumps(result, ensure_ascii=False), flush=True)


def install():
    raw = sys.stdin.buffer.readline(8193)
    if len(raw) > 8192 or not raw.endswith(b"\n"):
        raise ValueError("طلب التحديث غير صالح.")
    grant = json.loads(raw)
    target = validate(grant, installed_version())
    old_instances = instances()
    with tempfile.TemporaryDirectory(prefix="hz-life-os-update-") as directory:
        bundle = Path(directory) / grant["name"]
        download(grant, bundle)
        subprocess.run(
            ["/usr/bin/flatpak", "install", "--user", "--bundle", "--or-update", "--noninteractive", bundle],
            check=True, timeout=300, stdout=sys.stderr,
        )
    if installed_version() != target:
        raise ValueError("تعذّر تأكيد إصدار لينكس بعد التثبيت.")
    reply(state="restarting")
    for _ in range(60):
        if not old_instances.intersection(instances()):
            subprocess.run(
                ["/usr/bin/systemd-run", "--user", "--collect", "--quiet", "/usr/bin/flatpak", "run", "--user", APP_ID],
                check=True, timeout=15,
            )
            return
        time.sleep(0.5)


if __name__ == "__main__":
    try:
        install()
    except ValueError as error:
        reply(error=str(error))
    except (KeyError, OSError, subprocess.SubprocessError, urllib.error.URLError):
        reply(error="تعذّر تثبيت التحديث على لينكس. تقدر تحاول تاني.")
