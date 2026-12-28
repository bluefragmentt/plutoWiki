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
#   sudo bash update.sh --source ~/plutoWiki
#
# Options:
#   --branch NAME   Branch to follow (default: main)
#   --source DIR    Copy the code from a checkout instead of fetching
#   --check         Report the running and available version, change nothing
#   --rollback      Rebuild the commit that ran before the last update
#   -h, --help      Show this help

set -euo pipefail

APP_DIR="${PLUTO_WIKI_APP:-/opt/plutowiki/app}"
SERVICE="${PLUTO_WIKI_SERVICE:-pluto-wiki}"
SERVICE_USER="${PLUTO_WIKI_USER:-plutowiki}"
PORT="${PLUTO_WIKI_PORT:-3000}"
REPO_URL="${PLUTO_WIKI_REPO:-https://github.com/bluefragmentt/plutoWiki.git}"
BRANCH="main"
CHECK=0
ROLLBACK=0
SOURCE_DIR=""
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

# The app directory belongs to the service user, so root has to be told it is
# safe; otherwise git refuses to run in it (dubious ownership).
git_app() {
  local real
  real="$(cd "$APP_DIR" 2>/dev/null && pwd -P || printf '%s' "$APP_DIR")"
  git -c safe.directory="$real" -C "$APP_DIR" "$@"
}

usage() {
  cat <<'USAGE'
Update an installed PlutoWiki in place: fetch, rebuild, restart.

Data is never touched. Pages, history, uploads, accounts, settings and API
tokens stay in the data directory, and the configuration stays in the env file.

  sudo bash /opt/plutowiki/app/update.sh
  sudo bash update.sh --check
  sudo bash update.sh --rollback
  sudo bash update.sh --source ~/plutoWiki

Options:
  --branch NAME   Branch to follow (default: main)
  --source DIR    Copy the code from a checkout instead of fetching
  --check         Report the running and available version, change nothing
  --rollback      Rebuild the commit that ran before the last update
  -h, --help      Show this help

When the app directory has no git checkout (it was copied from one), the first
run attaches a checkout from https://github.com/bluefragmentt/plutoWiki. To copy
the code from a local checkout instead, use --source DIR.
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
      --source)
        [ $# -ge 2 ] || fail "--source needs a directory"
        SOURCE_DIR="$2"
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
  if [ -n "$SOURCE_DIR" ] && [ "$ROLLBACK" -eq 1 ]; then
    fail "--rollback needs a git checkout; it cannot be used with --source."
  fi
}

package_version() {
  local file="$1/package.json"
  if [ -f "$file" ]; then
    awk -F'"' '/"version"/ { print $4; exit }' "$file"
  else
    printf '?'
  fi
}

short_commit() {
  git_app rev-parse --short "$1" 2>/dev/null || printf '?'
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
    if [ -f "$STATE_FILE" ]; then
      fail "The build failed, so the service was not restarted. Roll back with: sudo bash $0 --rollback"
    fi
    fail "The build failed, so the service was not restarted. Fix the error above and run this again."
  fi
}

service_data_dir() {
  local dir
  dir="$(systemctl show -p Environment "$SERVICE" 2>/dev/null |
    sed -n 's/^Environment=//p' | tr ' ' '\n' |
    sed -n 's/^DATA_DIR=//p' | head -n 1)"
  printf '%s' "${dir:-/var/lib/plutowiki}"
}

install_updater() {
  local script="$APP_DIR/deploy/install-updater.sh"
  [ -f "$script" ] || return 0
  say "Installing the web updater"
  PLUTO_WIKI_APP="$APP_DIR" PLUTO_WIKI_DATA="$(service_data_dir)" \
    PLUTO_WIKI_SERVICE="$SERVICE" PLUTO_WIKI_USER="$SERVICE_USER" \
    PLUTO_WIKI_PORT="$PORT" bash "$script" ||
    warn "Could not install the web updater; terminal updates still work."
}

finish() {
  install_updater
  say "Restarting $SERVICE"
  systemctl restart "$SERVICE"
  wait_for_health
  printf '\n'
  say "Now running v$(package_version "$APP_DIR")"
  if [ -n "$CURRENT" ]; then
    warn "Previous commit: $(short_commit "$CURRENT") — roll back with: sudo bash $0 --rollback"
  fi
}

attach_checkout() {
  say "Attaching a git checkout in $APP_DIR from $REPO_URL"
  git_app init -q 2>/dev/null || fail "Could not initialise a git checkout in $APP_DIR."
  if git_app remote get-url origin >/dev/null 2>&1; then
    git_app remote set-url origin "$REPO_URL"
  else
    git_app remote add origin "$REPO_URL" || fail "Could not add origin $REPO_URL to $APP_DIR/.git."
  fi
  if ! git_app fetch --depth 1 origin "$BRANCH"; then
    fail "Could not fetch origin/$BRANCH. Check the network and the remote (git -C $APP_DIR remote -v), set PLUTO_WIKI_REPO to another clone URL, or copy a checkout with --source DIR."
  fi
  TARGET="$(git_app rev-parse FETCH_HEAD)"
}

