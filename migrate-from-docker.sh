#!/usr/bin/env bash
#
# Move an existing Docker PlutoWiki install onto this host.
#
# The script stops the container, copies its data out, installs the host
# service when it is not there yet, restores the pages/history/uploads/users/
# settings/API tokens, carries AUTH_URL and AUTH_SECRET across, and starts the
# service on the same port. Existing host data is backed up first.
#
#   sudo bash migrate-from-docker.sh
#   sudo bash migrate-from-docker.sh --archive ~/pluto-data.tar.gz
#   sudo bash migrate-from-docker.sh --from /srv/plutoWiki/data
#
# Options:
#   --from DIR          Use an existing data directory instead of a container
#   --archive FILE      Use a tar.gz made from a Docker data directory
#   --container NAME    Container to copy from (default: pluto-wiki)
#   --data DIR          Target data directory (default: /var/lib/plutowiki)
#   --env FILE          Target env file (default: /etc/pluto-wiki.env)
#   --port PORT         Port for the new service (default: 3000)
#   --keep-container    Stop the container but leave it in place
#   --no-install        Fail instead of running install.sh when the service is missing
#   --force             Replace a host install that already has an account
#   --dry-run           Show what would happen and change nothing
#   -y, --yes           Do not ask for confirmation
#   -h, --help          Show this help

set -euo pipefail

SCRIPT_DIR=""
if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "${BASH_SOURCE[0]}" ]; then
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
fi

SERVICE="pluto-wiki"
CONTAINER="${PLUTO_WIKI_CONTAINER:-pluto-wiki}"
SOURCE_DIR=""
ARCHIVE=""
DATA_DIR="${PLUTO_WIKI_DATA:-/var/lib/plutowiki}"
ENV_FILE="${PLUTO_WIKI_ENV:-/etc/pluto-wiki.env}"
PORT="${PLUTO_WIKI_PORT:-3000}"
CONTAINER_DATA="/data"
KEEP_CONTAINER=0
ASSUME_YES=0
FORCE=0
NO_INSTALL=0
DRY_RUN=0
WORK=""
BACKUP=""
ORIGIN=""
OLD_DATA_PATH=""
AUTH_URL_VALUE=""
AUTH_SECRET_VALUE=""
SETUP_TOKEN_SEEN=0

say() { printf '\033[1;34m[migrate]\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[migrate]\033[0m %s\n' "$*"; }
fail() {
  printf '\033[1;31m[migrate]\033[0m %s\n' "$*" >&2
  exit 1
}

usage() {
  cat <<'USAGE'
Move an existing Docker PlutoWiki install onto this host.

The script stops the container, copies its data out, installs the host
service when it is not there yet, restores the pages/history/uploads/users/
settings/API tokens, carries AUTH_URL and AUTH_SECRET across, and starts the
service on the same port. Existing host data is backed up first.

  sudo bash migrate-from-docker.sh
  sudo bash migrate-from-docker.sh --archive ~/pluto-data.tar.gz
  sudo bash migrate-from-docker.sh --from /srv/plutoWiki/data

Options:
  --from DIR          Use an existing data directory instead of a container
  --archive FILE      Use a tar.gz made from a Docker data directory
  --container NAME    Container to copy from (default: pluto-wiki)
  --data DIR          Target data directory (default: /var/lib/plutowiki)
  --env FILE          Target env file (default: /etc/pluto-wiki.env)
  --port PORT         Port for the new service (default: 3000)
  --keep-container    Stop the container but leave it in place
  --no-install        Fail instead of running install.sh when the service is missing
  --force             Replace a host install that already has an account
  --dry-run           Show what would happen and change nothing
  -y, --yes           Do not ask for confirmation
  -h, --help          Show this help
USAGE
}

cleanup() {
  if [ -n "$WORK" ] && [ -d "$WORK" ]; then
    rm -rf "$WORK"
  fi
}

on_error() {
  local code=$?
  printf '\n'
  warn "Migration stopped before finishing (exit $code)."
  if [ -n "$BACKUP" ]; then
    warn "The host data that was there before is in $BACKUP"
  fi
  if [ -n "$OLD_DATA_PATH" ]; then
    warn "The Docker data was not modified: $OLD_DATA_PATH"
  fi
  warn "Service log: journalctl -u $SERVICE -n 60 --no-pager"
  exit "$code"
}

