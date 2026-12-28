#!/usr/bin/env bash
#
# PlutoWiki host installer.
#
# Installs Node.js if needed, builds the app from source on this host and runs
# it as a systemd service on port 3000. Safe to re-run: it updates the code,
# rebuilds, and restarts the service while keeping data and configuration.
#
#   sudo bash install.sh
#
# Environment overrides:
#   PLUTO_WIKI_REPO    git clone URL (default: the GitHub repository)
#   PLUTO_WIKI_SOURCE  local checkout to install from instead of cloning
#   PLUTO_WIKI_DIR     application directory (default: /opt/plutowiki)
#   PLUTO_WIKI_DATA    data directory (default: /var/lib/plutowiki)
#   PLUTO_WIKI_ENV     environment file (default: /etc/pluto-wiki.env)
#   PLUTO_WIKI_USER    service account (default: plutowiki)
#   PLUTO_WIKI_PORT    port to listen on (default: 3000)

set -euo pipefail

REPO_URL="${PLUTO_WIKI_REPO:-https://github.com/bluefragmentt/plutoWiki.git}"
INSTALL_DIR="${PLUTO_WIKI_DIR:-/opt/plutowiki}"
DATA_DIR="${PLUTO_WIKI_DATA:-/var/lib/plutowiki}"
ENV_FILE="${PLUTO_WIKI_ENV:-/etc/pluto-wiki.env}"
SERVICE_USER="${PLUTO_WIKI_USER:-plutowiki}"
PORT="${PLUTO_WIKI_PORT:-3000}"
SERVICE="pluto-wiki"
APP_DIR="$INSTALL_DIR/app"

say() { printf '\033[1;34m[pluto-wiki]\033[0m %s\n' "$*"; }
fail() {
  printf '\033[1;31m[pluto-wiki]\033[0m %s\n' "$*" >&2
  exit 1
}
step() { say "$*"; }

[ "$(id -u)" -eq 0 ] || fail "Run this installer as root, for example: sudo bash install.sh"
command -v apt-get >/dev/null 2>&1 ||
  fail "This installer supports Debian and Ubuntu hosts (no apt-get found)"
command -v systemctl >/dev/null 2>&1 ||
  fail "systemd is required. In an LXC, use a Debian or Ubuntu template with systemd and enable nesting"

step "Installing system packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq ca-certificates curl git gnupg tar >/dev/null

node_ready=0
if command -v node >/dev/null 2>&1; then
  major="$(node -p 'process.versions.node.split(".")[0]')"
  [ "$major" -ge 20 ] && node_ready=1
fi
if [ "$node_ready" -ne 1 ]; then
  step "Installing Node.js 22 from NodeSource"
  curl -fsSL https://deb.nodesource.com/setup_22.x -o /tmp/nodesource_setup.sh
  bash /tmp/nodesource_setup.sh >/dev/null
  rm -f /tmp/nodesource_setup.sh
  apt-get install -y -qq nodejs >/dev/null
fi
step "Using Node.js $(node -v)"

if ! id -u "$SERVICE_USER" >/dev/null 2>&1; then
  step "Creating the $SERVICE_USER service account"
  useradd --system --home-dir "$INSTALL_DIR" --shell /usr/sbin/nologin "$SERVICE_USER"
fi

SCRIPT_DIR=""
if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "${BASH_SOURCE[0]}" ]; then
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
fi
mkdir -p "$INSTALL_DIR" "$APP_DIR"
APP_ABS="$(cd "$APP_DIR" && pwd -P)"

if [ "$SCRIPT_DIR" = "$APP_ABS" ]; then
  if [ -d "$APP_DIR/.git" ]; then
    step "Updating $APP_DIR from origin/main"
    git -C "$APP_DIR" fetch --depth 1 origin main
    git -C "$APP_DIR" reset --hard FETCH_HEAD
  else
    step "Rebuilding the checkout already in $APP_DIR"
  fi
elif [ -n "${PLUTO_WIKI_SOURCE:-}" ] || { [ -n "$SCRIPT_DIR" ] && [ -f "$SCRIPT_DIR/package.json" ]; }; then
  source_dir="${PLUTO_WIKI_SOURCE:-$SCRIPT_DIR}"
  [ -f "$source_dir/package.json" ] || fail "$source_dir does not look like a PlutoWiki checkout"
  step "Copying $source_dir into $APP_DIR"
  # Drop the previous code so files removed upstream do not linger, but keep
  # dependencies and the build cache for a faster rebuild.
  find "$APP_DIR" -mindepth 1 -maxdepth 1 \
    ! -name node_modules ! -name .next -exec rm -rf {} +
  (cd "$source_dir" && tar --exclude=./node_modules --exclude=./.next \
    --exclude=./data --exclude=./.git -cf - .) | (cd "$APP_DIR" && tar -xf -)
