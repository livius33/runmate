#!/bin/sh
# Update on the server: sh deploy/update.sh
# Backup, new code, build, migration, start. Until the new version is built and migrated the old one keeps running;
# a failing step stops the update there.
set -eu
cd "$(dirname "$0")/.."

echo "1/4 Backup";        docker compose exec -T backup sh /deploy/backup.sh
echo "2/4 New code";      git pull --ff-only
echo "3/4 Build";         docker compose build
                          docker compose run --rm migrate
echo "4/4 Start";         docker compose up -d --wait --wait-timeout 180 app
                          docker compose up -d
                          docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile
docker image prune -f >/dev/null
docker compose ps
