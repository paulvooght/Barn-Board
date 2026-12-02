#!/bin/bash
# weekly_backup.sh — the automatic weekly database backup.
#
# Why: the Supabase project is on the Free plan, which has no backups of its
# own (the dashboard says "No backups"). This runs backup_tables.mjs once a
# week on this Mac, so there's always a recent copy of every table.
#
# Why on the Mac and not GitHub Actions: the repo is public, so backups can't
# be stored there, and the service-role key must never go into GitHub (see
# .github/workflows/README.md).
#
# Why it runs from ~/BarnBoardBackup and not from the repo: macOS blocks
# scheduled background jobs from reading ~/Documents ("Operation not
# permitted"). scripts/install_weekly_backup.sh copies this file,
# backup_tables.mjs and the two keys it needs into ~/BarnBoardBackup and
# schedules it there. Re-run the installer after editing either script.
#
# - Writes ~/BarnBoardBackup/backups/weekly-<timestamp>/
# - Keeps the newest $KEEP weekly backups
# - On failure, deletes the half-written folder and shows a Mac notification.
#   A failure usually means Supabase is paused or unreachable, so this
#   doubles as a weekly "is the app up?" check.

set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
NODE="${NODE:-/usr/local/bin/node}"
KEEP=26   # about 6 months of weekly backups (~1.5 MB each)

cd "$HERE" || exit 1
echo "=== $(date '+%Y-%m-%d %H:%M:%S') weekly backup ==="

OUTPUT="$("$NODE" --env-file=backup.env backup_tables.mjs weekly 2>&1)"
STATUS=$?
echo "$OUTPUT"

if [ $STATUS -ne 0 ]; then
  # Remove the incomplete folder so it's never mistaken for a good backup.
  DIR="$(echo "$OUTPUT" | grep -oE 'backups/weekly-[0-9TZ-]+' | tail -1)"
  [ -n "$DIR" ] && [ -d "$DIR" ] && rm -rf "$DIR" && echo "Removed incomplete $DIR"
  /usr/bin/osascript -e 'display notification "The weekly backup failed. Supabase may be paused: check the dashboard." with title "Barn Board backup failed" sound name "Basso"'
  exit $STATUS
fi

# Prune: keep the newest $KEEP weekly-* folders (names sort by date).
TOTAL=$(ls -1d backups/weekly-* 2>/dev/null | wc -l | tr -d ' ')
if [ "$TOTAL" -gt "$KEEP" ]; then
  ls -1d backups/weekly-* | sort | head -n $((TOTAL - KEEP)) | while read -r OLD; do
    rm -rf "$OLD" && echo "Pruned $OLD"
  done
fi
echo "Done."
