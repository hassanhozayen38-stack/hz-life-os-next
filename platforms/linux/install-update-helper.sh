#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")"
for required in /usr/bin/python3 /usr/bin/flatpak /usr/bin/systemctl /usr/bin/systemd-run; do
  if [[ ! -x "$required" ]]; then
    printf 'Required: %s\n' "$required" >&2
    exit 1
  fi
done

data_dir="${XDG_DATA_HOME:-$HOME/.local/share}/hz-life-os/updater"
unit_dir="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
install -d -m 700 -- "$data_dir"
install -d -- "$unit_dir"
install -m 600 -- update-host.py "$data_dir/update-host.py"

cat > "$unit_dir/hz-life-os-updater.socket" <<'UNIT'
[Unit]
Description=HZ Life OS Flatpak update socket

[Socket]
ListenStream=%t/hz-life-os-updater/update.sock
SocketMode=0600
DirectoryMode=0700
Accept=yes
MaxConnections=1

[Install]
WantedBy=sockets.target
UNIT

escaped=${data_dir//\\/\\\\}
escaped=${escaped//\"/\\\"}
escaped=${escaped//%/%%}
cat > "$unit_dir/hz-life-os-updater@.service" <<UNIT
[Unit]
Description=Apply HZ Life OS Flatpak update

[Service]
ExecStart=/usr/bin/python3 "$escaped/update-host.py"
StandardInput=socket
StandardOutput=socket
StandardError=journal
RuntimeMaxSec=900
UNIT

systemctl --user daemon-reload
systemctl --user enable --now hz-life-os-updater.socket