elif [ -d "$APP_DIR/.git" ]; then
  step "Updating $APP_DIR from $REPO_URL"
  git -C "$APP_DIR" fetch --depth 1 origin main
  git -C "$APP_DIR" reset --hard FETCH_HEAD
else
  step "Cloning $REPO_URL into $APP_DIR"
  rm -rf "$APP_DIR"
  git clone --depth 1 "$REPO_URL" "$APP_DIR"
fi

step "Preparing $DATA_DIR"
mkdir -p "$DATA_DIR"
chown -R "$SERVICE_USER:$SERVICE_USER" "$DATA_DIR"
chmod 750 "$DATA_DIR"

step "Installing dependencies and building (this takes a few minutes)"
chown -R "$SERVICE_USER:$SERVICE_USER" "$INSTALL_DIR"
mkdir -p "$APP_DIR/.next/cache"
chown -R "$SERVICE_USER:$SERVICE_USER" "$APP_DIR/.next"
su -s /bin/bash "$SERVICE_USER" -c "cd '$APP_DIR' && npm ci --no-audit --no-fund && npm run build"

if [ ! -f "$ENV_FILE" ]; then
  step "Writing $ENV_FILE"
  cat >"$ENV_FILE" <<'ENV'
# PlutoWiki configuration. Apply changes with:
#   sudo systemctl restart pluto-wiki
#
# Public origin, needed for OIDC callbacks and secure cookies behind HTTPS.
# AUTH_URL=https://wiki.example.com
#
# Session signing secret. When unset, one is generated in DATA_DIR/config/secret.
# AUTH_SECRET=
#
# Only for the first start: lets only you claim the admin account.
# SETUP_TOKEN=
ENV
fi
chmod 600 "$ENV_FILE"

step "Writing the systemd service"
cat >"/etc/systemd/system/$SERVICE.service" <<UNIT
[Unit]
Description=PlutoWiki
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=$SERVICE_USER
Group=$SERVICE_USER
WorkingDirectory=$APP_DIR
Environment=NODE_ENV=production
Environment=PORT=$PORT
Environment=DATA_DIR=$DATA_DIR
EnvironmentFile=-$ENV_FILE
ExecStart=/usr/bin/npm run start
Restart=on-failure
RestartSec=3

NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=strict
ProtectHome=yes
ReadWritePaths=$DATA_DIR $APP_DIR/.next/cache

[Install]
WantedBy=multi-user.target
UNIT

systemctl daemon-reload
systemctl enable "$SERVICE" >/dev/null 2>&1
systemctl restart "$SERVICE"

step "Installing the web updater"
PLUTO_WIKI_APP="$APP_DIR" PLUTO_WIKI_DATA="$DATA_DIR" \
  PLUTO_WIKI_SERVICE="$SERVICE" PLUTO_WIKI_USER="$SERVICE_USER" \
  PLUTO_WIKI_PORT="$PORT" bash "$APP_DIR/deploy/install-updater.sh"

step "Waiting for the server on port $PORT"
ready=0
for _ in $(seq 1 60); do
  if curl -fsS "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 2
done
if [ "$ready" -ne 1 ]; then
  printf '\n'
  fail "The service did not answer on port $PORT. Check: journalctl -u $SERVICE -n 80"
fi

ip="$(hostname -I 2>/dev/null | awk '{print $1}')"
printf '\n'
say "PlutoWiki is running"
cat <<SUMMARY

  Open          http://${ip:-localhost}:$PORT
  Finish setup  create the admin account in the browser
  Data          $DATA_DIR (pages, history, uploads, accounts, settings, API tokens)
  Config        $ENV_FILE (AUTH_URL, AUTH_SECRET, SETUP_TOKEN)
  Service       systemctl status|restart|stop $SERVICE
  Logs          journalctl -u $SERVICE -f
  Update        Settings → Updates in the browser, or sudo bash $APP_DIR/update.sh
  Backup        tar czf wiki-backup.tar.gz -C $(dirname "$DATA_DIR") $(basename "$DATA_DIR")

SUMMARY
