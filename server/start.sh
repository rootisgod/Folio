#!/bin/sh
set -eu
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Install Node.js 24 or 26 LTS from https://nodejs.org and try again." >&2
  exit 1
fi
exec node server.js