parse_args() {
  while [ $# -gt 0 ]; do
    case "$1" in
      --from)
        [ $# -ge 2 ] || fail "--from needs a directory"
        SOURCE_DIR="$2"
        shift 2
        ;;
      --archive)
        [ $# -ge 2 ] || fail "--archive needs a file"
        ARCHIVE="$2"
        shift 2
        ;;
      --container)
        [ $# -ge 2 ] || fail "--container needs a name"
        CONTAINER="$2"
        shift 2
        ;;
      --data)
        [ $# -ge 2 ] || fail "--data needs a directory"
        DATA_DIR="$2"
        shift 2
        ;;
      --env)
        [ $# -ge 2 ] || fail "--env needs a file"
        ENV_FILE="$2"
        shift 2
        ;;
      --port)
        [ $# -ge 2 ] || fail "--port needs a number"
        PORT="$2"
        shift 2
        ;;
      --keep-container)
        KEEP_CONTAINER=1
        shift
        ;;
      --no-install)
        NO_INSTALL=1
        shift
        ;;
      --force)
        FORCE=1
        shift
        ;;
      --dry-run)
        DRY_RUN=1
        shift
        ;;
      -y | --yes)
        ASSUME_YES=1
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

  case "$PORT" in
    '' | *[!0-9]*) fail "--port must be a number" ;;
  esac
  if [ "$PORT" -lt 1 ] || [ "$PORT" -gt 65535 ]; then
    fail "--port must be between 1 and 65535"
  fi
  if [ -n "$SOURCE_DIR" ] && [ -n "$ARCHIVE" ]; then
    fail "Use either --from or --archive, not both."
  fi
}

have_systemd() {
  command -v systemctl >/dev/null 2>&1
}

service_installed() {
  have_systemd && systemctl cat "$SERVICE" >/dev/null 2>&1
}

have_container() {
  command -v docker >/dev/null 2>&1 &&
    docker container inspect "$CONTAINER" >/dev/null 2>&1
}

container_env() {
  docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$CONTAINER" 2>/dev/null |
    awk -F= -v key="$1" '$1 == key { sub("^" key "=", ""); print; exit }'
}

container_source_path() {
  local mounts
  mounts="$(docker inspect -f '{{range .Mounts}}{{.Destination}}={{.Source}};{{end}}' "$CONTAINER" 2>/dev/null || true)"
  printf '%s' "$mounts" | tr ';' '\n' |
    awk -F= -v dest="$CONTAINER_DATA" '$1 == dest { print substr($0, length(dest) + 2); exit }'
}

port_busy() {
  if command -v ss >/dev/null 2>&1; then
    ss -ltn "sport = :$PORT" 2>/dev/null | grep -q LISTEN
  elif command -v lsof >/dev/null 2>&1; then
    lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1
  else
    return 1
  fi
}

no_source_message() {
  cat <<MESSAGE
No Docker container named "$CONTAINER" was found, and no source was given.
Use one of:
  --from /srv/plutoWiki/data       an existing data directory (pages/, users.json)
  --archive ~/pluto-data.tar.gz    a backup of that directory
  --container NAME                 a container with a different name
MESSAGE
}

unpack_archive() {
  [ -f "$ARCHIVE" ] || fail "Archive not found: $ARCHIVE"
  say "Reading $ARCHIVE"
  mkdir -p "$WORK/extract"
  tar xzf "$ARCHIVE" -C "$WORK/extract" || fail "Could not unpack $ARCHIVE"

  # Accept both a bare data directory and an archive with a data/ prefix.
  if [ -d "$WORK/extract/pages" ] || [ -f "$WORK/extract/users.json" ]; then
    SOURCE_DIR="$WORK/extract"
  elif [ -d "$WORK/extract/data/pages" ] || [ -f "$WORK/extract/data/users.json" ]; then
    SOURCE_DIR="$WORK/extract/data"
  else
    fail "The archive has no pages/ directory or users.json; it does not look like PlutoWiki data."
  fi
  ORIGIN="archive $ARCHIVE"
}

resolve_source() {
  if [ -n "$ARCHIVE" ]; then
    unpack_archive
    return 0
  fi

  if [ -n "$SOURCE_DIR" ]; then
    SOURCE_DIR="$(cd "$SOURCE_DIR" && pwd -P)" ||
      fail "Cannot read the directory $SOURCE_DIR"
    ORIGIN="directory $SOURCE_DIR"
    return 0
  fi

  have_container || fail "$(no_source_message)"

  ORIGIN="container $CONTAINER"
  CONTAINER_DATA="$(container_env DATA_DIR)"
  CONTAINER_DATA="${CONTAINER_DATA:-/data}"
  AUTH_URL_VALUE="$(container_env AUTH_URL)"
  AUTH_SECRET_VALUE="$(container_env AUTH_SECRET)"
  if [ -n "$(container_env SETUP_TOKEN)" ]; then
    SETUP_TOKEN_SEEN=1
  fi
}

validate_source() {
  [ -n "$SOURCE_DIR" ] || return 0
  if [ ! -d "$SOURCE_DIR/pages" ] && [ ! -f "$SOURCE_DIR/users.json" ]; then
    fail "$SOURCE_DIR does not look like PlutoWiki data: no pages/ directory and no users.json."
  fi
}

