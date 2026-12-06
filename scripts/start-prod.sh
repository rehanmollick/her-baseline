#!/bin/sh
# Production start. Secrets arrive as mounted secret files and never enter the image or the browser:
#   /etc/secrets/.env              Sensor Bio key (read only by the Python engine during a sync)
#   /etc/secrets/pseudonyms.json   band pseudonym to API user id (server only, never served)
set -e
echo "[start] $(date -u +%FT%TZ) node $(node --version), port ${PORT:-3000}"
cd /app
mkdir -p data/private data/live/patients
[ -f /etc/secrets/.env ] && cp /etc/secrets/.env .env
[ -f /etc/secrets/pseudonyms.json ] && cp /etc/secrets/pseudonyms.json data/private/pseudonyms.json
echo "[start] secrets: $(ls /etc/secrets 2>/dev/null | tr '\n' ' ')"
cd web
echo "[start] next start"
exec node_modules/.bin/next start -H 0.0.0.0 -p "${PORT:-3000}"
