#!/usr/bin/env bash
set -Eeuo pipefail
cd /root/www_m
# Cron runs in server time; this guard always uses China Standard Time.
minute=$(TZ=Asia/Shanghai date +%H:%M)
[[ "$minute" == 23:5[0-9] ]] || exit 0
exec 8>.update.lock
flock -s -n 8 || exit 0
exec 9>.daily-capture.lock
flock -n 9 || exit 0
today=$(TZ=Asia/Shanghai date +%F)
[[ ! -f .daily-capture-day || "$(cat .daily-capture-day)" != "$today" ]] || exit 0
token=$(sed -n 's/^DAILY_CAPTURE_TOKEN=//p' .dev.vars | head -n 1)
[[ "$token" =~ ^[a-f0-9]{64}$ ]] || { echo "Missing daily capture secret"; exit 1; }
echo "$(TZ=Asia/Shanghai date '+%F %T') daily capture"
# Pass the secret via stdin rather than process arguments.
if printf 'header = "X-Daily-Capture-Token: %s"\n' "$token" | curl --config - --silent --show-error --fail-with-body --connect-timeout 5 --max-time 300 -X POST http://127.0.0.1:8080/api/internal/daily-capture; then
  printf '%s\n' "$today" > .daily-capture-day
else
  echo
  echo "Capture failed; retry within today's 23:50–23:59 window."
  exit 1
fi
echo