inspect_target() {
  if [ -f "$DATA_DIR/users.json" ] && [ "$FORCE" -ne 1 ]; then
    fail "$DATA_DIR already contains a wiki (users.json). Pass --force to replace it; a backup is taken first."
  fi
  if [ -n "$SOURCE_DIR" ] && [ -d "$DATA_DIR" ]; then
    local source target
    source="$(cd "$SOURCE_DIR" && pwd -P)"
    target="$(cd "$DATA_DIR" && pwd -P)"
    if [ "$source" = "$target" ]; then
      fail "The source and target directories are the same: $source"
    fi
  fi
}

stop_container_if_running() {
  have_container || return 0
  OLD_DATA_PATH="$(container_source_path)"
  if [ "$DRY_RUN" -eq 1 ]; then
    return 0
  fi
  if [ "$(docker inspect -f '{{.State.Running}}' "$CONTAINER" 2>/dev/null || echo false)" = "true" ]; then
    say "Stopping container $CONTAINER"
    docker stop "$CONTAINER" >/dev/null ||
      fail "Could not stop $CONTAINER. Stop it yourself and run this again."
  fi
}

copy_container_data() {
  if [ "$DRY_RUN" -eq 1 ]; then
    return 0
  fi
  mkdir -p "$WORK/source"
  say "Copying $CONTAINER:$CONTAINER_DATA"
  if ! docker cp "$CONTAINER:$CONTAINER_DATA/." "$WORK/source/"; then
    fail "Could not copy $CONTAINER_DATA out of $CONTAINER."
  fi
  SOURCE_DIR="$WORK/source"
}

print_plan() {
  local pages="?"
  if [ -n "$SOURCE_DIR" ]; then
    pages="$(find "$SOURCE_DIR" -name '*.md' -not -path '*/.git/*' 2>/dev/null | wc -l | tr -d ' ')"
  fi
  say "Source       $ORIGIN"
  if [ -n "$SOURCE_DIR" ]; then
    say "Pages        $pages"
  fi
  say "Target       $DATA_DIR"
  say "Config       $ENV_FILE"
  say "Port         $PORT"
  if service_installed; then
    say "Service      already installed; it is restarted"
  else
    say "Service      install.sh creates pluto-wiki.service"
  fi
  if have_container; then
    if [ "$KEEP_CONTAINER" -eq 1 ]; then
      say "Container    $CONTAINER is stopped and kept"
    else
      say "Container    $CONTAINER is stopped and removed"
    fi
  fi
  if [ -n "$AUTH_URL_VALUE" ]; then
    say "AUTH_URL     carried over from the container"
  fi
  if [ -n "$AUTH_SECRET_VALUE" ]; then
    say "AUTH_SECRET  carried over from the container"
  fi
  if [ "$SETUP_TOKEN_SEEN" -eq 1 ]; then
    warn "The container also had SETUP_TOKEN. It is not copied: setup is already complete."
  fi
}

confirm() {
  [ "$ASSUME_YES" -eq 1 ] && return 0
  if [ ! -t 0 ] && [ ! -e /dev/tty ]; then
    fail "No terminal to ask for confirmation. Re-run with --yes when you are sure."
  fi
  printf 'Continue with this migration? [y/N] '
  local answer=""
  if [ -e /dev/tty ]; then
    read -r answer < /dev/tty || answer=""
  else
    read -r answer || answer=""
  fi
  case "$answer" in
    y | Y | yes | YES) ;;
    *) fail "Cancelled." ;;
  esac
}

install_service_if_needed() {
  service_installed && return 0
  if [ "$NO_INSTALL" -eq 1 ]; then
    fail "pluto-wiki.service is not installed. Run install.sh first, or drop --no-install."
  fi

  local installer="$SCRIPT_DIR/install.sh"
  if [ ! -f "$installer" ]; then
    installer="$WORK/install.sh"
    say "Downloading install.sh"
    if ! curl -fsSL "https://raw.githubusercontent.com/bluefragmentt/plutoWiki/main/install.sh" -o "$installer"; then
      fail "Could not download install.sh. Run this script from a PlutoWiki checkout so its install.sh is used."
    fi
  fi

  say "Installing PlutoWiki (builds the app; this takes a few minutes)"
  PLUTO_WIKI_DATA="$DATA_DIR" PLUTO_WIKI_ENV="$ENV_FILE" PLUTO_WIKI_PORT="$PORT" \
    bash "$installer"
}

