#!/usr/bin/env bash
# Installs one release of cp on the VPS and (re)starts it under pm2.
#
# CI builds the release (Next.js "standalone" output plus .next/static
# and public/), copies the tarball to the server and runs this script
# there over SSH. Nothing is built on the server.
#
# Inputs (environment):
#   DEPLOY_PATH  folder for releases, outside any web root (~/apps/cp-classroom)
#   RELEASE_TGZ  the uploaded tarball
#   RELEASE_ID   a name for this release (date + commit)
#   APP_PORT     local port the app listens on, 127.0.0.1 only (default 3100)
#   APP_URL      public URL, for the final check (optional)
#   APP_NAME     pm2 process name (default cp-classroom)
#   KEEP         releases to keep, for rollback (default 3)
set -euo pipefail
export PATH="$PATH:/usr/local/bin:/usr/bin:/bin"

: "${DEPLOY_PATH:?Missing DEPLOY_PATH}"
: "${RELEASE_TGZ:?Missing RELEASE_TGZ}"
: "${RELEASE_ID:?Missing RELEASE_ID}"
APP_PORT="${APP_PORT:-3100}"
APP_NAME="${APP_NAME:-cp-classroom}"
KEEP="${KEEP:-3}"

case "$DEPLOY_PATH" in
  */public_html|*/public_html/*)
    echo "SAFETY ABORT: DEPLOY_PATH must be outside the web root ($DEPLOY_PATH)."
    echo "nginx serves files in public_html directly, which would expose the server's code."
    exit 1 ;;
esac

if ! command -v node >/dev/null 2>&1; then
  echo "node is not installed on this server. Next.js 16 needs Node 20.9 or newer."
  exit 1
fi

# pm2 keeps the app running and restarts it if it crashes. It is
# installed for this user, so no root access is needed.
PM2="$(command -v pm2 || true)"
if [ -z "$PM2" ]; then
  PM2="$HOME/.local/pm2/node_modules/.bin/pm2"
  if [ ! -x "$PM2" ]; then
    echo "Installing pm2 for $(id -un) in ~/.local/pm2..."
    npm install --prefix "$HOME/.local/pm2" pm2@6 --no-audit --no-fund --loglevel=error
  fi
fi

RELEASES="$DEPLOY_PATH/releases"
NEW="$RELEASES/$RELEASE_ID"
mkdir -p "$RELEASES"
rm -rf "$NEW"
mkdir -p "$NEW"
tar -xzf "$RELEASE_TGZ" -C "$NEW"
rm -f "$RELEASE_TGZ"

if [ ! -f "$NEW/server.js" ] || [ ! -d "$NEW/.next/static" ]; then
  echo "The release is incomplete (no server.js or .next/static). The running app was not changed."
  rm -rf "$NEW"
  exit 1
fi

PREVIOUS="$(readlink "$DEPLOY_PATH/current" 2>/dev/null || true)"

start_release() {
  "$PM2" delete "$APP_NAME" >/dev/null 2>&1 || true
  # Only this app may hold the port: if something else listens there, stop.
  if command -v ss >/dev/null 2>&1 && ss -ltn "sport = :$APP_PORT" | grep -q LISTEN; then
    echo "Port $APP_PORT is already used by another program. Set the VPS_APP_PORT variable to a free port"
    echo "(and the Hestia proxy template to match)."
    return 1
  fi
  ln -sfn "$1" "$DEPLOY_PATH/current"
  PORT="$APP_PORT" HOSTNAME=127.0.0.1 NODE_ENV=production \
    "$PM2" start "$DEPLOY_PATH/current/server.js" --name "$APP_NAME" --update-env --time >/dev/null
}

wait_healthy() {
  for _ in $(seq 1 30); do
    code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "http://127.0.0.1:$APP_PORT/login" || true)"
    [ "$code" = "200" ] && return 0
    sleep 1
  done
  return 1
}

echo "Starting release $RELEASE_ID on 127.0.0.1:$APP_PORT..."
if ! start_release "$NEW" || ! wait_healthy; then
  echo "The new release did not start. Last log lines:"
  "$PM2" logs "$APP_NAME" --lines 30 --nostream 2>/dev/null || true
  if [ -n "$PREVIOUS" ] && [ -d "$PREVIOUS" ]; then
    echo "Rolling back to $(basename "$PREVIOUS")..."
    start_release "$PREVIOUS" && wait_healthy && echo "Rolled back; the previous release is serving." || echo "Rollback failed too."
  fi
  rm -rf "$NEW"
  exit 1
fi
echo "App is answering on 127.0.0.1:$APP_PORT."

# Remembered for `pm2 resurrect`, which brings the app back after a
# reboot once `pm2 startup` has been set up (README, one-time steps).
"$PM2" save >/dev/null
if ! ls /etc/systemd/system/pm2-"$(id -un)".service >/dev/null 2>&1; then
  echo "WARNING: pm2 is not set to start at boot, so the app stays down after a server restart."
  echo "WARNING: run the one-time 'pm2 startup' step in cp's README (needs root once)."
fi

# Keep the newest releases for rollback.
ls -1dt "$RELEASES"/*/ 2>/dev/null | tail -n +"$((KEEP + 1))" | while read -r old; do
  [ "$(readlink -f "$old")" = "$(readlink -f "$DEPLOY_PATH/current")" ] || rm -rf "$old"
done

# Ask the public site, through nginx. /login only exists in cp, so a 200
# there means the domain reaches this app, not Hestia's placeholder page.
if [ -n "${APP_URL:-}" ]; then
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 30 "${APP_URL%/}/login" || true)"
  if [ "$code" = "200" ]; then
    echo "Public check OK: ${APP_URL%/}/login -> 200"
  else
    echo "PUBLIC CHECK FAILED: ${APP_URL%/}/login -> ${code:-000} (expected 200)."
    echo "The app runs on 127.0.0.1:$APP_PORT, but the domain doesn't pass requests to it yet."
    echo "One-time fix, as root on this server, then re-run this deploy:"
    echo "  sudo bash $DEPLOY_PATH/current/hestia-proxy-template.sh $(id -un) $(printf '%s' "$APP_URL" | sed -E 's#^[a-z]+://##; s#[:/].*$##') $APP_PORT"
    exit 1
  fi
fi

echo "Deployed $RELEASE_ID to $DEPLOY_PATH."
