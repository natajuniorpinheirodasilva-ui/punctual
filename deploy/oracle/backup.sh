#!/usr/bin/env bash
# Daily database dump (run by bizly-backup.timer as the postgres user). Keeps the last 14 days here.
# Off-site copy (optional, README.md "Backups"): when /etc/bizly/backup.env sets BACKUP_REMOTE, the dump is
# encrypted with gpg (AES-256, passphrase in /etc/bizly/backup.pass) and sent there with rclone; copies older
# than 30 days are deleted on the remote.
set -euo pipefail

DIR=/var/backups/bizly
FILE="$DIR/bizly-$(date +%Y-%m-%d_%H%M).dump"

pg_dump --format=custom --file="$FILE.tmp" bizly
mv "$FILE.tmp" "$FILE"
find "$DIR" -name 'bizly-*.dump' -mtime +14 -delete
echo "backup: $FILE ($(du -h "$FILE" | cut -f1))"

if [ -n "${BACKUP_REMOTE:-}" ]; then
    ENC="$FILE.gpg"
    gpg --batch --yes --pinentry-mode loopback --passphrase-file /etc/bizly/backup.pass \
        --symmetric --cipher-algo AES256 --output "$ENC" "$FILE"
    rclone copyto "$ENC" "$BACKUP_REMOTE/$(basename "$ENC")"
    rm -f "$ENC"
    rclone delete --min-age 30d "$BACKUP_REMOTE"
    echo "backup: copied off-site to $BACKUP_REMOTE"
fi