backup_existing_data() {
  [ -d "$DATA_DIR" ] || return 0
  if [ -z "$(find "$DATA_DIR" -mindepth 1 -maxdepth 1 -print -quit 2>/dev/null)" ]; then
    return 0
  fi
  BACKUP="$(dirname "$DATA_DIR")/$(basename "$DATA_DIR").pre-docker-$(date +%Y%m%d-%H%M%S).tar.gz"
  say "Backing up the current data to $BACKUP"
  tar czf "$BACKUP" -C "$(dirname "$DATA_DIR")" "$(basename "$DATA_DIR")"
}

restore_data() {
  say "Restoring data into $DATA_DIR"
  mkdir -p "$DATA_DIR"
  find "$DATA_DIR" -mindepth 1 -maxdepth 1 -exec rm -rf {} +
  cp -a "$SOURCE_DIR/." "$DATA_DIR/"

  local service_user
  service_user="$(systemctl show -p User --value "$SERVICE" 2>/dev/null | tr -d '[:space:]')"
  service_user="${service_user:-plutowiki}"
  id -u "$service_user" >/dev/null 2>&1 ||
    fail "The service user $service_user does not exist."
  chown -R "$service_user:$service_user" "$DATA_DIR"
  chmod 750 "$DATA_DIR"
}

set_env() {
  local key="$1" value="$2" current tmp
  [ -n "$value" ] || return 0

  current="$(awk -F= -v key="$key" '$1 == key { print substr($0, length(key) + 2); exit }' "$ENV_FILE")"
  if [ -n "$current" ]; then
    if [ "$current" != "$value" ]; then
      warn "$ENV_FILE already sets $key; keeping the existing value."
    fi
    return 0
  fi

  tmp="$(mktemp)"
  KEY="$key" VALUE="$value" awk '
    BEGIN { key = ENVIRON["KEY"]; value = ENVIRON["VALUE"] }
    $0 ~ "^#?[[:space:]]*" key "=" { next }
    { print }
    END { print key "=" value }
  ' "$ENV_FILE" >"$tmp"
  cat "$tmp" >"$ENV_FILE"
  rm -f "$tmp"
}

carry_environment() {
  [ -n "$AUTH_URL_VALUE$AUTH_SECRET_VALUE" ] || return 0
  touch "$ENV_FILE"
  chmod 600 "$ENV_FILE"
  set_env AUTH_URL "$AUTH_URL_VALUE"
  set_env AUTH_SECRET "$AUTH_SECRET_VALUE"
}

start_service() {
  say "Starting $SERVICE"
  systemctl start "$SERVICE"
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
    fail "The service did not answer on http://127.0.0.1:$PORT/api/health."
  fi
}

remove_container() {
  [ "$KEEP_CONTAINER" -eq 1 ] && return 0
  have_container || return 0
  if docker rm "$CONTAINER" >/dev/null 2>&1; then
    say "Removed the container $CONTAINER"
  else
    warn "Could not remove $CONTAINER. Remove it later with: docker rm $CONTAINER"
  fi
}

summary() {
  local ip
  ip="$(hostname -I 2>/dev/null | awk '{print $1}')"
  printf '\n'
  say "Migration complete"
  printf '  Open          http://%s:%s\n' "${ip:-localhost}" "$PORT"
  printf '  Data          %s\n' "$DATA_DIR"
  printf '  Config        %s\n' "$ENV_FILE"
  printf '  Service       systemctl status %s\n' "$SERVICE"
  if [ -n "$BACKUP" ]; then
    printf '  Backup        %s\n' "$BACKUP"
  fi
  if [ -n "$OLD_DATA_PATH" ]; then
    printf '  Old data      %s\n' "$OLD_DATA_PATH"
  fi
  printf '\n'
  say "Sign in with the account you already had."
  say "Keep the backup and the old Docker data until pages, images and settings look right."
}

main() {
  parse_args "$@"

  if [ "$DRY_RUN" -eq 0 ]; then
    [ "$(id -u)" -eq 0 ] || fail "Run this as root, for example: sudo bash $0"
    have_systemd || fail "systemd is required. Run this on the host that will serve the wiki."
  fi

  WORK="$(mktemp -d)"
  trap cleanup EXIT
  trap on_error ERR

  resolve_source
  validate_source
  inspect_target

  print_plan
  if [ "$DRY_RUN" -eq 1 ]; then
    say "Dry run: nothing was changed."
    exit 0
  fi
  confirm

  stop_container_if_running

  if [ -z "$SOURCE_DIR" ]; then
    copy_container_data
    validate_source
  fi

  if port_busy; then
    fail "Port $PORT is still in use. Stop that process or pass --port."
  fi

  install_service_if_needed

  say "Stopping $SERVICE to restore data"
  systemctl stop "$SERVICE" 2>/dev/null || true

  backup_existing_data
  restore_data
  carry_environment
  start_service
  remove_container
  summary
}

if [ "${BASH_SOURCE[0]:-}" = "$0" ]; then
  main "$@"
fi
