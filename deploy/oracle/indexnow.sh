#!/usr/bin/env bash
# Tells Bing and the other IndexNow engines which public pages changed, so they don't wait for a crawl.
# Run by update.sh after the site is back. Compares the sitemap's lastmod dates with the last run and
# sends only the changed URLs (all of them on the first run). Never fails the update.
set -uo pipefail

KEY="fcbf190ded97da0c4625242f11362834" # public by design: served at /<key>.txt (bizly-frontend/public)
STATE=/var/lib/bizly/indexnow.last
mkdir -p "$(dirname "$STATE")"

# "url lastmod" per page
now=$(curl -fs --max-time 10 http://127.0.0.1:3000/sitemap.xml | tr -d '\n' | sed 's#</url>#\n#g' \
    | sed -n 's#.*<loc>\([^<]*\)</loc>.*<lastmod>\([^<]*\)</lastmod>.*#\1 \2#p' | sort) || true
[ -n "$now" ] || { echo "indexnow: no sitemap, skipped"; exit 0; }

changed=$(comm -23 <(echo "$now") <(sort "$STATE" 2>/dev/null) | cut -d' ' -f1)
[ -n "$changed" ] || { echo "indexnow: nothing changed"; exit 0; }

host=$(echo "$changed" | head -1 | sed 's#^https\?://\([^/]*\).*#\1#')
# the site must be publicly on that host, or the engines can't read the key file
case "$host" in localhost*|127.*) echo "indexnow: local SITE_URL, skipped"; exit 0 ;; esac
urls=$(echo "$changed" | sed 's/.*/"&"/' | paste -sd, -)
body="{\"host\":\"$host\",\"key\":\"$KEY\",\"keyLocation\":\"https://$host/$KEY.txt\",\"urlList\":[$urls]}"

code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 -H 'Content-Type: application/json; charset=utf-8' \
    --data "$body" https://api.indexnow.org/indexnow) || code=000
# 200 ok, 202 accepted (key still being checked)
if [ "$code" = 200 ] || [ "$code" = 202 ]; then
    echo "$now" > "$STATE"
    echo "indexnow: sent $(echo "$changed" | wc -l) page(s)"
else
    echo "indexnow: answered $code, will retry on the next update"
fi
exit 0
