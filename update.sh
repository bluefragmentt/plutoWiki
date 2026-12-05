#!/usr/bin/env bash
#
# Update an installed PlutoWiki in place: fetch, rebuild, restart.
#
# Data is never touched. Pages, history, uploads, accounts, settings and API
# tokens stay in DATA_DIR, and the configuration stays in the env file. Only
# the program directory is changed.
#
#   sudo bash /opt/plutowiki/app/update.sh
#   sudo bash update.sh --check
#   sudo bash update.sh --rollback
#
# Options:
#   --branch NAME   Branch to follow (default: main)
#   --check         Report the running and available commit, change nothing
#   --rollback      Rebuild the commit that ran before the last update
#   -h, --help      Show this help

set -euo pipefail

APP_DIR="${PLUTO_WIKI_APP:-/opt/plutowiki/app}"
SERVICE="${PLUTO_WIKI_SERVICE:-pluto-wiki}"
SERVICE_USER="${PLUTO_WIKI_USER:-plutowiki}"
PORT="${PLUTO_WIKI_PORT:-3000}"
BRANCH="main"
CHECK=0
ROLLBACK=0
TARGET=""
CURRENT=""
CURRENT_VERSION=""
STATE_FILE="$APP_DIR/.update-previous"

say() { printf '\033[1;34m[update]\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[update]\033[0m %s\n' "$*"; }
fail() {
  printf '\033[1;31m[update]\033[0m %s\n' "$*" >&2
  exit 1
}

usage() {
  cat <<'USAGE'
Update an installed PlutoWiki in place: fetch, rebuild, restart.

Data is never touched. Pages, history, uploads, accounts, settings and API
tokens stay in the data directory, and the configuration stays in the env file.

  sudo bash /opt/plutowiki/app/update.sh
  sudo bash update.sh --check
  sudo bash update.sh --rollback

Options:
  --branch NAME   Branch to follow (default: main)
  --check         Report the running and available commit, change nothing
  --rollback      Rebuild the commit that ran before the last update
  -h, --help      Show this help
USAGE
}

parse_args() {
  while [ $# -gt 0 ]; do
    case "$1" in
      --branch)
        [ $# -ge 2 ] || fail "--branch needs a name"
        BRANCH="$2"
        shift 2
        ;;
      --check)
        CHECK=1
        shift
        ;;
      --rollback)
        ROLLBACK=1
        shift
        ;;
      -h | --help)
        usage
        exit 0
        ;;
      *)
        fail "Unknown option: $1 (use --help)"
        ;;
    esac
  done
  if [ "$CHECK" -eq 1 ] && [ "$ROLLBACK" -eq 1 ]; then
    fail "Use either --check or --rollback, not both."
  fi
}

app_version() {
  if [ -f "$APP_DIR/package.json" ]; then
    awk -F'"' '/"version"/ { print $4; exit }' "$APP_DIR/package.json"
  else
    printf '?'
  fi
}

target_version() {
  git -C "$APP_DIR" cat-file -p "$TARGET:package.json" 2>/dev/null |
    awk -F'"' '/"version"/ { print $4; exit }'
}

short_commit() {
  git -C "$APP_DIR" rev-parse --short "$1" 2>/dev/null || printf '?'
}

wait_for_health() {
  local ready=0
  for _ in $(seq 1 60); do
    if curl -fsS "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then
      ready=1
      break
    fi
    sleep 2
  done
  if [ "$ready" -ne 1 ]; then
    journalctl -u "$SERVICE" -n 40 --no-pager 2>/dev/null || true
    fail "The service did not answer on http://127.0.0.1:$PORT/api/health. Roll back with: sudo bash $0 --rollback"
  fi
}

build() {
  local install_dir
  install_dir="$(dirname "$APP_DIR")"
  id -u "$SERVICE_USER" >/dev/null 2>&1 ||
    fail "The service user $SERVICE_USER does not exist. Run install.sh first."
  chown -R "$SERVICE_USER:$SERVICE_USER" "$install_dir"
  say "Installing dependencies and building (this takes a few minutes)"
  if ! su -s /bin/bash "$SERVICE_USER" -c "cd '$APP_DIR' && npm ci --no-audit --no-fund && npm run build"; then
    fail "The build failed, so the service was not restarted. Roll back with: sudo bash $0 --rollback"
  fi
}

main() {
  parse_args "$@"

  [ "$(id -u)" -eq 0 ] || fail "Run this as root, for example: sudo bash $0"
  command -v systemctl >/dev/null 2>&1 || fail "systemd is required."
  systemctl cat "$SERVICE" >/dev/null 2>&1 ||
    fail "$SERVICE is not installed. Run install.sh to install PlutoWiki first."
  [ -d "$APP_DIR/.git" ] ||
    fail "$APP_DIR is not a git checkout. Reinstall with install.sh, or update your own checkout and run install.sh from it."

  CURRENT="$(git -C "$APP_DIR" rev-parse HEAD)"
  CURRENT_VERSION="$(app_version)"

  if [ "$ROLLBACK" -eq 1 ]; then
    [ -f "$STATE_FILE" ] || fail "No previous commit is recorded in $STATE_FILE."
    TARGET="$(cat "$STATE_FILE")"
    git -C "$APP_DIR" cat-file -e "$TARGET^{commit}" 2>/dev/null ||
      fail "The previous commit $TARGET is no longer in this checkout. Run install.sh to reinstall the current code."
    if [ "$TARGET" = "$CURRENT" ]; then
      say "Already on commit $(short_commit "$TARGET") (v$CURRENT_VERSION)."
      exit 0
    fi
    say "Rolling back v$CURRENT_VERSION ($(short_commit "$CURRENT")) to $(short_commit "$TARGET")"
  else
    say "Fetching origin/$BRANCH"
    if ! git -C "$APP_DIR" fetch --depth 1 origin "$BRANCH"; then
      fail "Could not fetch origin/$BRANCH. Check the remote: git -C $APP_DIR remote -v"
    fi
    TARGET="$(git -C "$APP_DIR" rev-parse FETCH_HEAD)"

    if [ "$CHECK" -eq 1 ]; then
      if [ "$TARGET" = "$CURRENT" ]; then
        say "Up to date: v$CURRENT_VERSION ($(short_commit "$CURRENT"))"
      else
        say "Update available: v$CURRENT_VERSION ($(short_commit "$CURRENT")) -> v$(target_version) ($(short_commit "$TARGET"))"
      fi
      exit 0
    fi

    if [ "$TARGET" = "$CURRENT" ]; then
      say "Already up to date: v$CURRENT_VERSION ($(short_commit "$CURRENT"))"
      exit 0
    fi

    say "Updating v$CURRENT_VERSION ($(short_commit "$CURRENT")) -> v$(target_version) ($(short_commit "$TARGET"))"
    printf '%s\n' "$CURRENT" >"$STATE_FILE"
  fi

  git -C "$APP_DIR" reset --hard "$TARGET" >/dev/null
  build

  say "Restarting $SERVICE"
  systemctl restart "$SERVICE"
  wait_for_health

  printf '\n'
  say "Updated to v$(app_version) ($(short_commit HEAD))"
  warn "Previous commit: $(short_commit "$CURRENT") — roll back with: sudo bash $0 --rollback"
}

if [ "${BASH_SOURCE[0]:-}" = "$0" ]; then
  main "$@"
fi
