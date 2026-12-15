#!/usr/bin/env bash
# Builds the API and the Next.js app next to the running ones, then puts them in place; the caller restarts the services.
# The site runs from /opt/bizly/web/current, a link to slot "a" or "b": each build goes to the slot not in use, so
# visitors never hit half-replaced files, and a failed build changes nothing. Called by setup.sh and update.sh.
set -euo pipefail

APP_DIR="/opt/bizly/app"
BIN_DIR="/opt/bizly/bin"
WEB_DIR="/opt/bizly/web"
UNIT_DIR="/etc/systemd/system"

slot=a
[ "$(basename "$(readlink "$WEB_DIR/current" 2>/dev/null || true)")" != a ] || slot=b

sudo -u bizly -H env APP_DIR="$APP_DIR" BIN_DIR="$BIN_DIR" WEB_DIR="$WEB_DIR" SLOT="$WEB_DIR/$slot" bash -l <<'BUILD'
set -euo pipefail
export PATH=/usr/local/go/bin:$PATH
mkdir -p "$BIN_DIR" "$WEB_DIR"
cd "$APP_DIR/bizly-api"
CGO_ENABLED=0 go build -trimpath -o "$BIN_DIR/bizly-api.new" ./cmd/api

# a clean copy of the committed frontend, plus the site settings that live only on the server
rm -rf "${SLOT:?}"
mkdir -p "$SLOT"
git -C "$APP_DIR" archive HEAD:bizly-frontend | tar -x -C "$SLOT"
[ ! -f "$APP_DIR/bizly-frontend/.env.production.local" ] || cp -p "$APP_DIR/bizly-frontend/.env.production.local" "$SLOT/"
cd "$SLOT"
npm ci --no-audit --no-fund </dev/null
# the /api rewrite target is fixed at build time: the API on this machine
API_URL=http://127.0.0.1:8080 NEXT_TELEMETRY_DISABLED=1 npm run build </dev/null

# everything built: switch (renames, so there is no moment without a version)
mv -f "$BIN_DIR/bizly-api.new" "$BIN_DIR/bizly-api"
ln -sfn "$SLOT" "$WEB_DIR/current.new"
mv -fT "$WEB_DIR/current.new" "$WEB_DIR/current"
BUILD

# the web service file comes with the code: install it when it changes
if ! cmp -s "$APP_DIR/deploy/oracle/bizly-web.service" "$UNIT_DIR/bizly-web.service"; then
    install -m 644 "$APP_DIR/deploy/oracle/bizly-web.service" "$UNIT_DIR/bizly-web.service"
    systemctl daemon-reload
fi
