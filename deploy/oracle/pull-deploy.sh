#!/usr/bin/env bash
# Run every 5 minutes by bizly-deploy.timer: if GitHub's Deploy workflow passed for a commit newer than the one running,
# updates to it. The server asks GitHub, never the other way around (GitHub's machines often could not reach port 22).
# A failed update is tried 3 times, then left alone until a new commit. Installed in /usr/local/sbin (README.md).
set -euo pipefail

APP_DIR="/opt/bizly/app"
STATE_DIR="/var/lib/bizly-deploy"
REPO="natajuniorpinheirodasilva-ui/punctual"
MAX_TRIES=3

mkdir -p "$STATE_DIR"

# public API, no token: 12 of the 60 requests an hour it allows. No answer: the next run tries again.
runs="$(curl -fsS --max-time 20 "https://api.github.com/repos/$REPO/actions/workflows/deploy.yml/runs?branch=main&status=success&per_page=1")" \
    || { echo "GitHub did not answer"; exit 0; }
target="$(printf '%s' "$runs" | python3 -c 'import json, sys; r = json.load(sys.stdin)["workflow_runs"]; print(r[0]["head_sha"] if r else "")')"
[ -n "$target" ] || exit 0
[[ "$target" =~ ^[0-9a-f]{40}$ ]] || { echo "unexpected commit"; exit 1; }

# update.sh writes "deployed" when the site is back up
deployed="$(cat "$STATE_DIR/deployed" 2>/dev/null || true)"
[ "$target" != "$deployed" ] || exit 0

git_app() { sudo -u bizly -H git -C "$APP_DIR" "$@"; }
git_app fetch -q origin main
# someone already updated by hand to something newer
if [ -n "$deployed" ] && git_app merge-base --is-ancestor "$target" "$deployed"; then exit 0; fi

failed=""; tries=0
[ ! -f "$STATE_DIR/failed" ] || read -r failed tries < "$STATE_DIR/failed"
[ "$failed" = "$target" ] || tries=0
[ "$tries" -lt "$MAX_TRIES" ] || exit 0
tries=$((tries + 1))
echo "$target $tries" > "$STATE_DIR/failed" # before starting, so a crash counts too

echo "updating to $target (try $tries of $MAX_TRIES)"
bash "$APP_DIR/deploy/oracle/update.sh" "$target"
rm -f "$STATE_DIR/failed"
