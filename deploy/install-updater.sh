#!/usr/bin/env bash
#
# Install the root-side helper that lets Settings → Updates check, apply and
# roll back PlutoWiki releases. Run by install.sh and update.sh.
#
# Environment overrides (same names as install.sh):
#   PLUTO_WIKI_APP     application directory (default: /opt/plutowiki/app)
#   PLUTO_WIKI_DATA    data directory (default: /var/lib/plutowiki)
#   PLUTO_WIKI_SERVICE systemd service name (default: pluto-wiki)
#   PLUTO_WIKI_USER    service account (default: plutowiki)
#   PLUTO_WIKI_PORT    port (default: 3000)
#   PLUTO_WIKI_NODE    node binary (default: found on PATH)

set -euo pipefail

APP_DIR="${PLUTO_WIKI_APP:-/opt/plutowiki/app}"
DATA_DIR="${PLUTO_WIKI_DATA:-/var/lib/plutowiki}"
SERVICE="${PLUTO_WIKI_SERVICE:-pluto-wiki}"
SERVICE_USER="${PLUTO_WIKI_USER:-plutowiki}"
PORT="${PLUTO_WIKI_PORT:-3000}"
NODE_BIN="${PLUTO_WIKI_NODE:-$(command -v node || true)}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
HELPER_DIR="/usr/local/lib/plutowiki"
HELPER="$HELPER_DIR/update-helper.js"
UPDATE_UNIT="$SERVICE-update"

say() { printf '\033[1;34m[updater]\033[0m %s\n' "$*"; }
fail() {
  printf '\033[1;31m[updater]\033[0m %s\n' "$*" >&2
  exit 1
}

[ "$(id -u)" -eq 0 ] || fail "Run this as root: sudo bash $0"
[ -n "$NODE_BIN" ] || fail "node was not found on PATH"
command -v systemctl >/dev/null 2>&1 || fail "systemd is required"

install -d -m 0755 "$HELPER_DIR"
install -m 0755 "$SCRIPT_DIR/update-helper.js" "$HELPER"

cat >"/etc/systemd/system/$UPDATE_UNIT.service" <<UNIT
[Unit]
Description=PlutoWiki web updater
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
Environment=PLUTO_WIKI_APP=$APP_DIR
Environment=PLUTO_WIKI_DATA=$DATA_DIR
Environment=PLUTO_WIKI_SERVICE=$SERVICE
Environment=PLUTO_WIKI_USER=$SERVICE_USER
Environment=PLUTO_WIKI_PORT=$PORT
ExecStart=$NODE_BIN $HELPER
TimeoutStartSec=2400
UNIT

cat >"/etc/systemd/system/$UPDATE_UNIT.path" <<UNIT
[Unit]
Description=Watch for PlutoWiki update requests

[Path]
PathExists=$DATA_DIR/config/update-request
Unit=$UPDATE_UNIT.service

[Install]
WantedBy=multi-user.target
UNIT

systemctl daemon-reload
systemctl enable "$UPDATE_UNIT.path" >/dev/null 2>&1 || true
systemctl restart "$UPDATE_UNIT.path"
say "Web updater installed ($UPDATE_UNIT.path)"
