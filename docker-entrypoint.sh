#!/bin/sh
set -e

DATA_DIR="${DATA_DIR:-/data}"
mkdir -p "$DATA_DIR/pages" "$DATA_DIR/uploads/branding" "$DATA_DIR/uploads/pages" "$DATA_DIR/config"

if [ "$(id -u)" = "0" ]; then
  chown -R nextjs:nodejs "$DATA_DIR" 2>/dev/null || true
  exec su-exec nextjs:nodejs node server.js
fi

exec node server.js
