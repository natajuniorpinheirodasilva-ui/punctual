#!/usr/bin/env bash
# Pulls main, rebuilds and restarts. The API applies new migrations when it starts.
#   sudo bash /opt/bizly/app/deploy/oracle/update.sh [commit]
# With a commit (a full hash already in main), updates only up to it: pull-deploy.sh sends the tested one.
set -euo pipefail

[ "$(id -u)" = 0 ] || { echo "run as root (sudo)"; exit 1; }
APP_DIR="/opt/bizly/app"
TARGET="${1:-origin/main}"
[[ "$TARGET" = origin/main || "$TARGET" =~ ^[0-9a-f]{40}$ ]] || { echo "invalid commit"; exit 1; }

# one update at a time
exec 9>/run/lock/bizly-update.lock
flock -n 9 || { echo "another update is running"; exit 1; }

git_app() { sudo -u bizly -H git -C "$APP_DIR" "$@"; }
git_app fetch -q origin main
git_app merge-base --is-ancestor "$TARGET" origin/main || { echo "commit is not in main"; exit 1; }

# a backup before migrations touch the database
systemctl start bizly-backup.service

git_app merge --ff-only "$TARGET"
bash "$APP_DIR/deploy/oracle/build.sh"
systemctl restart bizly-api
systemctl restart bizly-web

# fail loudly if it did not come back
for _ in $(seq 1 30); do
    if curl -fs -o /dev/null http://127.0.0.1:8080/health && curl -fs -o /dev/null http://127.0.0.1:3000/login; then
        mkdir -p /var/lib/bizly-deploy && git_app rev-parse HEAD > /var/lib/bizly-deploy/deployed # read by pull-deploy.sh
        echo "updated to $(git_app log -1 --format='%h %s')"
        bash "$APP_DIR/deploy/oracle/indexnow.sh" # tell search engines what changed; never fails the update
        exit 0
    fi
    sleep 1
done
echo "the site did not come back after the update"
systemctl --no-pager --lines=20 status bizly-api bizly-web || true
exit 1