sync_from_source() {
  local source="$1"
  [ -d "$source" ] || fail "Source directory not found: $source"
  source="$(cd "$source" && pwd -P)"
  [ -f "$source/package.json" ] || fail "$source does not look like a PlutoWiki checkout."
  if [ "$source" = "$(cd "$APP_DIR" && pwd -P)" ]; then
    fail "The source and the app directory are the same: $source"
  fi

  if [ "$CHECK" -eq 1 ]; then
    say "Installed: v$(package_version "$APP_DIR")  Checkout: v$(package_version "$source")  ($source)"
    exit 0
  fi

  say "Copying $source into $APP_DIR"
  # Drop the previous code, keep dependencies and the build cache for a faster
  # rebuild. The data directory lives elsewhere and is not involved.
  find "$APP_DIR" -mindepth 1 -maxdepth 1 \
    ! -name node_modules ! -name .next -exec rm -rf {} +
  (cd "$source" && tar --exclude=./node_modules --exclude=./.next \
    --exclude=./data --exclude=./.git -cf - .) | (cd "$APP_DIR" && tar -xf -)
}

main() {
  parse_args "$@"

  [ "$(id -u)" -eq 0 ] || fail "Run this as root, for example: sudo bash $0"
  command -v systemctl >/dev/null 2>&1 || fail "systemd is required."
  systemctl cat "$SERVICE" >/dev/null 2>&1 ||
    fail "$SERVICE is not installed. Run install.sh to install PlutoWiki first."
  [ -d "$APP_DIR" ] || fail "No app directory at $APP_DIR. Run install.sh first."

  CURRENT_VERSION="$(package_version "$APP_DIR")"

  if [ -n "$SOURCE_DIR" ]; then
    sync_from_source "$SOURCE_DIR"
    build
    finish
    exit 0
  fi

  if [ -d "$APP_DIR/.git" ]; then
    # --verify keeps an empty repository from reporting "HEAD" as the revision.
    CURRENT="$(git_app rev-parse --verify --quiet HEAD 2>/dev/null || true)"
  fi

  if [ "$ROLLBACK" -eq 1 ]; then
    [ -f "$STATE_FILE" ] || fail "No previous commit is recorded in $STATE_FILE."
    TARGET="$(cat "$STATE_FILE")"
    git_app cat-file -e "$TARGET^{commit}" 2>/dev/null ||
      fail "The previous commit $TARGET is no longer in this checkout. Run install.sh to reinstall the current code."
    if [ "$TARGET" = "$CURRENT" ]; then
      say "Already on commit $(short_commit "$TARGET") (v$CURRENT_VERSION)."
      install_updater
      exit 0
    fi
    say "Rolling back v$CURRENT_VERSION ($(short_commit "$CURRENT")) to $(short_commit "$TARGET")"
  elif [ "$CHECK" -eq 1 ]; then
    if [ -z "$CURRENT" ]; then
      say "v$CURRENT_VERSION is installed from a copy, not a git checkout."
      say "Run update.sh to attach a checkout, or update.sh --source DIR to copy one."
      exit 0
    fi
    say "Fetching origin/$BRANCH"
    git_app fetch --depth 1 origin "$BRANCH" ||
      fail "Could not fetch origin/$BRANCH. Check the remote: git -C $APP_DIR remote -v"
    TARGET="$(git_app rev-parse FETCH_HEAD)"
    if [ "$TARGET" = "$CURRENT" ]; then
      say "Up to date: v$CURRENT_VERSION ($(short_commit "$CURRENT"))"
    else
      say "Update available: v$CURRENT_VERSION ($(short_commit "$CURRENT")) -> v$(git_app cat-file -p "$TARGET:package.json" 2>/dev/null | awk -F'"' '/"version"/ { print $4; exit }') ($(short_commit "$TARGET"))"
    fi
    exit 0
  else
    if [ -z "$CURRENT" ]; then
      attach_checkout
    else
      say "Fetching origin/$BRANCH"
      git_app fetch --depth 1 origin "$BRANCH" ||
        fail "Could not fetch origin/$BRANCH. Check the remote: git -C $APP_DIR remote -v"
      TARGET="$(git_app rev-parse FETCH_HEAD)"
      if [ "$TARGET" = "$CURRENT" ]; then
        say "Already up to date: v$CURRENT_VERSION ($(short_commit "$CURRENT"))"
        install_updater
        exit 0
      fi
      say "Updating v$CURRENT_VERSION ($(short_commit "$CURRENT")) -> v$(git_app cat-file -p "$TARGET:package.json" 2>/dev/null | awk -F'"' '/"version"/ { print $4; exit }') ($(short_commit "$TARGET"))"
      printf '%s\n' "$CURRENT" >"$STATE_FILE"
    fi
  fi

  git_app reset --hard "$TARGET" >/dev/null
  build
  finish
}

if [ "${BASH_SOURCE[0]:-}" = "$0" ]; then
  main "$@"
fi
