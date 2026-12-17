#!/usr/bin/env bash
# One-time, as root: makes a Hestia web domain pass its requests to cp's
# Node server on 127.0.0.1:<port> instead of Apache.
#
#   sudo bash hestia-proxy-template.sh <hestia-user> <domain> [port]
#   e.g. sudo bash hestia-proxy-template.sh admin classroom.techmawu.com 3100
#
# It copies Hestia's own default nginx proxy template, so it matches this
# server's Hestia version, and changes only where requests go. Everything
# else in the template (SSL, Let's Encrypt renewal, logs) stays as it was.
set -euo pipefail

USER_NAME="${1:?Usage: hestia-proxy-template.sh <hestia-user> <domain> [port]}"
DOMAIN="${2:?Usage: hestia-proxy-template.sh <hestia-user> <domain> [port]}"
PORT="${3:-3100}"
NAME="katon-classroom-$PORT"
DIR=/usr/local/hestia/data/templates/web/nginx

[ "$(id -u)" = "0" ] || { echo "Run this as root (sudo)."; exit 1; }
[ -f "$DIR/default.tpl" ] && [ -f "$DIR/default.stpl" ] || { echo "No Hestia nginx proxy templates in $DIR. Is nginx a proxy in front of Apache on this server?"; exit 1; }

for ext in tpl stpl; do
  sed -E "s#^([[:space:]]*)proxy_pass[[:space:]]+https?://%ip%:%web_(ssl_)?port%;#\1proxy_pass http://127.0.0.1:$PORT;\n\1proxy_set_header Host \$host;\n\1proxy_set_header X-Real-IP \$remote_addr;\n\1proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;\n\1proxy_set_header X-Forwarded-Proto \$scheme;#" \
    "$DIR/default.$ext" > "$DIR/$NAME.$ext"
  if ! grep -q "proxy_pass http://127.0.0.1:$PORT;" "$DIR/$NAME.$ext"; then
    rm -f "$DIR/$NAME.$ext"
    echo "Couldn't find the proxy_pass lines in $DIR/default.$ext; nothing was changed."
    exit 1
  fi
done

/usr/local/hestia/bin/v-change-web-domain-proxy-tpl "$USER_NAME" "$DOMAIN" "$NAME"
echo "$DOMAIN now passes requests to 127.0.0.1:$PORT (proxy template $NAME)."
