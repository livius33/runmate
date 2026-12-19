#!/bin/sh
# Backup of the database plus a restore test (service `backup`, daily):
#   docker compose exec backup sh /deploy/backup.sh
# Writes /backups/runmate_YYYY-MM-DD_HHMMSS.dump, restores it into a throwaway database and compares the tables with the
# live ones. Only a tested dump keeps its name; dumps older than 14 days are deleted. The last line, also in
# /backups/status, starts with OK or FAILED.
set -eu
umask 077                              # dumps contain health data

DIR=/backups
DAYS=14
TEST=runmate_restore_test
export PGOPTIONS='-c client_min_messages=warning'

name="runmate_$(date +%F_%H%M%S).dump"
part="$DIR/$name.part"
result="FAILED $(date '+%F %T') $name"
drop_test() { psql -X -q -d postgres -c "drop database if exists $TEST with (force)"; }
finish() {
  rm -f "$part"
  drop_test || true
  echo "$result" | tee "$DIR/status"
}
trap finish EXIT

tables() { psql -X -At -v ON_ERROR_STOP=1 -d "$1" -c "select schemaname || '.' || tablename from pg_tables where schemaname not in ('pg_catalog', 'information_schema') order by 1"; }
rows() { tables "$1" | while read -r t; do psql -X -At -v ON_ERROR_STOP=1 -d "$1" -c "select '$t ' || count(*) from $t" </dev/null || exit 1; done; }

rows "$PGDATABASE" > /tmp/before
pg_dump --format=custom --file="$part"
rows "$PGDATABASE" > /tmp/after

drop_test
psql -X -q -v ON_ERROR_STOP=1 -d postgres -c "create database $TEST"
pg_restore --exit-on-error --no-owner --dbname="$TEST" "$part"
rows "$TEST" > /tmp/restored

# Every restored count lies between the live counts taken before and after the dump (people keep writing meanwhile).
[ -s /tmp/before ] && [ -s /tmp/restored ] || { echo "no tables in the dump"; exit 1; }
awk '
  FILENAME == "/tmp/before" { b[$1] = $2; next }
  FILENAME == "/tmp/after" { a[$1] = $2; next }
  { r[$1] = $2 }
  END {
    for (t in b) {
      lo = b[t] < a[t] ? b[t] : a[t]; hi = b[t] < a[t] ? a[t] : b[t]
      if (!(t in r) || r[t] < lo || r[t] > hi) { print t ": live " lo "-" hi ", restored " (t in r ? r[t] : "missing"); bad = 1 }
    }
    exit bad
  }' /tmp/before /tmp/after /tmp/restored

mv "$part" "$DIR/$name"
find "$DIR" -name 'runmate_*.dump' -mtime +$((DAYS - 1)) -delete
result="OK $(date '+%F %T') $name, $(wc -l < /tmp/restored | tr -d ' ') tables, $(awk '{ s += $2 } END { print s + 0 }' /tmp/restored) rows, restored and compared"
